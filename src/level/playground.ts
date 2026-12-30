import { Vector3 } from 'three';
import type { Gate } from '../sim/course';
import { LevelBuilder } from './builder';

/**
 * The playground. One loop that runs clockwise around a courtyard, seen from above:
 *
 *        rooftops  ->  gaps  ------+
 *           ^                      |
 *        stairs                 vaults
 *           ^                      |
 *        sprint                 ledges
 *           ^                      |
 *         start <- arena           |
 *                    ^             |
 *                  slide <- drop <- wall runs
 *
 * x grows to the right, z grows upwards. Yaw 0 faces +z, 90 faces +x.
 */
export function buildPlayground(): LevelBuilder {
  const b = new LevelBuilder();

  b.slab(8, 0, 0, 150, 156, 2, 'floor');

  startGate(b);
  sprint(b);
  stairsAndRoofs(b);
  gaps(b);
  vaults(b);
  ledges(b);
  wallRuns(b);
  dropTower(b);
  slides(b);
  arena(b);
  grounds(b);
  lights(b);
  return b;
}

const DEG = Math.PI / 180;
const gate = (name: string, x: number, y: number, z: number, yaw: number, width: number, height = 5): Gate => ({ name, at: new Vector3(x, y, z), yaw: yaw * DEG, width, height });

/** One lap, in order. The first gate is the start and the finish. The way out of the arena opens with a hit. */
export const LAP: readonly Gate[] = [
  gate('Start', -44, 0, -34, 0, 10, 6),
  gate('Rooftops', -33.5, 2.65, 60, 90, 6),
  gate('Gaps', -1.5, 5, 60, 90, 6),
  gate('Vault line', 68, 5, 55, 180, 8),
  gate('Ledges', 68, 0, -12.5, 180, 8),
  gate('Wall runs', 68, 8.8, -32, 180, 8),
  gate('Shaft', 51.5, 7.6, -64, 270, 6),
  gate('Drop tower', 37.5, 15, -64, 270, 7),
  gate('Slides', 11, 0, -64, 270, 8, 9),
  gate('Arena', -18.5, 0, -64, 270, 9),
  { ...gate('Home straight', -36.4, 0, -38, 270, 5), sealed: true },
];

/** Where a lap begins. */
function startGate(b: LevelBuilder): void {
  b.station('Full loop', -44, 0, -42, 0);
  for (const s of [-1, 1]) {
    b.box(-44 + s * 5.7, 0, -34, 1.1, 6.4, 1.1, 'trim', { climb: false });
    b.box(-44 + s * 5.7, 0, -34, 1.5, 0.5, 1.5, 'trim', { climb: false });
  }
  b.box(-44, 6.4, -34, 13.4, 0.8, 1.3, 'trim', { climb: false });
}

/** 100 m flat straight with a line every 10 m. */
function sprint(b: LevelBuilder): void {
  b.station('Sprint straight', -44, 0, -54, 0);
  for (let i = 0; i <= 10; i++) {
    const z = -50 + i * 10;
    b.box(-44, 0, z, 11, 0.012, 0.14, 'accent', { ghost: true });
    // The stairs begin right behind the last line.
    b.label(String(i * 10), -40, 0.02, z + (i < 10 ? 1.1 : -1.1), 0, 1.4);
    for (const x of [-50, -38]) b.box(x, 0, z, 0.5, i % 5 === 0 ? 3.4 : 1.8, 0.5, 'trim', { climb: false });
  }
}

/** Stairs, ramps both ways, then rooftops that tilt in every direction. */
function stairsAndRoofs(b: LevelBuilder): void {
  b.station('Stairs, ramps, rooftops', -44, 0, 45, 0);
  b.stairs(-44, 0, 51, 0, 8, 10, 0.25, 0.42);
  b.box(-44, 0, 60.2, 8, 2.5, 10, 'stone');
  // Side stairs with tall steps, for comparison
  b.stairs(-36.5, 0, 51, 0, 5, 7, 0.357, 0.6);
  b.box(-36.5, 0, 60.2, 5, 2.5, 10, 'stone');

  b.ramp([-34, 2.5, 60], [-27, 4.6, 60], 6);
  b.slab(-25.5, 4.6, 60, 3, 6, 0.5);
  b.ramp([-24, 4.6, 60], [-19.5, 3.4, 60], 6, 'roof');
  // Tilted roofs with a small hop between them
  b.slab(-16.6, 4.0, 60, 5, 6.5, 0.45, 'roof', { roll: 9, pitch: 5 });
  b.slab(-11.4, 4.35, 60, 4.4, 6.5, 0.45, 'roof', { roll: -6, pitch: -11 });
  // Gable: up one side, over the ridge, down the other
  b.ramp([-8.6, 4.3, 60], [-6.0, 5.5, 60], 7, 'roof');
  b.ramp([-6.0, 5.5, 60], [-3.4, 5.0, 60], 7, 'roof');
}

