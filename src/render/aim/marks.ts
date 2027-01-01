import * as THREE from 'three';
import { RayHit } from '../../physics/colliders';
import type { CollisionWorld } from '../../physics/world';

// What the marks of spells share: noise, scattered pieces, and the surface that they lie on. From Peak Fowler.

export const NOISE = /* glsl */ `
float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + vec2(1, 1)), f.x), f.y);
}`;

/** Sends anything that would go into the surface back out of it. */
export const AWAY = 'vec3 away(vec3 way) { return normalize(way - 2.0 * min(0.0, dot(way, normal2)) * normal2 + normal2 * 0.3); }';

/** How far a burst has opened, from 0 to 1: nearly all of it at once, and the rest slowly. */
export const OPEN = 'float open(float t) { return 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 3.5); }';

export type Uniforms = Record<string, THREE.IUniform>;
/** A material that only adds light. */
export const light = (uniforms: Uniforms, vertexShader: string, fragmentShader: string, side: THREE.Side = THREE.FrontSide) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });

/** Copies of one square, each with its own direction, evenly spread, and three random numbers from 0 to 1. */
export function scattered(count: number): THREE.InstancedBufferGeometry {
  const square = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', square.getAttribute('position'));
  geometry.setIndex(square.getIndex());
  const way: number[] = [], luck: number[] = [];
  for (let i = 0; i < count; i++) {
    const up = 1 - ((i + 0.5) / count) * 2, flat = Math.sqrt(1 - up * up), angle = i * 2.39996;
    way.push(Math.cos(angle) * flat, up, Math.sin(angle) * flat);
    luck.push(((i * 7) % count) / count, ((i * 11 + 3) % count) / count, ((i * 13 + 5) % count) / count);
  }
  geometry.setAttribute('way', new THREE.InstancedBufferAttribute(new Float32Array(way), 3));
  geometry.setAttribute('luck', new THREE.InstancedBufferAttribute(new Float32Array(luck), 3));
  geometry.instanceCount = count;
  return geometry;
}

/** A surface near a point: the point on it, and the way it faces. */
export interface Face {
  at: THREE.Vector3;
  normal: THREE.Vector3;
}

const UP = new THREE.Vector3(0, 1, 0), OUT = new THREE.Vector3(0, 0, 1), WAY = new THREE.Vector3(), HIT = new RayHit();

/** Lays a sheet, which is a square from -1 to 1, on a surface: `size` metres to each side and `height` metres above it. */
export function lay(sheet: THREE.Mesh, { at, normal }: Face, size: number, height: number): void {
  sheet.scale.setScalar(size || 1);
  sheet.position.copy(at).addScaledVector(normal, height);
  sheet.quaternion.setFromUnitVectors(OUT, normal);
}

/** How much of the way from one point to another is free, from 0 to 1, or null if all of it is. */
function firstHit(from: THREE.Vector3, to: THREE.Vector3, world: CollisionWorld): number | null {
  const far = WAY.subVectors(to, from).length();
  return world.raycast(from, WAY.divideScalar(far), far, HIT) ? HIT.distance / far : null;
}

/** The surface that a blast happened on, or the ground not far below one in the air. */
export function faceNear(pos: THREE.Vector3, world: CollisionWorld): Face | undefined {
  const middle = new THREE.Vector3().copy(pos), from = new THREE.Vector3(), to = new THREE.Vector3();
  let best: Face | undefined, nearest = Infinity;
  for (const [x, y, z, reach] of [[0, -1, 0, 1.5], [1, 0, 0, 0.3], [-1, 0, 0, 0.3], [0, 0, 1, 0.3], [0, 0, -1, 0.3], [0, 1, 0, 0.3]] as const) {
    const way = new THREE.Vector3(x, y, z);
    from.copy(middle).addScaledVector(way, -0.2);
    to.copy(middle).addScaledVector(way, reach);
    const t = firstHit(from, to, world);
    // At the very start, that end is inside something.
    if (!t) continue;
    const gap = Math.abs(t * (reach + 0.2) - 0.2);
    if (gap >= nearest - 0.02) continue;
    nearest = gap;
    best = { at: from.clone().lerp(to, t), normal: way.negate() };
  }
  if (best && best.normal.y === 0) {
    // Something that goes off at the foot of a wall belongs to the ground.
    from.copy(middle).addScaledVector(best.normal, 0.12).add(UP);
    to.copy(from).setY(middle.y - 0.6);
    const t = firstHit(from, to, world);
    if (t) best = { at: from.clone().lerp(to, t), normal: UP.clone() };
  }
  if (!best || best.normal.y < 1) return best;
  // It may be a flight of stairs, so feel for its height on both sides.
  const height = (dx: number, dz: number) => {
    from.copy(best!.at).add(new THREE.Vector3(dx, 0.4, dz));
    to.copy(from).setY(from.y - 0.8);
    const t = firstHit(from, to, world);
    return t ? 0.4 - t * 0.8 : undefined;
  };
  const tilt = (a?: number, b?: number) => (a === undefined || b === undefined || Math.abs(a - b) > 0.35 ? 0 : (a - b) / 0.4);
  best.normal.set(tilt(height(-0.2, 0), height(0.2, 0)), 1, tilt(height(0, -0.2), height(0, 0.2))).normalize();
  return best;
}

/** How far a mark can spread on a surface, up to `most`, before it would hang over an edge. */
export function roomOn({ at, normal }: Face, turn: THREE.Quaternion, most: number, world: CollisionWorld): number {
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  for (const share of [1, 0.75, 0.5, 0.3]) {
    let whole = true;
    for (let i = 0; i < 8 && whole; i++) {
      const angle = (i / 8) * Math.PI * 2;
      from.set(Math.cos(angle), Math.sin(angle), 0).multiplyScalar(most * share * 0.8).applyQuaternion(turn).add(at);
      to.copy(from).addScaledVector(normal, -0.1);
      whole = firstHit(from.addScaledVector(normal, 0.1), to, world) !== null;
    }
    if (whole) return most * share;
  }
  return 0;
}
