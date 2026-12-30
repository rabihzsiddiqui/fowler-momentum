import type { Vector3 } from 'three';

/*
 * The mist on the ground as something that moves: a flat grid around her, with how thick the mist is and how fast the air
 * flows in each cell. It goes along with her in whole cells, so that what she stirred stays where it is. Knows nothing about
 * the game: `stirring.ts` tells it what stirs the mist, and `mist.ts` draws it. After Peak Fowler.
 */

/** Metres between cells, and cells along each side. */
export const CELL = 0.35;
export const SIDE = 128;
/** The longest and the shortest time one step may cover, in seconds. After a hitch the mist falls behind and does not jump. */
const LONGEST = 1 / 30;
const SHORTEST = 1 / 75;
/** The share of its speed that moving air loses, for each second. Higher settles sooner. */
const DAMPING = 1.5;
/** How quickly mist fills the gaps again, and how quickly wisps drift back into their own pattern, for each second. */
const REFILL = 0.22;
const UNWIND = 0.3;
/** Speed of the slow drift that never stops, and how strongly eddies keep turning. */
const DRIFT = 0.22;
const CURL = 0.35;
/** Metres above the ground at which something stirs the mist about a third as much. */
const REACH = 1;
/** The fastest the air can move (m/s), and how thick mist can pile up where it is pushed aside. Undisturbed mist is 1. */
const FASTEST = 12;
const THICKEST = 1.8;
/** How far the edge of a gap reaches, as a multiple of its radius, and how much of what was cleared piles up there. */
const EDGE = 1.5;
const HEAP = 0.35;
/** How far wisps can be pulled from where they belong, in metres. */
export const FARTHEST = 4;

/** Something that moves through the mist in a straight line. */
export interface Stroke {
  from: Vector3;
  to: Vector3;
  radius: number;
  /** The speed it drags the air along with, and how fully, from 0 to 1. */
  dragX: number;
  dragZ: number;
  hold: number;
  /** The speed at which it pushes air out to both sides. */
  aside: number;
  /** The share of the mist it takes away, from 0 to 1. */
  clear: number;
}

/** Something that goes off in one place. */
export interface Burst {
  radius: number;
  /** The speed at which air flies outwards. */
  speed?: number;
  /** The speed at which air is set turning. The sign is the direction. */
  spin?: number;
  clear?: number;
}

const layer = () => new Float32Array(SIDE * SIDE);
const LAST = SIDE - 1;

export class MistGrid {
  /** How thick the mist is in each cell, going along x first. */
  density = layer().fill(1);
  /** How far the wisps in each cell have been carried from where they belong, in metres. */
  carriedX = layer();
  carriedZ = layer();
  /** How fast the air flows, on top of the slow drift. */
  speedX = layer();
  speedZ = layer();
  /** The corner with the lowest numbers, counted in cells from the middle of the world. */
  column = 0;
  row = 0;
  /** 1 where the air is free, 0 inside walls and blocks. */
  readonly open = new Uint8Array(SIDE * SIDE);
  /** Two patterns of slow drift that it goes back and forth between. */
  private readonly drifts = [layer(), layer(), layer(), layer()] as const;
  private readonly turning = layer();
  private spare = [layer(), layer(), layer(), layer(), layer()];
  private waiting = 0;
  private time = 0;
  private placed = false;

  /** `free` tells whether the air is free at a place on the ground. `strength` scales everything that acts on the mist. */
  constructor(private readonly free: (x: number, z: number) => boolean, public strength = 1) {}

  get minX(): number {
    return this.column * CELL;
  }
  get minZ(): number {
    return this.row * CELL;
  }