/** Platforms five metres up. Each gap is wider than the last, the final one needs a full sprint. */
export const GAPS = [3, 4.5, 6, 7.5, 9] as const;
function gaps(b: LevelBuilder): void {
  b.station('Gaps', -1.5, 5, 60, 90);
  const top = 5;
  let x = -3.4;
  const lengths = [7.4, 6.5, 7, 7.5, 8, 11];
  lengths.forEach((len, i) => {
    const w = i === 5 ? 12 : 6;
    b.slab(x + len / 2, top, 60, len, w, 1, 'stone');
    b.box(x + len / 2, 0, 60, len * 0.45, top - 1, 2.6, 'dark', { climb: false });
    if (i < GAPS.length) {
      b.label(`${GAPS[i]} m`, x + len - 1.2, top + 0.02, 60, 90, 1.1);
      b.box(x + len - 0.09, top, 60, 0.14, 0.012, w, 'accent', { ghost: true });
    }
    x += len + (GAPS[i] ?? 0);
  });
  // A wide one off to the side for the double jump
  b.slab(27, top, 48, 7, 5, 1, 'stone');
  b.slab(44, top, 48, 7, 5, 1, 'stone');
  b.slab(27, top, 53.8, 3, 6.4, 0.6, 'stone');
  b.slab(44, top, 53.8, 3, 6.4, 0.6, 'stone');
  b.label('10 m', 29.6, top + 0.02, 48, 90, 1.1);
  // Way back up after a fall
  b.stairs(12, 0, 47, 0, 4, 20, 0.25, 0.5);
}

/** A ramp down for speed, then a line of things to vault. */
function vaults(b: LevelBuilder): void {
  b.ramp([68, 5, 54], [68, 0, 34], 7);
  b.station('Vault line', 68, 0, 33, 180);
  const wall = (z: number, h: number, depth: number, yaw = 0) => b.box(68, 0, z, 7, h, depth, 'stone', { yaw });
  const rail = (z: number, h: number, yaw = 0) => {
    b.box(68, h - 0.1, z, 7, 0.1, 0.12, 'rail', { yaw });
    const s = Math.sin((yaw * Math.PI) / 180);
    const c = Math.cos((yaw * Math.PI) / 180);
    for (const k of [-3.3, 0, 3.3]) b.box(68 + c * k, 0, z - s * k, 0.1, h - 0.1, 0.1, 'rail', { yaw, climb: false });
  };
  wall(27, 1.0, 0.45);
  rail(21, 0.95);
  wall(15, 1.1, 0.5, 20);
  rail(9, 1.0, -25);
  wall(3, 1.05, 1.4);
  wall(-3, 0.8, 0.4, -12);
  rail(-9, 0.95);
}

/** Walls that go from chest height to only just reachable. */
export const LEDGES = [2.2, 5.3, 8.8] as const;
function ledges(b: LevelBuilder): void {
  b.station('Ledges', 68, 0, -13, 180);
  b.box(68, 0, -21.5, 8, LEDGES[0], 5, 'stone');
  b.box(68, 0, -26.5, 8, LEDGES[1], 5, 'stone');
  b.box(68, 0, -33, 8, LEDGES[2], 8, 'stone');
  // Trim lines so the edges read from far away
  b.box(68, LEDGES[0] - 0.12, -19.02, 8.04, 0.1, 0.08, 'accent', { ghost: true });
  b.box(68, LEDGES[1] - 0.12, -24.02, 8.04, 0.1, 0.08, 'accent', { ghost: true });
  b.box(68, LEDGES[2] - 0.12, -29.02, 8.04, 0.1, 0.08, 'accent', { ghost: true });
  // A practice wall with ledges at several heights, open from the courtyard
  for (const [i, h] of [1.5, 1.9, 2.6, 3.2, 3.6].entries()) b.box(56, 0, -16 - i * 3, 4, h, 3, 'stone');
}

