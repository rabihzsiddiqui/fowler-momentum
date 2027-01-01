import { Quaternion, Vector3 } from 'three';
import { DEG, clamp, lerp, wrapAngle } from '../core/math';
import { type LimbTarget, setModelRotation, solveLimb } from './ik';
import { ANKLE } from './locomotion';
import type { ModelSpace, Pose, Side, Skeleton } from './skeleton';

export type V3 = readonly [number, number, number];
type V4 = readonly [number, number, number, number];
type V5 = readonly [number, number, number, number, number];

/**
 * One key pose in plain body language. All angles in degrees.
 *
 * pelvis  metres to her left, height above the ground, forward
 * turn, spine, head   bend forward, turn left, lean left
 * arm     swing forward, out to the side, twist, elbow, palm turned in
 * leg     lift forward, out to the side, toes out, knee, toes down
 *
 * With every angle at zero she stands straight, arms at her sides.
 *
 * Only used while she fights on her feet:
 * foot    planted ankle: metres to her left, forward, then toes to her left and heel up in degrees
 * blade   where the dagger points: to her left, up, forward. Zero leaves the wrist straight
 */
export interface Key {
  t: number;
  pelvis?: V3;
  turn?: V3;
  spine?: V3;
  head?: V3;
  armL?: V5;
  armR?: V5;
  legL?: V5;
  legR?: V5;
  footL?: V4;
  footR?: V4;
  bladeL?: V3;
  bladeR?: V3;
}

const PARTS = [
  ['pelvis', 3], ['turn', 3], ['spine', 3], ['head', 3], ['armL', 5], ['armR', 5], ['legL', 5], ['legR', 5],
  ['footL', 4], ['footR', 4], ['bladeL', 3], ['bladeR', 3],
] as const;
export const CHANNELS = 46;
export const FOOT = 32;
export const BLADE = 40;
const STAND: Required<Omit<Key, 't'>> = {
  pelvis: [0, 0.96, 0],
  turn: [0, 0, 0],
  spine: [0, 0, 0],
  head: [0, 0, 0],
  armL: [5, 10, 0, 20, 0],
  armR: [5, 10, 0, 20, 0],
  legL: [5, 3, 0, 10, 0],
  legR: [5, 3, 0, 10, 0],
  footL: [0.1, 0, 8, 0],
  footR: [-0.1, 0, -8, 0],
  bladeL: [0, 0, 0],
  bladeR: [0, 0, 0],
};

/** The same strike with the other hand. The feet stay as they are, so her stance never flips. */
export function otherHand(keys: readonly Key[]): Key[] {
  const flip = (v?: V3): V3 | undefined => v && [v[0], -v[1], -v[2]];
  const side = (v?: V3): V3 | undefined => v && [-v[0], v[1], v[2]];
  return keys.map((k) => ({
    ...k,
    pelvis: side(k.pelvis), turn: flip(k.turn), spine: flip(k.spine), head: flip(k.head),
    armL: k.armR, armR: k.armL, bladeL: side(k.bladeR), bladeR: side(k.bladeL),
  }));
}

/**
 * How far each part of her runs ahead of the blade, in seconds. A blow starts in the hips
 * and reaches the point of the blade last. The blade itself keeps to the times of the keys.
 */
export interface Chain {
  hips: number;
  torso: number;
  arm: number;
  forearm: number;
}

/** Key poses turned into smooth curves. */
export class Move {
  private readonly times: number[];
  private readonly values: Float32Array[];
  /** The first key, or what took its place. */
  private readonly first = new Float32Array(CHANNELS);
  /** Values of parts that are left out between the first key and the next that names them. They follow the first one. */
  private readonly carried: { key: number; channel: number; after: number; u: number }[] = [];
  private moved = false;
  private arcs: Arc[] = [];

  constructor(keys: readonly Key[]) {
    this.times = keys.map((k) => k.t);
    this.values = keys.map(() => new Float32Array(CHANNELS));
    let c = 0;
    for (const [part, size] of PARTS) {
      const given = keys.map((k, i) => (k[part] ? i : -1)).filter((i) => i >= 0);
      for (let n = 0; n < size; n++, c++) {
        keys.forEach((k, i) => {
          // A part that a key leaves out is carried between the keys that do name it.
          const before = given.filter((g) => g <= i).pop();
          const after = given.find((g) => g >= i);
          const at = (g: number) => keys[g][part]![n];
          let v: number;
          if (before === undefined && after === undefined) v = STAND[part][n];
          else if (before === undefined) v = at(after!);
          else if (after === undefined || after === before) v = at(before);
          else {
            const u = (k.t - keys[before].t) / (keys[after].t - keys[before].t);
            v = lerp(at(before), at(after), u);
            if (before === 0) this.carried.push({ key: i, channel: c, after, u });
          }
          this.values[i][c] = v;
        });
      }
    }
    this.first.set(this.values[0]);
    this.trace();
  }

