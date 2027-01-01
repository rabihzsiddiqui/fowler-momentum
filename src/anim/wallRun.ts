import { Matrix4, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, Spring, TAU, UP, clamp, damp, lerp, saturate, smooth, smoothstep } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { Wall } from '../sim/states/wall';
import type { View } from '../sim/view';
import { add } from './body';
import { type LimbTarget, setModelRotation, solveLimb } from './ik';
import { basis } from './plants';
import { type Poser, newChannels } from './poser';
import { ModelSpace, type Pose, type Skeleton, nlerp } from './skeleton';

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const _v = new Vector3();
const _w = new Vector3();
const _p = new Vector3();
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();
const _r = new Quaternion();
const _s = new Quaternion();
const _hit = new RayHit();

/** Front end of the sole, seen from the ankle. The foot rolls over this line, so nothing else touches the wall. */
const TOE = new Vector3(0, -0.127, 0.134);
/** Seconds until the first foot takes the wall. */
const FIRST = 0.07;
/** Lands this far ahead of her hips (share of the way it stays). */
const AHEAD = 0.48;
/** Angle of the line from her feet to her hips, off the wall. */
const LINE = 40 * DEG;
/** The hip next to the wall is higher and closer to it. Its foot steps lower, so both legs open equally far (m). */
const INNER = -0.04;

/**
 * The way of the ankle while a leg is free, seen from her hips: s, along the run, down her body line, out to
 * the side of the leg. It trails after the push, folds up under her, drives the knee high and reaches for
 * the next step. Both ends come from the step itself.
 */
const SWING = [
  { s: 0.1, x: -0.54, r: 0.54, q: 0.03 },
  { s: 0.3, x: -0.39, r: 0.41, q: 0.07 },
  { s: 0.52, x: 0.04, r: 0.42, q: 0.08 },
  { s: 0.72, x: 0.4, r: 0.46, q: 0.06 },
  { s: 0.9, x: 0.51, r: 0.58, q: 0.02 },
] as const;
/** Toes down while the leg is free, in degrees from a straight ankle. */
const POINT = [[0, 34], [0.25, 42], [0.55, 18], [0.8, -4], [1, 2]] as const;

/** One leg on the wall. */
class Step {
  planted = false;
  /** In the swing, where `t` counts the share of it that is over. Else `t` counts the contact. */
  free = true;
  t = 0;
  /** Where the toes hold, and how the sole lies there with the heel down. Fixed in the world. */
  readonly toe = new Vector3();
  readonly flat = new Quaternion();
  /** Where the foot goes in this picture, in the world. */
  readonly ankle = new Vector3();
  readonly sole = new Quaternion();
  /** How far off the usual way it left the wall. Fades during the swing. */
  readonly off = new Vector3();
  /** How much of the leg belongs to the wall while she comes on to it. */
  hold = 0;
}

/**
 * Her run along a wall. Steps have their own clock, run by the way she covers: a foot lands flat, stays
 * where it is while she passes over it and leaves with the toes. The hips hang on that line, out from the
 * wall, sink into every step and rise in between. The baked run in the same rhythm stays underneath.
 *
 *   advance: clock, feet, hips -> write: the whole pose, before blending -> pin: exact feet, after it
 *
 * Works in three directions: along the run, up the wall, out of the wall.
 */
