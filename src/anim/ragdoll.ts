import { Matrix4, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, clamp, smoothstep } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { ModelSpace, Pose, Skeleton } from './skeleton';

const STEP = 1 / 120;

/** Joints that are simulated. The order matters: limbs come in left and right pairs. */
const JOINTS = [
  'pelvis', 'spine_03', 'neck_01', 'top',
  'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r',
  'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r',
] as const;
const [PELVIS, CHEST, NECK, TOP, SHOULDER, , ELBOW, , HAND, , HIP, , KNEE, , FOOT] = JOINTS.map((_, i) => i);
const RADIUS = [0.12, 0.13, 0.06, 0.1, 0.075, 0.075, 0.05, 0.05, 0.045, 0.045, 0.095, 0.095, 0.065, 0.065, 0.075, 0.075];
/** Heavier joints move less when a bone pulls. */
const INVERSE_MASS = [0.4, 0.4, 0.8, 0.9, 0.7, 0.7, 1.2, 1.2, 1.6, 1.6, 0.6, 0.6, 1, 1, 1.4, 1.4];
/** Pull towards the animation while she stands, relative to `ragdoll.stiffness`. Feet hold on to the floor. */
const FIRM = [1.5, 0.9, 0.9, 0.85, 0.85, 0.85, 0.8, 0.8, 0.8, 0.8, 1.6, 1.6, 1.9, 1.9, 5, 5];

interface Link {
  a: number;
  b: number;
  length: number;
  /** Shortest and longest it may get, as shares of the length. */
  min: number;
  max: number;
}

const _v = new Vector3();
const _w = new Vector3();
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();
const _r = new Quaternion();
const _inv = new Quaternion();
const _hit = new RayHit();

/** Where the animated body stands. `scale` is for opponents that are bigger than Kestrel. */
export interface Placement {
  position: Vector3;
  rotation: Quaternion;
  scale: number;
}

export interface Drive {
  /** 0 stands and gives way like a spring, 1 lies on the ground with only a little tension left. */
  limp: number;
  /** Where the hips should be over the ground while limp. */
  anchor: Vector3;
  /** How strongly the whole body turns into the resting pose, 1/s. */
  settle: number;
}

/**
 * Active ragdoll. A light body of joints and rigid bones is pushed around by hits, gravity
 * and the ground, while muscles keep pulling every joint towards the animation. Standing, the
 * muscles win within a moment. Lying down, they only keep her from looking like a sack.
 */
export class Ragdoll {
  active = false;
  /** Largest distance between a joint and its place in the animation. */
  strain = 0;
  readonly points = JOINTS.map(() => new Vector3());
  private readonly speeds = JOINTS.map(() => new Vector3());
  private readonly before = JOINTS.map(() => new Vector3());
  private readonly goals = JOINTS.map(() => new Vector3());
  private readonly goalSpeeds = JOINTS.map(() => new Vector3());
  private readonly lastGoals = JOINTS.map(() => new Vector3());
  private readonly bones: number[];
  private readonly links: Link[] = [];
  private readonly topOffset: Vector3;
  private readonly sk: Skeleton;
  private bank = 0;
  /** Seconds since the last push. */
  private since = 0;
  private touching = 0;
  /** Rotation from the animated to the simulated hips and chest. */
  private readonly hips = new Quaternion();
  private readonly chest = new Quaternion();