  get end(): number {
    return this.times[this.times.length - 1];
  }

  /**
   * Begins at the first key again, or at `from`: the pose she is in when one move grows out of another.
   */
  start(from: Float32Array | null = null): void {
    if (!from && !this.moved) return;
    this.moved = from !== null;
    this.first.set(from ?? this.values[0]);
    for (const { key, channel: c, after, u } of this.carried) this.values[key][c] = lerp(this.first[c], this.values[after][c], u);
    this.trace();
  }

  /** Lays the way of the blades around her in small steps, so that they turn instead of cutting through the middle. */
  private trace(): void {
    const T = this.times;
    const at = (i: number) => (i === 0 ? this.first : this.values[i]);
    this.arcs = [BLADE, BLADE + 3].map((o) => {
      const dir = T.map((_, i) => new Vector3().fromArray(at(i), o));
      const size = dir.map((v) => v.length());
      // Where a key leaves the wrist straight, the direction does not matter.
      dir.forEach((v, i) => (size[i] < 1e-3 ? v.copy(dir[i + 1] ?? dir[i - 1] ?? Z) : v).normalize());
      const turn = T.slice(1).map((t, i) => new Vector3().crossVectors(dir[i], dir[i + 1]).setLength(1).multiplyScalar(dir[i].angleTo(dir[i + 1]) / Math.max(1e-3, t - T[i])));
      // Angular speed when passing a key: none where the blade turns back.
      const pass = T.map((_, i) => {
        const [a, b] = [turn[i - 1], turn[i]];
        if (!a || !b) return 0;
        const [x, y] = [a.length(), b.length()];
        return x < 1e-3 || y < 1e-3 ? 0 : (Math.max(0, a.dot(b) / (x * y)) * 2 * x * y) / (x + y);
      });
      const arc: Arc = { times: [], points: [] };
      for (let i = 0; i + 1 < T.length; i++) {
        const angle = dir[i].angleTo(dir[i + 1]);
        const h = T[i + 1] - T[i];
        const steps = Math.max(1, Math.ceil(angle / (20 * DEG)));
        const axis = new Vector3().crossVectors(dir[i], dir[i + 1]);
        if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0).cross(dir[i]);
        axis.normalize();
        const [m0, m1] = angle < 1e-4 ? [0, 0] : [Math.min(3, (pass[i] * h) / angle), Math.min(3, (pass[i + 1] * h) / angle)];
        for (let k = 0; k < steps; k++) {
          const u = k / steps;
          const f = (u ** 3 - 2 * u * u + u) * m0 + (3 * u * u - 2 * u ** 3) + (u ** 3 - u * u) * m1;
          arc.times.push(T[i] + u * h);
          arc.points.push(dir[i].clone().applyAxisAngle(axis, angle * f).multiplyScalar(size[i] + (size[i + 1] - size[i]) * u));
        }
      }
      arc.times.push(T[T.length - 1]);
      arc.points.push(dir[T.length - 1].clone().multiplyScalar(size[T.length - 1]));
      return arc;
    });
  }

  /** Smooth curve through the keys that never swings past them. */
  sample(t: number, out: Float32Array): Float32Array {
    const T = this.times;
    const V = this.values;
    const last = T.length - 1;
    if (t <= T[0] || last === 0) return out.set(this.first), out;
    if (t >= T[last]) return out.set(V[last]), out;
    let i = 0;
    while (t > T[i + 1]) i++;
    const at = (k: number) => (k === 0 ? this.first : V[k]);
    const [a, b] = [at(i), at(i + 1)];
    const before = i > 0 ? at(i - 1) : null;
    const after = i + 2 <= last ? at(i + 2) : null;
    const h = T[i + 1] - T[i];
    const w = hermite((t - T[i]) / h);
    for (let c = 0; c < BLADE; c++) {
      const s = (b[c] - a[c]) / h;
      const m0 = before ? slope((a[c] - before[c]) / (T[i] - T[i - 1]), s) * h : 0;
      const m1 = after ? slope(s, (after[c] - b[c]) / (T[i + 2] - T[i + 1])) * h : 0;
      out[c] = w[0] * a[c] + w[1] * m0 + w[2] * b[c] + w[3] * m1;
    }
    this.arcs.forEach((arc, k) => alongArc(arc, t, out, BLADE + k * 3));
    return out;
  }
}