export class WallRun {
  readonly steps: [Step, Step] = [new Step(), new Step()];
  /** 0 to 1 through two steps. The left foot is halfway through its contact at 0. */
  phase = 0;
  /** The foot she pushes off with. */
  kick: 0 | 1 | null = null;
  private readonly sk: Skeleton;
  private readonly model: ModelSpace;
  private readonly rest: [Quaternion, Quaternion, Quaternion, Quaternion];
  private readonly length: readonly [number, number];
  private readonly target: LimbTarget = { position: new Vector3(), pole: null, hinge: X };
  private readonly keys = newChannels();
  /** Arms of the baked run, and how much of them stays. */
  private readonly baked: { bone: number; rot: Quaternion; share: number }[];
  side: 1 | -1 = 1;
  private time = 0;
  private first: 0 | 1 = 0;
  private landed = false;
  /** Directions: out of the wall, level along it, the way she really goes, and up the wall across that. */
  private readonly n = new Vector3(1, 0, 0);
  private readonly level = new Vector3(0, 0, 1);
  private readonly a = new Vector3(0, 0, 1);
  private readonly u = new Vector3(0, 1, 0);
  /** Her place on the wall, and her hips without the bounce. */
  private readonly origin = new Vector3();
  private readonly hips = new Vector3();
  private slope = 0;
  private speed = 0;
  /** Share of the cycle that one foot is on the wall. */
  private duty = 0.2;
  private readonly load = new Spring();
  private readonly coil = new Spring();
  /** Seconds since she pressed jump, and what the foot does until it takes the wall. */
  private pushed = 0;
  private wait = 0;
  private span = 0;
  /** Heel of the pushing foot off the wall, in degrees. */
  private raised = 12;
  private rate = 0;
  private readonly from = new Vector3();
  private readonly fromSole = new Quaternion();

  constructor(sk: Skeleton) {
    this.sk = sk;
    this.model = new ModelSpace(sk);
    const { b, restPos } = sk;
    this.length = [restPos[b.calf_l].length(), restPos[b.foot_l].length()];
    this.baked = [b.clavicle_l, b.upperarm_l, b.lowerarm_l, b.hand_l, b.clavicle_r, b.upperarm_r, b.lowerarm_r, b.hand_r].map((bone) => ({
      bone,
      rot: new Quaternion(),
      share: bone === b.hand_l || bone === b.hand_r ? 0.4 : 0.25,
    }));
    this.rest = [b.calf_l, b.calf_r, b.foot_l, b.foot_r].map((bone) => boneFrame(_v.copy(restPos[bone]).negate(), X, new Quaternion()).invert()) as typeof this.rest;
  }

  /** She takes the wall. The leg next to it goes first, or the other one when that is far in front already. */
  begin(w: Wall, view: View, ankles: readonly [Vector3, Vector3], dt: number): void {
    this.side = w.side;
    // Some of this picture was still in the air. `advance` adds the whole of it.
    this.time = view.time - dt;
    this.pushed = this.slope = 0;
    this.kick = null;
    this.landed = false;
    this.load.set(0);
    this.coil.set(0);
    this.read(w, view, 1);
    const inner = w.side === 1 ? 0 : 1;
    const outer = w.side === 1 ? 1 : 0;
    this.first = ankles[outer].z - ankles[inner].z > 0.25 ? outer : inner;
    this.phase = (this.first * 0.5 - this.duty / 2 - (this.speed * (FIRST - this.time)) / this.cycle + 2) % 1;
    for (const s of this.steps) {
      s.planted = false;
      s.hold = 0;
      s.off.set(0, 0, 0);
    }
  }

  /** Lets go of the wall. A foot she pushes off with stays until the leg is stretched. */
  leave(): void {
    this.steps.forEach((s, k) => (s.planted = k === this.kick));
  }

  /** Straight out of a step into an attack: the foot on the wall pushes her off, or the one that was about to land there. */
  spring(world: CollisionWorld): void {
    const { steps } = this;
    if (!this.pushing) {
      const k = steps[0].t > steps[1].t ? 0 : 1;
      if (steps[k].t > 0.55) this.land(steps[k], k, world);
    }
    this.pushed = C.wallJump.compress;
    this.raised = heel(0.4);
  }