/** Middle and inner radius of the bent wall. Its start continues the right wall of the pair. */
export const BEND = { x: 58, z: -54, inner: 12 } as const;
/** Height of the platforms behind the bend, where the shaft starts. */
export const SHAFT = LEDGES[2] - 1.2;
/** A straight pair of walls over a drop, a bent wall around the corner, then a shaft to climb. */
function wallRuns(b: LevelBuilder): void {
  const y = LEDGES[2];
  b.station('Wall runs', 68, y, -31, 180);
  // Pair of walls, 12 m of air between the platforms
  for (const x of [65.5, 70.5]) b.box(x, 3, -43, 0.8, y + 2.5, 13.5, 'dark', { wallRun: true, climb: false });
  b.slab(67.6, y, -52.7, 5.6, 7.4, 1, 'stone');
  b.box(68, 0, -51.5, 2.6, y - 1, 2.6, 'dark', { climb: false });
  // Bent wall: enter heading down the map, leave heading left
  b.arc(BEND.x, 3, BEND.z, BEND.inner, BEND.inner + 0.8, y + 2.5, 90, 90, 'dark', { wallRun: true });
  b.slab(53.75, SHAFT, -64, 10.5, 6, 1, 'stone');
  b.box(53.5, 0, -64, 2.6, SHAFT - 1, 2.6, 'dark', { climb: false });
  // Shaft: two walls to bounce between, up to the edge of the tower
  const base = SHAFT;
  b.slab(44.5, base, -64, 8, 6, 1, 'stone');
  b.box(44.5, 0, -64, 2.6, base - 1, 2.6, 'dark', { climb: false });
  for (const z of [-61.4, -66.6]) b.box(43.5, base, z, 6, 9.4, 0.8, 'dark', { wallRun: true, climb: false });
  zigzag(b, 43.5, base, -61.8, -66.2);
  b.label('Space on each wall', 47.6, base + 0.02, -64, 270, 0.62);
  // Free-standing pillar pair in the courtyard, for practice at ground level
  b.station('Wall jumps', 31, 0, -27.5, 90);
  for (const z of [-30, -25]) b.box(40, 0, z, 14, 9.4, 0.8, 'dark', { wallRun: true, climb: false });
  zigzag(b, 40, 0, -25.4, -29.6);
  b.label('Space on each wall', 32.4, 0.02, -27.5, 90, 0.62);
}

/** Bright bars on two facing walls, one here, the next one higher up across: the way she climbs between them. */
function zigzag(b: LevelBuilder, x: number, bottom: number, here: number, across: number): void {
  for (let i = 0; i < 5; i++) {
    const z = i % 2 === 0 ? here : across;
    const h = bottom + 1.3 + i * 1.75;
    b.box(x, h, z, 2.4 - i * 0.15, 0.2, 0.06, 'accent', { ghost: true });
  }
}

/** Layers to drop down, each fall longer than the last. */
export const TOWER = [15, 12.4, 7.6, 0] as const;
function dropTower(b: LevelBuilder): void {
  b.station('Drop tower', 38, TOWER[0], -64, 270);
  b.box(37.5, 0, -64, 6, TOWER[0], 7, 'stone');
  b.box(31, 0, -64, 7, TOWER[1], 7, 'stone');
  b.box(22.5, 0, -64, 10, TOWER[2], 7, 'stone');
  b.label('3 m', 35.2, TOWER[0] + 0.02, -64, 270, 1);
  b.label('5 m', 28.4, TOWER[1] + 0.02, -64, 270, 1);
  b.label('8 m', 18.4, TOWER[2] + 0.02, -64, 270, 1);
}

