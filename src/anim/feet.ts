import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { UP as up, damp, dampTo, smoothstep } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { BoneHull } from './hull';
import { type LimbTarget, setModelRotation, solveLimb } from './ik';
import { ANKLE } from './locomotion';
import type { ModelSpace, Pose, Skeleton } from './skeleton';

const _w = new Vector3();
const _o = new Vector3();
const _hip = new Vector3();
const _from = new Vector3();
const _down = new Vector3();
const _q = new Quaternion();
const _r = new Quaternion();
const _ball = new Vector3();
const _hit = new RayHit();
const _ahead = new RayHit();
const KNEE = new Vector3(1, 0, 0);
/** Toes and heel in front of the ankle (m). */
const TOE = 0.2;
/** From the ankle to the ball of her foot. */
export const BALL = new Vector3(0, -(ANKLE - 0.02), 0.125);
const HEEL = -0.07;
/** On steps her ankle comes no closer to the hip than this (m). */
const FOLD = 0.28;

export interface FeetInput {
  pose: Pose;
  model: ModelSpace;
  /** World placement of the model. */
  position: Vector3;
  rotation: Quaternion;
  /** How far the drawn body is above the ground she stands on, while it catches up with steps. */
  above: number;
  /** Rotation of a planted sole on a level surface. */
  stance: Quaternion;
  /** Where the clips want the ankles, in model space, before anything moved the hips. */
  ankles: [Vector3, Vector3];
  soles: [Quaternion, Quaternion];
  contact: readonly [boolean, boolean];
  grounded: boolean;
  /** Standing rather than running: a foot that is left behind this far is picked up and put back under her (m). */
  steps: number;
  velocity: Vector3;
  /** 0 to 1: she runs, and a foot that is left behind may leave the ground early. */
  stride: number;
  /** Her feet turn on their toes: a planted one is held by the ball, so the heel can rise and swing out. */
  toes: boolean;
}

class Foot {
  /** On the ground and carrying her. */
  down = false;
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
  /** The lock is where its ball is, not its ankle. */
  toes = false;
  /** 0 to 1 through a step she takes while standing, or -1. */
  step = -1;
  readonly from = new Vector3();
  /** Raises or lowers the ankle so the lowest point of the sole meets the ground. */
  touch = 0;
  /** Air under a swinging sole. */
  clear = 0;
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
  /** Outermost points of each boot, around its ankle. */
  private readonly outline: Vector3[][];
  private readonly target: LimbTarget = { position: new Vector3(), pole: null, hinge: KNEE };

  constructor(sk: Skeleton, hull: readonly BoneHull[]) {
    this.sk = sk;
    this.outline = [sk.b.foot_l, sk.b.foot_r].map((bone) => hull.filter((h) => h.bone === bone).flatMap((h) => h.points));
    this.legLength = sk.restPos[sk.b.calf_l].length() + sk.restPos[sk.b.foot_l].length();
  }

  reset(): void {
    this.drop = 0;
    for (const f of this.feet) {
      f.down = f.locked = false;
      f.offset.set(0, 0, 0);
      f.rise = 0;
      f.step = -1;
      f.touch = f.clear = 0;
    }
  }

  /** The legs are drawn from where they are now, so nothing of the last steps is added to them any more. */
  release(): void {
    for (const f of this.feet) {
      f.offset.set(0, 0, 0);
      f.rise = f.touch = f.clear = 0;
      f.locked = false;
      f.step = -1;
    }
  }