  /** Off a wall she clung to: every foot with an ankle on the wall pushes. `heels` is how far they are off it, in degrees. */
  shove(normal: Vector3, ankles: readonly (Vector3 | null)[], heels: number): void {
    this.pushed = C.wallJump.compress;
    this.raised = heels;
    this.steps.forEach((s, k) => {
      const ankle = ankles[k];
      s.planted = ankle !== null;
      if (!ankle) return;
      basis(normal, UP, s.flat);
      this.roll(s, heels);
      s.toe.copy(TOE).applyQuaternion(s.sole).add(ankle);
    });
  }

  /** How many feet still hold the wall she has left. */
  get pushing(): number {
    return +this.steps[0].planted + +this.steps[1].planted;
  }

  stop(): void {
    this.kick = null;
    for (const s of this.steps) s.planted = false;
  }

  /** Metres of two steps at the speed she has. */
  private get cycle(): number {
    return 2 * C.wall.stride * (Math.max(3, this.speed) / C.wallRun.speed) ** 0.55;
  }

  /** Where she is on the wall and which way she goes. */
  private read(w: Wall, view: View, follow: number): void {
    const { n, level, a, u } = this;
    n.copy(w.normal);
    level.copy(w.along);
    const ahead = Math.max(1, view.vel.dot(level));
    this.slope = lerp(this.slope, clamp(Math.atan2(view.vel.y, ahead), -0.7, 0.7), follow);
    this.speed = Math.hypot(ahead, view.vel.y);
    a.copy(level).multiplyScalar(Math.cos(this.slope)).addScaledVector(UP, Math.sin(this.slope));
    u.copy(UP).multiplyScalar(Math.cos(this.slope)).addScaledVector(level, -Math.sin(this.slope));
    this.origin.copy(view.pos).addScaledVector(n, -_v.subVectors(view.pos, w.point).dot(n));
    this.hips.copy(this.origin).addScaledVector(n, C.wall.hips).addScaledVector(UP, C.wall.height);
    this.duty = clamp(C.wall.contact / this.cycle, 0.08, 0.45);
  }

  /** One picture on the wall. `late` is how far it is behind the simulation, in seconds. */
  advance(w: Wall, view: View, world: CollisionWorld, late: number, dt: number): void {
    this.time += dt;
    this.pushed += dt;
    this.read(w, view, damp(0.04, dt));
    this.phase = (this.phase + (this.kick === null ? this.speed / this.cycle : this.rate) * dt) % 1;
    if (w.push >= 0 && this.kick === null) this.push(Math.max(0, w.push - late), world);

    const loaded = this.landed ? dt : Math.max(0, this.time - FIRST);
    for (const k of [0, 1] as const) {
      const step = this.steps[k];
      const now = (this.phase - k * 0.5 + this.duty / 2 + 1) % 1;
      const down = now < this.duty;
      step.free = !down;
      step.t = down ? now / this.duty : (now - this.duty) / (1 - this.duty);
      step.hold = k === this.first ? smooth(saturate(this.time / FIRST)) : Math.max(step.hold, smoothstep(0, 0.14, this.time));
      if (k === this.kick) {
        this.brace(step, down);
        continue;
      }
      if (down && !step.planted && this.kick === null) this.land(step, k, world);
      else if (!down && step.planted) this.lift(step, k);
      if (step.planted) this.roll(step, heel(step.t));
      else if (down) this.miss(step, k);
      else this.swing(step, k, step.t, world);
    }
    this.load.update(0, 0.045, loaded);
    this.coil.update(this.kick === null ? 0 : 1, 0.03, dt);
  }

  /** In the air after a wall jump: a foot that pushes stays where it is and rolls over the toes. */
  extend(dt: number): void {
    this.pushed += dt;
    const heels = lerp(this.raised, 58, smoothstep(C.wallJump.compress - 0.02, C.wallJump.compress + 0.06, this.pushed));
    for (const step of this.steps) {
      if (!step.planted) continue;
      this.roll(step, heels);
      if (this.pushed > C.wallJump.compress + 0.12) step.planted = false;
    }
  }

