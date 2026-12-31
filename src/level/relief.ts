/*
 * Makes the pictures that describe a surface, starting from its real shape: a height for every point.
 * Slopes, sheltered corners, wear and dirt all follow from that height, so they agree with each other.
 * The same way as in Peak Fowler. Knows nothing about the browser, so it can run in a worker.
 */

export type ReliefKind = 'ashlar' | 'paving' | 'court' | 'slate' | 'roof' | 'wood' | 'rock' | 'turf' | 'trail';

export interface Relief {
  size: number;
  /** sRGB colour. */
  color: Uint8Array;
  /** Which way the surface faces. */
  normal: Uint8Array;
  /** Red: how open to the sky. Green: roughness. Blue: metal. Alpha: height, for depth in the joints and for water. */
  detail: Uint8Array;
}

/** Metres covered by one picture, and its pixels along each side. */
export const RELIEFS: Record<ReliefKind, { span: number; size: number }> = {
  ashlar: { span: 4, size: 1024 },
  paving: { span: 4, size: 1024 },
  court: { span: 4, size: 1024 },
  slate: { span: 4, size: 512 },
  roof: { span: 4, size: 512 },
  wood: { span: 2, size: 512 },
  rock: { span: 4, size: 512 },
  turf: { span: 3, size: 512 },
  trail: { span: 3, size: 512 },
};