const _w: [number, number, number, number] = [0, 0, 0, 0];
function hermite(u: number): typeof _w {
  const u2 = u * u;
  const u3 = u2 * u;
  _w[0] = 2 * u3 - 3 * u2 + 1;
  _w[1] = u3 - 2 * u2 + u;
  _w[2] = -2 * u3 + 3 * u2;
  _w[3] = u3 - u2;
  return _w;
}

/** The way of a blade: directions around her, times their weight. */
interface Arc {
  times: number[];
  points: Vector3[];
}

function alongArc({ times: T, points: P }: Arc, t: number, out: Float32Array, o: number): void {
  const last = T.length - 1;
  let i = 0;
  while (i < last - 1 && t > T[i + 1]) i++;
  const h = T[i + 1] - T[i];
  const w = hermite(clamp((t - T[i]) / h, 0, 1));
  for (const [c, k] of [[0, 'x'], [1, 'y'], [2, 'z']] as const) {
    const [a, b] = [P[i][k], P[i + 1][k]];
    const m0 = i > 0 ? ((b - P[i - 1][k]) / (T[i + 1] - T[i - 1])) * h : 0;
    const m1 = i + 2 <= last ? ((P[i + 2][k] - a) / (T[i + 2] - T[i])) * h : 0;
    out[o + c] = w[0] * a + w[1] * m0 + w[2] * b + w[3] * m1;
  }
}

const _part = new Float32Array(CHANNELS);
/** Samples a move with every link of the kinetic chain at its own time. `at` turns seconds into key time. */
export function sampleChain(m: Pick<Move, 'sample'>, at: (offset: number) => number, chain: Chain, out: Float32Array): Float32Array {
  m.sample(at(chain.arm), out);
  const take = (offset: number, ...ranges: [number, number][]) => {
    m.sample(at(offset), _part);
    for (const [a, b] of ranges) out.set(_part.subarray(a, b), a);
  };
  take(chain.hips, [0, 6], [22, BLADE]);
  take(chain.torso, [6, 12]);
  take(chain.forearm, [15, 17], [20, 22]);
  take(0, [BLADE, CHANNELS]);
  return out;
}

/** Monotone tangent from the slopes on both sides: flat at turning points, so a key is never overshot. */
const slope = (a: number, b: number) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b));

export const newChannels = () => new Float32Array(CHANNELS);
export function mixChannels(a: Float32Array, b: Float32Array, w: number): Float32Array {
  for (let i = 0; i < CHANNELS; i++) a[i] += (b[i] - a[i]) * w;
  return a;
}

/** Channels that change their sign in a mirror: metres to her left, turns and leans. */
const FLIPS = [0, 4, 5, 7, 8, 10, 11, 32, 34, 36, 38, 40, 43] as const;
/** Left and right parts: where they start, and their size. */
const PAIRS = [[12, 17, 5], [22, 27, 5], [32, 36, 4], [40, 43, 3]] as const;