  update(input: FeetInput, world: CollisionWorld, dt: number): void {
    const { pose, model, position, rotation, grounded } = input;
    const { b } = this.sk;
    const cfg = C.feet;
    let drop = 0;
    let room = Infinity;

    for (const k of [0, 1] as const) {
      const foot = this.feet[k];
      const contact = grounded && input.contact[k];
      const animated = _w.copy(input.ankles[k]).applyQuaternion(rotation);
      // Her body leans in a run, the ground doesn't. Leaning with it, a foot behind her would come off the floor.
      animated.y += (input.ankles[k].y - animated.y) * input.stride;
      animated.add(position);

      const ball = _ball.set(0, 0, 0);
      if (input.toes) ball.copy(BALL).applyQuaternion(input.soles[k]).applyQuaternion(rotation);
      animated.add(ball);
      // The same spot, told from the other end of the foot.
      if (input.toes !== foot.toes) {
        foot.toes = input.toes;
        foot.lock.addScaledVector(_hip.copy(BALL).applyQuaternion(input.soles[k]).applyQuaternion(rotation), input.toes ? 1 : -1);
      }

      if (foot.step >= 0) {
        foot.step += dt / cfg.stepTime;
        if (foot.step >= 1 || !contact || input.steps === Infinity) foot.step = -1;
      } else if (contact && input.steps < Infinity && foot.locked && this.feet[1 - k].step < 0) {
        _o.subVectors(foot.lock, animated);
        _o.addScaledVector(up, -_o.dot(up));
        // The foot that is further off goes first.
        if (_o.length() > input.steps && _o.length() >= this.feet[1 - k].offset.length()) {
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
      foot.goal.copy(animated).sub(ball).addScaledVector(foot.offset, cfg.lock).addScaledVector(up, lift);

      // Ground under the foot. While it swings, look a little ahead so it clears the next step.
      let rise = 0;
      _o.copy(up);
      if (grounded) {
        if (this.under(world, foot.goal, input, _hit)) {
          rise = _hit.point.sub(position).dot(up);
          _o.copy(_hit.normal);
        }
        // A step under the toes or the heel counts as well, or its edge cuts through the foot.
        for (const end of [TOE, HEEL]) {
          _hip.set(0, 0, end).applyQuaternion(input.stance).add(foot.goal);
          if (!this.under(world, _hip, input, _ahead) || _ahead.normal.dot(_o) < 0.99) continue;
          const edge = _ahead.point.sub(position).dot(up);
          if (edge - rise > 0.05) rise = edge;
        }
        if (!contact) {
          _hip.copy(foot.goal).addScaledVector(input.velocity, 0.035);
          if (this.under(world, _hip, input, _ahead)) rise = Math.max(rise, _ahead.point.sub(position).dot(up));
          // The swing itself already lifts it. Both together would bring her knee up to her chest on stairs.
          const lift = _hip.subVectors(foot.goal, position).dot(up) - ANKLE - 0.05;
          if (rise > 0 && lift > 0) rise = Math.max(0, rise - lift);
          const free = _hip.copy(model.pos[k === 0 ? b.thigh_l : b.thigh_r]).applyQuaternion(rotation).dot(up) - ANKLE - lift - FOLD;
          rise = Math.min(rise, Math.max(0, free));
        }
      }
      // Up at once, so the foot does not swing through the next step. Down in its own time.
      const quick = contact || rise * cfg.ground > foot.rise ? 0.2 : 1;
      foot.rise = dampTo(foot.rise, rise * cfg.ground, cfg.groundHalflife * quick, dt);
      foot.normal.lerp(_o, damp(0.03, dt)).normalize();
      foot.goal.addScaledVector(up, foot.rise);

      // A planted sole follows the ground and ignores her body lean.
      _q.setFromUnitVectors(up, foot.normal);
      _r.identity().slerp(_q, cfg.align);
      foot.sole.copy(rotation).slerp(input.stance, foot.weight).premultiply(_r).multiply(input.soles[k]);

      // The clips and the blends know nothing about the sole: planted ones meet the ground, swinging ones never go below it.
      const down = (foot.down = contact && foot.step < 0);
      foot.clear = dampTo(foot.clear, down || !grounded ? 0 : cfg.clear, 0.012, dt);
      if (grounded && this.outline[k].length) {
        let low = 0;
        for (const q of this.outline[k]) low = Math.min(low, _hip.copy(q).applyQuaternion(foot.sole).dot(up));
        const need = foot.rise + foot.clear - low - _hip.subVectors(foot.goal, position).dot(up);
        foot.touch = dampTo(foot.touch, down ? need : Math.max(0, need), cfg.touch, dt);
        if (!down) foot.touch = Math.max(foot.touch, need);
      } else foot.touch = 0;
      foot.goal.addScaledVector(up, foot.touch);

      // Lower the hips until this leg can reach.
      _hip.copy(model.pos[k === 0 ? b.thigh_l : b.thigh_r]).applyQuaternion(rotation).add(position);
      _hip.sub(foot.goal);
      const above = _hip.dot(up);
      const reach = this.legLength * 0.992;
      const height = Math.sqrt(Math.max(0.01, reach * reach - (_hip.lengthSq() - above * above)));
      const need = above - height;
      // At the end of a stride the foot comes up on its toes. It doesn't pull her down with it.
      const behind = (_hip.x * input.velocity.x + _hip.z * input.velocity.z) / Math.max(1, input.velocity.length());
      drop = Math.max(drop, need * foot.weight * (1 - input.stride * smoothstep(0.08, 0.3, behind)));
      room = Math.min(room, above);
    }
    // With her feet on different steps never so low that a leg folds up to her chest. The lower foot leaves its step then.
    const steps = smoothstep(0.03, 0.15, Math.abs(this.feet[0].rise - this.feet[1].rise));
    drop = Math.min(drop, Math.max(0, room - FOLD - 0.1) + 1 - steps);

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
  private under(world: CollisionWorld, p: Vector3, { position, above }: FeetInput, hit: RayHit): boolean {
    _from.copy(p).addScaledVector(up, 0.75 - above - _down.subVectors(p, position).dot(up));
    return world.raycast(_from, _down.copy(up).negate(), 1.3, hit) && hit.normal.dot(up) > 0.6;
  }
}