  /** Toes of a foot at `t` of its contact, from her hips. */
  private spot(k: 0 | 1, t: number, out: Vector3): Vector3 {
    const inner = (k === 0) === (this.side === 1);
    return out.set(C.wall.contact * (AHEAD - t), (inner ? INNER : 0) - C.wall.foot, -C.wall.hips);
  }

  /** From along, up and out to the world. */
  private toWorld(p: Vector3): Vector3 {
    const { x, y, z } = p;
    return p.copy(this.hips).addScaledVector(this.a, x).addScaledVector(this.u, y).addScaledVector(this.n, z);
  }

  private toWall(p: Vector3): Vector3 {
    p.sub(this.hips);
    return p.set(p.dot(this.a), p.dot(this.u), p.dot(this.n));
  }

  /** Looks for the stone under the toes. Fills `_hit`. */
  private stone(world: CollisionWorld, toe: Vector3): boolean {
    return world.raycast(_p.copy(toe).addScaledVector(this.n, 0.4), _w.copy(this.n).negate(), 0.7, _hit) && _hit.normal.dot(this.n) > 0.8;
  }

  /** Sole on the wall, toes along the run and a little up. */
  private lay(normal: Vector3, out: Quaternion): Quaternion {
    const up = C.wall.toes * DEG;
    const open = (1 - C.wall.soles) * 48 * DEG;
    _p.copy(this.a).multiplyScalar(Math.cos(up)).addScaledVector(this.u, Math.sin(up));
    return basis(_v.copy(normal).multiplyScalar(Math.cos(open)).addScaledVector(this.u, Math.sin(open)), _p, out);
  }

  private land(step: Step, k: 0 | 1, world: CollisionWorld): void {
    this.toWorld(this.spot(k, step.t, step.toe));
    // Past the end of the wall there is nothing to step on.
    if (!this.stone(world, step.toe)) return;
    step.toe.copy(_hit.point).addScaledVector(_hit.normal, 0.001);
    this.lay(_hit.normal, step.flat);
    step.planted = true;
    if (this.landed) return;
    this.landed = true;
    this.load.v = C.wall.load * ((2 * Math.LN2) / 0.045) * Math.E;
  }

  /** Ankle and sole of a planted foot with the heel this far off the wall. */
  private roll(step: Step, degrees: number): void {
    step.sole.copy(step.flat).multiply(_q.setFromAxisAngle(X, degrees * DEG));
    step.ankle.copy(TOE).negate().applyQuaternion(step.sole).add(step.toe);
  }

  /** Nothing to step on: the leg goes through the motion in the air. */
  private miss(step: Step, k: 0 | 1): void {
    this.toWorld(this.onWall(k, step.t, step.ankle));
    this.lay(this.n, step.flat);
    step.sole.copy(step.flat).multiply(_q.setFromAxisAngle(X, heel(step.t) * DEG));
    step.off.set(0, 0, 0);
  }

  private lift(step: Step, k: 0 | 1): void {
    step.planted = false;
    this.roll(step, heel(1));
    step.off.copy(this.toWall(_y.copy(step.ankle))).sub(this.way(k, step.t, _z));
  }

  /** Ankle of the usual step at `t` of the contact, from her hips. */
  private onWall(k: 0 | 1, t: number, out: Vector3): Vector3 {
    this.lay(this.n, _s).multiply(_q.setFromAxisAngle(X, heel(t) * DEG));
    _p.copy(TOE).negate().applyQuaternion(_s);
    this.spot(k, t, out);
    return out.set(out.x + _p.dot(this.a), out.y + _p.dot(this.u), out.z + _p.dot(this.n));
  }

  /** One key of the swing. Before the first and after the last there is the step on the wall. */
  private key(k: 0 | 1, i: number, out: Vector3): Vector3 {
    if (i < 0) return this.onWall(k, 1, out);
    if (i >= SWING.length) return this.onWall(k, 0, out);
    const { x, r, q } = SWING[i];
    const w = (k === 0) === (this.side === 1) ? -q : q;
    return out.set(x, -r * Math.cos(LINE) - w * Math.sin(LINE), -r * Math.sin(LINE) + w * Math.cos(LINE));
  }