const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** A fixed sequence of random-looking numbers, so the citadel looks the same on every visit. */
export function scatter(seed: number): () => number {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

/** Soft random blotches from 0 to 1 that join up at the edges, with finer ones added over each other. */
export function blotches(size: number, across: number, up: number, octaves: number, seed: number): Float32Array {
  const random = scatter(seed);
  const out = new Float32Array(size * size);
  let strength = 0.5;
  let total = 0;
  for (let octave = 0; octave < octaves && Math.max(across, up) <= size / 2; octave++, across *= 2, up *= 2, strength /= 2) {
    const grid = Float32Array.from({ length: across * up }, random);
    const left = new Int32Array(size);
    const right = new Int32Array(size);
    const part = new Float32Array(size);
    for (let x = 0; x < size; x++) {
      const at = (x * across) / size;
      const cell = Math.floor(at);
      const t = at - cell;
      left[x] = cell;
      right[x] = (cell + 1) % across;
      part[x] = t * t * (3 - 2 * t);
    }
    for (let y = 0; y < size; y++) {
      const at = (y * up) / size;
      const cell = Math.floor(at);
      const t = at - cell;
      const rise = t * t * (3 - 2 * t);
      const low = cell * across;
      const high = ((cell + 1) % up) * across;
      for (let x = 0; x < size; x++) {
        const a = left[x];
        const b = right[x];
        const bottom = grid[low + a] + (grid[low + b] - grid[low + a]) * part[x];
        const top = grid[high + a] + (grid[high + b] - grid[high + a]) * part[x];
        out[y * size + x] += (bottom + (top - bottom) * rise) * strength;
      }
    }
    total += strength;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** What a surface is like at every point, before it becomes pictures. */
interface Shape {
  size: number;
  /** Metres. */
  height: Float32Array;
  red: Float32Array;
  green: Float32Array;
  blue: Float32Array;
  rough: Float32Array;
  metal: Float32Array;
}

function blank(size: number): Shape {
  const layer = () => new Float32Array(size * size);
  return { size, height: layer(), red: layer(), green: layer(), blue: layer(), rough: layer(), metal: layer() };
}

interface Masonry {
  /** How high each row of stones is, from the bottom of the picture up, and how wide the stones may be. */
  courses: number[];
  widths: [number, number];
  /** Half the gap between two stones, and how far their edges are rounded off. All in metres. */
  joint: number;
  bevel: number;
  /** How rough-hewn a face is, and how far a stone may lean or stand proud. */
  hewn: number;
  lean: number;
  /** How ragged the edges are. */
  ragged: number;
  rough: number;
  /** Roughness taken off by wear, on the high parts. */
  polish: number;
  moss: number;
  /** How bright a stone is, how much that differs from one to the next, and its colour. */
  tone: [number, number];
  tint: [number, number, number];
  /** How blotchy each face is, and the share of stones with a crack. */
  blotchy: number;
  cracked: number;
  seed: number;
}

const STONE: Record<'ashlar' | 'paving' | 'court' | 'slate', Masonry> = {
  /** Walls and sides of blocks. */
  ashlar: {
    courses: [0.42, 0.55, 0.36, 0.6, 0.45, 0.5, 0.4, 0.72], widths: [0.5, 1.15],
    joint: 0.009, bevel: 0.03, hewn: 0.03, lean: 0.012, ragged: 0.035, rough: 0.86, polish: 0.12, moss: 0.35,
    tone: [0.4, 0.2], tint: [1, 0.985, 1.035], blotchy: 0.26, cracked: 0.16, seed: 11,
  },
  /** Whatever she runs on up high. Large, worn smooth and paler than the walls, so the way reads at a glance. */
  paving: {
    courses: [1.05, 0.72, 1.18, 1.05], widths: [0.75, 1.5],
    joint: 0.008, bevel: 0.022, hewn: 0.012, lean: 0.006, ragged: 0.024, rough: 0.74, polish: 0.3, moss: 0.35,
    tone: [0.5, 0.12], tint: [1, 0.99, 1.02], blotchy: 0.22, cracked: 0.14, seed: 23,
  },
  /** The courtyard. Darker, with moss in the joints. */
  court: {
    courses: [0.86, 1.02, 0.74, 1.38], widths: [0.8, 1.6],
    joint: 0.009, bevel: 0.024, hewn: 0.015, lean: 0.01, ragged: 0.03, rough: 0.74, polish: 0.28, moss: 0.9,
    tone: [0.4, 0.2], tint: [1, 0.985, 1.035], blotchy: 0.26, cracked: 0.2, seed: 5,
  },
  /** Polished dark slabs, for the walls she can run on. */
  slate: {
    courses: [1, 1, 1, 1], widths: [1.3, 2.2],
    joint: 0.007, bevel: 0.012, hewn: 0.005, lean: 0.002, ragged: 0.006, rough: 0.42, polish: 0.18, moss: 0,
    tone: [0.3, 0.07], tint: [0.88, 1, 1.32], blotchy: 0.14, cracked: 0.05, seed: 53,
  },
};

/** Every stone of a wall, row by row, each with a look of its own. */
function laidStones({ courses, widths, lean, tone, cracked, seed }: Masonry, span: number) {
  const random = scatter(seed);
  let bottom = 0;
  return courses.flatMap((high) => {
    const row: number[] = [];
    for (let sum = 0; sum < span; sum += row.at(-1)!) row.push(mix(...widths, random()));
    const fit = span / row.reduce((a, b) => a + b);
    let left = random() * span;
    const stones = row.map((share) => {
      const stone = {
        left, bottom, wide: share * fit, high,
        tone: tone[0] + random() * tone[1], warm: (random() - 0.5) * 0.035, stand: random() * lean, worn: random(),
        leanX: (random() - 0.5) * lean * 2, leanY: (random() - 0.5) * lean * 2,
        cracked: random() < cracked, run: random() * Math.PI, startX: 0.3 + random() * 0.4, startY: 0.3 + random() * 0.4, shift: random(),
      };
      left += stone.wide;
      return stone;
    });
    bottom += high;
    return stones;
  });
}

/** Courses of cut stone with mortar between them. */
function masonry(size: number, span: number, m: Masonry): Shape {
  const s = blank(size);
  const metre = size / span;
  const wrap = size - 1;
  const broad = blotches(size, 6, 6, 5, m.seed + 1);
  const lumps = blotches(size, 26, 26, 3, m.seed + 3);
  const fine = blotches(size, 90, 90, 3, m.seed + 2);
  const [tr, tg, tb] = m.tint;
  for (const { left, bottom, wide, high, tone, warm, stand, worn, leanX, leanY, cracked, run, ...own } of laidStones(m, span)) {
    const startX = wide * own.startX;
    const startY = high * own.startY;
    const runX = Math.cos(run);
    const runY = Math.sin(run);
    const shift = Math.floor(own.shift * size);
    const y1 = Math.round((bottom + high) * metre);
    const x0 = Math.round(left * metre);
    const x1 = Math.round((left + wide) * metre);
    for (let py = Math.round(bottom * metre); py < y1; py++) {
      const y = (py + 0.5) / metre - bottom;
      const up = Math.min(y, high - y);
      for (let px = x0; px < x1; px++) {
        const x = (px + 0.5) / metre - left;
        const side = Math.min(x, wide - x);
        const i = py * size + (px & wrap);
        // Each stone looks at its own part of the blotches, so they never run on from one into the next.
        const part = broad[((py + shift) & wrap) * size + ((px + shift * 3) & wrap)];
        const grit = fine[i];
        const lump = lumps[i];
        // The distance in from the edge, with the corners knocked off.
        const corner = 0.06;
        const a = Math.max(0, corner - side);
        const b = Math.max(0, corner - up);
        let inside = a && b ? corner - Math.sqrt(a * a + b * b) : Math.min(side, up);
        inside -= m.joint + (broad[i] - 0.35) * m.ragged + (lump - 0.5) * m.ragged * 0.9 + (grit - 0.5) * 0.008;
        const stone = smooth(-0.004, m.bevel, inside);
        const face = stand + leanX * (x / wide - 0.5) + leanY * (y / high - 0.5) + (part - 0.5) * m.hewn + (lump - 0.5) * m.hewn * 0.55 + (grit - 0.5) * 0.004 * (m.rough / 0.86);
        // A crack runs from one edge of the stone and closes up a little past the middle.
        const crack = cracked
          ? stone * (1 - smooth(0.001, 0.007, Math.abs((x - startX) * runY - (y - startY) * runX + (broad[i] - 0.5) * 0.3 + (lump - 0.5) * 0.05)))
            * smooth(0.12, -0.05, (x - startX) * runX + (y - startY) * runY)
          : 0;
        // Small pits, where the stone has flaked.
        const pit = smooth(0.6, 0.72, lump) * smooth(0.42, 0.55, part) * smooth(0.004, 0.012, m.hewn);
        s.height[i] = mix(-0.022 + (grit - 0.5) * 0.008, face - crack * 0.012 - pit * 0.006, stone);

        const light = mix(0.65 * m.tone[0] + (grit - 0.5) * 0.12, tone + (part - 0.5) * m.blotchy + (lump - 0.5) * m.blotchy * 0.46 + (grit - 0.5) * 0.1 - crack * 0.2 - pit * 0.05, stone);
        const moss = m.moss * (1 - stone * 0.93) * smooth(0.46, 0.62, broad[i]);
        s.red[i] = mix(light * (tr + warm), light * 0.62, moss);
        s.green[i] = mix(light * tg, light * 0.86, moss);
        s.blue[i] = mix(light * (tb - warm), light * 0.6, moss);
        s.rough[i] = mix(0.97, m.rough - m.polish * smooth(0.35, 0.7, part) * (0.5 + worn * 0.5) + (grit - 0.5) * 0.2 * m.rough + crack * 0.2, stone);
      }
    }
  }
  return s;
}

/** Heavy boards held by bands of forged iron, with a band at each end of every metre. */
function planks(size: number, span: number): Shape {
  const s = blank(size);
  const metre = size / span;
  const random = scatter(23);
  const grain = blotches(size, 96, 4, 3, 61);
  const rings = blotches(size, 14, 3, 3, 67);
  const fine = blotches(size, 90, 90, 3, 71);
  const broad = blotches(size, 8, 8, 4, 73);
  const boards = Array.from({ length: 8 }, () => ({ tone: 0.75 + random() * 0.4, red: random() * 0.08, stand: random() * 0.007, slope: (random() - 0.5) * 0.008, shift: Math.floor(random() * size) }));
  const width = span / boards.length;
  for (let py = 0; py < size; py++) {
    const y = (py + 0.5) / metre;
    const low = y % 1;
    const band = 0.075 - Math.abs(Math.min(low, 1 - low) - 0.085);
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / metre;
      const n = Math.floor(x / width);
      const board = boards[n];
      const across = x - n * width;
      const i = py * size + px;
      const own = ((py + board.shift) & (size - 1)) * size + px;
      const line = grain[own];
      const ring = Math.abs(((rings[own] * 9) % 1) - 0.5) * 2;
      const grit = fine[i];
      const patch = broad[i];
      const edge = Math.min(across, width - across);
      const solid = smooth(0.003, 0.014, edge - (patch - 0.5) * 0.006);
      const split = smooth(0.66, 0.74, line);
      let height = mix(-0.02, board.stand + board.slope * (across / width) + (line - 0.5) * 0.006 + ring * 0.0012, solid) - split * 0.004;
      const light = board.tone * mix(0.35, 1, solid) * (0.72 + line * 0.35 + ring * 0.12) * (1 - split * 0.45) * (0.85 + patch * 0.3);
      let red = 0.4 * light + board.red * 0.3;
      let green = 0.285 * light;
      let blue = 0.21 * light;
      let rough = 0.82 + (0.5 - line) * 0.25 - ring * 0.08;
      let metal = 0;
      const iron = smooth(-0.001, 0.004, band + (patch - 0.5) * 0.004);
      if (iron > 0) {
        // Hammered, with rust in patches and a rivet in the middle of each board.
        const rust = smooth(0.52, 0.64, patch * 0.75 + grit * 0.25);
        const far = Math.hypot(across - width / 2, Math.min(low, 1 - low) - 0.085);
        const rivet = Math.sqrt(Math.max(0, 1 - (far / 0.024) ** 2));
        height = mix(height, 0.014 + (patch - 0.5) * 0.006 + (grit - 0.5) * 0.0015 + rivet * 0.012, iron);
        const shade = 0.4 + (patch - 0.5) * 0.2 + rivet * 0.1;
        red = mix(red, mix(shade, 0.36, rust), iron);
        green = mix(green, mix(shade, 0.21, rust), iron);
        blue = mix(blue, mix(shade * 1.06, 0.14, rust), iron);
        rough = mix(rough, mix(0.42 + (grit - 0.5) * 0.3 - rivet * 0.12, 0.92, rust), iron);
        metal = iron * (1 - rust * 0.85);
      }
      s.height[i] = height;
      s.red[i] = red;
      s.green[i] = green;
      s.blue[i] = blue;
      s.rough[i] = rough;
      s.metal[i] = metal;
    }
  }
  return s;
}

/** Rows of slates. The lower end of each is round and lies on top of the row below. */
function shingles(size: number, span: number): Shape {
  const s = blank(size);
  const random = scatter(41);
  const row = 0.25;
  const wide = 0.25;
  const count = Math.round(span / wide);
  const tones = Array.from({ length: count * count }, () => ({ tone: random(), stand: random(), lean: random() - 0.5 }));
  const fine = blotches(size, 64, 64, 3, 43);
  const broad = blotches(size, 5, 5, 5, 47);
  for (let py = 0; py < size; py++) {
    const y = ((py + 0.5) / size) * span;
    const j = Math.floor(y / row);
    const fy = y / row - j;
    for (let px = 0; px < size; px++) {
      const x = ((px + 0.5) / size) * span + (j % 2) * wide * 0.5;
      const cell = Math.floor(x / wide);
      const fx = x / wide - cell;
      const i = py * size + px;
      const { tone, stand, lean } = tones[j * count + (cell % count)];
      const bend = Math.abs(fx - 0.5) * 2;
      const low = 0.3 * bend * bend + (fine[i] - 0.5) * 0.05;
      const on = smooth(low - 0.02, low + 0.07, fy) * smooth(0, 0.08, Math.min(fx, 1 - fx));
      const moss = smooth(0.52, 0.66, broad[i]) * (1 - on * 0.8);
      s.height[i] = on * (0.026 + stand * 0.008 - 0.02 * fy + lean * 0.01 * (fx - 0.5)) + (fine[i] - 0.5) * 0.004;
      const light = (0.2 + 0.18 * tone + (broad[i] - 0.5) * 0.12) * (0.75 + 0.5 * fine[i]) * (0.35 + 0.65 * on);
      s.red[i] = light * mix(1, 0.8, moss);
      s.green[i] = light * mix(1, 1.15, moss);
      s.blue[i] = light * mix(1.32, 0.8, moss);
      s.rough[i] = mix(0.95, 0.5 + 0.2 * tone + (fine[i] - 0.5) * 0.25, on) + moss * 0.2;
    }
  }
  return s;
}

/** Broken rock, for the cliffs. */
function rock(size: number): Shape {
  const s = blank(size);
  const large = blotches(size, 4, 4, 5, 61);
  const small = blotches(size, 8, 8, 4, 71);
  const fine = blotches(size, 48, 48, 3, 81);
  for (let i = 0; i < s.height.length; i++) {
    const a = 1 - Math.abs(large[i] * 2 - 1);
    const b = 1 - Math.abs(small[i] * 2 - 1);
    const h = 0.55 * a + 0.35 * b + 0.1 * fine[i];
    s.height[i] = h * 0.3;
    const light = 0.12 + 0.36 * h + (fine[i] - 0.5) * 0.12;
    s.red[i] = light * 0.95;
    s.green[i] = light;
    s.blue[i] = light * 1.16;
    s.rough[i] = 0.92 - 0.2 * a * b + (fine[i] - 0.5) * 0.16;
  }
  return s;
}

/** Short grass between the blades that stand up: matted tufts, with a little soil showing. */
function turf(size: number): Shape {
  const s = blank(size);
  const broad = blotches(size, 7, 7, 4, 311);
  const tufts = blotches(size, 34, 34, 2, 313);
  const lying = blotches(size, 128, 40, 2, 317);
  const across = blotches(size, 40, 128, 2, 331);
  for (let i = 0; i < s.height.length; i++) {
    const strand = broad[i] > 0.5 ? lying[i] : across[i];
    const tuft = smooth(0.3, 0.7, tufts[i] * 0.7 + broad[i] * 0.3);
    s.height[i] = tuft * 0.02 + (strand - 0.5) * 0.012;
    const soil = smooth(0.36, 0.26, tufts[i] * 0.6 + broad[i] * 0.4);
    const light = 0.38 + 0.2 * tuft + (strand - 0.5) * 0.22;
    s.red[i] = mix(light * mix(0.78, 1.04, broad[i]), 0.27, soil);
    s.green[i] = mix(light, 0.2, soil);
    s.blue[i] = mix(light * 0.42, 0.13, soil);
    s.rough[i] = 0.95;
  }
  return s;
}

/** Trodden earth with pebbles pressed into it. */
function trail(size: number, span: number): Shape {
  const s = blank(size);
  const random = scatter(401);
  const broad = blotches(size, 5, 5, 5, 409);
  const fine = blotches(size, 80, 80, 3, 419);
  const wrap = size - 1;
  const metre = size / span;
  for (let i = 0; i < s.height.length; i++) {
    const light = 0.44 + (broad[i] - 0.5) * 0.26 + (fine[i] - 0.5) * 0.2;
    s.height[i] = (broad[i] - 0.5) * 0.03 + (fine[i] - 0.5) * 0.008;
    s.red[i] = light * 1.12;
    s.green[i] = light * 0.9;
    s.blue[i] = light * 0.66;
    s.rough[i] = 0.93;
  }
  for (let k = 0; k < 520; k++) {
    const [cx, cy, r, tone, turned] = [random() * size, random() * size, (0.008 + 0.034 * random() ** 3) * metre, 0.42 + random() * 0.26, random() * Math.PI];
    const flat = 0.6 + random() * 0.4;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const [u, v] = [(x - cx) * Math.cos(turned) + (y - cy) * Math.sin(turned), ((y - cy) * Math.cos(turned) - (x - cx) * Math.sin(turned)) / flat];
        const d = Math.hypot(u, v) / r;
        if (d > 1) continue;
        const i = (y & wrap) * size + (x & wrap);
        const on = smooth(1, 0.8, d);
        s.height[i] = mix(s.height[i], (r / metre) * 0.45 * Math.sqrt(1 - d * d) + 0.004, on);
        s.red[i] = mix(s.red[i], tone * 1.02, on);
        s.green[i] = mix(s.green[i], tone * 0.97, on);
        s.blue[i] = mix(s.blue[i], tone * 0.86, on);
        s.rough[i] = 0.8;
      }
    }
  }
  return s;
}

