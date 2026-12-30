import {
  Bone, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, LatheGeometry,
  MeshStandardMaterial, OctahedronGeometry, Quaternion, Skeleton as Bones, SkinnedMesh, Sphere, SphereGeometry, TorusGeometry, Uint16BufferAttribute,
  Vector2, Vector3, Matrix4,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type BoneHull, outline } from '../anim/hull';
import type { ModelSpace, Skeleton } from '../anim/skeleton';
import type { FoeKind } from '../sim/combat/foe';

/**
 * Bodies of the opponents, built from simple shapes on Kestrel's own skeleton. Every part
 * hangs on one bone, except the caster's robe, which bends with its legs.
 */

const UP = new Vector3(0, 1, 0);
const _v = new Vector3();
const _q = new Quaternion();
const _m = new Matrix4();
const _c = new Color();
const ONE = new Vector3(1, 1, 1);

type Weights = (p: Vector3) => readonly (readonly [bone: number, weight: number])[];

/** Same bumps every time. */
function random(seed: number): () => number {
  let s = seed * 7919 + 13;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

class Builder {
  readonly at: Vector3[] = [];
  private readonly solid: BufferGeometry[] = [];
  private readonly lit: BufferGeometry[] = [];
  private readonly touching = new Map<number, Vector3[]>();

  constructor(readonly sk: Skeleton) {
    for (let i = 0; i < sk.bodyCount; i++) this.at.push(sk.restPos[i].clone().add(sk.parents[i] >= 0 ? this.at[sk.parents[i]] : _v.set(0, 0, 0)));
  }

  /** Adds a shape that is already in place around the body at rest. */
  add(shape: BufferGeometry, color: number, weights: number | Weights, options: { lit?: boolean; uneven?: number; flat?: boolean } = {}): void {
    const g = shape.index ? shape.toNonIndexed() : shape;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (options.flat) g.computeVertexNormals();
    const p = g.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const index = new Uint16Array(p.count * 4);
    const weight = new Float32Array(p.count * 4);
    const roll = random(this.solid.length + 3);
    for (let i = 0; i < p.count; i++) {
      if (i % 3 === 0) _c.set(color).multiplyScalar(1 + (roll() - 0.5) * 2 * (options.uneven ?? 0.06));
      _c.toArray(colors, i * 3);
      _v.fromBufferAttribute(p, i);
      const own = typeof weights === 'number' ? ([[weights, 1]] as const) : weights(_v);
      own.forEach(([bone, w], k) => {
        index[i * 4 + k] = bone;
        weight[i * 4 + k] = w;
      });
      if (typeof weights === 'number') {
        if (!this.touching.has(weights)) this.touching.set(weights, []);
        this.touching.get(weights)!.push(_v.clone().sub(this.at[weights]));
      }
    }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.setAttribute('skinIndex', new Uint16BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new Float32BufferAttribute(weight, 4));
    (options.lit ? this.lit : this.solid).push(g);
  }

  /** Moves a shape built around the origin to a place next to a bone. */
  put(shape: BufferGeometry, bone: number, offset: readonly [number, number, number] = [0, 0, 0], turn?: Quaternion): BufferGeometry {
    _v.set(...offset).add(this.at[bone]);
    return shape.applyMatrix4(_m.compose(_v, turn ?? _q.identity(), ONE));
  }

  /** Lays a shape that stands along +y between two joints. `from` and `to` are shares of the bone. */
  along(shape: BufferGeometry, a: number, b: number, share = 0.5): BufferGeometry {
    const dir = this.at[b].clone().sub(this.at[a]);
    _v.copy(this.at[a]).addScaledVector(dir, share);
    return shape.applyMatrix4(_m.compose(_v, new Quaternion().setFromUnitVectors(UP, dir.normalize()), ONE));
  }

  length(a: number, b: number): number {
    return this.at[a].distanceTo(this.at[b]);
  }

  finish(): BodyShape {
    const merge = (list: BufferGeometry[]) => {
      const g = mergeGeometries(list)!;
      g.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 2.4);
      return g;
    };
    return {
      solid: merge(this.solid),
      lit: merge(this.lit),
      rest: this.at,
      hull: [...this.touching].map(([bone, points]) => ({ bone, points: outline(points) })),
    };
  }
}