  constructor(
    sk: Skeleton,
    scale = 1,
    /** Thickness of the body next to hers. */
    private readonly bulk = 1,
  ) {
    this.sk = sk;
    this.bones = JOINTS.map((n) => sk.index(n === 'top' ? 'head' : n));
    this.topOffset = new Vector3(0, 0.13, 0.02);
    // Lengths from the rest pose
    const at = sk.names.map(() => new Vector3());
    sk.names.forEach((_, i) => at[i].copy(sk.restPos[i]).add(sk.parents[i] >= 0 ? at[sk.parents[i]] : _v.set(0, 0, 0)));
    const p = this.bones.map((b, i) => (i === TOP ? at[b].clone().add(this.topOffset) : at[b]));
    const link = (a: number, b: number, min = 1, max = 1) => this.links.push({ a, b, length: p[a].distanceTo(p[b]) * scale, min, max });
    link(PELVIS, CHEST, 0.9, 1.02);
    link(CHEST, NECK);
    link(NECK, TOP);
    link(CHEST, TOP, 0.84, 1.02);
    link(SHOULDER, SHOULDER + 1);
    link(HIP, HIP + 1);
    for (const s of [0, 1]) {
      link(CHEST, SHOULDER + s);
      link(NECK, SHOULDER + s);
      link(PELVIS, HIP + s);
      link(CHEST, HIP + s, 0.82, 1.06);
      link(SHOULDER + s, HIP + s, 0.72, 1.12);
      link(SHOULDER + s, HIP + 1 - s, 0.72, 1.12);
      link(TOP, SHOULDER + s, 0.7, 1.25);
      link(SHOULDER + s, ELBOW + s);
      link(ELBOW + s, HAND + s);
      link(SHOULDER + s, HAND + s, 0.32, 1);
      link(HIP + s, KNEE + s);
      link(KNEE + s, FOOT + s);
      link(HIP + s, FOOT + s, 0.3, 1);
      link(CHEST, KNEE + s, 0.62, 2);
      // Thighs go no further than about 25 degrees across and 50 degrees out to the side.
      link(HIP + 1 - s, KNEE + s, 0.84, 1.25);
    }
    link(KNEE, KNEE + 1, 0.5, 9);
    link(FOOT, FOOT + 1, 0.5, 9);
  }

  private read(model: ModelSpace, at: Placement, out: Vector3[]): void {
    this.bones.forEach((bone, i) => {
      const p = out[i].copy(model.pos[bone]);
      if (i === TOP) p.add(_v.copy(this.topOffset).applyQuaternion(model.rot[bone]));
      p.multiplyScalar(at.scale).applyQuaternion(at.rotation).add(at.position);
    });
  }

  /** Takes over from the animated body as it is, moving at `velocity`. */
  start(model: ModelSpace, at: Placement, velocity: Vector3): void {
    if (!this.active) {
      this.read(model, at, this.points);
      for (const v of this.speeds) v.copy(velocity);
      for (const [i, g] of this.lastGoals.entries()) g.copy(this.points[i]);
      this.bank = 0;
    }
    this.active = true;
    this.since = 0;
  }

  stop(): void {
    this.active = false;
    this.strain = 0;
  }

  /** Adds speed around a point. The closer a joint, the more it takes. */
  push(dir: Vector3, speed: number, at: Vector3, reach: number): void {
    this.since = 0;
    for (const [i, p] of this.points.entries()) {
      const d = p.distanceTo(at) / reach;
      this.speeds[i].addScaledVector(dir, speed * (0.25 + 0.75 * Math.exp(-d * d)));
    }
  }

  /** Adds speed that grows from the feet to the head, for falling over. */
  topple(dir: Vector3, speed: number, base: number): void {
    for (const [i, p] of this.points.entries()) this.speeds[i].addScaledVector(dir, speed * Math.min(1.4, Math.max(0, p.y - base) / 1.2));
  }

  /** `model` is the animated pose the muscles aim for. */
  update(model: ModelSpace, at: Placement, drive: Drive, world: CollisionWorld, dt: number): void {
    if (!this.active) return;
    this.read(model, at, this.goals);
    for (const [i, g] of this.goals.entries()) this.goalSpeeds[i].subVectors(g, this.lastGoals[i]).multiplyScalar(1 / Math.max(dt, 1e-4)).clampLength(0, 20);
    this.since += dt;
    this.bank = Math.min(this.bank + dt, 0.1);
    while (this.bank >= STEP) {
      this.bank -= STEP;
      this.step(drive, world, at.scale);
    }
    for (const [i, g] of this.goals.entries()) this.lastGoals[i].copy(g);
    this.strain = 0;
    for (const [i, g] of this.goals.entries()) this.strain = Math.max(this.strain, g.distanceTo(this.points[i]));
  }

