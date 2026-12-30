import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { UP, damp, dampTo } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import { type LimbTarget, setModelRotation, solveLimb } from './ik';
import type { ModelSpace, Pose, Skeleton } from './skeleton';

const _w = new Vector3();
const _o = new Vector3();
const _hip = new Vector3();
const _q = new Quaternion();
const _r = new Quaternion();
const _hit = new RayHit();
const _ahead = new RayHit();
const KNEE = new Vector3(1, 0, 0);

export interface FeetInput {
  pose: Pose;
  model: ModelSpace;
  /** World placement of the model. */
  position: Vector3;
  rotation: Quaternion;
  yaw: Quaternion;
  /** Where the clips want the ankles, in model space, before anything moved the hips. */
  ankles: [Vector3, Vector3];
  soles: [Quaternion, Quaternion];
  contact: readonly [boolean, boolean];
  grounded: boolean;
  velocity: Vector3;
}

class Foot {
  locked = false;
  readonly lock = new Vector3();
  /** Displayed minus animated position, flat. */
  readonly offset = new Vector3();
  /** Ground under the foot, relative to her own height. */
  rise = 0;
  readonly normal = new Vector3(0, 1, 0);
  /** 1 while planted, 0 in the air. */
  weight = 0;
  readonly goal = new Vector3();
  readonly sole = new Quaternion();
  /** Horizontal slip of the shown foot during contact, for the debug view. */
  slip = 0;
  readonly shown = new Vector3();
  held = false;
}

/**
 * Keeps planted feet where they landed, on whatever is under them, and brings the
 * hips down when a leg cannot reach. Works on top of the baked runs, which already
 * match the ground at 8.5 m/s.
 */
export class Feet {
  readonly feet: [Foot, Foot] = [new Foot(), new Foot()];
  private drop = 0;
  private readonly sk: Skeleton;
  private readonly legLength: number;
  private readonly target: LimbTarget = { position: new Vector3(), pole: null, hinge: KNEE };

  constructor(sk: Skeleton) {
    this.sk = sk;
    this.legLength = sk.restPos[sk.b.calf_l].length() + sk.restPos[sk.b.foot_l].length();
  }

  reset(): void {
    this.drop = 0;
    for (const f of this.feet) {
      f.locked = false;
      f.offset.set(0, 0, 0);
      f.rise = 0;
    }
  }

  update(input: FeetInput, world: CollisionWorld, dt: number): void {
    const { pose, model, position, rotation, grounded } = input;
    const { b } = this.sk;
    const cfg = C.feet;
    let drop = 0;

    for (const k of [0, 1] as const) {
      const foot = this.feet[k];
      const contact = grounded && input.contact[k];
      const animated = _w.copy(input.ankles[k]).applyQuaternion(rotation).add(position);

      if (contact) {
        if (!foot.locked) {
          foot.locked = true;
          foot.lock.copy(animated).add(foot.offset);
        }
        foot.offset.subVectors(foot.lock, animated).setY(0);
        if (foot.offset.length() > cfg.lockBreak) {
          foot.locked = false;
          foot.offset.setLength(cfg.lockBreak);
        }
      } else {
        foot.locked = false;
        foot.offset.multiplyScalar(1 - damp(cfg.release, dt));
      }
      foot.weight = dampTo(foot.weight, contact ? 1 : 0, 0.025, dt);
      foot.goal.copy(animated).addScaledVector(foot.offset, cfg.lock);

      // Ground under the foot. While it swings, look a little ahead so it clears the next step.
      let rise = 0;
      _o.set(0, 1, 0);
      if (grounded) {
        if (this.under(world, foot.goal, position.y, _hit)) {
          rise = _hit.point.y - position.y;
          _o.copy(_hit.normal);
        }
        if (!contact) {
          _hip.copy(foot.goal).addScaledVector(input.velocity, 0.05);
          if (this.under(world, _hip, position.y, _ahead)) rise = Math.max(rise, _ahead.point.y - position.y);
        }
      }
      foot.rise = dampTo(foot.rise, rise * cfg.ground, contact ? cfg.groundHalflife * 0.35 : cfg.groundHalflife, dt);
      foot.normal.lerp(_o, damp(0.03, dt)).normalize();
      foot.goal.y += foot.rise;

      // A planted sole follows the ground and ignores her body lean.
      _q.setFromUnitVectors(UP, foot.normal);
      _r.identity().slerp(_q, cfg.align);
      foot.sole.copy(rotation).slerp(input.yaw, foot.weight).premultiply(_r).multiply(input.soles[k]);

      // Lower the hips until this leg can reach.
      _hip.copy(model.pos[k === 0 ? b.thigh_l : b.thigh_r]).applyQuaternion(rotation).add(position);
      const flat = Math.hypot(foot.goal.x - _hip.x, foot.goal.z - _hip.z);
      const reach = this.legLength * 0.992;
      const height = Math.sqrt(Math.max(0.01, reach * reach - flat * flat));
      const need = _hip.y - foot.goal.y - height;
      drop = Math.max(drop, need * foot.weight);
    }

    this.drop = dampTo(this.drop, Math.min(drop, 0.45), drop > this.drop ? cfg.pelvisHalflife * 0.5 : cfg.pelvisHalflife, dt);
    _q.copy(rotation).invert();
    pose.pos[b.pelvis].add(_o.set(0, -this.drop, 0).applyQuaternion(_q));
    model.solve(pose, b.pelvis);

    for (const k of [0, 1] as const) {
      const foot = this.feet[k];
      const [thigh, calf, ankle] = k === 0 ? [b.thigh_l, b.calf_l, b.foot_l] : [b.thigh_r, b.calf_r, b.foot_r];
      this.target.position.copy(foot.goal).sub(position).applyQuaternion(_q);
      solveLimb(this.sk, pose, model, thigh, calf, ankle, this.target);
      setModelRotation(this.sk, pose, model, ankle, _r.copy(_q).multiply(foot.sole));

      _w.copy(model.pos[ankle]).applyQuaternion(rotation).add(position);
      foot.slip = foot.locked && foot.held ? Math.hypot(_w.x - foot.shown.x, _w.z - foot.shown.z) / Math.max(dt, 1e-4) : 0;
      foot.held = foot.locked;
      foot.shown.copy(_w);
    }
  }

  private under(world: CollisionWorld, p: Vector3, base: number, hit: RayHit): boolean {
    _o2.set(p.x, base + 0.75, p.z);
    return world.down(_o2, 1.3, hit) && hit.normal.y > 0.6;
  }
}

const _o2 = new Vector3();