export interface BodyShape {
  solid: BufferGeometry;
  lit: BufferGeometry;
  rest: Vector3[];
  hull: BoneHull[];
}

/** A boulder with flat faces. */
function rock(x: number, y: number, z: number, seed: number, detail = 1): BufferGeometry {
  const g = new IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  // Points that share a corner have to move together.
  const moved = new Map<string, number>();
  const roll = random(seed);
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    const key = _v.toArray().map((n) => n.toFixed(3)).join();
    if (!moved.has(key)) moved.set(key, 0.84 + 0.3 * roll());
    _v.multiplyScalar(moved.get(key)!);
    // Boxier than a ball.
    _v.set(Math.sign(_v.x) * Math.abs(_v.x) ** 0.8, Math.sign(_v.y) * Math.abs(_v.y) ** 0.8, Math.sign(_v.z) * Math.abs(_v.z) ** 0.8);
    p.setXYZ(i, _v.x * x, _v.y * y, _v.z * z);
  }
  g.computeVertexNormals();
  return g;
}

function ball(r: number, x = 1, y = 1, z = 1): BufferGeometry {
  return new SphereGeometry(r, 14, 10).scale(x, y, z);
}

function rod(length: number, r0: number, r1: number, sides = 10): BufferGeometry {
  return new CylinderGeometry(r1, r0, length, sides);
}

/** Turned shape: pairs of radius and height. */
function turned(profile: readonly (readonly [number, number])[], sides = 16): BufferGeometry {
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides);
}

function diamond(size: number, tall: number, thick: number): BufferGeometry {
  return new OctahedronGeometry(size).scale(0.72, tall, thick);
}

const WOOD = 0xa87a4a;
const WOOD_DARK = 0x6e4a2a;
const SACK = 0xb7a27c;
const ROPE = 0xd8c494;
const GOLD = 0xc9962f;
const BLUE = 0x1f4fd8;

/** A jointed wooden figure in a straw vest, with a diamond to aim at. */
function dummy(sk: Skeleton): BodyShape {
  const k = new Builder(sk);
  const { b } = sk;
  const wood = { uneven: 0.05 };
  k.add(k.put(ball(0.1, 0.92, 1.18, 1), b.head, [0, 0.09, 0.005]), WOOD, b.head, wood);
  k.add(k.put(new TorusGeometry(0.094, 0.011, 8, 24).rotateX(Math.PI / 2), b.head, [0, 0.1, 0.005]), WOOD_DARK, b.head);
  k.add(k.put(rod(0.12, 0.042, 0.038), b.neck_01, [0, 0.04, 0.005]), WOOD_DARK, b.neck_01);
  k.add(k.put(turned([[0, -0.2], [0.115, -0.19], [0.145, -0.08], [0.165, 0.06], [0.15, 0.15], [0.07, 0.215], [0, 0.22]]).scale(1.06, 1, 0.8), b.spine_03, [0, 0.05, 0]), SACK, b.spine_03, { uneven: 0.09 });
  for (const y of [-0.1, 0.02, 0.13]) k.add(k.put(new TorusGeometry(0.157 - Math.abs(y - 0.03) * 0.1, 0.011, 6, 28).rotateX(Math.PI / 2).scale(1.06, 1, 0.82), b.spine_03, [0, 0.05 + y, 0]), ROPE, b.spine_03);
  k.add(k.put(diamond(0.105, 1.15, 0.2), b.spine_03, [0, 0.09, 0.135]), GOLD, b.spine_03, { flat: true });
  k.add(k.put(diamond(0.07, 1.15, 0.36), b.spine_03, [0, 0.09, 0.136]), BLUE, b.spine_03, { lit: true, flat: true });
  k.add(k.put(ball(0.085, 1.1, 0.8, 0.95), b.spine_01, [0, 0.03, 0.01]), WOOD_DARK, b.spine_01);
  k.add(k.put(turned([[0, -0.11], [0.08, -0.1], [0.14, -0.03], [0.13, 0.06], [0.07, 0.1], [0, 0.1]]).scale(1.05, 1, 0.82), b.pelvis, [0, 0, 0]), WOOD, b.pelvis, wood);
  for (const side of ['l', 'r'] as const) {
    const [arm, fore, hand, thigh, calf, foot] = [b[`upperarm_${side}`], b[`lowerarm_${side}`], b[`hand_${side}`], b[`thigh_${side}`], b[`calf_${side}`], b[`foot_${side}`]];
    k.add(k.put(ball(0.066), arm), WOOD_DARK, arm);
    k.add(k.along(new CapsuleGeometry(0.046, k.length(arm, fore) * 0.62, 5, 12), arm, fore), WOOD, arm, wood);
    k.add(k.put(ball(0.05), fore), WOOD_DARK, fore);
    k.add(k.along(new CapsuleGeometry(0.041, k.length(fore, hand) * 0.64, 5, 12), fore, hand), WOOD, fore, wood);
    k.add(k.along(new TorusGeometry(0.046, 0.009, 6, 18).rotateX(Math.PI / 2), fore, hand, 0.8), ROPE, fore);
    k.add(k.along(ball(0.05, 0.8, 1.35, 0.8), hand, sk.index(`middle_01_${side}`), 0.6), WOOD_DARK, hand);
    k.add(k.put(ball(0.075), thigh), WOOD_DARK, thigh);
    k.add(k.along(new CapsuleGeometry(0.066, k.length(thigh, calf) * 0.6, 5, 12), thigh, calf), WOOD, thigh, wood);
    k.add(k.put(ball(0.06), calf), WOOD_DARK, calf);
    k.add(k.along(new CapsuleGeometry(0.05, k.length(calf, foot) * 0.66, 5, 12), calf, foot), WOOD, calf, wood);
    k.add(k.put(ball(0.05), foot), WOOD_DARK, foot);
    k.add(k.put(ball(0.062, 0.85, 0.62, 1.9), foot, [0, -0.088, 0.05]), WOOD, foot, wood);
  }
  return k.finish();
}