  private step(drive: Drive, world: CollisionWorld, scale: number): void {
    const { points, speeds, before, goals } = this;
    const cfg = C.ragdoll;
    const limp = drive.limp;
    if (limp > 0) this.frames(goals);

    for (const [i, p] of points.entries()) {
      before[i].copy(p);
      const v = speeds[i];
      if (limp < 1) {
        // Standing: a damped spring to the place in the animation.
        const k = cfg.stiffness * FIRM[i] * (1 - limp);
        _v.subVectors(goals[i], p).multiplyScalar(k * k);
        const drag = 2 * cfg.damping * k;
        _v.addScaledVector(this.goalSpeeds[i], drag);
        v.addScaledVector(_v, STEP).multiplyScalar(1 / (1 + drag * STEP + k * k * STEP * STEP));
      }
      if (limp > 0) {
        v.y -= cfg.gravity * STEP * limp;
        // Limbs hold their pose relative to the torso, wherever that is.
        const k = cfg.limp * limp;
        if (i > TOP && (i < HIP || i > HIP + 1)) {
          _v.subVectors(goals[i], goals[PELVIS]).applyQuaternion(i < HIP ? this.chest : this.hips).add(points[PELVIS]).sub(p);
          v.addScaledVector(_v, Math.min(1, k * k * STEP * 4));
        }
        if (drive.settle > 0) {
          _v.subVectors(goals[i], p);
          _v.y *= 0.4;
          v.addScaledVector(_v, drive.settle * drive.settle * STEP * limp);
        }
        v.multiplyScalar(1 - Math.min(0.5, (0.8 + drive.settle * 1.2) * STEP * limp));
      }
      v.clampLength(0, 26);
      p.addScaledVector(v, STEP);
    }

    if (limp > 0) {
      // The body stays with the place the simulation gave it.
      _v.subVectors(drive.anchor, points[PELVIS]).setY(0).multiplyScalar(Math.min(1, 9 * STEP * limp));
      for (const p of points) p.add(_v);
      for (const b of before) b.add(_v);
    }

    this.touching = 0;
    for (let pass = 0; pass < 7; pass++) {
      for (const l of this.links) this.hold(l);
      this.bendRight(scale);
      this.untwist();
      if (limp > 0.02) this.collide(world, scale);
    }
    for (const [i, p] of points.entries()) speeds[i].subVectors(p, before[i]).multiplyScalar(1 / STEP);
  }

  private hold(l: Link): void {
    const a = this.points[l.a];
    const b = this.points[l.b];
    _v.subVectors(b, a);
    const d = _v.length();
    const want = d < l.length * l.min ? l.length * l.min : d > l.length * l.max ? l.length * l.max : d;
    if (want === d || d < 1e-6) return;
    const wa = INVERSE_MASS[l.a];
    const wb = INVERSE_MASS[l.b];
    _v.multiplyScalar((d - want) / d / (wa + wb));
    a.addScaledVector(_v, wa);
    b.addScaledVector(_v, -wb);
  }

  /** The shoulders can only turn so far against the hips. */
  private untwist(): void {
    const p = this.points;
    const axis = _y.subVectors(p[NECK], p[PELVIS]).normalize();
    _x.subVectors(p[HIP], p[HIP + 1]);
    _x.addScaledVector(axis, -_x.dot(axis));
    _z.subVectors(p[SHOULDER], p[SHOULDER + 1]);
    _z.addScaledVector(axis, -_z.dot(axis));
    const angle = Math.atan2(_v.crossVectors(_x, _z).dot(axis), _x.dot(_z));
    const over = angle - clamp(angle, -C.ragdoll.twist * DEG, C.ragdoll.twist * DEG);
    if (Math.abs(over) < 1e-3) return;
    for (const [first, middle, turn] of [[SHOULDER, CHEST, -over * 0.3], [HIP, PELVIS, over * 0.3]] as const) {
      _q.setFromAxisAngle(axis, turn);
      for (const i of [first, first + 1]) {
        _v.subVectors(p[i], p[middle]);
        _w.copy(_v).applyQuaternion(_q).sub(_v);
        p[i].add(_w);
        this.before[i].add(_w);
      }
    }
  }

  /** Knees only bend forwards and elbows only backwards. */
  private bendRight(scale: number): void {
    const p = this.points;
    for (const s of [0, 1]) {
      _x.subVectors(p[HIP], p[HIP + 1]).normalize();
      _y.subVectors(p[CHEST], p[PELVIS]).normalize();
      this.keepSide(HIP + s, KNEE + s, FOOT + s, _z.crossVectors(_x, _y), 0.004 * scale);
      _x.subVectors(p[SHOULDER], p[SHOULDER + 1]).normalize();
      _z.crossVectors(_x, _y).multiplyScalar(-0.7).addScaledVector(_x, s === 0 ? 0.45 : -0.45).addScaledVector(_y, -0.35).normalize();
      this.keepSide(SHOULDER + s, ELBOW + s, HAND + s, _z, -0.05 * scale);
    }
  }

