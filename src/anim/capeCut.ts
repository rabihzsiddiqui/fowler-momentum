import { type BufferAttribute, type SkinnedMesh, Vector3 } from 'three';
import type { ModelSpace, Skeleton } from './skeleton';

/** Grid of each half: columns from the middle of her back outwards, rows from the seam down to the hem. */
export const COLS = 8;
export const ROWS = 22;
/** Particles of one half. The left half comes first. */
export const HALF = COLS * ROWS;
/** Rows that are sewn to her suit: the seam itself, and the one that lies on her shoulders. */
export const SEWN = 2;
/** Down to this row the halves are one piece of cloth. */
export const PARTS = 4;

/**
 * The left half of the cape, spread out around her at rest (m, between her feet, she faces +z). Every line runs
 * from the middle of her back to the outer edge. The first lies on the root of her collar, from the nape to the
 * front of her shoulder, the next follow her shoulders and back as the suit was modelled.
 */
const CUT: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 1.437, -0.061], [0.034, 1.448, -0.056], [0.06, 1.46, -0.03], [0.064, 1.453, 0.003], [0.06, 1.431, 0.036]],
  [[0, 1.39, -0.071], [0.048, 1.398, -0.078], [0.088, 1.43, -0.069], [0.11, 1.458, -0.032], [0.102, 1.454, 0.008]],
  [[0.001, 1.325, -0.074], [0.056, 1.333, -0.082], [0.108, 1.36, -0.088], [0.147, 1.405, -0.08], [0.15, 1.449, -0.03]],
  [[0.02, 1.235, -0.08], [0.074, 1.24, -0.095], [0.128, 1.26, -0.104], [0.173, 1.3, -0.11], [0.19, 1.36, -0.094]],
  [[0.08, 1.05, -0.117], [0.14, 1.055, -0.138], [0.195, 1.065, -0.15], [0.242, 1.09, -0.155], [0.275, 1.16, -0.14]],
  [[0.13, 0.82, -0.205], [0.2, 0.82, -0.224], [0.27, 0.83, -0.225], [0.34, 0.85, -0.208], [0.395, 0.91, -0.178]],
  [[0.17, 0.57, -0.275], [0.255, 0.56, -0.29], [0.34, 0.565, -0.283], [0.42, 0.58, -0.258], [0.485, 0.63, -0.22]],
  [[0.23, 0.39, -0.292], [0.305, 0.375, -0.305], [0.38, 0.375, -0.3], [0.45, 0.385, -0.278], [0.505, 0.42, -0.245]],
  [[0.32, 0.25, -0.3], [0.365, 0.235, -0.31], [0.405, 0.23, -0.31], [0.445, 0.235, -0.298], [0.48, 0.25, -0.278]],
];
/** Where the rows of the grid are, in m down from the seam. */
const at = (row: number) => (row === 0 ? 0 : row === 1 ? 0.045 : 0.045 + (row - 1) * 0.0625);
/** Cloth that lies in folds next to the width it covers. It starts below the shoulders. */
const FULL = 1.32;

export const curve = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Smooth curve through a list of points, `u` from 0 to 1. */
export function along(points: readonly Vector3[], u: number, out: Vector3): Vector3 {
  const n = points.length - 1;
  const i = Math.min(n - 1, Math.max(0, Math.floor(u * n)));
  const t = u * n - i;
  const [b, c] = [points[i], points[i + 1]];
  const a = i > 0 ? points[i - 1] : _a.copy(b).multiplyScalar(2).sub(c);
  const d = i < n - 1 ? points[i + 2] : _d.copy(c).multiplyScalar(2).sub(b);
  return out.set(curve(a.x, b.x, c.x, d.x, t), curve(a.y, b.y, c.y, d.y, t), curve(a.z, b.z, c.z, d.z, t));
}
const _a = new Vector3();
const _d = new Vector3();

export interface Cut {
  /** Every particle of the left half in the spread out shape. The right half mirrors it. */
  rest: Vector3[];
  /** Length from the seam to the hem in the middle of a half, and the widest place of the cloth, both as drawn above (m). */
  length: number;
  width: number;
  /** Seam from the front of her left shoulder around the nape to the front of the right one. */
  seam: Vector3[];
}

