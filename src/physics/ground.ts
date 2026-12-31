import { Vector3 } from 'three';
import { Collider, type RayHit } from './colliders';

const _n = new Vector3();

/**
 * Hilly ground: a grid of heights with two triangles in each cell. The picture is drawn from the same triangles, so what she
 * stands on is exactly what shows. The way it faces is rounded off between the corners, so that feet and hips roll over the hills.
 */
export class GroundCollider extends Collider {
  readonly heights: Float32Array;
  readonly normals: Float32Array;

  /** `nx` and `nz` count the corners of the grid along both sides, `cell` is the distance between them (m). */
  constructor(readonly x0: number, readonly z0: number, readonly nx: number, readonly nz: number, readonly cell: number, height: (x: number, z: number) => number) {
    super({ climb: false });
    const h = (this.heights = new Float32Array(nx * nz));
    let low = Infinity;
    let high = -Infinity;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const y = height(x0 + i * cell, z0 + j * cell);
        h[j * nx + i] = y;
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    }
    this.normals = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const [a, b] = [Math.max(0, i - 1), Math.min(nx - 1, i + 1)];
        const [c, d] = [Math.max(0, j - 1), Math.min(nz - 1, j + 1)];
        _n.set((h[j * nx + a] - h[j * nx + b]) / ((b - a) * cell), 1, (h[c * nx + i] - h[d * nx + i]) / ((d - c) * cell)).normalize();
        _n.toArray(this.normals, (j * nx + i) * 3);
      }
    }
    this.aabb.min.set(x0, low - 1, z0);
    this.aabb.max.set(x0 + (nx - 1) * cell, high, z0 + (nz - 1) * cell);
  }

  /** Height of the ground at a place, or -Infinity beside it. */
  height(x: number, z: number): number {
    const u = (x - this.x0) / this.cell;
    const v = (z - this.z0) / this.cell;
    const i = Math.min(this.nx - 2, Math.floor(u));
    const j = Math.min(this.nz - 2, Math.floor(v));
    if (!(i >= 0 && j >= 0 && u <= this.nx - 1 && v <= this.nz - 1)) return -Infinity;
    const h = this.heights;
    const k = j * this.nx + i;
    const a = u - i;
    const b = v - j;
    if (a + b <= 1) return h[k] + (h[k + 1] - h[k]) * a + (h[k + this.nx] - h[k]) * b;
    const last = h[k + this.nx + 1];
    return last + (h[k + this.nx] - last) * (1 - a) + (h[k + 1] - last) * (1 - b);
  }

  /** Which way it faces there. */
  facing(x: number, z: number, out: Vector3): Vector3 {
    const u = Math.min(this.nx - 1, Math.max(0, (x - this.x0) / this.cell));
    const v = Math.min(this.nz - 1, Math.max(0, (z - this.z0) / this.cell));
    const i = Math.min(this.nx - 2, Math.floor(u));
    const j = Math.min(this.nz - 2, Math.floor(v));
    const a = u - i;
    const b = v - j;
    const k = (j * this.nx + i) * 3;
    const l = k + this.nx * 3;
    const n = this.normals;
    const at = (c: number) => (n[k + c] * (1 - a) + n[k + 3 + c] * a) * (1 - b) + (n[l + c] * (1 - a) + n[l + 3 + c] * a) * b;
    return out.set(at(0), at(1), at(2)).normalize();
  }

  closest(p: Vector3, point: Vector3, normal: Vector3): number {
    const h = this.height(p.x, p.z);
    if (h === -Infinity) {
      normal.set(0, 1, 0);
      point.copy(p);
      return Infinity;
    }
    this.facing(p.x, p.z, normal);
    // The hills are gentle, so close to them they are as good as flat.
    const d = (p.y - h) * normal.y;
    point.copy(p).addScaledVector(normal, -d);
    return d;
  }

  raycast(origin: Vector3, dir: Vector3, max: number, hit: RayHit): boolean {
    const flat = Math.hypot(dir.x, dir.z);
    const above = (t: number) => origin.y + dir.y * t - this.height(origin.x + dir.x * t, origin.z + dir.z * t);
    let t = 0;
    if (flat < 1e-6) {
      t = above(0);
      if (dir.y >= 0 || !(t >= 0 && t <= max)) return false;
    } else {
      if (Math.min(origin.y, origin.y + dir.y * max) > this.aabb.max.y) return false;
      let room = above(0);
      if (room < 0) return false;
      let last = 0;
      // As far as the ground could not have come up to it yet, but always on by a part of a cell.
      while (room > 0) {
        if (t >= max) return false;
        last = t;
        t = Math.min(max, t + Math.max((this.cell * 0.3) / flat, room === Infinity ? 1 : room / (Math.abs(dir.y) + 1.6 * flat)));
        room = above(t);
      }
      for (let i = 0; i < 18; i++) {
        const mid = (last + t) / 2;
        if (above(mid) > 0) last = mid;
        else t = mid;
      }
    }
    hit.distance = t;
    hit.point.copy(origin).addScaledVector(dir, t);
    this.facing(hit.point.x, hit.point.z, hit.normal);
    hit.collider = this;
    return true;
  }
}