  /** Smooth way of a free ankle, from her hips. It leaves and meets the wall with the speed of the wall. */
  private way(k: 0 | 1, s: number, out: Vector3): Vector3 {
    const last = SWING.length - 1;
    let i = -1;
    while (i < last && s > SWING[i + 1].s) i++;
    const s0 = i < 0 ? 0 : SWING[i].s;
    const s1 = i === last ? 1 : SWING[i + 1].s;
    const p0 = this.key(k, i, _a);
    const p1 = this.key(k, i + 1, _b);
    const h = s1 - s0;
    // Speed of the wall under her, in ways per swing
    const pace = (-C.wall.contact * (1 - this.duty)) / this.duty;
    if (i < 0) _c.set(pace, 0.1, 0.5);
    else slopeAt(this.key(k, i - 1, _x), p0, p1, i === 0 ? s0 : s0 - SWING[i - 1].s, h, _c);
    if (i === last) _d.set(pace, 0, -0.35);
    else slopeAt(p0, p1, this.key(k, i + 2, _x), h, (i + 1 === last ? 1 : SWING[i + 2].s) - s1, _d);
    const u = (s - s0) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    return out
      .set(0, 0, 0)
      .addScaledVector(p0, 2 * u3 - 3 * u2 + 1)
      .addScaledVector(_c, (u3 - 2 * u2 + u) * h)
      .addScaledVector(p1, 3 * u2 - 2 * u3)
      .addScaledVector(_d, (u3 - u2) * h);
  }

  private swing(step: Step, k: 0 | 1, s: number, world: CollisionWorld): void {
    this.way(k, s, step.ankle).addScaledVector(step.off, 1 - smoothstep(0, 0.55, s));
    this.toWorld(step.ankle);
    this.lay(this.n, step.flat);
    if (s < 0.6) return;
    // On a bent wall the next step is not where a flat one would be.
    this.toWorld(this.spot(k, 0, _y));
    if (!this.stone(world, _y)) return;
    const near = smoothstep(0.6, 1, s);
    step.ankle.addScaledVector(this.n, _v.subVectors(_hit.point, _y).dot(this.n) * near);
    step.flat.slerp(this.lay(_hit.normal, _s), near);
  }

  /** Jump is pressed: one foot takes the wall right under her hips, so that she can push off with it in time. */
  private push(since: number, world: CollisionWorld): void {
    const left = Math.max(0.02, C.wallJump.compress - since);
    const until = (k: 0 | 1) => (k * 0.5 - this.duty / 2 - this.phase + 2) % 1;
    const [l, r] = this.steps;
    const fresh = (k: 0 | 1) => this.steps[k].planted && this.steps[k].t < 0.35;
    this.kick = fresh(0) ? 0 : fresh(1) ? 1 : until(0) < until(1) ? 0 : 1;
    const step = this.kick === 0 ? l : r;
    this.pushed = since;
    // The other leg hurries to its knee drive, but only as fast as a leg can
    const usual = this.speed / this.cycle;
    this.rate = step.planted ? usual : Math.min(((this.kick * 0.5 - this.phase + 2) % 1) / left, usual * 2);
    this.phase = (this.phase + (this.rate - usual) * since) % 1;
    this.wait = 0;
    if (step.planted) return;
    this.span = left * 0.62;
    this.wait = since + this.span;
    this.from.copy(this.toWall(_y.copy(step.ankle)));
    this.fromSole.copy(step.sole);
    // Where her hips are going to be when she takes off
    this.spot(this.kick, AHEAD, step.toe).x += this.speed * left - 0.03;
    this.toWorld(step.toe);
    if (this.stone(world, step.toe)) step.toe.copy(_hit.point).addScaledVector(_hit.normal, 0.001);
    this.lay(this.n, step.flat);
  }

