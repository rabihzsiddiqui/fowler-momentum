import { Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector3 } from 'three';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { Lamp } from './builder';

const _p = new Vector3();
const _d = new Vector3();
const _o = new Vector3();
const _hit = new RayHit();
const UP = new Vector3(0, 1, 0);

/** Distances at which the surroundings are felt, near to far. */
const REACH = [0.09, 0.22, 0.5, 1.0, 1.9];

/** Works out once what never changes: dark corners and the light of the lamps. */
export class Baker {
  private readonly colors: Color[];

  constructor(private readonly world: CollisionWorld, private readonly lamps: readonly Lamp[]) {
    this.colors = lamps.map((l) => new Color(l.color));
  }

  /** How open a point is, 0 to 1. Compares the room it should have with the room it has. */
  open(p: Vector3, n: Vector3): number {
    let shut = 0;
    let weight = 0.42;
    for (const h of REACH) {
      _p.copy(p).addScaledVector(n, h);
      const d = this.world.distance(_p, h);
      shut += (weight * (h - Math.max(0, d))) / h;
      weight *= 0.78;
    }
    return Math.max(0.24, 1 - shut * 0.8);
  }

  /** Adds the lamps to `out` (r, g, b), and to `way` the direction most of it comes from. Its length says how much of the light comes from there. */
  lit(p: Vector3, n: Vector3, out: Float32Array, at: number, way: Float32Array, wayAt: number): void {
    let all = 0;
    for (let i = 0; i < this.lamps.length; i++) {
      const l = this.lamps[i];
      _d.subVectors(l.at, p);
      const d2 = _d.lengthSq();
      if (d2 > l.reach * l.reach) continue;
      const d = Math.sqrt(d2);
      const facing = (_d.dot(n) / d) * 0.85 + 0.15;
      if (facing <= 0) continue;
      const window = 1 - (d2 / (l.reach * l.reach)) ** 2;
      const light = (facing * l.power * window * window * 5) / (d2 + 0.7);
      if (light < 0.002) continue;
      _d.multiplyScalar(1 / d);
      _o.copy(p).addScaledVector(n, 0.04);
      const free = l.kind === 'glow' ? 0.35 : 0.3;
      if (d > free && this.world.raycast(_o, _d, d - free, _hit)) continue;
      const c = this.colors[i];
      out[at] += c.r * light;
      out[at + 1] += c.g * light;
      out[at + 2] += c.b * light;
      all += light;
      // The light of runes comes from all along them, so it has no clear direction.
      const sure = light * (l.kind === 'glow' ? 0.3 : 1);
      way[wayAt] += _d.x * sure;
      way[wayAt + 1] += _d.y * sure;
      way[wayAt + 2] += _d.z * sure;
    }
    if (all > 0) for (let k = 0; k < 3; k++) way[wayAt + k] /= all;
  }

  readonly vertex = (p: Vector3, n: Vector3, out: Float32Array, at: number, way: Float32Array, wayAt: number): void => {
    this.lit(p, n, out, at, way, wayAt);
    out[at + 3] = this.open(p, n);
  };

  /** The same for a large flat floor, as textures: light with openness, and where the light comes from. */
  floor(cx: number, cz: number, w: number, d: number, y: number, cell = 0.25): { map: DataTexture; way: DataTexture } {
    const nx = Math.round(w / cell);
    const nz = Math.round(d / cell);
    const half = 2;
    const mx = Math.ceil(nx / half) + 1;
    const mz = Math.ceil(nz / half) + 1;
    const light = new Float32Array(mx * mz * 4);
    const from = new Float32Array(mx * mz * 4);
    const p = new Vector3();
    for (let j = 0; j < mz; j++) {
      for (let i = 0; i < mx; i++) {
        p.set(cx - w / 2 + i * half * cell, y, cz - d / 2 + j * half * cell);
        this.lit(p, UP, light, (j * mx + i) * 4, from, (j * mx + i) * 4);
      }
    }
    const data = new Uint16Array(nx * nz * 4);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        p.set(cx - w / 2 + (i + 0.5) * cell, y, cz - d / 2 + (j + 0.5) * cell);
        const k = (j * nx + i) * 4;
        const u = (i + 0.5) / half;
        const v = (j + 0.5) / half;
        const a = Math.floor(u);
        const b = Math.floor(v);
        for (let c = 0; c < 3; c++) {
          const at = (x: number, z: number) => light[(z * mx + x) * 4 + c];
          const top = at(a, b) + (at(a + 1, b) - at(a, b)) * (u - a);
          const low = at(a, b + 1) + (at(a + 1, b + 1) - at(a, b + 1)) * (u - a);
          data[k + c] = DataUtils.toHalfFloat(top + (low - top) * (v - b));
        }
        data[k + 3] = DataUtils.toHalfFloat(this.open(p, UP));
      }
    }
    const texture = (values: Uint16Array, width: number, height: number) => {
      const t = new DataTexture(values, width, height, RGBAFormat, HalfFloatType);
      t.magFilter = t.minFilter = LinearFilter;
      t.needsUpdate = true;
      return t;
    };
    return { map: texture(data, nx, nz), way: texture(Uint16Array.from(from, DataUtils.toHalfFloat), mx, mz) };
  }
}
