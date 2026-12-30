import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { clamp, damp, saturate, smoothstep } from '../core/math';
import type { Collider } from '../physics/colliders';
import type { GarmentBone, ModelSpace, Pose, Skeleton } from './skeleton';

export interface GarmentInput {
  pose: Pose;
  model: ModelSpace;
  /** World placement of the space the model transforms are in. */
  position: Vector3;
  rotation: Quaternion;
  velocity: Vector3;
  /** Change of velocity this frame that the clips know nothing about. */
  velocityStep: Vector3;
  /** Everything solid close to her. Cloth stays outside of it. */
  solids: readonly Collider[];
  /** 1 lets cloth hang freely, 0 glues it to her, for tight spins. */
  loose: number;
  /** Multiplies how far cloth trails behind, 1 is normal. */
  whip: number;
}

interface Capsule {
  a: Vector3;
  b: Vector3;
  r: number;
}

interface Point extends GarmentBone {
  parent: number;
  frame: 0 | 1;
  /** Outward direction of the column, seen from above. */
  out: Vector3;
  /** Share of this column that belongs to the left leg. */
  left: number;
  offset: Vector3;
  speed: Vector3;
  /** How far it went along with a leg, and how far legs and body push it, seen from the hips or the chest. */
  follow: Vector3;
  push: Vector3;
  /** Where the bone would be without this layer, and where it ends up. */
  held: Vector3;
  heldRot: Quaternion;
  at: Vector3;
}

const IDENTITY = new Quaternion();
const _v = new Vector3();
const _w = new Vector3();
const _d = new Vector3();
const _q = new Quaternion();
const _r = new Quaternion();
const _inv = new Quaternion();
const _hip = new Vector3();
const _tip = new Vector3();
const _out = new Vector3();
const _from = new Vector3();

/**
 * Skirt and cape. The clips already move both, and this keeps that movement. On top
 * it adds what the clips cannot know: trailing behind turns and speed changes, hanging
 * down when she tilts, following legs that IK or a trick has moved, and staying
 * outside of legs, ground and walls. No cloth simulation, every point is a damped
 * offset from its baked place.
 */
export class Garment {
  private readonly points: Point[] = [];
  private readonly byIndex = new Map<number, Point>();
  private readonly sk: Skeleton;
  private readonly before: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  private readonly turn: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  private readonly parentRot: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  private readonly parentPos: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly legs: Capsule[] = Array.from({ length: 4 }, () => ({ a: new Vector3(), b: new Vector3(), r: 0 }));
  private readonly torso: Capsule = { a: new Vector3(), b: new Vector3(), r: 0.13 };
  private readonly legTurn: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  private readonly legMove: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private fresh = true;
  /** The next bone further down, by the index of the one above. */
  private readonly below = new Map<number, Point>();

  constructor(sk: Skeleton) {
    this.sk = sk;
    for (const g of sk.garment) {
      // The cape is real cloth, see cape.ts.
      if (g.kind === 'cape') continue;
      const skirt = g.kind === 'skirt';
      // Skirt columns run around her from the back, over her left, to the front.
      const angle = skirt ? ((g.column - 1) / 24) * Math.PI * 2 : 0;
      const out = skirt ? new Vector3(Math.sin(angle), 0, -Math.cos(angle)) : new Vector3(0, 0, -1);
      const p: Point = {
        ...g,
        parent: skirt ? sk.b.pelvis : sk.b.spine_03,
        frame: skirt ? 0 : 1,
        out,
        left: saturate(0.5 + out.x * 1.6),
        offset: new Vector3(),
        speed: new Vector3(),
        follow: new Vector3(),
        push: new Vector3(),
        held: new Vector3(),
        heldRot: new Quaternion(),
        at: new Vector3(),
      };
      this.points.push(p);
      this.byIndex.set(g.index, p);
    }
    for (const p of this.points) if (p.above >= 0) this.below.set(p.above, p);
  }

  reset(): void {
    this.fresh = true;
  }

