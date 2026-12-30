import { Quaternion, Vector3 } from 'three';
import { DEG, clamp } from '../core/math';
import type { Pose, Side, Skeleton } from './skeleton';

type V3 = readonly [number, number, number];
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
}

const PARTS = [
  ['pelvis', 3], ['turn', 3], ['spine', 3], ['head', 3], ['armL', 5], ['armR', 5], ['legL', 5], ['legR', 5],
] as const;
const CHANNELS = 32;
const STAND: Required<Omit<Key, 't'>> = {
  pelvis: [0, 0.96, 0],
  turn: [0, 0, 0],
  spine: [0, 0, 0],
  head: [0, 0, 0],
  armL: [5, 10, 0, 20, 0],
  armR: [5, 10, 0, 20, 0],
  legL: [5, 3, 0, 10, 0],
  legR: [5, 3, 0, 10, 0],
};

/** Key poses turned into smooth curves. */
export class Move {
  private readonly times: number[];
  private readonly values: Float32Array[];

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
          else v = at(before) + ((k.t - keys[before].t) / (keys[after].t - keys[before].t)) * (at(after) - at(before));
          this.values[i][c] = v;
        });
      }
    }
  }

  get end(): number {
    return this.times[this.times.length - 1];
  }

  /** Smooth curve through the keys that never swings past them. */
  sample(t: number, out: Float32Array): Float32Array {
    const T = this.times;
    const V = this.values;
    const last = T.length - 1;
    if (t <= T[0] || last === 0) return out.set(V[0]), out;
    if (t >= T[last]) return out.set(V[last]), out;
    let i = 0;
    while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i];
    const u = (t - T[i]) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    for (let c = 0; c < CHANNELS; c++) {
      const a = V[i][c];
      const b = V[i + 1][c];
      const m0 = slope(T, V, i, c) * h;
      const m1 = slope(T, V, i + 1, c) * h;
      out[c] = (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b + (u3 - u2) * m1;
    }
    return out;
  }
}

/** Monotone tangent: flat at turning points, so a key is never overshot. */
function slope(T: number[], V: Float32Array[], i: number, c: number): number {
  if (i === 0 || i === T.length - 1) return 0;
  const a = (V[i][c] - V[i - 1][c]) / (T[i] - T[i - 1]);
  const b = (V[i + 1][c] - V[i][c]) / (T[i + 1] - T[i]);
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
}

export const newChannels = () => new Float32Array(CHANNELS);
export function mixChannels(a: Float32Array, b: Float32Array, w: number): Float32Array {
  for (let i = 0; i < CHANNELS; i++) a[i] += (b[i] - a[i]) * w;
  return a;
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const DOWN = new Vector3(0, -1, 0);
const _q = new Quaternion();
const _u = new Quaternion();
const _f = new Quaternion();
const _palm = new Vector3();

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
