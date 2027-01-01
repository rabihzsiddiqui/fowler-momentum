import { Vector3 } from 'three';
import { C } from '../config';
import { smoothstep } from '../core/math';
import { ArcCollider, BoxCollider, type Collider } from '../physics/colliders';
import { GroundCollider } from '../physics/ground';

/** Cells along one side, and the size of one (m). */
const N = 23;
const CELL = 0.1;
/** Tops higher than this above her feet are walls (m). */
const TOP = 0.95;
/** Next to an edge the sheet falls no faster than this, so it hangs over the noses of steps like cloth does. */
const SLOPE = 1.4;

const _p = new Vector3();
const _q = new Vector3();
const _n = new Vector3();

/** The upper side of one solid: a flat patch that may be tilted. */
interface Top {
  solid: Collider;
  /** Position on the patch, in metres from its middle along both sides, as a linear function of x and z. */
  a: [number, number, number];
  b: [number, number, number];
  half: [number, number];
  /** Height in its middle, and what every metre along both sides adds to it. */
  y: number;
  rise: [number, number];
  /** She can walk there from where she is. */
  ground: boolean;
}

/**
 * The ground as cloth feels it: a smooth sheet laid over steps, kerbs and slopes around her. A single point
 * of a hem can hang in the corner of a step while the cloth next to it cuts through the edge. Above this sheet
 * nothing does. Walls and the drop behind an edge are not part of it.
 */
export class GroundSheet {
  private readonly raw = new Float32Array(N * N);
  private readonly cells = new Float32Array(N * N);
  private readonly from = new Int16Array(N * N);
  private readonly queue = new Int16Array(N * N);
  private readonly tops: Top[] = [];
  private count = 0;
  private x0 = 0;
  private z0 = 0;
  private feet = NaN;
  private seen = 0;
  /** Anything she could not step onto from the ground next to it is a wall as well (m). */
  private step = 0;
  /** Results of the two helpers below, kept here so that they allocate nothing. */
  private readonly range = [0, 0, 0, 0];
  private y = 0;
  /** Highest place of the sheet, to skip everything above it. */
  highest = -Infinity;

  /** `middle` is where the cloth hangs, at the height of her feet. `solids` is everything close to her. */
  update(middle: Vector3, solids: readonly Collider[]): void {
    const x0 = Math.round(middle.x / CELL) - (N >> 1);
    const z0 = Math.round(middle.z / CELL) - (N >> 1);
    // Solids never move, so while she stands there is nothing to do.
    if (x0 === this.x0 && z0 === this.z0 && Math.abs(middle.y - this.feet) < 2e-3 && solids.length === this.seen) return;
    this.x0 = x0;
    this.z0 = z0;
    this.feet = middle.y;
    this.seen = solids.length;
    this.step = C.body.step + 0.02;
    const { raw, cells, from } = this;
    raw.fill(-Infinity);
    from.fill(-1);
    this.count = 0;
    for (const s of solids) if (s.aabb.min.y < middle.y + TOP && this.read(s)) this.lay(this.count - 1);
    this.walk(middle.y);
    cells.set(raw);
    for (let i = 0; i < this.count; i++) if (this.tops[i].ground) this.drape(i);
    this.highest = -Infinity;
    for (let i = 0; i < cells.length; i++) if (cells[i] > this.highest) this.highest = cells[i];
  }

  /** Lowest height for cloth at a place, or -Infinity where there is no ground near. */
  height(x: number, z: number): number {
    return this.at(this.cells, x, z);
  }

  /** The ground itself, without the smoothing. Lower than `height` next to an edge. */
  floor(x: number, z: number): number {
    return this.at(this.raw, x, z);
  }

  private at(h: Float32Array, x: number, z: number): number {
    const u = x / CELL - this.x0;
    const v = z / CELL - this.z0;
    const i = Math.floor(u);
    const k = Math.floor(v);
    if (i < 0 || k < 0 || i >= N - 1 || k >= N - 1) return -Infinity;
    const a = u - i;
    const b = v - k;
    const at = i * N + k;
    const y = (h[at] * (1 - b) + h[at + 1] * b) * (1 - a) + (h[at + N] * (1 - b) + h[at + N + 1] * b) * a;
    return y > -1e6 ? y : -Infinity;
  }

  /** Forgets every patch that cannot be reached from below her with steps she could take. */
  private walk(feet: number): void {
    const { raw, from, queue, tops } = this;
    for (let i = 0; i < this.count; i++) tops[i].ground = false;
    const mid = N >> 1;
    let end = 0;
    const visit = (at: number) => {
      tops[from[at]].ground = true;
      from[at] = -2 - from[at];
      queue[end++] = at;
    };
    for (let i = mid - 3; i <= mid + 3; i++) for (let k = mid - 3; k <= mid + 3; k++) if (from[i * N + k] >= 0 && Math.abs(raw[i * N + k] - feet) < this.step) visit(i * N + k);
    if (!end && from[mid * N + mid] >= 0) visit(mid * N + mid);
    for (let n = 0; n < end; n++) {
      const at = queue[n];
      const k = at % N;
      if (k > 0) this.stepOver(at, at - 1, visit);
      if (k < N - 1) this.stepOver(at, at + 1, visit);
      if (at >= N) this.stepOver(at, at - N, visit);
      if (at < N * (N - 1)) this.stepOver(at, at + N, visit);
    }
    for (let at = 0; at < raw.length; at++) if (from[at] >= -1) raw[at] = -Infinity;
  }

