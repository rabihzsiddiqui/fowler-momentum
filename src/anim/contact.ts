import { Vector3 } from 'three';
import { C } from '../config';
import { clamp, smoothstep } from '../core/math';
import { type LimbTarget, solveLimb } from './ik';
import { BLADE, type Grip } from './poser';
import type { ModelSpace, Pose, Skeleton } from './skeleton';
import type { StrikePose } from './strikes';

/** Somebody she means to hit, in her own space. */
export interface Mark {
  at: Vector3;
  radius: number;
  height: number;
}

/** Furthest a blow is moved to meet its target (m). Beyond that it misses, and may look like it. */
const MOST = 0.32;
/** Part of the way that her hips take over. */
const HIPS = 0.4;
const FOOT_SOLE = new Vector3(0, -0.05, 0.07);

const _p = new Vector3();
const _d = new Vector3();
const _v = new Vector3();

/**
 * The same idea as the feet on the ground, for what she strikes with: around the hit the blade, fist,
 * knee or foot goes to where the target really is, whatever distance and height the key poses were drawn for.
 */
export class Contact {
  /** What is left of the way for the limb, after the hips. */
  private readonly rest = new Vector3();
  private active = false;
  private readonly target: LimbTarget = { position: new Vector3(), pole: null, hinge: new Vector3(1, 0, 0) };

  constructor(private readonly sk: Skeleton) {}

  /** Moves the hips. Call with `model` solved, before the feet are put down. Returns whether anything moved. */
  lean(pose: Pose, model: ModelSpace, strike: StrikePose, stage: number, mark: Mark | null, keys: Float32Array, length: number, grips: readonly [Grip, Grip]): boolean {
    this.active = false;
    const weight = C.weight.reach * smoothstep(0.55, 0.96, stage) * (1 - smoothstep(1.3, 1.8, stage));
    if (!mark || weight <= 0.01) return false;
    const { b } = this.sk;
    const p = this.point(strike, model, mark, keys, length, grips);
    // The nearest spot on the body of the target, at a height that is there
    _d.set(p.x - mark.at.x, 0, p.z - mark.at.z);
    const away = _d.length();
    if (away < 1e-3) return false;
    const skin = mark.radius * (length > 0 ? 0.3 : 0.62);
    _d.multiplyScalar((length > 0 ? Math.min(away, skin) : skin) / away).add(mark.at);
    _d.y = clamp(p.y, mark.at.y + mark.height * 0.16, mark.at.y + mark.height * 0.86);
    _d.sub(p);
    const far = _d.length();
    const close = 1 - smoothstep(MOST, MOST * 2.2, far);
    if (close <= 0) return false;
    _d.multiplyScalar(weight * close * Math.min(1, MOST / Math.max(far, 1e-3)));
    pose.pos[b.pelvis].x += _d.x * HIPS;
    pose.pos[b.pelvis].z += _d.z * HIPS;
    pose.pos[b.pelvis].y += _d.y * HIPS * 0.4;
    this.rest.set(_d.x * (1 - HIPS), _d.y * (1 - HIPS * 0.4), _d.z * (1 - HIPS));
    this.active = true;
    return true;
  }

  /** The limb goes the rest of the way. Call with `model` solved. */
  meet(pose: Pose, model: ModelSpace, strike: StrikePose): void {
    if (!this.active) return;
    const { b } = this.sk;
    const limbs: (readonly [number, number, number])[] =
      strike.hand === 'foot' || strike.hand === 'knee' ? [[b.thigh_r, b.calf_r, b.foot_r]]
      : strike.hand === 'shoulder' ? []
      : strike.hand === 'both' ? [[b.upperarm_l, b.lowerarm_l, b.hand_l], [b.upperarm_r, b.lowerarm_r, b.hand_r]]
      : strike.hand === 'l' ? [[b.upperarm_l, b.lowerarm_l, b.hand_l]]
      : [[b.upperarm_r, b.lowerarm_r, b.hand_r]];
    for (const [upper, lower, end] of limbs) {
      this.target.position.copy(model.pos[end]).add(this.rest);
      solveLimb(this.sk, pose, model, upper, lower, end, this.target);
    }
    if (limbs.length) model.solve(pose);
  }

  /** The point that has to touch. */
  private point(strike: StrikePose, model: ModelSpace, mark: Mark, keys: Float32Array, length: number, grips: readonly [Grip, Grip]): Vector3 {
    const { b } = this.sk;
    if (strike.hand === 'foot') return _p.copy(FOOT_SOLE).applyQuaternion(model.rot[b.foot_r]).add(model.pos[b.foot_r]);
    if (strike.hand === 'knee') return _p.set(0, 0, 0.06).applyQuaternion(model.rot[b.thigh_r]).add(model.pos[b.calf_r]);
    if (strike.hand === 'shoulder') return _p.copy(model.pos[b.upperarm_l]);
    const k = strike.hand === 'l' ? 0 : 1;
    const hand = k === 0 ? b.hand_l : b.hand_r;
    _p.copy(grips[k].center).applyQuaternion(model.rot[hand]).add(model.pos[hand]);
    if (length <= 0) return _p;
    // The part of the blade that is nearest to the middle of the target
    const o = BLADE + k * 3;
    _v.set(keys[o], keys[o + 1], keys[o + 2]).normalize();
    const flat = _v.x * _v.x + _v.z * _v.z;
    const along = flat < 1e-4 ? length * 0.7 : ((mark.at.x - _p.x) * _v.x + (mark.at.z - _p.z) * _v.z) / flat;
    return _p.addScaledVector(_v, clamp(along, length * 0.45, length * 0.95));
  }
}