  private prepare(k: number, j: number): void {
    const i = j * SIDE + k;
    const x = (this.column + k + 0.5) * CELL;
    const z = (this.row + j + 0.5) * CELL;
    this.open[i] = this.free(x, z) ? 1 : 0;
    // Each is the slope of a gently rolling surface turned a quarter round, so the air circles and never bunches up.
    const a = 0.42;
    const b = 0.31;
    const c = 0.23;
    const e = 0.15;
    const [oneX, oneZ, twoX, twoZ] = this.drifts;
    oneX[i] = Math.cos(z * a + 1) * Math.sin(x * b) + 0.6 * Math.cos(z * c + x * e);
    oneZ[i] = -(b / a) * Math.sin(z * a + 1) * Math.cos(x * b) - 0.6 * (e / c) * Math.cos(z * c + x * e);
    twoX[i] = Math.sin(z * b + 2) * Math.cos(x * a + 0.7);
    twoZ[i] = -(a / b) * Math.cos(z * b + 2) * Math.sin(x * a + 0.7);
  }

  /** Goes along with somebody at this place. Mist that comes in at the edge is undisturbed. */
  follow(x: number, z: number): void {
    const column = Math.round(x / CELL) - SIDE / 2;
    const row = Math.round(z / CELL) - SIDE / 2;
    const dx = column - this.column;
    const dz = row - this.row;
    // Moves some metres at a time, so most frames have nothing to do.
    if (this.placed && Math.abs(dx) < 6 && Math.abs(dz) < 6) return;
    this.column = column;
    this.row = row;
    if (!this.placed || Math.abs(dx) >= SIDE || Math.abs(dz) >= SIDE) {
      this.placed = true;
      this.density.fill(1);
      for (const l of [this.carriedX, this.carriedZ, this.speedX, this.speedZ]) l.fill(0);
      for (let j = 0; j < SIDE; j++) for (let k = 0; k < SIDE; k++) this.prepare(k, j);
      return;
    }
    const shift = (from: Float32Array | Uint8Array, fresh: number) => {
      const rows = Array.from({ length: SIDE }, (_, j) => (dz > 0 ? j : LAST - j));
      for (const j of rows) {
        const source = j + dz;
        const at = j * SIDE;
        if (source < 0 || source > LAST) {
          from.fill(fresh, at, at + SIDE);
          continue;
        }
        const k0 = Math.max(0, dx);
        const k1 = Math.min(SIDE, SIDE + dx);
        from.copyWithin(at + k0 - dx, source * SIDE + k0, source * SIDE + k1);
        if (dx > 0) from.fill(fresh, at + SIDE - dx, at + SIDE);
        else if (dx < 0) from.fill(fresh, at, at - dx);
      }
    };
    shift(this.density, 1);
    for (const l of [this.carriedX, this.carriedZ, this.speedX, this.speedZ, ...this.drifts, this.open]) shift(l, 0);
    for (let j = 0; j < SIDE; j++) {
      const fresh = j + dz < 0 || j + dz > LAST;
      if (fresh) for (let k = 0; k < SIDE; k++) this.prepare(k, j);
      else if (dx > 0) for (let k = SIDE - dx; k < SIDE; k++) this.prepare(k, j);
      else for (let k = 0; k < -dx; k++) this.prepare(k, j);
    }
  }

  /** How much something at this height acts on the mist, from 0 to 1. */
  private atHeight(y: number): number {
    return Math.min(1, Math.exp(-Math.max(0, y) / REACH) * this.strength);
  }

  private first(v: number, corner: number): number {
    return Math.max(0, Math.floor((v - corner) / CELL));
  }
  private last(v: number, corner: number): number {
    return Math.min(LAST, Math.floor((v - corner) / CELL));
  }

