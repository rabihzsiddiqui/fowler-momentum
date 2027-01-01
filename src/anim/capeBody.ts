import { type Object3D, Quaternion, Vector3 } from 'three';
import { TAU, smoothstep } from '../core/math';
import type { ModelSpace, Pose, Skeleton } from './skeleton';
import { type ClothPoints, readClothPoints } from './skirtMesh';

type V = readonly [x: number, y: number, z: number];
const O: V = [0, 0, 0];

/**
 * Her body as the cape feels it: rounded sticks between places on two bones, with offsets as the bones stand at
 * rest. Offsets and radii (m) are measured on the model. Parts named `_l` get a twin on the right.
 */
const PARTS: readonly (readonly [from: string, a: V, to: string, b: V, radius: number])[] = [
  // With her hair
  ['head', [0, 0.03, -0.01], 'head', [0, 0.085, -0.008], 0.135],
  ['neck_01', [0, 0, 0.002], 'head', O, 0.045],
  // Shoulder blades, and the line from the neck to the shoulder
  ['spine_03', [0.055, 0.07, -0.011], 'spine_03', [0.055, 0.168, -0.011], 0.073],
  ['clavicle_l', [0, -0.008, -0.022], 'upperarm_l', O, 0.057],
  ['spine_01', [0.03, 0.045, 0.06], 'spine_03', [0.03, 0.02, 0.04], 0.08],
  ['pelvis', [0.045, -0.022, -0.002], 'spine_01', [0.04, 0, 0.04], 0.077],
  ['thigh_l', O, 'calf_l', O, 0.082],
  ['calf_l', O, 'foot_l', O, 0.062],
  ['foot_l', [0, -0.02, 0], 'foot_l', [0.004, -0.09, 0.09], 0.042],
  // A bit more than they are, because a thin elbow fits between the threads
  ['upperarm_l', O, 'lowerarm_l', O, 0.056],
  ['lowerarm_l', O, 'hand_l', O, 0.044],
  ['hand_l', O, 'middle_02_l', O, 0.036],
];

interface Stick {
  a: number;
  b: number;
  atA: Vector3;
  atB: Vector3;
  /** Knee of the leg it belongs to, or -1. */
  knee: number;
}

const _q = new Quaternion();
const _v = new Vector3();
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();

/** Moves with the final pose. All places are relative to where she stands, but not turned with her. */
export class CapeBody {
  readonly count: number;
  readonly radius: Float64Array;
  /** Both ends of every stick, six numbers each: now, and in the last picture. */
  readonly now: Float64Array;
  readonly before: Float64Array;
  private readonly full: Float64Array;
  private readonly sticks: Stick[] = [];
  private readonly sk: Skeleton;

  constructor(sk: Skeleton) {
    const radius: number[] = [];
    const add = (from: string, a: V, to: string, b: V, r: number) => {
      const knee = /^(thigh|calf|foot)/.test(from) ? sk.index(`calf${from.slice(-2)}`) : -1;
      this.sticks.push({ a: sk.index(from), b: sk.index(to), atA: new Vector3(...a), atB: new Vector3(...b), knee });
      radius.push(r);
    };
    const flip = (p: V): V => [-p[0], p[1], p[2]];
    const twin = (n: string) => n.replace(/_l$/, '_r');
    for (const [from, a, to, b, r] of PARTS) {
      add(from, a, to, b, r);
      if (twin(from) !== from || a[0]) add(twin(from), flip(a), twin(to), flip(b), r);
    }
    this.count = radius.length;
    this.radius = Float64Array.from(radius);
    this.full = Float64Array.from(radius);
    this.sk = sk;
    this.now = new Float64Array(this.count * 6);
    this.before = new Float64Array(this.count * 6);
  }

