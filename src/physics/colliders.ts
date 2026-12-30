import { Box3, Quaternion, Vector3 } from 'three';
import { TAU, clamp } from '../core/math';

/** What a surface allows. Set by the level, read by the trick probes. */
export interface Surface {
  /** Ledges on this solid can be grabbed, vaulted and mantled. */
  climb?: boolean;
  /** Its sides can be run along. */
  wallRun?: boolean;
}

export class RayHit {
  distance = Infinity;
  readonly point = new Vector3();
  readonly normal = new Vector3();
  collider: Collider | null = null;

  copy(h: RayHit): this {
    this.distance = h.distance;
    this.point.copy(h.point);
    this.normal.copy(h.normal);
    this.collider = h.collider;
    return this;
  }
}

/**
 * Solids are analytic, so every edge and normal is exact. That is what lets hands
 * and feet land on an edge to the millimetre instead of on a mesh approximation.
 */
export abstract class Collider {
  readonly aabb = new Box3();
  /** Scratch mark used by the broad phase to visit each solid once. */
  stamp = 0;
  readonly surface: Surface;

  constructor(surface: Surface = {}) {
    this.surface = surface;
  }

  /** Signed distance from `p`, with the closest surface point and the outward normal there. */
  abstract closest(p: Vector3, point: Vector3, normal: Vector3): number;
  /** Nearest hit from outside within `max`. `dir` is unit length. */
  abstract raycast(origin: Vector3, dir: Vector3, max: number, hit: RayHit): boolean;
}

const _r = new Vector3();
const _corner = new Vector3();

export class BoxCollider extends Collider {
  readonly center: Vector3;
  readonly half: Vector3;
  readonly axes: readonly [Vector3, Vector3, Vector3];

  constructor(center: Vector3, size: Vector3, rotation: Quaternion, surface?: Surface) {
    super(surface);
    this.center = center.clone();
    this.half = size.clone().multiplyScalar(0.5);
    this.axes = [
      new Vector3(1, 0, 0).applyQuaternion(rotation),
      new Vector3(0, 1, 0).applyQuaternion(rotation),
      new Vector3(0, 0, 1).applyQuaternion(rotation),
    ];
    for (let i = 0; i < 8; i++) {
      _corner.copy(this.center);
      _corner.addScaledVector(this.axes[0], i & 1 ? this.half.x : -this.half.x);
      _corner.addScaledVector(this.axes[1], i & 2 ? this.half.y : -this.half.y);
      _corner.addScaledVector(this.axes[2], i & 4 ? this.half.z : -this.half.z);
      this.aabb.expandByPoint(_corner);
    }
  }

  closest(p: Vector3, point: Vector3, normal: Vector3): number {
    const [ax, ay, az] = this.axes;
    const h = this.half;
    _r.subVectors(p, this.center);
    const x = _r.dot(ax);
    const y = _r.dot(ay);
    const z = _r.dot(az);
    const cx = clamp(x, -h.x, h.x);
    const cy = clamp(y, -h.y, h.y);
    const cz = clamp(z, -h.z, h.z);
    if (cx !== x || cy !== y || cz !== z) {
      point.copy(this.center).addScaledVector(ax, cx).addScaledVector(ay, cy).addScaledVector(az, cz);
      normal.subVectors(p, point);
      const d = normal.length();
      if (d < 1e-9) {
        // Rounding can leave a point right on the surface with nothing to measure.
        const [axis, sign] = cy !== y ? [ay, y] : cx !== x ? [ax, x] : [az, z];
        normal.copy(axis).multiplyScalar(sign < 0 ? -1 : 1);
        return 0;
      }
      normal.multiplyScalar(1 / d);
      return d;
    }
    // Inside: leave through the nearest face.
    const dx = h.x - Math.abs(x);
    const dy = h.y - Math.abs(y);
    const dz = h.z - Math.abs(z);
    const best = Math.min(dx, dy, dz);
    if (best === dy) normal.copy(ay).multiplyScalar(y < 0 ? -1 : 1);
    else if (best === dx) normal.copy(ax).multiplyScalar(x < 0 ? -1 : 1);
    else normal.copy(az).multiplyScalar(z < 0 ? -1 : 1);
    point.copy(p).addScaledVector(normal, best);
    return -best;
  }