  /** The foot she is going to push off with, on its way to the wall and then on it. */
  private brace(step: Step, down: boolean): void {
    this.raised = this.wait > 0 ? 12 : heel(down ? step.t : 1);
    this.roll(step, this.raised);
    if (this.pushed >= this.wait) {
      step.planted = true;
      return;
    }
    const go = smooth(saturate(1 - (this.wait - this.pushed) / this.span));
    _y.copy(this.from);
    step.ankle.lerp(this.toWorld(_y), 1 - go).addScaledVector(this.n, 0.05 * Math.sin(Math.PI * go));
    step.sole.slerp(this.fromSole, 1 - go);
    step.hold = Math.max(step.hold, go);
  }

  /** The whole pose on the wall, on top of the baked run in `pose`. */
  write(pose: Pose, poser: Poser, view: View): void {
    const { b, restPos } = this.sk;
    const { side, n, model } = this;
    const cfg = C.wall;
    const beat = this.phase * TAU;
    // 1 when the left foot reaches furthest ahead, just before it lands
    const stride = Math.cos(beat + this.duty * Math.PI);
    const coil = this.coil.x;

    // Hips: out from the wall on the line over the foot, down into the step and up in between
    const give = this.bounce() * cfg.bounce - this.load.x - coil * cfg.crouch;
    _q.setFromAxisAngle(UP, -view.yaw);
    _p.copy(this.hips).addScaledVector(n, give * Math.sin(LINE)).addScaledVector(this.u, give * Math.cos(LINE)).sub(view.pos).applyQuaternion(_q);
    pose.rot[b.root].identity();
    pose.pos[b.root].copy(restPos[b.root]);
    pose.pos[b.pelvis].copy(_p);
    // Level frame of the run, tilted out of the wall
    _r.setFromAxisAngle(UP, Math.atan2(this.level.x, this.level.z)).premultiply(_q);
    const head = _s.copy(_r);
    _r.multiply(_q.setFromAxisAngle(X, -this.slope * 0.45)).multiply(_q.setFromAxisAngle(Z, side * cfg.tilt * DEG));
    _r.multiply(_q.setFromAxisAngle(UP, -cfg.twistHips * DEG * stride)).multiply(_q.setFromAxisAngle(Z, cfg.hipDrop * DEG * Math.cos(beat)));
    _r.multiply(_q.setFromAxisAngle(X, (coil * 10 + this.load.x * 90) * DEG));
    pose.rot[b.pelvis].premultiply(_r);

    // Chest turns against the hips and comes back towards upright, the eyes stay level
    const twist = (cfg.twistHips + cfg.twistChest) * DEG * stride;
    const roll = -side * cfg.tilt * cfg.chest * DEG;
    const fold = (cfg.pitch + coil * 14 + this.load.x * 60 - this.bounce() * 3) * DEG;
    for (const bone of [b.spine_01, b.spine_02, b.spine_03]) {
      add(pose, bone, UP, twist / 3);
      add(pose, bone, Z, roll / 3);
      add(pose, bone, X, fold / 3);
    }
    this.arms(pose, poser, stride, coil);
    model.solve(pose);
    head.multiply(_q.setFromAxisAngle(Z, side * cfg.tilt * 0.2 * DEG)).multiply(_q.setFromAxisAngle(X, 5 * DEG));
    setModelRotation(this.sk, pose, model, b.neck_01, _r.copy(model.rot[b.neck_01]).slerp(head, 0.45 * cfg.head));
    model.solveOne(pose, b.head);
    setModelRotation(this.sk, pose, model, b.head, _r.copy(model.rot[b.head]).slerp(head, cfg.head));

    for (const k of [0, 1] as const) this.leg(pose, view, k);
  }