  /** Keeps joint `b` on the side `dir` of the line from `a` to `c`. */
  private keepSide(a: number, b: number, c: number, dir: Vector3, least: number): void {
    const p = this.points;
    _v.subVectors(p[c], p[a]);
    const len = _v.length();
    if (len < 1e-4) return;
    _v.multiplyScalar(1 / len);
    _w.copy(dir).addScaledVector(_v, -dir.dot(_v));
    if (_w.lengthSq() < 0.03) return;
    _w.normalize();
    const off = _v.subVectors(p[b], p[a]).dot(_w);
    if (off >= least) return;
    const fix = (least - off) * 0.5;
    // Moves the joint without giving it speed. A limit that adds energy would keep a lying body twitching.
    for (const [i, k] of [[b, fix], [a, -fix * 0.3], [c, -fix * 0.5]] as const) {
      p[i].addScaledVector(_w, k);
      this.before[i].addScaledVector(_w, k);
    }
  }

  private collide(world: CollisionWorld, scale: number): void {
    const down = Math.max(0, -this.facing(new Vector3()).y);
    for (const [i, p] of this.points.entries()) {
      const r = (RADIUS[i] + (i === NECK ? 0.12 : i === TOP || i === CHEST ? 0.06 : 0) * down) * scale * this.bulk;
      const d = world.distance(p, r, _hit);
      if (d >= r) continue;
      this.touching++;
      p.addScaledVector(_hit.normal, r - d);
      // Friction: take back most of the sideways part of this step.
      _v.subVectors(p, this.before[i]);
      _v.addScaledVector(_hit.normal, -_v.dot(_hit.normal));
      p.addScaledVector(_v, -C.ragdoll.friction * 0.3);
      // Nothing bounces.
      const up = _w.subVectors(p, this.before[i]).dot(_hit.normal);
      if (up > 0) this.before[i].addScaledVector(_hit.normal, up * 0.85);
    }
  }

  /** Rotation of the simulated hips and chest against the ones in `goals`. */
  private frames(goals: Vector3[]): void {
    const turn = (left: number, low: number, high: number, out: Quaternion) => {
      basisOf(goals[left], goals[left + 1], goals[low], goals[high], _q);
      basisOf(this.points[left], this.points[left + 1], this.points[low], this.points[high], _r);
      out.copy(_r).multiply(_q.invert());
    };
    turn(HIP, PELVIS, CHEST, this.hips);
    turn(SHOULDER, CHEST, NECK, this.chest);
  }

  /** 1 right after a push, 0 once the animation has her back. */
  get grip(): number {
    return 1 - smoothstep(C.ragdoll.hold, Math.max(C.ragdoll.fade, C.ragdoll.hold + 0.02), this.since);
  }

  /** True while part of the body rests on something. */
  get grounded(): boolean {
    return this.touching > 0;
  }

  /** Points out of her chest. Upwards when she lies on her back. */
  facing(out: Vector3): Vector3 {
    const p = this.points;
    _x.subVectors(p[SHOULDER], p[SHOULDER + 1]);
    _y.subVectors(p[CHEST], p[PELVIS]);
    return out.crossVectors(_x, _y).normalize();
  }

