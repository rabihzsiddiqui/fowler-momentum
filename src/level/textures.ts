import { type DataTexture, DataTexture as Data, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, SRGBColorSpace } from 'three';

/** A surface that repeats without a seam. The alpha of the color holds the height, which also drives the shine. */
export interface Skin {
  map: DataTexture;
  normal: DataTexture;
}

/** Side of one repeat in metres. */
export const TILE = 4;

// Small seeded generator, so the citadel looks the same on every visit.
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LATTICE = new Float32Array(65536);
{
  const r = random(7);
  for (let i = 0; i < LATTICE.length; i++) LATTICE[i] = r();
}

/** Smooth noise that repeats every `period` cells. */
function noise(x: number, y: number, period: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  let u = x - x0;
  let v = y - y0;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const xa = ((x0 % period) + period) % period;
  const xb = (xa + 1) % period;
  const ya = ((((y0 % period) + period) % period) + seed * 37) & 255;
  const yb = (((((y0 + 1) % period) + period) % period) + seed * 37) & 255;
  const a = LATTICE[ya * 256 + xa];
  const b = LATTICE[ya * 256 + xb];
  const c = LATTICE[yb * 256 + xa];
  const d = LATTICE[yb * 256 + xb];
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
}

const recent = new Map<number, { data: Float32Array; px: number }>();

/**
 * Noise in several sizes on top of each other, 0 to 1. `x` and `y` run from 0 to 1 over the tile.
 * `period` is a power of two. Every pattern is worked out once and then shared, each user looks at it from another corner.
 */
function layers(x: number, y: number, period: number, octaves: number, seed: number): number {
  const key = period * 16 + octaves;
  let f = recent.get(key);
  if (!f) {
    const px = Math.min(1024, period * 2 ** (octaves + 2));
    f = { data: new Float32Array(px * px), px };
    for (let o = 0, p = period, amp = 0.5 / (1 - 0.5 ** octaves); o < octaves; o++, p *= 2, amp *= 0.5) {
      for (let j = 0, k = 0; j < px; j++) for (let i = 0; i < px; i++, k++) f.data[k] += amp * noise(((i + 0.5) / px) * p, ((j + 0.5) / px) * p, p, o + 3);
    }
    recent.set(key, f);
  }
  const { data, px } = f;
  const u = (x + seed * 0.1371) * px;
  const v = (y + seed * 0.2719) * px;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fx = u - i;
  const fy = v - j;
  const m = px - 1;
  const top = (j & m) * px;
  const low = ((j + 1) & m) * px;
  const l = i & m;
  const r = (i + 1) & m;
  const t = data[top + l] + (data[top + r] - data[top + l]) * fx;
  return t + (data[low + l] + (data[low + r] - data[low + l]) * fx - t) * fy;
}

const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type Texel = { r: number; g: number; b: number; h: number };

/** Colors are painted as seen on screen. `depth` is how far the relief sticks out, in metres. */
function paint(px: number, depth: number, at: (x: number, y: number, out: Texel) => void): Skin {
  const color = new Uint8Array(px * px * 4);
  const bump = new Uint8Array(px * px * 4);
  const h = new Float32Array(px * px);
  const t: Texel = { r: 0, g: 0, b: 0, h: 0 };
  for (let j = 0; j < px; j++) {
    for (let i = 0; i < px; i++) {
      at((i + 0.5) / px, (j + 0.5) / px, t);
      const k = j * px + i;
      h[k] = t.h;
      color[k * 4] = Math.min(255, t.r * 255);
      color[k * 4 + 1] = Math.min(255, t.g * 255);
      color[k * 4 + 2] = Math.min(255, t.b * 255);
      color[k * 4 + 3] = Math.min(255, Math.max(0, t.h * 255));
    }
  }
  const slope = (depth * px) / TILE / 2;
  for (let j = 0; j < px; j++) {
    for (let i = 0; i < px; i++) {
      const k = j * px + i;
      const dx = (h[j * px + ((i + 1) % px)] - h[j * px + ((i + px - 1) % px)]) * slope;
      const dy = (h[((j + 1) % px) * px + i] - h[((j + px - 1) % px) * px + i]) * slope;
      const n = 1 / Math.hypot(dx, dy, 1);
      bump[k * 4] = (-dx * n * 0.5 + 0.5) * 255;
      bump[k * 4 + 1] = (-dy * n * 0.5 + 0.5) * 255;
      bump[k * 4 + 2] = (n * 0.5 + 0.5) * 255;
      bump[k * 4 + 3] = 255;
    }
  }
  const texture = (data: Uint8Array, srgb: boolean) => {
    const x = new Data(data, px, px, RGBAFormat);
    x.wrapS = x.wrapT = RepeatWrapping;
    x.magFilter = LinearFilter;
    x.minFilter = LinearMipmapLinearFilter;
    x.generateMipmaps = true;
    x.anisotropy = 8;
    if (srgb) x.colorSpace = SRGBColorSpace;
    x.needsUpdate = true;
    return x;
  };
  return { map: texture(color, true), normal: texture(bump, false) };
}