/** The same pose with left and right swapped. */
export function mirrorChannels(ch: Float32Array): Float32Array {
  for (const i of FLIPS) ch[i] = -ch[i];
  for (const [l, r, size] of PAIRS) for (let i = 0; i < size; i++) [ch[l + i], ch[r + i]] = [ch[r + i], ch[l + i]];
  return ch;
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const DOWN = new Vector3(0, -1, 0);
const _q = new Quaternion();
const _u = new Quaternion();
const _f = new Quaternion();
const _palm = new Vector3();
const _knee = new Vector3();
const _goal = new Vector3();
const _side = new Vector3();
const _was = new Vector3();
const _around = new Vector3();
/** Furthest a wrist bends, a forearm turns, and a blade rolls to bring its edge to the front. */
const WRIST = 80 * DEG;
const TWIST = 100 * DEG;
const ROLL = 125 * DEG;
/** Ankle to the ball of her foot, and the height of the ball. */
const BALL = 0.125;
const BALL_UP = 0.02;

/** Rotation: bend forward, turn left, lean left. */
export function bodyTurn(bend: number, turn: number, lean: number, out: Quaternion): Quaternion {
  return out
    .setFromAxisAngle(Y, turn * DEG)
    .multiply(_q.setFromAxisAngle(X, bend * DEG))
    .multiply(_q.setFromAxisAngle(Z, -lean * DEG));
}

/** Her palm, from the finger bones at rest: where it is, where it faces, where the fingers point. */
export interface Palm {
  /** Palm centre in the space of the hand bone. */
  center: Vector3;
  /** Out of the palm. */
  face: Vector3;
  fingers: Vector3;
}

export function readPalm(sk: Skeleton, side: Side): Palm {
  const at = (n: string) => sk.restPos[sk.index(`${n}_01_${side}`)];
  const fingers = at('middle').clone().normalize();
  const across = at('pinky').clone().sub(at('index')).normalize();
  const face = new Vector3().crossVectors(fingers, across);
  if (side === 'l') face.negate();
  face.normalize();
  const center = at('middle').clone().multiplyScalar(0.72);
  return { center, face, fingers };
}

/** The plane a blade cuts in, and how much that matters right now. */
export interface Cut {
  normal: Vector3;
  weight: number;
}

/** How a weapon lies in a closed hand, in the space of the hand bone. */
export interface Grip {
  /** From the pommel towards the point. */
  axis: Vector3;
  /** Side of the cutting edge. */
  edge: Vector3;
  center: Vector3;
}

export function readGrip(sk: Skeleton, side: Side): Grip {
  const palm = readPalm(sk, side);
  const at = (n: string) => sk.restPos[sk.index(`${n}_01_${side}`)];
  const across = at('index').clone().sub(at('pinky')).normalize();
  // Held in a fist, a blade leans a little towards the knuckles.
  const axis = across.addScaledVector(palm.fingers, 0.32).normalize();
  const edge = palm.fingers.clone().addScaledVector(axis, -palm.fingers.dot(axis)).normalize();
  return { axis, edge, center: palm.center.clone().addScaledVector(palm.face, 0.026) };
}

/** Ankle position and rotation of a planted foot. The heel lifts around the ball of the foot. */
export function footAt(x: number, z: number, yaw: number, heel: number, pos: Vector3, rot: Quaternion): void {
  const p = heel * DEG;
  const up = ANKLE - BALL_UP;
  const back = BALL * Math.cos(p) - up * Math.sin(p);
  const ahead = BALL - back;
  pos.set(x + Math.sin(yaw * DEG) * ahead, BALL_UP + BALL * Math.sin(p) + up * Math.cos(p), z + Math.cos(yaw * DEG) * ahead);
  rot.setFromAxisAngle(Y, yaw * DEG).multiply(_q.setFromAxisAngle(X, p));
}

/**
 * Where her joints were a moment ago, left and right: how far a blade is rolled, a forearm wants to turn and is turned
 * (rad), and which way a knee points. `dt` is how long ago that was (s). A joint at the end of its range has to go back
 * through the middle, it never changes sides in one picture.
 */
export interface Joints {
  dt: number;
  roll: [number, number];
  want: [number, number];
  turn: [number, number];
  knee: [Vector3, Vector3];
}
export const newJoints = (): Joints => ({ dt: Infinity, roll: [0, 0], want: [0, 0], turn: [0, 0], knee: [new Vector3(), new Vector3()] });
/** Fastest a forearm turns around itself, and a knee around the leg (rad/s). */
const FOREARM = 34;
const KNEES = 16;
/** The same angle, or a full turn further if that is where it was a moment ago. Well past the other end it lets go. */
function onFrom(angle: number, last: number): number {
  const on = last + wrapAngle(angle - last);
  return Math.abs(on) > Math.PI * 1.35 ? angle : on;
}

/** Writes key pose channels onto the skeleton. Fingers, face and cloth stay as they are in `out`. */
export class Poser {
  private readonly sk: Skeleton;
  private readonly arms: Record<Side, { upper: Quaternion; fore: Quaternion }>;

  constructor(sk: Skeleton) {
    this.sk = sk;
    // Her rest pose is an A with bent elbows. These bring the arm to hang straight, palm to the thigh.
    const make = (side: Side) => {
      const { b } = sk;
      const upper = new Quaternion().setFromUnitVectors(_palm.copy(sk.restPos[b[`lowerarm_${side}`]]).normalize(), DOWN);
      const fore = new Quaternion().setFromUnitVectors(_palm.copy(sk.restPos[b[`hand_${side}`]]).normalize(), DOWN);
      const face = readPalm(sk, side).face.applyQuaternion(fore);
      const inward = side === 'l' ? -1 : 1;
      const off = Math.atan2(inward, 0) - Math.atan2(face.x, face.z);
      fore.premultiply(_q.setFromAxisAngle(Y, off));
      return { upper, fore };
    };
    this.arms = { l: make('l'), r: make('r') };
  }

  write(ch: Float32Array, out: Pose): void {
    const { b } = this.sk;
    out.rot[b.root].identity();
    out.pos[b.root].copy(this.sk.restPos[b.root]);
    out.pos[b.pelvis].set(ch[0], ch[1], ch[2] + this.sk.restPos[b.pelvis].z);
    bodyTurn(ch[3], ch[4], ch[5], out.rot[b.pelvis]);
    bodyTurn(ch[6] * 0.28, ch[7] * 0.28, ch[8] * 0.28, out.rot[b.spine_01]);
    bodyTurn(ch[6] * 0.36, ch[7] * 0.36, ch[8] * 0.36, out.rot[b.spine_02]);
    bodyTurn(ch[6] * 0.36, ch[7] * 0.36, ch[8] * 0.36, out.rot[b.spine_03]);
    bodyTurn(ch[9] * 0.45, ch[10] * 0.45, ch[11] * 0.45, out.rot[b.neck_01]);
    bodyTurn(ch[9] * 0.55, ch[10] * 0.55, ch[11] * 0.55, out.rot[b.head]);
    this.arm('l', ch, 12, out);
    this.arm('r', ch, 17, out);
    this.leg('l', ch, 22, out);
    this.leg('r', ch, 27, out);
  }

  /** Bends her back in two halves, over what `write` made of it. The joint in the middle belongs to both. */
  bend(bend: Float32Array, weight: number, out: Pose): void {
    if (weight <= 0) return;
    const { b } = this.sk;
    const [l0, l1, l2, h0, h1, h2] = bend;
    for (const [bone, l, h] of [[b.spine_01, 0.6, 0], [b.spine_02, 0.4, 0.33], [b.spine_03, 0, 0.67]] as const) {
      out.rot[bone].slerp(bodyTurn(l0 * l + h0 * h, l1 * l + h1 * h, l2 * l + h2 * h, _u), weight);
    }
  }

  /** Only the arms, for a pose whose body comes from somewhere else. */
  writeArms(ch: Float32Array, out: Pose): void {
    this.arm('l', ch, 12, out);
    this.arm('r', ch, 17, out);
  }

  private arm(side: Side, ch: Float32Array, o: number, out: Pose): void {
    const { b } = this.sk;
    const s = side === 'l' ? 1 : -1;
    const [swing, away, twist, elbow, palm] = [ch[o], ch[o + 1], ch[o + 2], ch[o + 3], ch[o + 4]];
    // The collarbone rises with the arm.
    const rise = clamp((swing - 60) * 0.2, 0, 24) + clamp(away * 0.14, 0, 16);
    const reach = clamp(swing * 0.09, -6, 9);
    const collar = out.rot[b[`clavicle_${side}`]].setFromAxisAngle(Z, s * rise * DEG).multiply(_q.setFromAxisAngle(Y, -s * reach * DEG));

    _u.setFromAxisAngle(X, -swing * DEG)
      .multiply(_q.setFromAxisAngle(Z, s * away * DEG))
      .multiply(_q.setFromAxisAngle(Y, s * twist * DEG));
    const cal = this.arms[side];
    _f.copy(_u)
      .multiply(_q.setFromAxisAngle(X, -elbow * DEG))
      .multiply(_q.setFromAxisAngle(Y, -s * palm * DEG))
      .multiply(cal.fore);
    _u.multiply(cal.upper);
    const upper = out.rot[b[`upperarm_${side}`]].copy(collar).invert().multiply(_u);
    out.rot[b[`lowerarm_${side}`]].copy(_u).invert().multiply(_f);
    out.rot[b[`hand_${side}`]].identity();
    upper.normalize();
  }

  /**
   * What feet do by themselves under moving hips: they turn on the ball when the hips turn further than
   * the leg can, and the heel comes up when the leg gets too short. Changes the spots in `ch`.
   * Needs `model` solved.
   */
  pivot(ch: Float32Array, model: ModelSpace, amount: number, lift: readonly [number, number]): void {
    const { b, restPos } = this.sk;
    const reach = (restPos[b.calf_l].length() + restPos[b.foot_l].length()) * 0.98;
    for (const k of [0, 1] as const) {
      const o = FOOT + k * 4;
      const out = k === 0 ? 1 : -1;
      const yaw = ch[o + 2];
      let open = (yaw - ch[4]) * out;
      open -= 360 * Math.round(open / 360);
      // A hip opens about 60 degrees to the outside and 15 to the inside.
      const over = Math.abs(open) > 130 ? 0 : open > 60 ? open - 60 : open < -15 ? open + 15 : 0;
      const turn = -out * over * amount;
      const [a0, a1] = [yaw * DEG, (yaw + turn) * DEG];
      ch[o] += BALL * (Math.sin(a0) - Math.sin(a1));
      ch[o + 1] += BALL * (Math.cos(a0) - Math.cos(a1));
      ch[o + 2] += turn;
      let heel = ch[o + 3] + Math.min(16, Math.abs(turn) * 0.4);
      const hip = model.pos[k === 0 ? b.thigh_l : b.thigh_r];
      for (let i = 0; i < 4; i++) {
        footAt(ch[o], ch[o + 1], ch[o + 2], heel, _goal, _f);
        _goal.y += lift[k];
        const far = _goal.distanceTo(hip) - reach;
        if (far <= 0 || heel > 62) break;
        heel += Math.min(18, (far / BALL / DEG) * 0.9);
      }
      ch[o + 3] = lerp(ch[o + 3], Math.min(heel, 64), amount);
    }
  }

  /**
   * Bends the legs until the soles stand where the keys want them. `weight` is per foot: 0 keeps the
   * leg angles of the pose, for kicks. Leaves `model` solved.
   */
  stand(ch: Float32Array, out: Pose, model: ModelSpace, weight: readonly [number, number], lift: readonly [number, number] = [0, 0], joints: Joints | null = null): void {
    const { b } = this.sk;
    model.solve(out);
    for (const k of [0, 1] as const) {
      const [thigh, calf, foot] = k === 0 ? [b.thigh_l, b.calf_l, b.foot_l] : [b.thigh_r, b.calf_r, b.foot_r];
      if (weight[k] <= 0) {
        joints?.knee[k].set(0, 0, 1).applyQuaternion(model.rot[thigh]).applyQuaternion(_q.copy(model.rot[b.pelvis]).invert());
        continue;
      }
      const o = FOOT + k * 4;
      footAt(ch[o], ch[o + 1], ch[o + 2], ch[o + 3], _goal, _f);
      _goal.y += lift[k];
      const was = _u.copy(model.rot[foot]);
      this.target.position.copy(model.pos[foot]).lerp(_goal, weight[k]);
      // Knees follow the toes, or the thigh once the foot is free.
      _palm.set(Math.sin(ch[o + 2] * DEG), 0.1, Math.cos(ch[o + 2] * DEG));
      this.target.pole = _knee.set(0, 0, 1).applyQuaternion(model.rot[thigh]).lerp(_palm, weight[k]);
      if (joints) this.turnKnee(joints, k, model, model.pos[thigh], this.target.position);
      solveLimb(this.sk, out, model, thigh, calf, foot, this.target);
      setModelRotation(this.sk, out, model, foot, was.slerp(_f, weight[k]));
    }
  }

  /**
   * Turns forearms and wrists until the blades point where the keys want them. In a cut the edge
   * goes first: `cuts` holds the plane each blade swings in. Needs `model` solved.
   * `joints` has where they were a moment ago and gets what they are now.
   */
  aimBlades(ch: Float32Array, out: Pose, model: ModelSpace, grips: readonly [Grip, Grip], cuts: readonly [Cut, Cut] | null = null, joints: Joints | null = null): void {
    const { b, restPos } = this.sk;
    for (const k of [0, 1] as const) {
      const o = BLADE + k * 3;
      const axis = _goal.set(ch[o], ch[o + 1], ch[o + 2]);
      const strength = clamp(axis.length() * 1.5, 0, 1);
      if (strength < 0.01) continue;
      axis.normalize();
      const [fore, hand] = k === 0 ? [b.lowerarm_l, b.hand_l] : [b.lowerarm_r, b.hand_r];
      const aim = _f.identity().slerp(_q.setFromUnitVectors(_palm.copy(grips[k].axis).applyQuaternion(model.rot[hand]), axis), strength).multiply(model.rot[hand]);
      const cut = cuts?.[k];
      if (cut && cut.weight > 0) {
        const edge = _palm.copy(grips[k].edge).applyQuaternion(aim);
        const want = _knee.crossVectors(cut.normal, axis);
        if (want.lengthSq() > 0.02) {
          let roll = Math.atan2(_side.crossVectors(edge, want).dot(axis), edge.dot(want));
          if (joints) roll = joints.roll[k] = onFrom(roll, joints.roll[k]);
          aim.premultiply(_q.setFromAxisAngle(axis, clamp(roll, -ROLL, ROLL) * cut.weight * strength));
        }
      }
      // The forearm takes over what turns around its own length, the wrist only bends as far as a wrist does.
      const along = _palm.copy(restPos[hand]).normalize();
      const bent = _u.copy(model.rot[fore]).invert().multiply(aim);
      if (bent.w < 0) bent.set(-bent.x, -bent.y, -bent.z, -bent.w);
      let full = 2 * Math.atan2(bent.x * along.x + bent.y * along.y + bent.z * along.z, bent.w);
      if (joints) full = joints.want[k] = onFrom(full, joints.want[k]);
      let turn = clamp(full, -TWIST, TWIST);
      if (joints) turn = joints.turn[k] = clamp(turn, joints.turn[k] - FOREARM * joints.dt, joints.turn[k] + FOREARM * joints.dt);
      bent.multiply(_q.setFromAxisAngle(along, -full));
      const angle = 2 * Math.acos(clamp(Math.abs(bent.w), 0, 1));
      if (angle > WRIST) bent.slerp(_q.identity(), 1 - WRIST / angle);
      bent.multiply(_q.setFromAxisAngle(along, turn));
      const goal = _f.copy(model.rot[fore]).multiply(bent);
      setModelRotation(this.sk, out, model, fore, _u.copy(model.rot[fore]).multiply(_q.setFromAxisAngle(along, turn * 0.55)));
      setModelRotation(this.sk, out, model, hand, goal);
    }
  }

  /** The knee goes around the line from hip to foot, and never faster than a knee can. It is remembered as her hips see it. Works on `_knee`. */
  private turnKnee(joints: Joints, k: 0 | 1, model: ModelSpace, hip: Vector3, foot: Vector3): void {
    const hips = model.rot[this.sk.b.pelvis];
    const along = _side.subVectors(foot, hip).normalize();
    const flat = (v: Vector3) => v.addScaledVector(along, -v.dot(along));
    const was = flat(_was.copy(joints.knee[k]).applyQuaternion(hips));
    flat(_knee);
    if (was.length() > 0.15 && _knee.lengthSq() > 1e-6 && joints.dt < Infinity) {
      const off = Math.atan2(_around.crossVectors(was, _knee).dot(along), was.dot(_knee));
      const most = KNEES * joints.dt;
      if (Math.abs(off) > most) _knee.copy(was).applyQuaternion(_q.setFromAxisAngle(along, Math.sign(off) * most));
    }
    joints.knee[k].copy(_knee.normalize()).applyQuaternion(_q.copy(hips).invert());
  }

  private readonly target: LimbTarget = { position: new Vector3(), pole: null, hinge: X };

  private leg(side: Side, ch: Float32Array, o: number, out: Pose): void {
    const { b } = this.sk;
    const s = side === 'l' ? 1 : -1;
    out.rot[b[`thigh_${side}`]]
      .setFromAxisAngle(X, -ch[o] * DEG)
      .multiply(_q.setFromAxisAngle(Z, s * ch[o + 1] * DEG))
      .multiply(_q.setFromAxisAngle(Y, s * ch[o + 2] * DEG));
    out.rot[b[`calf_${side}`]].setFromAxisAngle(X, ch[o + 3] * DEG);
    out.rot[b[`foot_${side}`]].setFromAxisAngle(X, ch[o + 4] * DEG);
  }
}