  private stepOver(at: number, next: number, visit: (at: number) => void): void {
    if (this.from[next] >= 0 && Math.abs(this.raw[next] - this.raw[at]) < this.step) visit(next);
  }

  /** Cells that a patch covers, or comes within `reach` of. */
  private span({ solid }: Top, reach: number): void {
    const { min, max } = solid.aabb;
    const r = this.range;
    r[0] = Math.max(0, Math.ceil((min.x - reach) / CELL) - this.x0);
    r[1] = Math.min(N - 1, Math.floor((max.x + reach) / CELL) - this.x0);
    r[2] = Math.max(0, Math.ceil((min.z - reach) / CELL) - this.z0);
    r[3] = Math.min(N - 1, Math.floor((max.z + reach) / CELL) - this.z0);
  }

  /** Finds the closest place of a patch to a cell: how far it is, and its height in `this.y`. */
  private away(top: Top, i: number, k: number): number {
    const { a, b, half, rise, solid } = top;
    const x = (this.x0 + i) * CELL;
    const z = (this.z0 + k) * CELL;
    if (solid instanceof GroundCollider) {
      this.y = solid.height(x, z);
      return 0;
    }
    if (solid instanceof ArcCollider) {
      this.y = solid.top;
      return Math.max(0, solid.closest(_p.set(x, solid.top - 1e-3, z), _q, _n));
    }
    const u = a[0] + a[1] * x + a[2] * z;
    const v = b[0] + b[1] * x + b[2] * z;
    const cu = u < -half[0] ? -half[0] : u > half[0] ? half[0] : u;
    const cv = v < -half[1] ? -half[1] : v > half[1] ? half[1] : v;
    this.y = top.y + rise[0] * cu + rise[1] * cv;
    return cu === u && cv === v ? 0 : Math.sqrt((u - cu) * (u - cu) + (v - cv) * (v - cv));
  }

  /** Puts the patch itself into the cells it covers. */
  private lay(id: number): void {
    const { raw, from, range } = this;
    const top = this.tops[id];
    this.span(top, 0);
    for (let i = range[0]; i <= range[1]; i++) {
      for (let at = i * N + range[2], k = range[2]; k <= range[3]; k++, at++) {
        if (this.away(top, i, k) > 0 || this.y > this.feet + TOP || this.y <= raw[at]) continue;
        raw[at] = this.y;
        from[at] = id;
      }
    }
  }

  /** Lets the sheet hang down from the edges of a patch. */
  private drape(id: number): void {
    const { raw, cells, range, step } = this;
    const top = this.tops[id];
    // Hills have no edges to hang from.
    if (top.solid instanceof GroundCollider) return;
    this.span(top, this.step / SLOPE);
    for (let i = range[0]; i <= range[1]; i++) {
      for (let at = i * N + range[2], k = range[2]; k <= range[3]; k++, at++) {
        if (raw[at] === -Infinity) continue;
        const away = this.away(top, i, k);
        const over = this.y - raw[at];
        if (away <= 0 || over <= SLOPE * away) continue;
        const h = raw[at] + (over - SLOPE * away) * (1 - smoothstep(step, step * 1.2, over));
        if (h > cells[at]) cells[at] = h;
      }
    }
  }

  private read(s: Collider): boolean {
    const top = (this.tops[this.count] ??= { solid: s, a: [0, 0, 0], b: [0, 0, 0], half: [0, 0], y: 0, rise: [0, 0], ground: false });
    top.solid = s;
    if (s instanceof BoxCollider) {
      // The side that looks up most
      const [x, y, z] = s.axes;
      const up = Math.abs(y.y) >= Math.abs(x.y) && Math.abs(y.y) >= Math.abs(z.y) ? 1 : Math.abs(x.y) > Math.abs(z.y) ? 0 : 2;
      const n = s.axes[up];
      if (Math.abs(n.y) < 0.5) return false;
      const high = s.half.getComponent(up) * Math.sign(n.y);
      const [mx, my, mz] = [s.center.x + n.x * high, s.center.y + n.y * high, s.center.z + n.z * high];
      top.y = my;
      [up === 0 ? 1 : 0, up === 2 ? 1 : 2].forEach((axis, side) => {
        const e = s.axes[axis];
        const line = side ? top.b : top.a;
        line[1] = e.x - (e.y * n.x) / n.y;
        line[2] = e.z - (e.y * n.z) / n.y;
        line[0] = -line[1] * mx - line[2] * mz;
        top.half[side] = s.half.getComponent(axis);
        top.rise[side] = e.y;
      });
    } else if (!(s instanceof ArcCollider || s instanceof GroundCollider)) return false;
    this.count++;
    return true;
  }
}