/** Beams at waist height and a tunnel. */
export const BEAM_CLEARANCE = 1.02;
function slides(b: LevelBuilder): void {
  b.station('Slides', 12, 0, -64, 270);
  const beam = (x: number, yaw = 0) => {
    b.box(x, BEAM_CLEARANCE, -64, 0.6, 1.3, 7, 'wood', { yaw, climb: false });
    for (const z of [-67.2, -60.8]) b.box(x, 0, z, 0.7, BEAM_CLEARANCE, 0.6, 'wood', { climb: false });
  };
  beam(5);
  beam(-1);
  // Tunnel
  b.box(-12, BEAM_CLEARANCE + 0.1, -64, 8, 1.6, 7, 'stone', { climb: false });
  b.box(-12, 0, -61, 8, BEAM_CLEARANCE + 0.1, 1, 'stone', { climb: false });
  b.box(-12, 0, -67, 8, BEAM_CLEARANCE + 0.1, 1, 'stone', { climb: false });
}

/** Open ring for the fight. */
export const ARENA = { x: -21, z: -38, radius: 15 } as const;
function arena(b: LevelBuilder): void {
  b.station('Arena', ARENA.x, 0, ARENA.z - 12, 0);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    if (i % 5 === 0 || i === 6) continue;
    const deg = (a * 180) / Math.PI;
    b.box(ARENA.x + Math.sin(a) * (ARENA.radius + 0.6), 0, ARENA.z + Math.cos(a) * (ARENA.radius + 0.6), 4.1, 0.9, 0.5, 'stone', { yaw: deg });
  }
  // A wall to kick off from, beside the dummies
  b.box(ARENA.x + 14.9, 0, ARENA.z - 2, 0.8, 4.6, 11, 'dark', { wallRun: true, climb: false });
}

/** Middle of the courtyard. */
export const MONUMENT = { x: 8, z: 4 } as const;