const STONE = 0x4a4750;
const STONE_LIGHT = 0x67626e;
const FIRE = 0xff4a12;

/** Heaped boulders around a fire. The fire shows between them. */
function brute(sk: Skeleton): BodyShape {
  const k = new Builder(sk);
  const { b } = sk;
  const stone = { uneven: 0.16 };
  const lit = { lit: true };
  k.add(k.put(rock(0.115, 0.12, 0.125, 5), b.head, [0, 0.07, 0.03]), STONE_LIGHT, b.head, stone);
  k.add(k.put(rock(0.125, 0.045, 0.06, 9), b.head, [0, 0.125, 0.12]), STONE, b.head, stone);
  k.add(k.put(rock(0.09, 0.05, 0.06, 19), b.head, [0, 0.0, 0.12]), STONE, b.head, stone);
  for (const s of [1, -1]) k.add(k.put(ball(0.02, 1.4, 0.7, 0.8), b.head, [s * 0.045, 0.068, 0.143]), FIRE, b.head, lit);
  k.add(k.put(ball(0.085), b.neck_01, [0, 0.03, 0.01]), FIRE, b.neck_01, lit);
  // Chest: two slabs with a burning diamond between them
  k.add(k.put(ball(0.2, 1.2, 1, 0.75), b.spine_03, [0, 0.08, 0.02]), FIRE, b.spine_03, lit);
  k.add(k.put(diamond(0.1, 1.35, 0.5), b.spine_03, [0, 0.08, 0.215]), FIRE, b.spine_03, { lit: true, flat: true });
  for (const s of [1, -1]) {
    k.add(k.put(rock(0.165, 0.2, 0.2, 21 + s), b.spine_03, [s * 0.165, 0.09, 0.05]), STONE, b.spine_03, stone);
    k.add(k.put(rock(0.13, 0.13, 0.12, 31 + s), b.spine_03, [s * 0.12, 0.2, -0.1]), STONE_LIGHT, b.spine_03, stone);
    // Shards on the back
    k.add(k.put(diamond(0.1, 2.2, 0.8), b.spine_03, [s * 0.13, 0.3, -0.17], new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0.35 * s).normalize(), -0.6)), STONE_LIGHT, b.spine_03, { flat: true, uneven: 0.2 });
  }
  k.add(k.put(diamond(0.12, 2.5, 0.8), b.spine_03, [0, 0.26, -0.2], new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.75)), STONE, b.spine_03, { flat: true, uneven: 0.2 });
  k.add(k.put(rock(0.2, 0.15, 0.13, 44), b.spine_03, [0, 0.02, -0.14]), STONE, b.spine_03, stone);
  k.add(k.put(ball(0.12, 1.15, 1, 0.9), b.spine_01, [0, 0.03, 0.02]), FIRE, b.spine_01, lit);
  k.add(k.put(rock(0.16, 0.085, 0.15, 51), b.spine_01, [0, 0.045, 0.03]), STONE_LIGHT, b.spine_01, stone);
  k.add(k.put(rock(0.2, 0.115, 0.165, 61), b.pelvis, [0, -0.03, 0]), STONE, b.pelvis, stone);
  k.add(k.put(rock(0.09, 0.14, 0.05, 63), b.pelvis, [0, -0.15, 0.13]), STONE_LIGHT, b.pelvis, stone);
  for (const side of ['l', 'r'] as const) {
    const s = side === 'l' ? 1 : -1;
    const seed = side === 'l' ? 100 : 200;
    const [arm, fore, hand, thigh, calf, foot] = [b[`upperarm_${side}`], b[`lowerarm_${side}`], b[`hand_${side}`], b[`thigh_${side}`], b[`calf_${side}`], b[`foot_${side}`]];
    const middle = sk.index(`middle_01_${side}`);
    k.add(k.put(ball(0.09), arm), FIRE, arm, lit);
    k.add(k.put(rock(0.165, 0.15, 0.17, seed + 1), arm, [s * 0.04, 0.055, 0]), STONE_LIGHT, arm, stone);
    k.add(k.along(rock(0.095, k.length(arm, fore) * 0.4, 0.1, seed + 2), arm, fore, 0.6), STONE, arm, stone);
    k.add(k.put(ball(0.064), fore), FIRE, fore, lit);
    k.add(k.along(rock(0.125, k.length(fore, hand) * 0.42, 0.13, seed + 3), fore, hand, 0.56), STONE_LIGHT, fore, stone);
    k.add(k.along(ball(0.07), fore, hand, 0.98), FIRE, fore, lit);
    k.add(k.along(rock(0.15, 0.14, 0.155, seed + 4), hand, middle, 1.1), STONE, hand, stone);
    k.add(k.along(rock(0.06, 0.07, 0.13, seed + 5), hand, middle, 2.1), STONE_LIGHT, hand, stone);
    k.add(k.put(ball(0.085), thigh), FIRE, thigh, lit);
    k.add(k.along(rock(0.125, k.length(thigh, calf) * 0.42, 0.135, seed + 6), thigh, calf, 0.45), STONE, thigh, stone);
    k.add(k.put(ball(0.062), calf), FIRE, calf, lit);
    k.add(k.put(rock(0.085, 0.085, 0.07, seed + 7), calf, [0, 0, 0.06]), STONE_LIGHT, calf, stone);
    k.add(k.along(rock(0.12, k.length(calf, foot) * 0.42, 0.125, seed + 8), calf, foot, 0.58), STONE, calf, stone);
    k.add(k.put(rock(0.115, 0.075, 0.19, seed + 9), foot, [0, -0.07, 0.05]), STONE_LIGHT, foot, stone);
  }
  return k.finish();
}

