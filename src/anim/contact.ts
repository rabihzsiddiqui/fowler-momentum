import { Vector3 } from 'three';
import { C } from '../config';
import { clamp, smoothstep } from '../core/math';
import { type LimbTarget, solveLimb } from './ik';
import { BLADE, type Grip } from './poser';
import type { ModelSpace, Pose, Skeleton } from './skeleton';
import { type StrikePose, isLimb } from './strikes/stance';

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

/**
 * The same idea as the feet on the ground, for what she strikes with: around the hit the blade, fist,
 * knee or foot goes to where the target really is, whatever distance and height the key poses were drawn for.
 */
export class Contact {
  /** What is left of the way for the limb, after the hips. */
  private readonly rest = new Vector3();
  private active = false;
  private readonly target: LimbTarget = { position: new Vector3(), pole: null, hinge: new Vector3(1, 0, 0) };
  /** What she strikes with in the picture of the hit: where it is, and where the blade points from there. */
  private readonly from = new Vector3();
  private readonly along = new Vector3();

  constructor(private readonly sk: Skeleton) {}

  /**
   * Remembers the pose of the hit when a strike begins. Everything is measured against that one: a blade that is
   * still on its way around, or already past the target, would pull her back and forth. `model` holds that pose.
   */
  plan(strike: StrikePose, model: ModelSpace, keys: Float32Array, grips: readonly [Grip, Grip]): void {
    const { b } = this.sk;
    if (strike.hand === 'foot') this.from.copy(FOOT_SOLE).applyQuaternion(model.rot[b.foot_r]).add(model.pos[b.foot_r]);
    else if (strike.hand === 'knee') this.from.set(0, 0, 0.06).applyQuaternion(model.rot[b.thigh_r]).add(model.pos[b.calf_r]);
    else if (strike.hand === 'shoulder') this.from.copy(model.pos[b.upperarm_l]);
    else {
      const k = strike.hand === 'l' ? 0 : 1;
      const hand = k === 0 ? b.hand_l : b.hand_r;
      this.from.copy(grips[k].center).applyQuaternion(model.rot[hand]).add(model.pos[hand]);
      this.along.fromArray(keys, BLADE + k * 3).normalize();
    }
  }

  /** Moves the hips. Call before the feet are put down. Returns whether anything moved. */
  lean(pose: Pose, strike: StrikePose, stage: number, mark: Mark | null, length: number): boolean {
    this.active = false;
    const weight = C.weight.reach * smoothstep(0.55, 0.96, stage) * (1 - smoothstep(1.1, 1.8, stage));
    if (!mark || weight <= 0.01) return false;
    const { b } = this.sk;
    const p = this.point(strike, mark, length);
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

  /** The point that has to touch: for a blade the part that is nearest to the middle of the target. */
  private point(strike: StrikePose, mark: Mark, length: number): Vector3 {
    _p.copy(this.from);
    if (length <= 0 || isLimb(strike.hand)) return _p;
    const { along } = this;
    const flat = along.x * along.x + along.z * along.z;
    const far = flat < 1e-4 ? length * 0.7 : ((mark.at.x - _p.x) * along.x + (mark.at.z - _p.z) * along.z) / flat;
    return _p.addScaledVector(along, clamp(far, length * 0.45, length * 0.95));
  }
}