  update(input: GarmentInput, dt: number): void {
    const { pose, model, position, rotation } = input;
    const { b } = this.sk;
    const cfg = C.cloth;

    for (const f of [0, 1] as const) {
      const bone = f === 0 ? b.pelvis : b.spine_03;
      this.parentRot[f].multiplyQuaternions(rotation, model.rot[bone]);
      this.parentPos[f].copy(model.pos[bone]).applyQuaternion(rotation).add(position);
      // How far she is turned from the orientation the cloth was made for.
      this.turn[f].copy(this.parentRot[f]).multiply(_inv.copy(pose.clothFrame[f]).invert());
      if (this.fresh) this.before[f].copy(this.turn[f]);
    }
    if (this.fresh) for (const p of this.points) p.offset.set(0, 0, 0), p.speed.set(0, 0, 0), p.follow.set(0, 0, 0), p.push.set(0, 0, 0);
    this.fresh = false;

    const place = (bone: number, out: Vector3) => out.copy(model.pos[bone]).applyQuaternion(rotation).add(position);
    const legs = [
      [b.thigh_l, b.calf_l, 1.12],
      [b.calf_l, b.foot_l, 0.85],
      [b.thigh_r, b.calf_r, 1.12],
      [b.calf_r, b.foot_r, 0.85],
    ] as const;
    legs.forEach(([from, to, k], i) => {
      place(from, this.legs[i].a);
      place(to, this.legs[i].b);
      this.legs[i].r = cfg.legRadius * k;
    });
    place(b.pelvis, this.torso.a);
    place(b.neck_01, this.torso.b);

    for (const k of [0, 1] as const) {
      const thigh = k === 0 ? b.thigh_l : b.thigh_r;
      // How the thigh swung away from where the cloth expects it. Its twist does not move the cloth.
      _v.set(0, -1, 0).applyQuaternion(_q.multiplyQuaternions(this.parentRot[0], pose.clothLeg[k]));
      _w.set(0, -1, 0).applyQuaternion(_r.multiplyQuaternions(rotation, model.rot[thigh]));
      this.legTurn[k].setFromUnitVectors(_v, _w);
      this.legMove[k].subVectors(_w, _v).applyQuaternion(_inv.copy(this.parentRot[0]).invert());
    }

    const loose = input.loose;
    for (const p of this.points) {
      const f = p.frame;
      const flex = p.along;
      p.held.copy(pose.pos[p.index]).applyQuaternion(this.parentRot[f]).add(this.parentPos[f]);
      p.heldRot.multiplyQuaternions(this.parentRot[f], pose.rot[p.index]);
      p.at.copy(p.held);

      const giving = damp(cfg.push, dt);
      _inv.copy(this.parentRot[f]).invert();
      if (p.kind === 'skirt' && cfg.legs > 0) {
        _from.copy(p.at);
        this.followLegs(p, cfg.legs);
        _v.subVectors(p.at, _from).applyQuaternion(_inv);
        p.at.copy(_from).add(_v.copy(p.follow.lerp(_v, giving)).applyQuaternion(this.parentRot[f]));
      }

      const top = p.above < 0 ? p : this.top(p);
      if (flex > 0) {
        // Hang: undo part of the tilt around the seam.
        const hang = cfg.hang * loose * smoothstep(0, 0.9, flex);
        _q.copy(this.turn[f]);
        yawOnly(_q, _r);
        _q.copy(this.turn[f]).invert().premultiply(_r);
        _r.copy(IDENTITY).slerp(_q, hang);
        _v.subVectors(p.at, top.at).applyQuaternion(_r);
        p.at.copy(top.at).add(_v);

        // Trail: points keep part of where they were before she turned.
        _v.copy(pose.pos[p.index]).applyQuaternion(pose.clothFrame[f]);
        _w.copy(_v).applyQuaternion(this.before[f]).sub(_v.applyQuaternion(this.turn[f]));
        p.offset.addScaledVector(_w, cfg.turnLag * input.whip * flex);
        p.speed.addScaledVector(input.velocityStep, -cfg.accelLag * input.whip * flex);
        const fall = Math.min(0, input.velocity.y + 7);
        _w.set(0, -fall * cfg.airflow * flex * loose, 0);
        settle(p.offset, p.speed, _w, cfg.halflife * (0.45 + 0.55 * flex), cfg.bounce, dt);
        p.offset.clampLength(0, 0.1 + 0.55 * flex);
        p.at.add(p.offset);
      }

      // Legs and body push the cloth outwards. A fast leg takes a moment, so the cloth never jumps.
      _from.copy(p.at);
      if (p.kind === 'skirt') {
        _out.copy(p.out).applyQuaternion(this.parentRot[0]);
        for (const leg of this.legs) pushOver(p.at, leg, _out);
        for (const leg of this.legs) pushOut(p.at, leg);
      } else {
        pushOut(p.at, this.torso);
        pushOut(p.at, this.legs[0]);
        pushOut(p.at, this.legs[2]);
      }
      _v.subVectors(p.at, _from).applyQuaternion(_inv);
      p.push.lerp(_v, giving);
      p.at.copy(_from).add(_v.copy(p.push).applyQuaternion(this.parentRot[f]));
      keepOut(p.at, input.solids, cfg.gap);

      // Cloth does not stretch: keep the length to the bone above.
      if (p.above >= 0) {
        const above = this.byIndex.get(p.above)!;
        const length = p.held.distanceTo(above.held);
        _v.subVectors(p.at, above.at);
        const now = _v.length();
        if (now > 1e-5) p.at.copy(above.at).addScaledVector(_v, clamp(now, length * 0.82, length * 1.06) / now);
        keepOut(p.at, input.solids, cfg.gap);
      }
      _inv.copy(this.parentRot[f]).invert();
      pose.pos[p.index].subVectors(p.at, this.parentPos[f]).applyQuaternion(_inv);
    }
    // Every bone turns with the cloth below it, because that is the cloth it carries. The seam stays as it is.
    for (const p of this.points) {
      if (p.above < 0) continue;
      const below = this.below.get(p.index);
      if (below) {
        _d.subVectors(below.held, p.held).normalize();
        _v.subVectors(below.at, p.at).normalize();
      } else {
        // The hem goes on past the last bone and stays off the ground as well.
        const above = this.byIndex.get(p.above)!;
        const length = p.held.distanceTo(above.held);
        _d.subVectors(p.held, above.held).normalize();
        _v.subVectors(p.at, above.at).normalize();
        _tip.copy(p.at).addScaledVector(_v, length);
        keepOut(_tip, input.solids, cfg.gap);
        _v.subVectors(_tip, p.at).normalize();
      }
      _q.setFromUnitVectors(_d, _v);
      _inv.copy(this.parentRot[p.frame]).invert();
      pose.rot[p.index].copy(_inv).multiply(_q).multiply(p.heldRot).normalize();
    }
    for (const f of [0, 1] as const) this.before[f].copy(this.turn[f]);
  }