type Rgb = readonly [number, number, number];

/** Rows of cut blocks. Row heights and block widths are in metres and fill the tile exactly. */
function blocks(px: number, rows: number[], widths: [number, number], opts: { seed: number; color: Rgb; vary: number; joint: number; round: number; grain: number; depth: number; wobble: number; lichen?: number }): Skin {
  const r = random(opts.seed);
  const total = rows.reduce((a, b) => a + b, 0);
  const tops: number[] = [];
  let y = 0;
  for (const h of rows) tops.push((y += (h / total) * TILE));
  const cuts = rows.map(() => {
    const list: number[] = [];
    let x = r() * widths[0];
    const first = x;
    while (x < first + TILE - widths[0] * 0.8) {
      list.push(x);
      x += widths[0] + r() * (widths[1] - widths[0]);
    }
    return list;
  });
  const tones = cuts.map((c) => c.map(() => [r(), r()] as const));
  const [cr, cg, cb] = opts.color;
  return paint(px, opts.depth, (u, v, out) => {
    const warp = (layers(u, v, 8, 2, opts.seed + 3) - 0.5) * opts.wobble;
    const warp2 = (layers(u, v, 8, 2, opts.seed + 9) - 0.5) * opts.wobble;
    const x = (((u * TILE + warp) % TILE) + TILE) % TILE;
    const yy = (((v * TILE + warp2) % TILE) + TILE) % TILE;
    let row = 0;
    while (row < tops.length - 1 && yy >= tops[row]) row++;
    const list = cuts[row];
    let i = list.length - 1;
    while (i >= 0 && list[i] > x) i--;
    const from = i >= 0 ? list[i] : list[list.length - 1] - TILE;
    const to = i >= 0 ? (list[i + 1] ?? list[0] + TILE) : list[0];
    const tone = tones[row][(i + list.length) % list.length];
    const edge = Math.min(x - from, to - x, yy - (tops[row - 1] ?? 0), tops[row] - yy);
    const fine = layers(u, v, 32, 4, opts.seed + 5);
    const broad = layers(u, v, 4, 4, opts.seed + 1);
    const body = step(opts.joint * 0.5, opts.joint * 0.5 + opts.round, edge + (fine - 0.5) * opts.round * 0.7);
    const pit = step(0.7, 0.9, layers(u, v, 32, 3, opts.seed + 13));
    out.h = Math.max(0, body * (0.72 + 0.2 * tone[0]) + (fine - 0.5) * opts.grain - pit * 0.16 * opts.grain * 3);
    const light = (1 - opts.vary / 2 + opts.vary * tone[1]) * (0.74 + 0.52 * broad) * (0.86 + 0.28 * fine) * (0.46 + 0.54 * body) * (1 - 0.14 * pit);
    const green = (opts.lichen ?? 0) * step(0.5, 0.8, layers(u, v, 8, 5, opts.seed + 21)) * (1.25 - 0.6 * body);
    out.r = cr * light * (1 - green * 0.32);
    out.g = cg * light * (1 - green * 0.06);
    out.b = cb * light * (1 - green * 0.28);
  });
}