export function readCut(): Cut {
  const lines = CUT.map((l) => l.map((p) => new Vector3(...p)));
  // How far down each line lies, measured along the middle of the half
  const down = [0];
  for (let i = 1; i < lines.length; i++) down.push(down[i - 1] + lines[i][2].distanceTo(lines[i - 1][2]));
  const last = down[down.length - 1];
  const end = at(ROWS - 1);
  const rest: Vector3[] = [];
  const column = lines.map(() => new Vector3());
  for (let r = 0; r < ROWS; r++) {
    // The first lines are where the suit is, the rest is evenly stretched over the rows.
    const y = r === 0 ? 0 : r === 1 ? down[1] : down[1] + ((at(r) - at(1)) / (end - at(1))) * (last - down[1]);
    let k = 0;
    while (k < down.length - 2 && y > down[k + 1]) k++;
    const u = (k + (y - down[k]) / (down[k + 1] - down[k])) / (down.length - 1);
    for (let c = 0; c < COLS; c++) {
      lines.forEach((l, i) => along(l, c / (COLS - 1), column[i]));
      rest.push(along(column, u, new Vector3()));
    }
  }
  const seam = [...lines[0]].reverse();
  for (const p of lines[0].slice(1)) seam.push(new Vector3(-p.x, p.y, p.z));
  let width = 0;
  for (let r = 0; r < ROWS; r++) width = Math.max(width, across(rest, r) * full(r));
  return { rest, length: last, width, seam };
}

function across(rest: readonly Vector3[], r: number): number {
  let w = 0;
  for (let c = 1; c < COLS; c++) w += rest[r * COLS + c].distanceTo(rest[r * COLS + c - 1]);
  return w;
}

/** How much wider the cloth of a row is than the place it is spread over. */
export function full(row: number): number {
  const t = Math.min(1, Math.max(0, (row - 1) / 6));
  return 1 + (FULL - 1) * t * t * (3 - 2 * t);
}

/** A place on her suit. It moves with the same bones as the cloth of the suit around it. */
export interface Patch {
  bones: number[];
  weights: number[];
  /** The place as each of these bones sees it. */
  local: Vector3[];
}

/** Finds which bones carry a place at rest, from the vertices of the suit next to it. */
export function sew(points: readonly Vector3[], suit: SkinnedMesh, sk: Skeleton): Patch[] {
  const joints = sk.names.map(() => new Vector3());
  for (let i = 0; i < sk.bodyCount; i++) joints[i].copy(sk.restPos[i]).add(sk.parents[i] >= 0 ? joints[sk.parents[i]] : _a.set(0, 0, 0));
  const { position, skinIndex, skinWeight } = suit.geometry.attributes as Record<string, BufferAttribute>;
  const toSkeleton = suit.skeleton.bones.map((b) => sk.names.indexOf(b.name));
  const v = new Vector3();
  const places: Vector3[] = [];
  for (let i = 0; i < position.count; i++) {
    const first = skinIndex.getX(i);
    v.fromBufferAttribute(position, i).applyMatrix4(suit.bindMatrix).applyMatrix4(suit.skeleton.boneInverses[first]);
    places.push(v.clone().add(joints[toSkeleton[first]]));
  }
  return points.map((p) => {
    const share = new Map<number, number>();
    // The nearest vertices count most. The circle grows until there are some.
    for (let reach = 0.03; !share.size; reach *= 2) {
      places.forEach((q, i) => {
        const near = 1 - q.distanceTo(p) / reach;
        if (near <= 0) return;
        for (let k = 0; k < 4; k++) {
          const w = skinWeight.getComponent(i, k) * near * near;
          const bone = toSkeleton[skinIndex.getComponent(i, k)];
          if (w > 0 && bone < sk.bodyCount) share.set(bone, (share.get(bone) ?? 0) + w);
        }
      });
    }
    const best = [...share].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = best.reduce((s, b) => s + b[1], 0);
    return { bones: best.map((b) => b[0]), weights: best.map((b) => b[1] / sum), local: best.map((b) => p.clone().sub(joints[b[0]])) };
  });
}

const _p = new Vector3();
/** Where a patch is now, in the space of the model. */
export function patchAt(s: Patch, model: ModelSpace, out: Vector3): Vector3 {
  out.set(0, 0, 0);
  for (let k = 0; k < s.bones.length; k++) {
    const b = s.bones[k];
    out.addScaledVector(_p.copy(s.local[k]).applyQuaternion(model.rot[b]).add(model.pos[b]), s.weights[k]);
  }
  return out;
}
