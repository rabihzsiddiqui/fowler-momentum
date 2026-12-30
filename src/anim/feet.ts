import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { damp, dampTo } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import { type LimbTarget, setModelRotation, solveLimb } from './ik';
import type { ModelSpace, Pose, Skeleton } from './skeleton';

const _w = new Vector3();
const _o = new Vector3();
const _hip = new Vector3();
const _from = new Vector3();
const _down = new Vector3();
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
  /** Out of the surface she stands on: straight up on the ground, sideways on a wall. */
  up: Vector3;
  /** Rotation of the steps. Same as the body on the ground, laid against the wall on a wall run. */
  steps: Quaternion;
  /** Rotation of a planted sole on a level surface. */
  stance: Quaternion;
  /** Where the clips want the ankles, in model space, before anything moved the hips. */
  ankles: [Vector3, Vector3];
  soles: [Quaternion, Quaternion];
  contact: readonly [boolean, boolean];
  grounded: boolean;
  /** Standing rather than running: a foot left behind is picked up and put back under her. */
  standing: boolean;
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
  /** 0 to 1 through a step she takes while standing, or -1. */
  step = -1;
  readonly from = new Vector3();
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
      f.step = -1;
    }
  }

  update(input: FeetInput, world: CollisionWorld, dt: number): void {
    const { pose, model, position, rotation, grounded, up } = input;
    const { b } = this.sk;
    const cfg = C.feet;
    let drop = 0;

    for (const k of [0, 1] as const) {
      const foot = this.feet[k];
      const contact = grounded && input.contact[k];
      const animated = _w.copy(input.ankles[k]).applyQuaternion(input.steps).add(position);

      if (foot.step >= 0) {
        foot.step += dt / cfg.stepTime;
        if (foot.step >= 1 || !contact || !input.standing) foot.step = -1;
      } else if (contact && input.standing && foot.locked && this.feet[1 - k].step < 0) {
        _o.subVectors(foot.lock, animated);
        _o.addScaledVector(up, -_o.dot(up));
        // The foot that is further off goes first.
        if (_o.length() > cfg.stepAt && _o.length() >= this.feet[1 - k].offset.length()) {
          foot.step = 0;
          foot.from.copy(_o);
        }
      }
      let lift = 0;
      if (foot.step >= 0) {
        // Lands a little ahead of where it belongs now, because she is still moving.
        const t = foot.step;
        const ease = t * t * (3 - 2 * t);
        const ahead = _hip.copy(input.velocity).multiplyScalar(cfg.stepTime * 0.5 * ease);
        foot.offset.copy(foot.from).multiplyScalar(1 - ease).add(ahead);
        lift = Math.sin(Math.PI * t) * cfg.stepLift;
        foot.locked = false;
      } else if (contact) {
        if (!foot.locked) {
          foot.locked = true;
          foot.lock.copy(animated).add(foot.offset);
        }
        foot.offset.subVectors(foot.lock, animated);
        foot.offset.addScaledVector(up, -foot.offset.dot(up));
        if (foot.offset.length() > cfg.lockBreak) {
          foot.locked = false;
          foot.offset.setLength(cfg.lockBreak);
        }
      } else {
        foot.locked = false;
        foot.offset.multiplyScalar(1 - damp(cfg.release, dt));
      }
      foot.weight = dampTo(foot.weight, contact && foot.step < 0 ? 1 : 0, 0.025, dt);
      foot.goal.copy(animated).addScaledVector(foot.offset, cfg.lock).addScaledVector(up, lift);

      // Ground under the foot. While it swings, look a little ahead so it clears the next step.
      let rise = 0;
      _o.copy(up);
      if (grounded) {
        if (this.under(world, foot.goal, position, up, _hit)) {
          rise = _hit.point.sub(position).dot(up);
          _o.copy(_hit.normal);
        }
        if (!contact) {
          _hip.copy(foot.goal).addScaledVector(input.velocity, 0.05);
          if (this.under(world, _hip, position, up, _ahead)) rise = Math.max(rise, _ahead.point.sub(position).dot(up));
        }
      }
      foot.rise = dampTo(foot.rise, rise * cfg.ground, contact ? cfg.groundHalflife * 0.35 : cfg.groundHalflife, dt);
      foot.normal.lerp(_o, damp(0.03, dt)).normalize();
      foot.goal.addScaledVector(up, foot.rise);

      // A planted sole follows the ground and ignores her body lean.
      _q.setFromUnitVectors(up, foot.normal);
      _r.identity().slerp(_q, cfg.align);
      foot.sole.copy(rotation).slerp(input.stance, foot.weight).premultiply(_r).multiply(input.soles[k]);

      // Lower the hips until this leg can reach.
      _hip.copy(model.pos[k === 0 ? b.thigh_l : b.thigh_r]).applyQuaternion(rotation).add(position);
      _hip.sub(foot.goal);
      const above = _hip.dot(up);
      const reach = this.legLength * 0.992;
      const height = Math.sqrt(Math.max(0.01, reach * reach - (_hip.lengthSq() - above * above)));
      const need = above - height;
      drop = Math.max(drop, need * foot.weight);
    }

    this.drop = dampTo(this.drop, Math.min(drop, 0.45), drop > this.drop ? cfg.pelvisHalflife * 0.5 : cfg.pelvisHalflife, dt);
    _q.copy(rotation).invert();
    pose.pos[b.pelvis].add(_o.copy(up).multiplyScalar(-this.drop).applyQuaternion(_q));
    model.solve(pose, b.pelvis);

    for (const k of [0, 1] as const) {
      const foot = this.feet[k];
      const [thigh, calf, ankle] = k === 0 ? [b.thigh_l, b.calf_l, b.foot_l] : [b.thigh_r, b.calf_r, b.foot_r];
      this.target.position.copy(foot.goal).sub(position).applyQuaternion(_q);
      solveLimb(this.sk, pose, model, thigh, calf, ankle, this.target);
      setModelRotation(this.sk, pose, model, ankle, _r.copy(_q).multiply(foot.sole));

      _w.copy(model.pos[ankle]).applyQuaternion(rotation).add(position);
      _o.subVectors(_w, foot.shown);
      foot.slip = foot.locked && foot.held ? _o.addScaledVector(up, -_o.dot(up)).length() / Math.max(dt, 1e-4) : 0;
      foot.held = foot.locked;
      foot.shown.copy(_w);
    }
  }

  /** Looks for the surface under a point, from a little above the height she stands at. */
  private under(world: CollisionWorld, p: Vector3, base: Vector3, up: Vector3, hit: RayHit): boolean {
    _from.copy(p).addScaledVector(up, 0.75 - _down.subVectors(p, base).dot(up));
    return world.raycast(_from, _down.copy(up).negate(), 1.3, hit) && hit.normal.dot(up) > 0.6;
  }
}