/** The average over a square around each point, joining up at the edges. */
function averaged(from: Float32Array, size: number, reach: number): Float32Array {
  const wrap = size - 1;
  const share = 1 / (reach * 2 + 1);
  let source = from;
  // Once along each row, turning the picture on its side as it goes, and then again.
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(size * size);
    for (let row = 0; row < size; row++) {
      const start = row * size;
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += source[start + (k & wrap)];
      for (let k = 0; k < size; k++) {
        out[k * size + row] = sum * share;
        sum += source[start + ((k + reach + 1) & wrap)] - source[start + ((k - reach) & wrap)];
      }
    }
    source = out;
  }
  return source;
}

/** The height that the raised parts of a surface have, more or less. */
function crest(height: Float32Array): number {
  const some: number[] = [];
  for (let i = 0; i < height.length; i += 97) some.push(height[i]);
  return some.sort((a, b) => a - b)[Math.floor(some.length * 0.94)];
}

/** Raised parts have this height in the alpha of the detail picture. Depth in the joints is measured from here. */
export const CREST = 0.86;

const byte = (x: number) => clamp(x) * 255 + 0.5;

/** `range` is how many metres the height in the picture covers. */
function pictures(s: Shape, span: number, range: number): Relief {
  const { size, height } = s;
  const wrap = size - 1;
  const metre = size / span;
  const near = averaged(height, size, Math.max(1, Math.round((0.025 * metre * range) / 0.05)));
  const high = crest(height);
  const soft = 0.05 / range;
  const color = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const detail = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const above = ((y + 1) & wrap) * size;
    const below = ((y - 1) & wrap) * size;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const at = i * 4;
      const h = height[i];
      const proud = (h - near[i]) * soft;
      // Dirt gathers where a point lies lower than what is around it, and edges that stand proud are rubbed pale.
      const open = clamp(1 + Math.min(0, proud) * 62);
      const shade = mix(0.62, 1, open) * (1 + clamp(proud * 70) * 0.22);
      color[at] = byte(s.red[i] * shade);
      color[at + 1] = byte(s.green[i] * shade);
      color[at + 2] = byte(s.blue[i] * shade);
      color[at + 3] = 255;
      const dx = (height[y * size + ((x - 1) & wrap)] - height[y * size + ((x + 1) & wrap)]) * metre * 0.5;
      const dy = (height[below + x] - height[above + x]) * metre * 0.5;
      const length = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      normal[at] = byte(dx * length * 0.5 + 0.5);
      normal[at + 1] = byte(dy * length * 0.5 + 0.5);
      normal[at + 2] = byte(length * 0.5 + 0.5);
      normal[at + 3] = 255;
      detail[at] = byte(open);
      detail[at + 1] = byte(Math.max(0.12, s.rough[i] - clamp(proud * 60) * 0.1));
      detail[at + 2] = byte(s.metal[i]);
      detail[at + 3] = byte(CREST + (h - high) / range);
    }
  }
  return { size, color, normal, detail };
}

export function relief(kind: ReliefKind, size = RELIEFS[kind].size): Relief {
  const { span } = RELIEFS[kind];
  if (kind === 'wood') return pictures(planks(size, span), span, 0.05);
  if (kind === 'roof') return pictures(shingles(size, span), span, 0.05);
  if (kind === 'turf') return pictures(turf(size), span, 0.08);
  if (kind === 'trail') return pictures(trail(size, span), span, 0.06);
  if (kind === 'rock') return pictures(rock(size), span, 0.4);
  return pictures(masonry(size, span, STONE[kind]), span, 0.05);
}