const ROBE = 0x2c1f33;
const ROBE_LIGHT = 0x47304f;
const BRONZE = 0x8a6234;
const VOID = 0x08060a;

/** An empty hood over a long robe. */
function caster(sk: Skeleton): BodyShape {
  const k = new Builder(sk);
  const { b } = sk;
  const cloth = { uneven: 0.05 };
  // Hood: a shell that is open to the front
  const hood = (r: number, open: number, color: number, back: number) => {
    const g = new SphereGeometry(r, 22, 16, 0, Math.PI * 2, 0, Math.PI - open).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i);
      // Drawn up into a point that hangs back, and a peak over the face
      const up = Math.max(0, _v.y / r);
      _v.z -= back * up * up * up;
      _v.y += r * 0.3 * up * up;
      _v.y *= _v.y < 0 ? 1.25 : 1;
      _v.x *= 0.86;
      if (_v.z > r * 0.45) _v.z += up * r * 0.3;
      p.setXYZ(i, _v.x, _v.y, _v.z);
    }
    g.computeVertexNormals();
    const lining = g.clone().scale(0.93, 0.93, 0.93);
    k.add(k.put(g, b.head, [0, 0.07, 0.01]), color, b.head, cloth);
    k.add(k.put(lining, b.head, [0, 0.07, 0]), VOID, b.head);
  };
  hood(0.165, 0.85, ROBE, 0.1);
  k.add(k.put(ball(0.11, 0.9, 1.15, 0.9), b.head, [0, 0.06, 0.02]), VOID, b.head);
  for (const s of [1, -1]) k.add(k.put(ball(0.016, 1.7, 0.75, 0.7), b.head, [s * 0.042, 0.075, 0.115]), FIRE, b.head, { lit: true });
  // Mantle and chest
  k.add(k.put(turned([[0.075, 0.27], [0.12, 0.23], [0.2, 0.15], [0.235, 0.07], [0.215, 0.05], [0.1, 0.05]], 20).scale(1.08, 1, 0.86), b.spine_03, [0, 0.03, 0]), ROBE_LIGHT, b.spine_03, cloth);
  k.add(k.put(new TorusGeometry(0.232, 0.013, 6, 28).rotateX(Math.PI / 2).scale(1.08, 1, 0.86), b.spine_03, [0, 0.093, 0]), BRONZE, b.spine_03);
  k.add(k.put(turned([[0.12, -0.24], [0.115, -0.14], [0.145, 0], [0.16, 0.12], [0.08, 0.2], [0, 0.2]], 18).scale(1.05, 1, 0.82), b.spine_03), ROBE, b.spine_03, cloth);
  k.add(k.put(diamond(0.06, 1.5, 0.5), b.spine_03, [0, 0.06, 0.19]), BRONZE, b.spine_03, { flat: true });
  k.add(k.put(diamond(0.038, 1.5, 0.8), b.spine_03, [0, 0.06, 0.2]), FIRE, b.spine_03, { lit: true, flat: true });
  k.add(k.put(new TorusGeometry(0.135, 0.02, 6, 24).rotateX(Math.PI / 2).scale(1.05, 1, 0.86), b.pelvis, [0, 0.09, 0]), BRONZE, b.pelvis);

  // Robe: hips above, legs below, left and right shared in the middle
  const hem = 0.03;
  const top = 1.1;
  /** Moves a point of a plain tube onto the folded cloth. */
  const drape = (v: Vector3, out: number) => {
    const down = Math.max(0, (top - v.y) / (top - hem));
    const a = Math.atan2(v.x, v.z);
    const r = (0.13 + 0.29 * down) * (1 + 0.075 * Math.sin(a * 9) * down) * (1 - 0.19 * Math.sin(Math.min(1, down) * Math.PI)) * out;
    v.x = Math.sin(a) * r;
    v.z = Math.cos(a) * r * 0.92 + 0.005;
    return down;
  };
  const robe = new CylinderGeometry(1, 1, top - hem, 40, 12, true).translate(0, (top + hem) / 2, 0);
  const p = robe.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    const down = drape(_v, 1);
    if (down > 0.98) _v.y += 0.05 * (1 + Math.sin(Math.atan2(_v.x, _v.z) * 7 + 1));
    p.setXYZ(i, _v.x, _v.y, _v.z);
  }
  robe.computeVertexNormals();
  const legs: Weights = (v) => {
    const left = Math.min(1, Math.max(0, 0.5 + v.x / 0.22));
    const down = Math.min(1, Math.max(0, (0.99 - v.y) / 0.3));
    const low = Math.min(1, Math.max(0, (0.62 - v.y) / 0.3)) * down;
    const thigh = (down - low) * 0.9;
    const calf = low * 0.9;
    const hips = 1 - thigh - calf;
    // The larger side takes both of its bones, the other one shares through its thigh.
    const [near, far, share] = left >= 0.5 ? ([b.thigh_l, b.thigh_r, left] as const) : ([b.thigh_r, b.thigh_l, 1 - left] as const);
    const nearCalf = left >= 0.5 ? b.calf_l : b.calf_r;
    return [[b.pelvis, hips], [near, thigh * share], [nearCalf, calf * share], [far, (thigh + calf) * (1 - share)]];
  };
  k.add(robe, ROBE, legs, cloth);
  k.add(robe.clone().scale(0.97, 1, 0.97), VOID, legs);
  const tabard = new CylinderGeometry(1, 1, 0.86, 8, 9, true, -0.34, 0.68).translate(0, 0.66, 0);
  const t = tabard.attributes.position;
  for (let i = 0; i < t.count; i++) {
    _v.fromBufferAttribute(t, i);
    const down = drape(_v, 1.035);
    // Comes to a point at the bottom
    if (_v.y < 0.24) _v.y -= 0.07 * (1 - Math.abs(Math.atan2(_v.x, _v.z)) / 0.34) * down;
    t.setXYZ(i, _v.x, _v.y, _v.z);
  }
  tabard.computeVertexNormals();
  k.add(tabard, ROBE_LIGHT, legs, cloth);

  for (const side of ['l', 'r'] as const) {
    const [arm, fore, hand] = [b[`upperarm_${side}`], b[`lowerarm_${side}`], b[`hand_${side}`]];
    const middle = sk.index(`middle_01_${side}`);
    k.add(k.along(new CapsuleGeometry(0.066, k.length(arm, fore) * 0.8, 5, 12), arm, fore), ROBE, arm, cloth);
    k.add(k.along(rod(k.length(fore, hand) * 1.02, 0.064, 0.115, 14), fore, hand, 0.5), ROBE, fore, cloth);
    k.add(k.along(new TorusGeometry(0.113, 0.01, 6, 20).rotateX(Math.PI / 2), fore, hand, 1), BRONZE, fore);
    k.add(k.along(rod(0.03, 0.105, 0.105, 14), fore, hand, 0.96), VOID, fore);
    k.add(k.along(ball(0.036, 0.8, 1.2, 1), hand, middle, 0.45), 0x6f6473, hand);
    for (let f = -1; f <= 1; f++) k.add(k.along(rod(0.1, 0.012, 0.006, 6).translate(0, 0.02, f * 0.022), hand, middle, 1.35), 0x6f6473, hand);
  }
  return k.finish();
}

