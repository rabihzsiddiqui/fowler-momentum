import { type BufferAttribute, type Object3D, type SkinnedMesh, Vector3, Vector4 } from 'three';
import type { ModelSpace, Skeleton } from './skeleton';

/** Outermost points of the body around one bone, in the space of that bone. */
export interface BoneHull {
  bone: number;
  points: Vector3[];
}

const SOLID = ['Hands', 'Head', 'Bodice', 'Boots'];

const DIRECTIONS: Vector3[] = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) DIRECTIONS.push(new Vector3(x, y, z).normalize());

/** The points of a rigid part that stick out furthest, so contact needs no more than a handful of them. */
export function outline(points: Iterable<Vector3>): Vector3[] {
  const found = DIRECTIONS.map(() => ({ score: -Infinity, point: new Vector3() }));
  for (const p of points) {
    DIRECTIONS.forEach((d, n) => {
      const score = d.dot(p);
      if (score > found[n].score) {
        found[n].score = score;
        found[n].point.copy(p);
      }
    });
  }
  return [...new Map(found.map((f) => [f.point.toArray().join(), f.point])).values()];
}

/** Reads her outline from the skinned meshes, so contact with the ground uses her real shape. Hair and cloth are left out. */
export function readHull(scene: Object3D, sk: Skeleton): BoneHull[] {
  const best = new Map<number, { score: number; point: Vector3 }[]>();
  const v = new Vector3();
  const index = new Vector4();
  const weight = new Vector4();
  for (const name of SOLID) {
    const mesh = scene.getObjectByName(name) as SkinnedMesh;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes as Record<string, BufferAttribute>;
    const toSkeleton = mesh.skeleton.bones.map((b) => sk.names.indexOf(b.name));
    for (let i = 0; i < position.count; i++) {
      index.fromBufferAttribute(skinIndex, i);
      weight.fromBufferAttribute(skinWeight, i);
      for (let k = 0; k < 4; k++) {
        if (weight.getComponent(k) < 0.6) continue;
        const local = index.getComponent(k);
        const bone = toSkeleton[local];
        if (bone < 0 || bone >= sk.bodyCount) continue;
        v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[local]);
        let found = best.get(bone);
        if (!found) best.set(bone, (found = DIRECTIONS.map(() => ({ score: -Infinity, point: new Vector3() }))));
        DIRECTIONS.forEach((d, n) => {
          const score = d.dot(v);
          if (score > found[n].score) {
            found[n].score = score;
            found[n].point.copy(v);
          }
        });
      }
    }
  }
  return [...best].map(([bone, found]) => ({ bone, points: [...new Map(found.map((f) => [f.point.toArray().join(), f.point])).values()] }));
}

const _p = new Vector3();

/** Lowest point of her body in model space. */
export function lowest(hull: readonly BoneHull[], model: ModelSpace): number {
  let low = Infinity;
  for (const h of hull) for (const p of h.points) low = Math.min(low, _p.copy(p).applyQuaternion(model.rot[h.bone]).y + model.pos[h.bone].y);
  return low;
}

/** How high and how far ahead every outermost point is in model space, one pair after the other. */
export function profile(hull: readonly BoneHull[], model: ModelSpace): Float32Array {
  const out: number[] = [];
  for (const h of hull) {
    for (const p of h.points) {
      _p.copy(p).applyQuaternion(model.rot[h.bone]).add(model.pos[h.bone]);
      out.push(_p.y, _p.z);
    }
  }
  return Float32Array.from(out);
}