/** Everything around the courses: monument, houses, colonnade, corner towers and the wall at the edge. */
function grounds(b: LevelBuilder): void {
  const solid = { climb: false } as const;
  // Monument with a crystal over three wide steps
  const { x, z } = MONUMENT;
  [15, 11.5, 8].forEach((w, i) => b.box(x, 0, z, w, 0.28 * (i + 1), w, 'stone', { ...solid, yaw: 45 }));
  b.box(x, 0.84, z, 2.6, 0.7, 2.6, 'trim', { ...solid, yaw: 45 });
  b.box(x, 1.54, z, 1.9, 0.5, 1.9, 'trim', { ...solid, yaw: 45 });
  b.crystal(x, 6.1, z, 2.6);
  b.circle(x, 0.012, z, 13.5);

  // Houses that carry the roofs
  b.box(-30.5, 0, 60, 6.4, 2.3, 4.6, 'dark', solid);
  b.box(-25.5, 0, 60, 3, 4.1, 5, 'dark', solid);
  b.box(-21.8, 0, 60, 4, 2.9, 5, 'dark', solid);
  b.box(-16.6, 0, 60, 4, 3.1, 5, 'dark', solid);
  b.box(-11.4, 0, 60, 3.4, 3.4, 5, 'dark', solid);
  b.box(-6, 0, 60, 4.4, 3.9, 5.4, 'dark', solid);
  for (const [wx, wy] of [[-31.6, 0.7], [-29.4, 0.7], [-25.5, 1.9], [-22.6, 1], [-20.8, 1], [-17.6, 1.1], [-15.6, 1.1], [-12.2, 1.2], [-10.6, 1.2], [-7.2, 1.5], [-4.8, 1.5]]) {
    const half = wx < -28 ? 2.3 : wx < -9 ? 2.5 : 2.7;
    b.window(wx, wy, 60 - half, 180);
    b.window(wx, wy, 60 + half, 0);
  }

  // Colonnade along the straight, broken in places
  for (let i = 0; i <= 12; i++) {
    const pz = -60 + i * 10;
    const h = [7, 7, 7, 4.4, 7, 7, 7, 7, 3.1, 7, 7, 7, 7][i];
    b.box(-58, 0, pz, 1.9, 0.6, 1.9, 'trim', solid);
    b.box(-58, 0.6, pz, 1.25, h - 0.6, 1.25, 'stone', solid);
    if (h < 7) continue;
    b.box(-58, h, pz, 1.8, 0.45, 1.8, 'trim', solid);
    if (![2, 3, 7, 8, 12].includes(i)) {
      b.box(-58, h + 0.45, pz + 5, 1.3, 1.1, 10, 'stone', solid);
      b.banner(-57.3, h + 0.4, pz + 5, 90, 1.7, 4.2);
    }
  }

  // Round towers on the corners of the island
  for (const [tx, tz, h] of [[-62, 73, 15], [-62, -73, 11], [78, 73, 13], [78, -73, 19]]) {
    b.arc(tx, 0, tz, 0, 3.6, h, 0, 360, 'stone', solid);
    b.arc(tx, h, tz, 0, 4.1, 0.9, 0, 360, 'trim', solid);
    b.spire(tx, h + 0.9, tz, 4.3, 8.5);
    for (const yaw of [0, 90, 180, 270]) {
      const a = yaw * DEG;
      b.window(tx + Math.sin(a) * 3.62, h * 0.62, tz + Math.cos(a) * 3.62, yaw, 0.8, 1.9);
    }
  }

  // Low wall at the edge, with holes
  const edge = (from: number, to: number, at: number, along: 'x' | 'z') => {
    for (let k = 0, p = from; p + 5 <= to; p += 5.6, k++) {
      if ((k * 7 + Math.abs(at)) % 5 < 1) continue;
      const h = 0.9 + ((k * 13) % 5) * 0.06;
      if (along === 'x') b.box(p + 2.5, 0, at, 5, h, 0.55, 'stone', solid);
      else b.box(at, 0, p + 2.5, 0.55, h, 5, 'stone', solid);
    }
  };
  edge(-57, 73, 77.2, 'x');
  edge(-57, 73, -77.2, 'x');
  edge(-68, 68, -66.2, 'z');
  edge(-68, 68, 82.2, 'z');

  // Obelisks around the arena
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const ox = ARENA.x + sx * 12.6;
    const oz = ARENA.z + sz * 12.6;
    b.box(ox, 0, oz, 1.5, 0.5, 1.5, 'trim', { ...solid, yaw: 45 });
    b.box(ox, 0.5, oz, 0.95, 4.2, 0.95, 'stone', { ...solid, yaw: 45 });
    b.box(ox, 4.7, oz, 1.25, 0.3, 1.25, 'trim', { ...solid, yaw: 45 });
    b.lamp('brazier', ox, 5, oz, 2.2, undefined, 15);
  }
  b.circle(ARENA.x, 0.012, ARENA.z, 11);

  // Where the loop turns
  b.arrow(-43, 2.51, 60, 80, 1.8);
  b.arrow(65.5, 5.01, 60, 130, 1.8);
  b.arrow(68, 0.01, -14.5, 180, 1.8);
  b.arrow(68, 8.81, -34, 180, 1.8);
  b.arrow(68, 8.81, -52, 185, 1.5);
  b.arrow(56, SHAFT + 0.01, -64, 270, 1.8);
  b.arrow(14, 0.01, -64, 270, 1.8);
  b.arrow(-20.6, 0.01, -62, 330, 1.8);
  b.arrow(-21, 0.01, -56, 0, 1.8);
  b.arrow(-42, 0.01, -36.9, 325, 1.8);
}