  /** Whether nothing stands between two places on the ground. Something at the very end does not count. */
  private reaches(x0: number, z0: number, x1: number, z1: number): boolean {
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / CELL);
    for (let s = 1; s < steps - 1; s++) {
      const k = Math.floor((x0 + ((x1 - x0) * s) / steps - this.minX) / CELL);
      const j = Math.floor((z0 + ((z1 - z0) * s) / steps - this.minZ) / CELL);
      if (k >= 0 && j >= 0 && k < SIDE && j < SIDE && !this.open[j * SIDE + k]) return false;
    }
    return true;
  }

  /** Takes mist out of a cell, or piles some up around the edge. `far` is 1 at the edge of the gap. */
  private thin(i: number, far: number, share: number): void {
    if (far < 1) this.density[i] *= 1 - share * (1 - far * far) ** 2;
    else this.density[i] = Math.min(THICKEST, this.density[i] + share * HEAP * Math.sin((Math.PI * (far - 1)) / (EDGE - 1)));
  }

  stroke({ from, to, radius, dragX, dragZ, hold, aside, clear }: Stroke): void {
    if (this.atHeight(Math.min(from.y, to.y)) < 0.03) return;
    const { minX, minZ } = this;
    const alongX = to.x - from.x;
    const alongZ = to.z - from.z;
    const length = alongX * alongX + alongZ * alongZ;
    const wide = radius * EDGE;
    const k0 = this.first(Math.min(from.x, to.x) - wide, minX);
    const k1 = this.last(Math.max(from.x, to.x) + wide, minX);
    const j0 = this.first(Math.min(from.z, to.z) - wide, minZ);
    const j1 = this.last(Math.max(from.z, to.z) + wide, minZ);
    for (let j = j0; j <= j1; j++) {
      for (let k = k0; k <= k1; k++) {
        const x = minX + (k + 0.5) * CELL;
        const z = minZ + (j + 0.5) * CELL;
        const t = length ? Math.max(0, Math.min(1, ((x - from.x) * alongX + (z - from.z) * alongZ) / length)) : 0;
        const outX = x - from.x - alongX * t;
        const outZ = z - from.z - alongZ * t;
        const away = Math.hypot(outX, outZ);
        const far = away / radius;
        if (far >= EDGE) continue;
        const i = j * SIDE + k;
        const much = this.atHeight(from.y + (to.y - from.y) * t);
        this.thin(i, far, clear * much);
        if (far >= 1 || !this.open[i]) continue;
        const near = (1 - far * far) * much;
        const push = away > 1e-3 ? (aside * near * far) / away : 0;
        this.speedX[i] += (dragX - this.speedX[i]) * hold * near + outX * push;
        this.speedZ[i] += (dragZ - this.speedZ[i]) * hold * near + outZ * push;
      }
    }
  }

  burst(at: Vector3, { radius, speed = 0, spin = 0, clear = 0 }: Burst): void {
    const much = this.atHeight(at.y);
    if (much < 0.03) return;
    const { minX, minZ } = this;
    const wide = radius * EDGE;
    const k1 = this.last(at.x + wide, minX);
    const j1 = this.last(at.z + wide, minZ);
    for (let j = this.first(at.z - wide, minZ); j <= j1; j++) {
      for (let k = this.first(at.x - wide, minX); k <= k1; k++) {
        const outX = minX + (k + 0.5) * CELL - at.x;
        const outZ = minZ + (j + 0.5) * CELL - at.z;
        const away = Math.hypot(outX, outZ);
        const far = away / radius;
        if (far >= EDGE || !this.reaches(at.x, at.z, at.x + outX, at.z + outZ)) continue;
        const i = j * SIDE + k;
        this.thin(i, far, clear * much);
        if (far >= 1 || !this.open[i] || away < 1e-3) continue;
        // Strongest half way out. The very middle stays where it is.
        const near = (2.6 * far * (1 - far * far) * much) / away;
        this.speedX[i] += (outX * speed - outZ * spin) * near;
        this.speedZ[i] += (outZ * speed + outX * spin) * near;
      }
    }
  }

  /** Lets time pass. Returns whether anything moved. */
  update(dt: number): boolean {
    this.waiting += Math.max(0, dt);
    if (this.waiting < SHORTEST) return false;
    this.step(Math.min(this.waiting, LONGEST));
    this.waiting = 0;
    return true;
  }

  private step(dt: number): void {
    const { open, turning, density, carriedX, carriedZ, speedX, speedZ } = this;
    const w = SIDE;
    this.time += dt;
    const last = w * LAST;
    const half = 0.5 / CELL;
    for (let i = w; i < last; i++) turning[i] = open[i] ? (speedZ[i + 1] - speedZ[i - 1] - speedX[i + w] + speedX[i - w]) * half : 0;
    // Pushes air around the middle of each eddy, where the grid would otherwise smooth it away.
    for (let i = w; i < last; i++) {
      const turn = turning[i];
      if (turn < 0.05 && turn > -0.05) continue;
      const toX = Math.abs(turning[i + 1]) - Math.abs(turning[i - 1]);
      const toZ = Math.abs(turning[i + w]) - Math.abs(turning[i - w]);
      const push = (CURL * CELL * turn * dt) / (Math.sqrt(toX * toX + toZ * toZ) + 1e-4);
      speedX[i] += toZ * push;
      speedZ[i] -= toX * push;
    }

    // Each cell takes over what the air brings along, by looking back at where that air was a moment ago.
    const [nextDensity, nextCarriedX, nextCarriedZ, nextSpeedX, nextSpeedZ] = this.spare;
    const [oneX, oneZ, twoX, twoZ] = this.drifts;
    const one = Math.cos(this.time * 0.13) * DRIFT;
    const two = Math.sin(this.time * 0.13) * DRIFT;
    const slow = Math.exp(-DAMPING * dt);
    const fill = 1 - Math.exp(-REFILL * dt);
    const back = Math.exp(-UNWIND * dt);
    const scale = dt / CELL;
    const top = LAST - 0.001;
    for (let j = 0, i = 0; j < w; j++) {
      for (let k = 0; k < w; k++, i++) {
        if (!open[i]) {
          nextDensity[i] = density[i] + (1 - density[i]) * fill;
          nextSpeedX[i] = nextSpeedZ[i] = nextCarriedX[i] = nextCarriedZ[i] = 0;
          continue;
        }
        let sx = speedX[i];
        let sz = speedZ[i];
        const fast = sx * sx + sz * sz;
        if (fast > FASTEST * FASTEST) {
          const less = FASTEST / Math.sqrt(fast);
          sx *= less;
          sz *= less;
        }
        const flowX = sx + oneX[i] * one + twoX[i] * two;
        const flowZ = sz + oneZ[i] * one + twoZ[i] * two;
        const x = Math.max(0, Math.min(top, k - flowX * scale));
        const z = Math.max(0, Math.min(top, j - flowZ * scale));
        const kx = x | 0;
        const jz = z | 0;
        const fx = x - kx;
        const fz = z - jz;
        const a = jz * w + kx;
        const b = a + w;
        const p = (1 - fx) * (1 - fz);
        const q = fx * (1 - fz);
        const r = (1 - fx) * fz;
        const s = fx * fz;
        const thick = density[a] * p + density[a + 1] * q + density[b] * r + density[b + 1] * s;
        nextDensity[i] = thick + (1 - thick) * fill;
        // Mist that touches a wall slides along it, because the air inside walls stands still.
        nextSpeedX[i] = Math.max(-FASTEST, Math.min(FASTEST, speedX[a] * p + speedX[a + 1] * q + speedX[b] * r + speedX[b + 1] * s)) * slow;
        nextSpeedZ[i] = Math.max(-FASTEST, Math.min(FASTEST, speedZ[a] * p + speedZ[a + 1] * q + speedZ[b] * r + speedZ[b + 1] * s)) * slow;
        const cx = (carriedX[a] * p + carriedX[a + 1] * q + carriedX[b] * r + carriedX[b + 1] * s + flowX * dt) * back;
        const cz = (carriedZ[a] * p + carriedZ[a + 1] * q + carriedZ[b] * r + carriedZ[b + 1] * s + flowZ * dt) * back;
        nextCarriedX[i] = Math.max(-FARTHEST, Math.min(FARTHEST, cx));
        nextCarriedZ[i] = Math.max(-FARTHEST, Math.min(FARTHEST, cz));
      }
    }
    this.spare = [density, carriedX, carriedZ, speedX, speedZ];
    this.density = nextDensity;
    this.carriedX = nextCarriedX;
    this.carriedZ = nextCarriedZ;
    this.speedX = nextSpeedX;
    this.speedZ = nextSpeedZ;
  }
}
