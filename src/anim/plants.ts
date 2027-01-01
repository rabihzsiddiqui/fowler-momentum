import { Matrix4, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { clamp, damp, smoothstep } from '../core/math';
import type { Plant, Trick } from '../sim/trick';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import { type LimbTarget, setModelRotation, solveLimb } from './ik';
import { BALL } from './feet';
import { ANKLE } from './locomotion';
import { type Palm, readPalm } from './poser';
import { type ModelSpace, type Pose, type Skeleton, nlerp } from './skeleton';

const _hit = new RayHit();
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _v = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();
const _r = new Quaternion();
const _inv = new Quaternion();
const ELBOW = new Vector3(-1, 0, 0);
const KNEE = new Vector3(1, 0, 0);
const KNEE_UP = new Vector3(0, 0.6, 0.8);
/** Lifting a foot starts this far before it is needed, so it does not snap (m). */
const SOFT = 0.12;
/** Middle of a fist over the ground it rests on (m). */
const FIST = 0.045;
/** Ball of a foot over the ground, soles included (m), and how far the heel comes up over it. */
export const BALL_UP = 0.02;
const HEEL = 1.25;

/** Rotation that takes the axes (up, forward) of a limb onto a surface. */
export function basis(up: Vector3, forward: Vector3, out: Quaternion): Quaternion {
  _y.copy(up).normalize();
  _z.copy(forward).addScaledVector(_y, -forward.dot(_y));
  if (_z.lengthSq() < 1e-6) _z.set(0, 1, 0).addScaledVector(_y, -_y.y);
  _z.normalize();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

export class Contact {
  weight = 0;
  readonly point = new Vector3();
  readonly normal = new Vector3(0, 1, 0);
  readonly along = new Vector3(0, 0, 1);
  /** Direction for the knee or elbow in model space. */
  readonly pole = new Vector3();
  hasPole = false;
  /** She is flying past: the hand holds on as long as the arm reaches, and her body keeps its way. */
  passing = false;
  /** A hand that holds a weapon rests on its fist and keeps the turn it has. */
  fist = false;
  /** A foot that rolls over its ball: `point` is under the ball, and the heel comes up as she moves on. */
  rolls = false;
  private used = false;

  /** Asks for a contact this frame. The first request takes the place at once, later ones may glide. */
  set(p: { point: Vector3; normal: Vector3; along: Vector3; fist?: boolean; rolls?: boolean }, weight: number, glide = 1): void {
    this.fist = p.fist ?? false;
    this.rolls = p.rolls ?? false;
    const k = this.weight > 0.02 ? glide : 1;
    this.point.lerp(p.point, k);
    this.normal.lerp(p.normal, k).normalize();
    this.along.lerp(p.along, k).normalize();
    this.weight = weight;
    this.used = true;
  }

  /** Contacts nobody asked for let go smoothly. */
  release(dt: number): void {
    if (!this.used) this.weight *= 1 - damp(0.035, dt);
    if (this.weight < 0.003) this.weight = 0;
    this.used = false;
  }

  clear(): void {
    this.weight = 0;
    this.used = false;
  }
}

/** Weight of a planned contact: reaches 1 exactly when the contact begins, and leaves after it ends. */
export const plantWeight = (p: Plant, t: number, ease = C.hands.ease) =>
  smoothstep(p.from - ease, p.from, t) * (1 - smoothstep(p.to, p.to + ease * 0.75, t));

/**
 * Hands and feet on real surfaces. Palms and soles meet the exact point and face the
 * surface. If an arm is too short, her whole body is moved closer first.
 */
export class Plants {
  readonly hands: [Contact, Contact] = [new Contact(), new Contact()];
  readonly feet: [Contact, Contact] = [new Contact(), new Contact()];
  private readonly sk: Skeleton;
  readonly palms: [Palm, Palm];
  private readonly palmBasis: [Quaternion, Quaternion];
  private readonly armLength: number;
  private readonly legLength: number;
  private readonly pull = new Vector3();
  private readonly target: LimbTarget = { position: new Vector3(), pole: null, hinge: ELBOW };
  /** Distance between each palm and its point, for the debug view and tests. */
  readonly error: [number, number] = [0, 0];

  constructor(sk: Skeleton) {
    this.sk = sk;
    this.palms = [readPalm(sk, 'l'), readPalm(sk, 'r')];
    // Up is the back of the hand, forward the fingers.
    this.palmBasis = this.palms.map((p) => basis(_v.copy(p.face).negate(), p.fingers, new Quaternion()).invert()) as [Quaternion, Quaternion];
    this.armLength = sk.restPos[sk.b.lowerarm_l].length() + sk.restPos[sk.b.hand_l].length();
    this.legLength = sk.restPos[sk.b.calf_l].length() + sk.restPos[sk.b.foot_l].length();
  }

  clear(): void {
    for (const c of [...this.hands, ...this.feet]) c.clear();
    this.pull.set(0, 0, 0);
  }

  /** World place of the wrist for a hand contact. */
  private wrist(k: 0 | 1, c: Contact, pos: Vector3, rot: Quaternion): void {
    rot.copy(basis(c.normal, c.along, _r)).multiply(this.palmBasis[k]);
    pos.copy(this.palms[k].center).applyQuaternion(rot).negate().add(c.point).addScaledVector(c.normal, C.hands.palm);
  }

  /**
   * A foot that stands on its ball while she passes over it. The heel comes up as far as the pose has it, or further
   * if the leg could not reach otherwise. Returns how much of the contact is left when even that is not enough.
   */
  private roll(c: Contact, hip: Vector3, pose: Quaternion, ankle: Vector3, sole: Quaternion): number {
    const toes = _x.set(0, 0, 1).applyQuaternion(pose);
    const down = -toes.dot(c.normal);
    toes.addScaledVector(c.normal, down);
    const flat = basis(c.normal, toes.length() > 0.5 && toes.dot(c.along) > 0.3 ? toes : c.along, new Quaternion());
    const put = (heel: number) => {
      sole.copy(flat).multiply(_r.setFromAxisAngle(KNEE, heel));
      ankle.copy(BALL).applyQuaternion(sole).negate().add(c.point).addScaledVector(c.normal, BALL_UP);
      return ankle.distanceTo(hip) - this.legLength * 0.995;
    };
    let low = Math.asin(clamp(down, 0, Math.sin(HEEL)));
    if (put(low) <= 0) return 1;
    let high = HEEL;
    const far = put(high);
    if (far > 0) return 1 - smoothstep(0, 0.3, far);
    for (let i = 0; i < 7; i++) {
      const mid = (low + high) / 2;
      if (put(mid) > 0) low = mid;
      else high = mid;
    }
    put(high);
    return 1;
  }

  /** Moves the body so that planted hands can be reached. Call before the legs are solved. */
  reach(model: ModelSpace, position: Vector3, rotation: Quaternion, dt: number): void {
    const { b } = this.sk;
    const active = this.hands.some((c) => c.weight >= 0.01 && !c.passing) && C.hands.ik > 0;
    const before = this.pull.clone();
    if (active) this.pull.set(0, 0, 0);
    else this.pull.multiplyScalar(1 - damp(0.05, dt));
    for (let pass = 0; active && pass < 3; pass++) {
      for (const k of [0, 1] as const) {
        const c = this.hands[k];
        if (c.weight < 0.01 || c.passing) continue;
        this.wrist(k, c, _v, _q);
        // The hand travels first. The body only gives way as it settles.
        const hand = _z.copy(model.pos[k === 0 ? b.hand_l : b.hand_r]).applyQuaternion(rotation).add(position).add(this.pull);
        _v.lerp(hand, 1 - c.weight);
        const shoulder = _x.copy(model.pos[k === 0 ? b.upperarm_l : b.upperarm_r]).applyQuaternion(rotation).add(position).add(this.pull);
        const d = _y.subVectors(_v, shoulder).length();
        const over = d - this.armLength * 0.985;
        if (over > 0) this.pull.addScaledVector(_y, (over / d) * c.weight ** 3 * C.hands.pull);
      }
    }
    this.pull.clampLength(0, 0.6);
    // Her body gives way, it is never yanked.
    if (active) this.pull.sub(before).clampLength(0, C.hands.pullSpeed * dt).add(before);
    position.add(this.pull);
  }

  /** Lifts free legs over the obstacle she is crossing, or keeps them in front of the wall she climbs. */
  clearLegs(pose: Pose, model: ModelSpace, position: Vector3, rotation: Quaternion, over: Trick['over']): void {
    const { b } = this.sk;
    const gap = C.hands.legGap;
    if (gap <= 0) return;
    _inv.copy(rotation).invert();
    for (const k of [0, 1] as const) {
      const foot = k === 0 ? b.foot_l : b.foot_r;
      _v.copy(model.pos[foot]).applyQuaternion(rotation).add(position);
      const inside = _x.subVectors(over.edge, _v).setY(0).dot(over.out);
      const top = over.edge.y + gap;
      let lift = 0;
      if (over.depth < Infinity) {
        // The height she needs falls away in front of the obstacle and behind it.
        const away = Math.max(0, -inside, inside - over.depth);
        const need = top - away * away * 1.5 - away * 0.9 - _v.y;
        if (need <= -SOFT) continue;
        lift = need >= SOFT ? need : (need + SOFT) ** 2 / (4 * SOFT);
        _v.y += lift;
      } else {
        const up = top - _v.y;
        const back = inside + gap;
        if (up <= 0 || back <= 0) continue;
        lift = Math.min(up, back);
        if (up < back) _v.y += up;
        else _v.addScaledVector(over.out, back);
      }
      this.target.position.copy(_v.sub(position).applyQuaternion(_inv));
      this.target.hinge = KNEE;
      const [thigh, calf] = k === 0 ? [b.thigh_l, b.calf_l] : [b.thigh_r, b.calf_r];
      // The knee comes up and forward as the foot is lifted.
      _x.subVectors(model.pos[calf], model.pos[thigh]).multiplyScalar(2).add(_z.subVectors(model.pos[calf], model.pos[foot])).normalize();
      this.target.pole = _x.lerp(KNEE_UP, smoothstep(0, 0.35, lift));
      solveLimb(this.sk, pose, model, thigh, calf, foot, this.target);
    }
  }

  solve(pose: Pose, model: ModelSpace, position: Vector3, rotation: Quaternion, dt: number, world: CollisionWorld): void {
    const { b } = this.sk;
    _inv.copy(rotation).invert();
    const toModel = (p: Vector3) => p.sub(position).applyQuaternion(_inv);

    for (const k of [0, 1] as const) {
      const c = this.feet[k];
      if (c.weight > 0) {
        const [thigh, calf, foot] = k === 0 ? [b.thigh_l, b.calf_l, b.foot_l] : [b.thigh_r, b.calf_r, b.foot_r];
        const sole = new Quaternion();
        let w = c.weight;
        if (c.rolls) {
          const hip = new Vector3().copy(model.pos[thigh]).applyQuaternion(rotation).add(position);
          w *= this.roll(c, hip, _q.copy(rotation).multiply(model.rot[foot]), _v, sole);
        } else {
          basis(c.normal, c.along, sole);
          _v.copy(c.point).addScaledVector(c.normal, ANKLE);
        }
        const goal = toModel(_v).lerp(model.pos[foot], 1 - w);
        this.target.position.copy(goal);
        this.target.pole = c.hasPole ? c.pole : null;
        this.target.hinge = KNEE;
        sole.premultiply(_inv);
        const was = _q.copy(model.rot[foot]);
        solveLimb(this.sk, pose, model, thigh, calf, foot, this.target);
        setModelRotation(this.sk, pose, model, foot, was.slerp(sole, w));
      }
      c.release(dt);
    }

    for (const k of [0, 1] as const) {
      const c = this.hands[k];
      this.error[k] = 0;
      if (c.weight > 0 && C.hands.ik > 0) {
        const side = k === 0 ? 'l' : 'r';
        const [upper, fore, hand] = [b[`upperarm_${side}`], b[`lowerarm_${side}`], b[`hand_${side}`]];
        const rot = new Quaternion();
        if (c.fist) {
          rot.copy(rotation).multiply(model.rot[hand]);
          _v.copy(this.palms[k].center).applyQuaternion(rot).negate().add(c.point).addScaledVector(c.normal, FIST);
        } else this.wrist(k, c, _v, rot);
        rot.premultiply(_inv);
        toModel(_v);
        const far = c.passing ? _v.distanceTo(model.pos[upper]) - this.armLength : 0;
        const w = c.weight * C.hands.ik * (1 - smoothstep(0, 0.35, far));
        this.target.position.copy(_v).lerp(model.pos[hand], 1 - w);
        if (w < 0.99) {
          // On its way in and out the hand stays in front of the stone.
          const at = _v.copy(this.target.position).applyQuaternion(rotation).add(position);
          const free = 0.4 * w * (1 - w) + 0.02;
          const d = world.distance(at, 0.5, _hit);
          if (d < free) this.target.position.copy(toModel(at.addScaledVector(_hit.normal, (free - d) * smoothstep(0, 0.25, w))));
        }
        this.target.pole = c.hasPole ? c.pole : null;
        this.target.hinge = ELBOW;
        const was = _q.copy(model.rot[hand]);
        const short = solveLimb(this.sk, pose, model, upper, fore, hand, this.target);
        setModelRotation(this.sk, pose, model, hand, was.slerp(rot, w));
        // Fingers open flat against the surface.
        if (!c.fist) for (let i = hand + 1; i < this.sk.bodyCount && isBelow(this.sk, i, hand); i++) nlerp(pose.rot[i], this.sk.restRot[i], w);
        this.error[k] = c.weight > 0.99 ? short : 0;
      }
      c.release(dt);
    }
  }
}

/** Whether a bone is this other one or hangs from it. */
export function isBelow(sk: Skeleton, i: number, ancestor: number): boolean {
  while (i > ancestor) i = sk.parents[i];
  return i === ancestor;
}