  update(model: ModelSpace, rotation: Quaternion): void {
    this.before.set(this.now);
    const { pelvis } = this.sk.b;
    _q.copy(model.rot[pelvis]).invert();
    for (let i = 0; i < this.count; i++) {
      const s = this.sticks[i];
      // A knee above her hips is in front of her. Tricks and steps can pull one through her back for a moment, and
      // that must not throw the cape over her head.
      if (s.knee >= 0) this.radius[i] = this.full[i] * (1 - smoothstep(-0.2, -0.05, _v.subVectors(model.pos[s.knee], model.pos[pelvis]).applyQuaternion(_q).y));
      _v.copy(s.atA).applyQuaternion(model.rot[s.a]).add(model.pos[s.a]).applyQuaternion(rotation).toArray(this.now, i * 6);
      _v.copy(s.atB).applyQuaternion(model.rot[s.b]).add(model.pos[s.b]).applyQuaternion(rotation).toArray(this.now, i * 6 + 3);
    }
  }
}

/** Levels from above her waist to the hem of the skirt, and directions around her. */
const LEVELS = 13;
const AROUND = 32;
/** It starts this far above her waist (m), because a knee or a jump lifts the cloth that high. */
export const TOP = 0.14;
/** Points of the drawn skirt, and how far each one counts (m). */
const POINTS = 360;
const NEAR = 0.05;

/** The skirt as a table: how far it reaches from the middle, by height and direction. The cape lies on top of it. */
export class SkirtShape {
  /** Waist, and the directions down the skirt, to the left of her and to her back. */
  readonly o = new Vector3();
  readonly down = new Vector3();
  readonly left = new Vector3();
  readonly back = new Vector3();
  private readonly table = new Float64Array(LEVELS * AROUND);
  private step = 0.1;
  private readonly columns: number[][] = [];
  private readonly angle: Float64Array;
  private readonly reach: Float64Array;
  private readonly points: Vector3[];
  private readonly drawn: ClothPoints;

  constructor(
    private readonly sk: Skeleton,
    scene: Object3D,
  ) {
    this.drawn = readClothPoints(scene, sk, POINTS, -1);
    const byColumn = new Map<number, { index: number; along: number }[]>();
    for (const g of sk.garment) if (g.kind === 'skirt') byColumn.set(g.column, [...(byColumn.get(g.column) ?? []), g]);
    // Columns run around her from the back over her left.
    for (const [, rows] of [...byColumn].sort((a, b) => a[0] - b[0])) this.columns.push(rows.sort((a, b) => a.along - b.along).map((r) => r.index));
    this.angle = new Float64Array(this.columns.length);
    this.reach = new Float64Array(this.columns.length);
    this.points = sk.names.map(() => new Vector3());
  }

  update(pose: Pose, model: ModelSpace, rotation: Quaternion): void {
    const { columns, points, o, down, left, back } = this;
    const n = columns.length;
    const pelvis = this.sk.b.pelvis;
    _q.multiplyQuaternions(rotation, model.rot[pelvis]);
    o.set(0, 0, 0);
    _v.set(0, 0, 0);
    const base = _x.copy(model.pos[pelvis]).applyQuaternion(rotation);
    for (const c of columns) {
      for (const i of c) points[i].copy(pose.pos[i]).applyQuaternion(_q).add(base);
      o.addScaledVector(points[c[0]], 1 / n);
      _v.addScaledVector(points[c[c.length - 1]], 1 / n);
    }
    down.subVectors(_v, o).normalize();
    left.set(1, 0, 0).applyQuaternion(_q);
    left.addScaledVector(down, -left.dot(down)).normalize();
    back.crossVectors(down, left).normalize();
    if (back.dot(_y.set(0, 0, -1).applyQuaternion(_q)) < 0) back.negate();

    let deep = 0;
    for (const c of columns) for (const i of c) deep = Math.max(deep, _v.subVectors(points[i], o).dot(down));
    this.step = Math.max(0.02, (deep + TOP) / (LEVELS - 1));
    for (let l = 0; l < LEVELS; l++) {
      const h = l * this.step - TOP;
      if (h < 0) {
        this.table.fill(0, l * AROUND, (l + 1) * AROUND);
        continue;
      }
      for (let c = 0; c < n; c++) {
        const col = columns[c];
        let k = 0;
        while (k < col.length - 2 && _v.subVectors(points[col[k + 1]], o).dot(down) < h) k++;
        const a = _y.subVectors(points[col[k]], o);
        const b = _z.subVectors(points[col[k + 1]], o);
        const ha = a.dot(down);
        const hb = b.dot(down);
        const t = Math.min(1.15, Math.max(0, (h - ha) / Math.max(1e-3, hb - ha)));
        a.lerp(b, t);
        // Below its hem a column is not there.
        const gone = Math.max(0, h - Math.max(ha, hb) - 0.02) / 0.06;
        const x = a.dot(left);
        const z = a.dot(back);
        const own = (c / n) * TAU;
        let turn = Math.atan2(x, z) - own;
        turn -= Math.round(turn / TAU) * TAU;
        this.angle[c] = own + Math.min(0.24, Math.max(-0.24, turn));
        this.reach[c] = Math.hypot(x, z) * Math.max(0, 1 - gone);
      }
      for (let j = 0; j < AROUND; j++) {
        const at = (j / AROUND) * TAU;
        let c = Math.min(n - 1, Math.floor((at / TAU) * n) + 1);
        while (c >= 0 && this.angle[c] > at) c--;
        const d = (c + 1) % n;
        const from = c < 0 ? this.angle[n - 1] - TAU : this.angle[c];
        const to = c < 0 ? this.angle[0] : c + 1 < n ? this.angle[d] : this.angle[0] + TAU;
        const t = Math.min(1, Math.max(0, (at - from) / Math.max(1e-3, to - from)));
        this.table[l * AROUND + j] = this.reach[c < 0 ? n - 1 : c] * (1 - t) + this.reach[c < 0 ? 0 : d] * t;
      }
    }
    this.cover(pose, model, rotation);
  }