function shingles(px: number): Skin {
  const row = 0.25;
  const wide = 0.25;
  return paint(px, 0.05, (u, v, out) => {
    const y = v * TILE;
    const j = Math.floor(y / row);
    const x = u * TILE + (j % 2) * wide * 0.5;
    const i = Math.floor(x / wide) % Math.round(TILE / wide);
    const fx = x / wide - Math.floor(x / wide);
    const fy = y / row - j;
    const tone = LATTICE[(j * 97 + i * 13) & 65535];
    // The lower end of each slate is round and lies on top of the row below.
    const bend = Math.abs(fx - 0.5) * 2;
    const low = 0.3 * bend * bend;
    const on = step(low - 0.02, low + 0.06, fy) * step(0, 0.09, Math.min(fx, 1 - fx));
    const fine = layers(u, v, 32, 3, 41);
    out.h = on * (0.95 - 0.5 * fy) + (fine - 0.5) * 0.12;
    const light = (0.62 + 0.55 * tone) * (0.7 + 0.5 * fine) * (0.3 + 0.7 * on);
    out.r = 0.42 * light;
    out.g = 0.41 * light;
    out.b = 0.55 * light;
  });
}

function planks(px: number): Skin {
  const wide = 0.25;
  return paint(px, 0.014, (u, v, out) => {
    const y = v * TILE;
    const j = Math.floor(y / wide);
    const f = y / wide - j;
    const tone = LATTICE[(j * 131) & 65535];
    const grain = layers(u + tone, v * 8, 8, 5, 51);
    const edge = step(0, 0.05, Math.min(f, 1 - f));
    out.h = edge * (0.6 + 0.4 * grain);
    const light = (0.65 + 0.5 * tone) * (0.55 + 0.75 * grain) * (0.25 + 0.75 * edge);
    out.r = 0.5 * light;
    out.g = 0.4 * light;
    out.b = 0.33 * light;
  });
}

function rock(px: number): Skin {
  return paint(px, 0.3, (u, v, out) => {
    const a = 1 - Math.abs(layers(u, v, 4, 5, 61) * 2 - 1);
    const b = 1 - Math.abs(layers(u, v, 8, 4, 71) * 2 - 1);
    const fine = layers(u, v, 32, 3, 81);
    out.h = 0.55 * a + 0.35 * b + 0.1 * fine;
    const light = 0.35 + 0.65 * out.h;
    out.r = 0.42 * light;
    out.g = 0.46 * light;
    out.b = 0.58 * light;
  });
}

/** All surfaces of the citadel, made on the spot. */
export function makeSkins() {
  const skins = {
    /** Walls and sides of blocks. */
    ashlar: blocks(1024, [0.5, 0.42, 0.55, 0.5, 0.45, 0.58, 0.5, 0.5], [0.55, 1.25], { seed: 11, color: [0.6, 0.62, 0.68], vary: 0.4, joint: 0.012, round: 0.03, grain: 0.3, depth: 0.045, wobble: 0.03 }),
    /** Whatever she runs on. Paler than the walls, so the way reads at a glance. */
    paving: blocks(1024, [1.05, 0.72, 1.18, 1.05], [0.7, 1.5], { seed: 23, color: [0.66, 0.66, 0.68], vary: 0.26, joint: 0.012, round: 0.024, grain: 0.22, depth: 0.03, wobble: 0.05 }),
    /** The courtyard. Bigger, darker, with moss in places. */
    court: blocks(1024, [1.4, 1.2, 1.4], [1.0, 1.9], { seed: 37, color: [0.5, 0.52, 0.57], vary: 0.42, joint: 0.016, round: 0.032, grain: 0.26, depth: 0.035, wobble: 0.06, lichen: 0.7 }),
    /** Polished dark slabs, for the walls she can run on. */
    slate: blocks(512, [1, 1, 1, 1], [1.3, 2.2], { seed: 53, color: [0.27, 0.3, 0.4], vary: 0.3, joint: 0.012, round: 0.014, grain: 0.07, depth: 0.02, wobble: 0.004 }),
    roof: shingles(512),
    wood: planks(512),
    rock: rock(512),
  };
  recent.clear();
  return skins;
}
export type Skins = ReturnType<typeof makeSkins>;