  /** -1 deep in a step, 1 at the top between two. A fall between two pushes. */
  private bounce(): number {
    const on = this.duty * 2;
    const t = ((this.phase + this.duty / 2) * 2) % 1;
    if (t >= on) {
      const s = (t - on) / (1 - on);
      return 4 * s * (1 - s);
    }
    // Same speed at both ends
    return ((-4 * on) / ((1 - on) * Math.PI)) * Math.sin((Math.PI * t) / on);
  }

  /** The arm next to the wall swings bent and close to her, the other one wide. */
  private arms(pose: Pose, poser: Poser, stride: number, coil: number): void {
    const { keys, side } = this;
    for (const k of [0, 1] as const) {
      const inner = (k === 0) === (side === 1);
      const swing = k === 0 ? -stride : stride;
      const o = 12 + k * 5;
      const wide = C.wall.arms;
      keys[o] = lerp((inner ? -4 : 0) + (inner ? 34 : 16) * swing, inner ? 20 : -38, coil * 0.8);
      keys[o + 1] = lerp((inner ? 24 : 98) * wide - 8 * swing, 40, coil * 0.8);
      keys[o + 2] = 0;
      keys[o + 3] = lerp((inner ? 82 : 36) + (inner ? 4 : 16) * swing, 70, coil * 0.8);
      keys[o + 4] = 0;
    }
    for (const a of this.baked) a.rot.copy(pose.rot[a.bone]);
    poser.writeArms(keys, pose);
    // Some of the baked arm swing stays, it is hers
    for (const a of this.baked) nlerp(pose.rot[a.bone], a.rot, a.share);
    // Held out this wide, an arm swings around her instead of past her side, and more behind her than in front
    const outer = side === 1 ? this.sk.b.upperarm_r : this.sk.b.upperarm_l;
    add(pose, outer, UP, (26 * stride - 12 * side) * DEG * (1 - coil));
  }

  /** Bends a leg to its foot. The knee points along the run and a little out, so it can never flip. */
  private leg(pose: Pose, view: View, k: 0 | 1): void {
    const { model, sk } = this;
    const { b } = sk;
    const step = this.steps[k];
    const [thigh, calf, foot] = k === 0 ? [b.thigh_l, b.calf_l, b.foot_l] : [b.thigh_r, b.calf_r, b.foot_r];
    const inner = (k === 0) === (this.side === 1);
    const inv = _s.setFromAxisAngle(UP, -view.yaw);
    model.solveOne(pose, b.pelvis);
    model.solveOne(pose, thigh);
    const hip = model.pos[thigh];
    const to = _y.copy(step.ankle).sub(view.pos).applyQuaternion(inv).sub(hip);
    const [upper, lower] = this.length;
    const full = upper + lower;
    // A free leg never quite straightens
    const d = clamp(step.planted ? to.length() : soft(to.length(), full * 0.935, full * 0.972), 0.2, full * 0.998);
    const aim = to.normalize();
    const pole = _z.copy(this.a).addScaledVector(this.n, inner ? 0.12 : 0.2).applyQuaternion(inv);
    pole.addScaledVector(aim, -pole.dot(aim)).normalize();
    const c = (upper * upper + d * d - lower * lower) / (2 * upper * d);
    const knee = _a.copy(aim).multiplyScalar(upper * c).addScaledVector(pole, upper * Math.sqrt(Math.max(0, 1 - c * c)));
    const hinge = _b.crossVectors(pole, aim);
    const shin = _c.copy(aim).multiplyScalar(d).sub(knee);
    setModelRotation(sk, pose, model, thigh, boneFrame(knee.negate(), hinge, _q).multiply(this.rest[k]));
    model.solveOne(pose, calf);
    setModelRotation(sk, pose, model, calf, boneFrame(shin.negate(), hinge, _q).multiply(this.rest[2 + k]));
    model.solveOne(pose, foot);
    if (!step.planted) step.ankle.copy(model.pos[foot]).applyQuaternion(_q.copy(inv).invert()).add(view.pos);

    // A free foot hangs from the shin. It turns flat again on its way to the wall.
    if (step.free && k !== this.kick) {
      const s = step.t;
      const free = smoothstep(0, 0.3, s) * (1 - smoothstep(0.66, 0.98, s));
      this.leaning(step, s);
      _q.copy(inv).invert().multiply(model.rot[calf]).multiply(_r.setFromAxisAngle(X, curve(POINT, s) * DEG));
      step.sole.slerp(_q, free);
    }
    setModelRotation(sk, pose, model, foot, _q.copy(inv).multiply(step.sole));
  }