  /** Turns the bones of an animated pose until its joints meet the simulated ones. */
  write(pose: Pose, model: ModelSpace, at: Placement, keepFeet: boolean, share = 1): void {
    if (!this.active) return;
    const { sk } = this;
    const { b } = sk;
    _inv.copy(at.rotation).invert();
    const p = this.points.map((x, i) => x.clone().addScaledVector(this.speeds[i], this.bank).sub(at.position).applyQuaternion(_inv).multiplyScalar(1 / at.scale));
    const g = this.bones.map((bone, i) => (i === TOP ? this.topOffset.clone().applyQuaternion(model.rot[bone]).add(model.pos[bone]) : model.pos[bone].clone()));
    if (share < 1) p.forEach((x, i) => x.lerp(g[i], 1 - share));
    const was = model.rot.slice(0, sk.bodyCount).map((q) => q.clone());

    const delta = (left: number, low: number, high: number) => {
      const from = basisOf(g[left], g[left + 1], g[low], g[high], new Quaternion());
      return basisOf(p[left], p[left + 1], p[low], p[high], new Quaternion()).multiply(from.invert());
    };
    const hips = delta(HIP, PELVIS, CHEST);
    const chest = delta(SHOULDER, CHEST, NECK);
    const set = (bone: number, turn: Quaternion) => {
      pose.rot[bone].copy(model.rot[sk.parents[bone]]).invert().multiply(_q.copy(turn).multiply(was[bone])).normalize();
      model.solveOne(pose, bone);
    };

    // Hips first, moved so that the pelvis sits exactly on its joint.
    const root = sk.parents[b.pelvis];
    pose.pos[b.pelvis].copy(p[PELVIS]).sub(model.pos[root]).applyQuaternion(_r.copy(model.rot[root]).invert());
    set(b.pelvis, hips);
    set(b.spine_01, _r.copy(hips).slerp(chest, 0.3));
    set(b.spine_02, _r.copy(hips).slerp(chest, 0.65));
    set(b.spine_03, chest);
    set(b.neck_01, chest);
    _r.setFromUnitVectors(_v.subVectors(g[TOP], g[NECK]).applyQuaternion(chest).normalize(), _w.subVectors(p[TOP], p[NECK]).normalize()).multiply(chest);
    set(b.head, _r);

    for (const s of [0, 1]) {
      const [clavicle, upper, fore, hand] = s === 0 ? [b.clavicle_l, b.upperarm_l, b.lowerarm_l, b.hand_l] : [b.clavicle_r, b.upperarm_r, b.lowerarm_r, b.hand_r];
      set(clavicle, chest);
      const arm = aim(g[SHOULDER + s], g[ELBOW + s], g[HAND + s], p[SHOULDER + s], p[ELBOW + s], p[HAND + s], chest);
      set(upper, arm.upper);
      set(fore, arm.lower);
      set(hand, arm.lower);
      const [thigh, calf, foot] = s === 0 ? [b.thigh_l, b.calf_l, b.foot_l] : [b.thigh_r, b.calf_r, b.foot_r];
      const leg = aim(g[HIP + s], g[KNEE + s], g[FOOT + s], p[HIP + s], p[KNEE + s], p[FOOT + s], hips);
      set(thigh, leg.upper);
      set(calf, leg.lower);
      set(foot, keepFeet ? _r.identity() : leg.lower);
    }
    model.solve(pose, b.pelvis);
  }
}

/** Frame of the torso from two paired joints and the line through its middle. */
function basisOf(left: Vector3, right: Vector3, low: Vector3, high: Vector3, out: Quaternion): Quaternion {
  _x.subVectors(left, right).normalize();
  _y.subVectors(high, low);
  _y.addScaledVector(_x, -_y.dot(_x)).normalize();
  _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

/** Rotations that bring a limb onto new joints. `carry` is how its parent turned. The bend stays in the plane of the joint. */
function aim(a: Vector3, b: Vector3, c: Vector3, a2: Vector3, b2: Vector3, c2: Vector3, carry: Quaternion): { upper: Quaternion; lower: Quaternion } {
  const u = b.clone().sub(a).normalize().applyQuaternion(carry);
  const l = c.clone().sub(b).normalize().applyQuaternion(carry);
  const u2 = b2.clone().sub(a2).normalize();
  const l2 = c2.clone().sub(b2).normalize();
  const upper = new Quaternion().setFromUnitVectors(u, u2);
  // Twist the upper bone so its hinge matches the new bend, as far as there is a bend to speak of.
  const hinge = u.clone().cross(l);
  const hinge2 = u2.clone().cross(l2);
  const weight = Math.min(1, Math.min(hinge.length(), hinge2.length()) * 4);
  if (weight > 0.02) {
    hinge.normalize().applyQuaternion(upper);
    hinge2.normalize();
    const angle = Math.atan2(hinge.clone().cross(hinge2).dot(u2), hinge.dot(hinge2));
    upper.premultiply(_q.setFromAxisAngle(u2, angle * weight));
  }
  const lower = l.clone().applyQuaternion(upper);
  const swing = new Quaternion().setFromUnitVectors(lower.normalize(), l2);
  upper.multiply(carry);
  return { upper, lower: swing.multiply(upper) };
}
