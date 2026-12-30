import { Quaternion, Vector3 } from 'three';

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const UP = Object.freeze(new Vector3(0, 1, 0)) as Vector3;

export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
export const saturate = (x: number) => clamp(x, 0, 1);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, x: number) => (a === b ? 0 : saturate((x - a) / (b - a)));
export const remap = (x: number, a: number, b: number, c: number, d: number) => lerp(c, d, invLerp(a, b, x));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export const smoothstep = (a: number, b: number, x: number) => smooth(invLerp(a, b, x));
export const approach = (x: number, target: number, step: number) =>
  x < target ? Math.min(x + step, target) : Math.max(x - step, target);

/** Wraps to (-π, π]. */
export function wrapAngle(a: number): number {
  a = (a + Math.PI) % TAU;
  return a <= 0 ? a + Math.PI : a - Math.PI;
}
export const angleTo = (from: number, to: number) => wrapAngle(to - from);
/** Yaw of a direction. Kestrel faces +z at yaw 0. */
export const yawOf = (x: number, z: number) => Math.atan2(x, z);
export const lerpAngle = (a: number, b: number, t: number) => a + angleTo(a, b) * t;

/** Share of the remaining distance to cover this frame, for a half-life. Independent of frame rate. */
export const damp = (halflife: number, dt: number) => (halflife <= 1e-5 ? 1 : 1 - Math.exp((-0.6931471805599453 * dt) / halflife));
export const dampTo = (x: number, target: number, halflife: number, dt: number) => lerp(x, target, damp(halflife, dt));

/** Critically damped spring on a number, exact for any time step. */
export class Spring {
  x: number;
  v = 0;
  constructor(x = 0) {
    this.x = x;
  }
  update(target: number, halflife: number, dt: number): number {
    const y = (2 * 0.6931471805599453) / Math.max(halflife, 1e-4);
    const j0 = this.x - target;
    const j1 = this.v + j0 * y;
    const e = Math.exp(-y * dt);
    this.x = e * (j0 + j1 * dt) + target;
    this.v = e * (this.v - j1 * y * dt);
    return this.x;
  }
  /** Under-damped version: `bounce` 0 is critical, towards 1 keeps ringing. */
  updateBouncy(target: number, halflife: number, bounce: number, dt: number): number {
    const d = 0.6931471805599453 / Math.max(halflife, 1e-4);
    const zeta = clamp(1 - bounce, 0.05, 0.999);
    const w0 = d / zeta;
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const j = this.x - target;
    const e = Math.exp(-d * dt);
    const c = Math.cos(wd * dt);
    const s = Math.sin(wd * dt);
    const b = (this.v + d * j) / wd;
    this.x = target + e * (j * c + b * s);
    this.v = e * ((b * wd - d * j) * c - (j * wd + d * b) * s);
    return this.x;
  }
  set(x: number, v = 0): void {
    this.x = x;
    this.v = v;
  }
}

export class Spring3 {
  readonly x = new Spring();
  readonly y = new Spring();
  readonly z = new Spring();
  update(t: Vector3, halflife: number, dt: number, out: Vector3): Vector3 {
    return out.set(this.x.update(t.x, halflife, dt), this.y.update(t.y, halflife, dt), this.z.update(t.z, halflife, dt));
  }
  set(p: Vector3): void {
    this.x.set(p.x);
    this.y.set(p.y);
    this.z.set(p.z);
  }
}

/** Cubic Hermite between two points with velocities, `u` in 0..1 over `span` seconds. */
export function hermite(p0: number, v0: number, p1: number, v1: number, span: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * span * v0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * span * v1;
}
export function hermiteVelocity(p0: number, v0: number, p1: number, v1: number, span: number, u: number): number {
  const u2 = u * u;
  return ((6 * u2 - 6 * u) * p0 + (3 * u2 - 4 * u + 1) * span * v0 + (-6 * u2 + 6 * u) * p1 + (3 * u2 - 2 * u) * span * v1) / span;
}

const _axis = new Vector3();
/** Rotation as axis times angle, taking the short way round. */
export function quatLog(q: Quaternion, out: Vector3): Vector3 {
  const s = q.w < 0 ? -1 : 1;
  const len = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z);
  if (len < 1e-7) return out.set(q.x * 2 * s, q.y * 2 * s, q.z * 2 * s);
  const angle = 2 * Math.atan2(len, q.w * s);
  return out.set(q.x, q.y, q.z).multiplyScalar((s * angle) / len);
}
export function quatExp(v: Vector3, out: Quaternion): Quaternion {
  const angle = v.length();
  if (angle < 1e-7) return out.set(v.x / 2, v.y / 2, v.z / 2, 1).normalize();
  return out.setFromAxisAngle(_axis.copy(v).multiplyScalar(1 / angle), angle);
}