  /** The sole as it left the wall, or as it is going to land. */
  private leaning(step: Step, s: number): void {
    step.sole.copy(step.flat).multiply(_q.setFromAxisAngle(X, (s < 0.5 ? heel(1) : heel(0)) * DEG));
  }

  /** Feet exactly where they belong, whatever blending and body layers did. */
  pin(pose: Pose, model: ModelSpace, position: Vector3, rotation: Quaternion, air: boolean): void {
    const { sk } = this;
    const { b } = sk;
    const inv = _s.copy(rotation).invert();
    for (const k of [0, 1] as const) {
      const step = this.steps[k];
      if (air && !step.planted) continue;
      const w = air ? 1 : step.hold;
      const [thigh, calf, foot] = k === 0 ? [b.thigh_l, b.calf_l, b.foot_l] : [b.thigh_r, b.calf_r, b.foot_r];
      const goal = this.target.position.copy(step.ankle).sub(position).applyQuaternion(inv);
      if (air) {
        // The toes leave the wall just before the leg is straight, or the knee would snap.
        const full = this.length[0] + this.length[1];
        const hip = model.pos[thigh];
        const d = goal.distanceTo(hip);
        if (d > full * 0.955) step.planted = false;
        goal.sub(hip).multiplyScalar(soft(d, full * 0.95, full * 0.975) / d).add(hip);
      }
      goal.lerp(model.pos[foot], 1 - w);
      _r.copy(model.rot[foot]).slerp(_q.copy(inv).multiply(step.sole), w);
      solveLimb(sk, pose, model, thigh, calf, foot, this.target);
      setModelRotation(sk, pose, model, foot, _r);
    }
  }
}

const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _d = new Vector3();

/** Runs into `end` smoothly instead of passing it. */
const soft = (x: number, from: number, end: number) => (x < from ? x : end - (end - from) * Math.exp((from - x) / (end - from)));

/** Heel off the wall, in degrees: it lands on the ball, settles, and rolls over the toes at the end. */
const heel = (t: number) => (t < 0.4 ? lerp(16, 8, smooth(t / 0.4)) : lerp(8, 54, ((t - 0.4) / 0.6) ** 1.6));

/** Speed through a key: the mean of both sides, weighted towards the shorter one. */
function slopeAt(before: Vector3, at: Vector3, after: Vector3, h0: number, h1: number, out: Vector3): Vector3 {
  const k = h0 / (h0 + h1);
  return out
    .set(0, 0, 0)
    .addScaledVector(after, k / h1)
    .addScaledVector(at, (1 - k) / h0 - k / h1)
    .addScaledVector(before, -(1 - k) / h0);
}

function curve(keys: readonly (readonly [number, number])[], s: number): number {
  let i = 0;
  while (i < keys.length - 2 && s > keys[i + 1][0]) i++;
  const [a, b] = [keys[i], keys[i + 1]];
  return lerp(a[1], b[1], smoothstep(a[0], b[0], s));
}

/** Rotation with y up the bone and x along the hinge of the knee. */
function boneFrame(up: Vector3, hinge: Vector3, out: Quaternion): Quaternion {
  _x.copy(hinge);
  _w.copy(up).normalize();
  _x.addScaledVector(_w, -_x.dot(_w)).normalize();
  _v.crossVectors(_x, _w);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _w, _v));
}