  /** Bones only tell roughly where the cloth is. Where the drawn skirt reaches out further than they do, it counts. */
  private cover(pose: Pose, model: ModelSpace, rotation: Quaternion): void {
    const { bone, weight, local } = this.drawn;
    const { o, down, left, back, table, step } = this;
    const { bodyCount, b } = this.sk;
    const base = _x.copy(model.pos[b.pelvis]).applyQuaternion(rotation);
    for (let i = 0; i < POINTS; i++) {
      _v.set(0, 0, 0);
      for (let j = i * 4; j < i * 4 + 4; j++) {
        if (weight[j] < 1e-3) continue;
        const k = bone[j];
        _y.fromArray(local, j * 3);
        // Bones of the skirt are given in the space of her hips.
        if (k >= bodyCount) _y.applyQuaternion(pose.rot[k]).add(pose.pos[k]).applyQuaternion(_q).add(base);
        else _y.applyQuaternion(model.rot[k]).add(model.pos[k]).applyQuaternion(rotation);
        _v.addScaledVector(_y, weight[j]);
      }
      _v.sub(o);
      const h = _v.dot(down) + TOP;
      const x = _v.dot(left);
      const z = _v.dot(back);
      const r = Math.sqrt(x * x + z * z);
      const angle = Math.atan2(x, z);
      const wide = Math.min(Math.PI / 4, NEAR / Math.max(0.05, r));
      const from = Math.ceil(((angle - wide) / TAU) * AROUND);
      const to = Math.floor(((angle + wide) / TAU) * AROUND);
      for (let l = Math.max(0, Math.ceil((h - NEAR) / step)); l < LEVELS && l * step <= h + NEAR; l++) {
        for (let j = from; j <= to; j++) {
          const c = l * AROUND + ((j + AROUND) % AROUND);
          if (table[c] < r) table[c] = r;
        }
      }
    }
  }

  /** How far the skirt reaches out, `h` below the waist and in the direction `angle` from her back over her left. */
  at(h: number, angle: number): number {
    const u = (h + TOP) / this.step;
    const l = Math.floor(u);
    if (l < 0 || l >= LEVELS - 1) return 0;
    let v = (angle / TAU) * AROUND;
    if (v < 0) v += AROUND;
    const j = Math.floor(v) % AROUND;
    const k = (j + 1) % AROUND;
    const a = u - l;
    const b = v - Math.floor(v);
    const t = this.table;
    return (t[l * AROUND + j] * (1 - b) + t[l * AROUND + k] * b) * (1 - a) + (t[(l + 1) * AROUND + j] * (1 - b) + t[(l + 1) * AROUND + k] * b) * a;
  }
}