const SHAPES: Record<FoeKind, (sk: Skeleton) => BodyShape> = { dummy, brute, caster };
const cache = new Map<FoeKind, BodyShape>();

/** One drawable opponent. Takes joints in model space. */
export class FoeBody {
  readonly object = new Group();
  readonly shape: BodyShape;
  /** The parts that glow. */
  readonly light: MeshStandardMaterial;
  private readonly bones: Bone[];

  constructor(kind: FoeKind, sk: Skeleton) {
    let shape = cache.get(kind);
    if (!shape) cache.set(kind, (shape = SHAPES[kind](sk)));
    this.shape = shape;
    this.bones = shape.rest.map(() => new Bone());
    const skeleton = new Bones(this.bones, shape.rest.map((p) => new Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: kind === 'dummy' ? 0.72 : 0.9, metalness: 0.05, side: kind === 'caster' ? 2 : 0 });
    this.light = new MeshStandardMaterial({ vertexColors: false, color: 0x120804, roughness: 0.4, emissive: kind === 'dummy' ? 0x2f6bff : FIRE, emissiveIntensity: 1 });
    for (const [geometry, m] of [[shape.solid, material], [shape.lit, this.light]] as const) {
      const mesh = new SkinnedMesh(geometry, m);
      mesh.castShadow = m === material;
      mesh.receiveShadow = m === material;
      mesh.boundingSphere = geometry.boundingSphere!.clone();
      mesh.bind(skeleton, new Matrix4());
      this.object.add(mesh);
    }
    this.object.add(...this.bones);
  }

  apply(model: ModelSpace): void {
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].position.copy(model.pos[i]);
      this.bones[i].quaternion.copy(model.rot[i]);
    }
  }
}