  raycast(origin: Vector3, dir: Vector3, max: number, hit: RayHit): boolean {
    _r.subVectors(origin, this.center);
    let near = -Infinity;
    let far = Infinity;
    let axis = -1;
    let sign = 1;
    for (let i = 0; i < 3; i++) {
      const a = this.axes[i];
      const h = i === 0 ? this.half.x : i === 1 ? this.half.y : this.half.z;
      const o = _r.dot(a);
      const d = dir.dot(a);
      if (Math.abs(d) < 1e-9) {
        if (Math.abs(o) > h) return false;
        continue;
      }
      let t0 = (-h - o) / d;
      let t1 = (h - o) / d;
      let s = -1;
      if (t0 > t1) {
        const t = t0;
        t0 = t1;
        t1 = t;
        s = 1;
      }
      if (t0 > near) {
        near = t0;
        axis = i;
        sign = s;
      }
      if (t1 < far) far = t1;
      if (near > far) return false;
    }
    if (near < 0 || near > max || axis < 0) return false;
    hit.distance = near;
    hit.point.copy(origin).addScaledVector(dir, near);
    hit.normal.copy(this.axes[axis]).multiplyScalar(sign);
    hit.collider = this;
    return true;
  }
}

/** A vertical wall bent around an axis. With `inner` 0 and a full turn it is a pillar. */
export class ArcCollider extends Collider {
  readonly center: Vector3;
  readonly inner: number;
  readonly outer: number;
  readonly bottom: number;
  readonly top: number;
  readonly from: number;
  readonly sweep: number;

  /** Angles are yaws: 0 points along +z, a quarter turn along +x. */
  constructor(center: Vector3, inner: number, outer: number, height: number, from: number, sweep: number, surface?: Surface) {
    super(surface);
    this.center = center.clone();
    this.inner = inner;
    this.outer = outer;
    this.bottom = center.y;
    this.top = center.y + height;
    this.from = from;
    this.sweep = Math.min(sweep, TAU);
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const a = from + (this.sweep * i) / steps;
      for (const r of [inner, outer]) {
        this.aabb.expandByPoint(_corner.set(center.x + Math.sin(a) * r, this.bottom, center.z + Math.cos(a) * r));
        this.aabb.expandByPoint(_corner.setY(this.top));
      }
    }
    this.aabb.expandByScalar(outer * (1 - Math.cos(this.sweep / steps / 2)) + 1e-3);
  }

  closest(p: Vector3, point: Vector3, normal: Vector3): number {
    const x = p.x - this.center.x;
    const z = p.z - this.center.z;
    const r = Math.hypot(x, z);
    let a = Math.atan2(x, z) - this.from;
    a -= Math.floor(a / TAU) * TAU;
    if (a <= this.sweep) {
      const sx = r > 1e-6 ? x / r : 0;
      const sz = r > 1e-6 ? z / r : 1;
      const cr = clamp(r, this.inner, this.outer);
      const cy = clamp(p.y, this.bottom, this.top);
      if (cr !== r || cy !== p.y) {
        point.set(this.center.x + sx * cr, cy, this.center.z + sz * cr);
        normal.subVectors(p, point);
        const d = normal.length();
        if (d < 1e-9) {
          if (cr !== r) normal.set(sx, 0, sz).multiplyScalar(r > cr ? 1 : -1);
          else normal.set(0, p.y > cy ? 1 : -1, 0);
          return 0;
        }
        normal.multiplyScalar(1 / d);
        return d;
      }
      const out = this.outer - r;
      const inn = this.inner > 0 ? r - this.inner : Infinity;
      const up = this.top - p.y;
      const down = p.y - this.bottom;
      const best = Math.min(out, inn, up, down);
      if (best === up) normal.set(0, 1, 0);
      else if (best === out) normal.set(sx, 0, sz);
      else if (best === inn) normal.set(-sx, 0, -sz);
      else normal.set(0, -1, 0);
      point.copy(p).addScaledVector(normal, best);
      return -best;
    }
    // Past an end: closest point on the nearer end cap.
    let best = Infinity;
    for (const end of [this.from, this.from + this.sweep]) {
      const dx = Math.sin(end);
      const dz = Math.cos(end);
      const cr = clamp(x * dx + z * dz, this.inner, this.outer);
      const px = this.center.x + dx * cr;
      const pz = this.center.z + dz * cr;
      const py = clamp(p.y, this.bottom, this.top);
      const d = Math.hypot(p.x - px, p.y - py, p.z - pz);
      if (d < best) {
        best = d;
        point.set(px, py, pz);
      }
    }
    normal.subVectors(p, point);
    if (best > 1e-6) normal.multiplyScalar(1 / best);
    else normal.set(0, 1, 0);
    return best;
  }

  raycast(origin: Vector3, dir: Vector3, max: number, hit: RayHit): boolean {
    // Sphere tracing on the exact distance, which cannot step through the wall.
    let t = 0;
    for (let i = 0; i < 80; i++) {
      hit.point.copy(origin).addScaledVector(dir, t);
      const d = this.closest(hit.point, _corner, hit.normal);
      if (d < 1e-4) {
        if (i === 0 && d < -1e-4) return false;
        hit.distance = t;
        hit.collider = this;
        return true;
      }
      t += d;
      if (t > max) return false;
    }
    return false;
  }
}
