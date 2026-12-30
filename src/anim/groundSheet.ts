import { Vector3 } from 'three';
import { RayHit } from '../physics/colliders';
import type { Collider } from '../physics/colliders';

/** Cells along one side, and the size of one (m). */
const N = 15;
const CELL = 0.2;
/** The sheet starts this high above her feet and looks this far down (m). Anything taller is a wall. */
const TOP = 0.95;
const DEEP = 2.6;
/** It never falls faster than this next to an edge, so it lies over the noses of steps like a ramp. */
const SLOPE = 0.72;

const DOWN = new Vector3(0, -1, 0);
const _o = new Vector3();
const _hit = new RayHit();

/**
 * The ground as cloth feels it: a smooth sheet laid over steps, kerbs and slopes around her. A single point
 * of a hem can hang in the corner of a step while the cloth next to it cuts through the edge. Above this sheet
 * nothing does.
 */
export class GroundSheet {
  private readonly cells = new Float32Array(N * N);
  /** The ground itself, before it is smoothed. */
  private readonly bare = new Float32Array(N * N);
  private x0 = 0;
  private z0 = 0;

  /** `feet` is where she stands, `solids` everything close to her. */
  update(feet: Vector3, solids: readonly Collider[]): void {
    this.x0 = Math.round(feet.x / CELL) - (N >> 1);
    this.z0 = Math.round(feet.z / CELL) - (N >> 1);
    const h = this.cells;
    const top = feet.y + TOP;
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < N; k++) {
        _o.set((this.x0 + i) * CELL, top, (this.z0 + k) * CELL);
        let best = DEEP;
        for (const s of solids) {
          const b = s.aabb;
          if (_o.x < b.min.x || _o.x > b.max.x || _o.z < b.min.z || _o.z > b.max.z || b.min.y > top || b.max.y < top - best) continue;
          if (s.raycast(_o, DOWN, best, _hit) && _hit.distance < best) best = _hit.distance;
        }
        h[i * N + k] = best < DEEP ? top - best : -Infinity;
      }
    }
    this.bare.set(h);
    // Two sweeps spread every height outwards, falling with the slope.
    const near = SLOPE * CELL;
    const far = near * Math.SQRT2;
    const take = (at: number, i: number, k: number, fall: number) => {
      if (i >= 0 && i < N && k >= 0 && k < N && h[i * N + k] - fall > h[at]) h[at] = h[i * N + k] - fall;
    };
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < N; k++) {
        const at = i * N + k;
        take(at, i - 1, k, near), take(at, i, k - 1, near), take(at, i - 1, k - 1, far), take(at, i - 1, k + 1, far);
      }
    }
    for (let i = N - 1; i >= 0; i--) {
      for (let k = N - 1; k >= 0; k--) {
        const at = i * N + k;
        take(at, i + 1, k, near), take(at, i, k + 1, near), take(at, i + 1, k + 1, far), take(at, i + 1, k - 1, far);
      }
    }
  }

  /** Lowest height for cloth at a place, or -Infinity where there is no ground near. */
  height(x: number, z: number): number {
    return this.read(this.cells, x, z);
  }

  /** The same without the smoothing. Far below `height` next to the edge of a platform, where cloth may hang down. */
  floor(x: number, z: number): number {
    return this.read(this.bare, x, z);
  }

  private read(h: Float32Array, x: number, z: number): number {
    const u = x / CELL - this.x0;
    const v = z / CELL - this.z0;
    const i = Math.floor(u);
    const k = Math.floor(v);
    if (i < 0 || k < 0 || i >= N - 1 || k >= N - 1) return -Infinity;
    const [a, b] = [u - i, v - k];
    const at = i * N + k;
    const y = (h[at] * (1 - b) + h[at + 1] * b) * (1 - a) + (h[at + N] * (1 - b) + h[at + N + 1] * b) * a;
    return Number.isFinite(y) ? y : -Infinity;
  }
}