  private top(p: Point): Point {
    let t = p;
    while (t.above >= 0) t = this.byIndex.get(t.above)!;
    return t;
  }

  /** A leg that swings towards a panel carries it along. One that swings away leaves it hanging. */
  private followLegs(p: Point, strength: number): void {
    const row = smoothstep(0, 0.3, p.along);
    if (row <= 0) return;
    for (const k of [0, 1] as const) {
      const mine = k === 0 ? p.left : 1 - p.left;
      if (mine < 0.05) continue;
      const amount = this.legMove[k].length();
      if (amount < 1e-4) continue;
      const towards = saturate((this.legMove[k].x * p.out.x + this.legMove[k].z * p.out.z) / amount + 0.15);
      _hip.copy(this.legs[k * 2].a);
      _r.copy(IDENTITY).slerp(this.legTurn[k], strength * row * mine * towards);
      p.at.sub(_hip).applyQuaternion(_r).add(_hip);
    }
  }
}

/** The part of a rotation that turns around the vertical. */
function yawOnly(q: Quaternion, out: Quaternion): Quaternion {
  const len = Math.hypot(q.y, q.w);
  if (len < 1e-5) return out.identity();
  return out.set(0, q.y / len, 0, q.w / len);
}

function pushOut(p: Vector3, c: Capsule): void {
  _d.subVectors(c.b, c.a);
  const t = saturate(_v.subVectors(p, c.a).dot(_d) / Math.max(1e-6, _d.lengthSq()));
  _v.copy(c.a).addScaledVector(_d, t);
  _w.subVectors(p, _v);
  const d = _w.length();
  if (d < c.r && d > 1e-5) p.addScaledVector(_w, (c.r - d) / d);
}

/** Moves cloth that a leg went through back to the outer side of that leg. */
function pushOver(p: Vector3, c: Capsule, out: Vector3): void {
  _d.subVectors(c.b, c.a);
  const length = Math.max(1e-3, _d.length());
  _d.divideScalar(length);
  _v.subVectors(p, c.a);
  const t = _v.dot(_d);
  if (t < -c.r || t > length + c.r) return;
  _v.addScaledVector(_d, -t);
  // Outwards as seen along the leg
  _w.copy(out).addScaledVector(_d, -out.dot(_d));
  const across = _w.length();
  if (across < 0.3) return;
  _w.divideScalar(across);
  const deep = _v.dot(_w);
  const side = Math.sqrt(Math.max(0, _v.lengthSq() - deep * deep));
  if (side >= c.r || deep < -0.3) return;
  const missing = Math.sqrt(c.r * c.r - side * side) - deep;
  if (missing <= 0) return;
  const near = smoothstep(-c.r, c.r, Math.min(t, length - t)) * smoothstep(-0.3, -0.12, deep);
  p.addScaledVector(_w, missing * near * smoothstep(0, 0.3, 1 - side / c.r) * smoothstep(0.3, 0.6, across));
}

function keepOut(p: Vector3, solids: readonly Collider[], gap: number): void {
  for (const s of solids) {
    if (!s.aabb.containsPoint(p)) continue;
    const d = s.closest(p, _v, _w);
    if (d < gap) p.copy(_v).addScaledVector(_w, gap);
  }
}

/** Damped spring towards `target`, exact for any step. */
function settle(x: Vector3, v: Vector3, target: Vector3, halflife: number, bounce: number, dt: number): void {
  const d = 0.6931471805599453 / Math.max(halflife, 1e-3);
  const zeta = clamp(1 - bounce, 0.05, 0.999);
  const w = (d / zeta) * Math.sqrt(1 - zeta * zeta);
  const e = Math.exp(-d * dt);
  const c = Math.cos(w * dt);
  const s = Math.sin(w * dt);
  for (const k of ['x', 'y', 'z'] as const) {
    const j = x[k] - target[k];
    const b = (v[k] + d * j) / w;
    x[k] = target[k] + e * (j * c + b * s);
    v[k] = e * ((b * w - d * j) * c - (j * w + d * b) * s);
  }
}
