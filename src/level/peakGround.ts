import { clamp, lerp, smoothstep } from '../core/math';
import { GroundCollider } from '../physics/ground';

/*
 * The shape of the mountain top, as one height for every place. Hills come first, then the ground is brought to the height
 * that each part of the course needs, with soft shoulders. `trail` says how worn the grass is.
 */

/** A place on the loop: where, how high the ground is and which way she goes there (degrees). */
export interface Spot {
  x: number;
  z: number;
  yaw: number;
}

const RAD = Math.PI / 180;

/** Walks the loop with a pencil: straight on, or along a bend. Everything on the course is placed along this line. */
export class Pencil {
  readonly line: Spot[] = [];
  constructor(public x: number, public z: number, public yaw: number) {
    this.line.push(this.here);
  }
  get here(): Spot {
    return { x: this.x, z: this.z, yaw: this.yaw };
  }
  go(length: number): Spot {
    this.x += Math.sin(this.yaw * RAD) * length;
    this.z += Math.cos(this.yaw * RAD) * length;
    this.line.push(this.here);
    return this.here;
  }
  /** To the left along a circle, the way yaw grows. */
  bend(radius: number, degrees: number): Spot {
    const steps = Math.max(1, Math.round(Math.abs(degrees) / 6));
    const part = degrees / steps;
    const chord = 2 * radius * Math.sin((Math.abs(part) * RAD) / 2);
    for (let i = 0; i < steps; i++) {
      this.yaw += part / 2;
      this.go(chord);
      this.yaw += part / 2;
      this.line[this.line.length - 1].yaw = this.yaw;
    }
    return this.here;
  }
}

/** `ahead` metres on and `left` metres to her left of a spot. */
export function beside(s: Spot, ahead: number, left = 0, turn = 0): Spot {
  const a = s.yaw * RAD;
  return { x: s.x + Math.sin(a) * ahead + Math.cos(a) * left, z: s.z + Math.cos(a) * ahead - Math.sin(a) * left, yaw: s.yaw + turn };
}

/** Brings the ground to a height along a line. Each point has its own height, `flat` metres to each side are level, and `soft` metres further out nothing is left of it. */
export interface Bed {
  points: readonly (readonly [x: number, z: number, height: number])[];
  flat: number;
  soft: number;
}
export interface Hill {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface Land {
  hills: readonly Hill[];
  /** Later ones win over earlier ones. */
  beds: readonly Bed[];
  /** What the edge of the mountain runs around, and how far out it is. */
  rim: readonly { x: number; z: number }[];
  margin: number;
}

/** Random-looking numbers that stay the same. */
const hash = (i: number, j: number, seed: number) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Soft bumps, -1 to 1. One is about `1` wide. */
export function bumps(x: number, z: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const a = x - i;
  const b = z - j;
  const u = a * a * a * (a * (a * 6 - 15) + 10);
  const v = b * b * b * (b * (b * 6 - 15) + 10);
  return lerp(lerp(hash(i, j, seed), hash(i + 1, j, seed), u), lerp(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u), v) * 2 - 1;
}

/** How far a place is from a line, and the height the line has there. */
function along(points: Bed['points'], x: number, z: number): { away: number; height: number } {
  let away = Infinity;
  let height = points[0][2];
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, az, ah] = points[i];
    const [bx, bz, bh] = points[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / Math.max(1e-6, dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < away) {
      away = d;
      height = lerp(ah, bh, t);
    }
  }
  if (points.length === 1) away = Math.hypot(x - points[0][0], z - points[0][1]);
  return { away, height };
}

/** Metres outside of a closed line, negative inside of it. */
function outside(ring: Land['rim'], x: number, z: number): number {
  let away = Infinity;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j];
    const b = ring[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / Math.max(1e-6, dx * dx + dz * dz), 0, 1);
    away = Math.min(away, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside ? -away : away;
}

/** Metres past the edge of the mountain, negative on it. */
export function beyondEdge(land: Land, x: number, z: number): number {
  return outside(land.rim, x, z) - land.margin - bumps(x / 17, z / 17, 5) * 3.2 - bumps(x / 6, z / 6, 9) * 0.9;
}

/** How steeply the ground falls away past the edge. Too steep to stand on. */
const CLIFF = 4.2;

export function heightOf(land: Land, x: number, z: number): number {
  let h = 4 + bumps(x / 31, z / 31, 1) * 1.7 + bumps(x / 12, z / 12, 2) * 0.55;
  for (const hill of land.hills) {
    const d = Math.hypot(x - hill.x, z - hill.z) / hill.radius;
    if (d < 1) h += hill.height * (1 - d * d) ** 2;
  }
  for (const b of land.beds) {
    const { away, height } = along(b.points, x, z);
    const share = 1 - smoothstep(b.flat, b.flat + b.soft, away);
    if (share > 0) h = lerp(h, height, share);
  }
  const past = beyondEdge(land, x, z);
  // A low swell of ground runs along the edge, then it drops.
  h += 0.7 * smoothstep(-6, -1.5, past) * smoothstep(1, -0.5, past);
  return past > 0 ? h - past * CLIFF - 0.4 * past * past : h;
}

export function raise(land: Land): GroundCollider {
  const reach = land.margin + 11;
  const xs = land.rim.map((p) => p.x);
  const zs = land.rim.map((p) => p.z);
  const x0 = Math.floor(Math.min(...xs) - reach);
  const z0 = Math.floor(Math.min(...zs) - reach);
  const nx = Math.ceil(Math.max(...xs) + reach) - x0 + 1;
  const nz = Math.ceil(Math.max(...zs) + reach) - z0 + 1;
  return new GroundCollider(x0, z0, nx, nz, 1, (x, z) => heightOf(land, x, z));
}
