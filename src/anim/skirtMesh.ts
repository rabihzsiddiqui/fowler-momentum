import { type BufferAttribute, Matrix4, type Object3D, type SkinnedMesh, Vector3 } from 'three';
import type { Skeleton } from './skeleton';

/** Points of the drawn skirt, spread evenly over it, with the bones that carry them. */
export interface ClothPoints {
  count: number;
  /** Four bones, four weights and four places in the space of those bones, for each point. */
  bone: Int16Array;
  weight: Float32Array;
  local: Float32Array;
  /** Direction away from her, seen from above. */
  outX: Float32Array;
  outZ: Float32Array;
}

/** Thickness of one leg bone: the middle and the radius of a slice at even steps from joint to joint. */
export interface LegShape {
  from: number;
  to: number;
  /** Two directions across the leg, in the space of the bone. */
  side: Vector3;
  front: Vector3;
  /** Across, across, radius for each slice. */
  slices: Float32Array;
}
export const SLICES = 9;

const CLOTH = ['Skirt', 'Skirt_Gold_Trim'];
const BODY = ['Bodice', 'Boots'];
const FOOT = 0.042;

const _m = new Matrix4();

/** Visits every vertex with its bones in the numbering of the skeleton. `place` gives it in the space of one of them. */
function eachVertex(scene: Object3D, names: string[], sk: Skeleton, visit: (at: Vector3, bones: number[], weights: number[], place: (k: number) => Vector3) => void): void {
  const p = new Vector3();
  const q = new Vector3();
  const bones = [0, 0, 0, 0];
  const weights = [0, 0, 0, 0];
  for (const name of names) {
    const mesh = scene.getObjectByName(name) as SkinnedMesh;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes as Record<string, BufferAttribute>;
    const toSkeleton = mesh.skeleton.bones.map((b) => sk.names.indexOf(b.name));
    const into = mesh.skeleton.boneInverses.map((m) => _m.multiplyMatrices(m, mesh.bindMatrix).clone());
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += weights[k] = skinWeight.getComponent(i, k);
      for (let k = 0; k < 4; k++) {
        bones[k] = toSkeleton[skinIndex.getComponent(i, k)];
        weights[k] /= sum;
      }
      const at = q.copy(p).applyMatrix4(mesh.bindMatrix);
      visit(at, bones, weights, (k) => p.clone().applyMatrix4(into[skinIndex.getComponent(i, k)]));
    }
  }
}

/** Picks points of the skirt so that each new one is the furthest from all others. `least` is the share of cloth in them. */
export function readClothPoints(scene: Object3D, sk: Skeleton, count: number, least = 0.6): ClothPoints {
  const all: { at: Vector3; bones: number[]; weights: number[]; local: Vector3[]; far: number }[] = [];
  eachVertex(scene, CLOTH, sk, (at, bones, weights, place) => {
    const cloth = bones.reduce((sum, b, k) => sum + (b >= sk.bodyCount ? weights[k] : 0), 0);
    // What hangs from the belt moves with the body and cannot be pushed.
    if (cloth > least) all.push({ at: at.clone(), bones: [...bones], weights: [...weights], local: bones.map((_, k) => place(k)), far: Infinity });
  });
  const out: ClothPoints = {
    count,
    bone: new Int16Array(count * 4),
    weight: new Float32Array(count * 4),
    local: new Float32Array(count * 12),
    outX: new Float32Array(count),
    outZ: new Float32Array(count),
  };
  let next = all.reduce((a, b) => (b.at.y < a.at.y ? b : a));
  for (let i = 0; i < count; i++) {
    const v = next;
    out.bone.set(v.bones, i * 4);
    out.weight.set(v.weights, i * 4);
    v.local.forEach((p, k) => p.toArray(out.local, i * 12 + k * 3));
    const r = Math.hypot(v.at.x, v.at.z);
    out.outX[i] = v.at.x / r;
    out.outZ[i] = v.at.z / r;
    v.far = 0;
    for (const o of all) {
      o.far = Math.min(o.far, o.at.distanceToSquared(v.at));
      if (o.far > next.far) next = o;
    }
  }
  return out;
}

/** Reads how thick her legs are from the drawn body. Feet are taken as a plain rod from ankle to toes. */
export function readLegs(scene: Object3D, sk: Skeleton): LegShape[] {
  const { b } = sk;
  const legs = [[b.thigh_l, b.calf_l], [b.calf_l, b.foot_l], [b.thigh_r, b.calf_r], [b.calf_r, b.foot_r]].map(([from, to]) => {
    const along = sk.restPos[to].clone().normalize();
    const side = new Vector3(1, 0, 0).addScaledVector(along, -along.x).normalize();
    return { from, to, along, length: sk.restPos[to].length(), side, front: new Vector3().crossVectors(along, side), points: Array.from({ length: SLICES }, () => [] as [number, number][]) };
  });
  eachVertex(scene, BODY, sk, (_, bones, weights, place) => {
    for (const leg of legs) {
      const k = bones.findIndex((x, i) => x === leg.from && weights[i] > 0.45);
      if (k < 0) continue;
      const p = place(k);
      const s = Math.round((p.dot(leg.along) / leg.length) * (SLICES - 1));
      if (s >= 0 && s < SLICES) leg.points[s].push([p.dot(leg.side), p.dot(leg.front)]);
    }
  });
  return legs.map(({ from, to, side, front, points }) => {
    const slices = new Float32Array(SLICES * 3);
    points.forEach((ring, s) => {
      if (ring.length < 6) {
        // The hip has no skin of its own under the skirt. It is as thick as the slice below.
        return;
      }
      const [x, y] = [0, 1].map((k) => (Math.min(...ring.map((p) => p[k])) + Math.max(...ring.map((p) => p[k]))) / 2);
      const far = ring.map((p) => Math.hypot(p[0] - x, p[1] - y)).sort((p, q) => p - q);
      slices.set([x, y, far[Math.floor(far.length * 0.9)]], s * 3);
    });
    for (let s = SLICES - 2; s >= 0; s--) if (!slices[s * 3 + 2]) slices.copyWithin(s * 3, s * 3 + 3, s * 3 + 6);
    for (let s = 1; s < SLICES; s++) if (!slices[s * 3 + 2]) slices.copyWithin(s * 3, s * 3 - 3, s * 3);
    return { from, to, side, front, slices };
  });
}

/** Toes in the space of the foot bone. */
export function readToes(scene: Object3D, sk: Skeleton): [Vector3, Vector3] {
  const toes: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  const far = [0, 0];
  eachVertex(scene, ['Boots'], sk, (_, bones, weights, place) => {
    ([sk.b.foot_l, sk.b.foot_r] as const).forEach((foot, side) => {
      const k = bones.findIndex((x, i) => x === foot && weights[i] > 0.6);
      if (k < 0) return;
      const p = place(k);
      if (p.length() > far[side]) {
        far[side] = p.length();
        toes[side].copy(p).multiplyScalar(1 - FOOT / p.length());
      }
    });
  });
  return toes;
}
export const FOOT_RADIUS = FOOT;