/** Lanterns, fires and the light of the runes. */
function lights(b: LevelBuilder): void {
  const post = (x: number, y: number, z: number, h = 2.3) => {
    b.box(x, y, z, 0.42, 0.25, 0.42, 'trim', { climb: false });
    b.box(x, y + 0.25, z, 0.17, h - 0.25, 0.17, 'rail', { climb: false });
    b.lamp('lantern', x, y + h, z, 1.3, undefined, 10);
  };
  const fire = (x: number, y: number, z: number, power = 1.7) => {
    b.box(x, y, z, 0.62, 0.16, 0.62, 'trim', { climb: false });
    b.box(x, y + 0.16, z, 0.36, 0.7, 0.36, 'trim', { climb: false });
    b.lamp('brazier', x, y + 0.86, z, power, undefined, 11);
    b.pillar(x, y + 0.86, z, 0.46, 0.28);
  };
  // Sprint, on top of the marker posts
  for (let i = 0; i <= 10; i++) if (i % 2 === 0 || i === 5) for (const x of [-50, -38]) b.lamp('lantern', x, i % 5 === 0 ? 3.4 : 1.8, -50 + i * 10, 1.25, undefined, 10);
  // Arch
  for (const s of [-1, 1]) {
    fire(-44 + s * 7.6, 0, -34.2);
    b.banner(-44 + s * 5.7, 6.1, -34.6, 180, 0.95, 3.4);
  }
  // Stairs and roofs
  fire(-47.4, 2.5, 64.5);
  fire(-34.6, 2.5, 64.5);
  fire(-49.6, 0, 51.5);
  fire(-33, 0, 51.5);
  for (const x of [-30.5, -21.7, -11.4, -6]) for (const s of [-1, 1]) b.lamp('glow', x, 1.4, 60 + s * 3.4, 0.55, 0xffa04a, 6);
  // Gaps
  post(63.6, 5, 65.4);
  post(73.4, 5, 65.4);
  fire(9.4, 0, 46);
  fire(14.6, 0, 46);
  // Vaults
  for (const z of [30, 12, -6]) for (const x of [63, 73]) post(x, 0, z);
  // Ledges
  for (const x of [63.2, 72.8]) post(x, 0, -17.5, 2.6);
  fire(64.6, LEDGES[2], -29.7);
  fire(71.4, LEDGES[2], -29.7);
  // Beside the way up, so she never hangs in the cloth
  for (const x of [65.4, 70.6]) {
    b.banner(x, LEDGES[1] - 0.25, -23.93, 0, 1.2, 2.4);
    b.banner(x, LEDGES[2] - 0.25, -28.93, 0, 1.2, 2.8);
  }
  // Wall runs: the runes light their surroundings
  for (const z of [-39, -43, -47]) for (const x of [66.6, 69.4]) b.lamp('glow', x, LEDGES[2] + 1.8, z, 0.55, undefined, 6);
  for (const a of [102, 124, 146, 168]) b.lamp('glow', BEND.x + Math.sin(a * DEG) * (BEND.inner - 0.8), LEDGES[2] + 1.8, BEND.z + Math.cos(a * DEG) * (BEND.inner - 0.8), 0.55, undefined, 6);
  for (const y of [2.2, 5.2, 8.2]) for (const z of [-62.4, -65.6]) b.lamp('glow', 43.5, SHAFT + y, z, 0.5, undefined, 5);
  for (const x of [35.5, 40, 44.5]) for (const z of [-29.2, -25.8]) b.lamp('glow', x, 1.7, z, 0.4, undefined, 5);
  fire(57.8, SHAFT, -61.6);
  // Tower
  fire(39.9, TOWER[0], -61.1);
  fire(39.9, TOWER[0], -66.9);
  for (const s of [-1, 1]) {
    const face = s > 0 ? 0 : 180;
    for (const [x, y] of [[36, 11], [39, 11], [37.5, 6.5], [31, 8.6], [29.2, 4.4], [32.8, 4.4], [24.6, 4.2], [20.6, 4.2]]) b.window(x, y, -64 + s * 3.52, face, 0.7, 1.7);
    b.banner(22.6, 7, -64 + s * 3.56, face, 1.6, 4.4);
    b.lamp('glow', 24, 3, -64 + s * 5, 0.8, 0xffa04a, 8);
    b.lamp('glow', 33, 3, -64 + s * 5, 0.8, 0xffa04a, 8);
  }
  // Slides and tunnel
  for (const x of [8.5, 2, -5]) for (const z of [-59.6, -68.4]) post(x, 0, z, 2);
  b.lamp('glow', -12, 0.8, -64, 0.45, 0xffa04a, 6);
  // Arena entries
  for (const s of [-1, 1]) {
    post(ARENA.x + s * 3, 0, ARENA.z - ARENA.radius - 1.4, 2.2);
    post(ARENA.x - ARENA.radius - 1.6, 0, ARENA.z + s * 3.4, 2.2);
  }
  // Practice corner
  post(58.6, 0, -13.6);
  post(58.6, 0, -30.4);
  // The crystal
  b.lamp('glow', MONUMENT.x, 5.4, MONUMENT.z, 7, 0x4a86ff, 30);
  for (let i = 0; i < 4; i++) {
    const a = (i * 90 + 45) * DEG;
    fire(MONUMENT.x + Math.sin(a) * 11.6, 0, MONUMENT.z + Math.cos(a) * 11.6, 1.5);
  }
}
