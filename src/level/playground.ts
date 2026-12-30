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
  return b;
}

const DEG = Math.PI / 180;
const gate = (name: string, x: number, y: number, z: number, yaw: number, width: number, height = 5): Gate => ({ name, at: new Vector3(x, y, z), yaw: yaw * DEG, width, height });

/** One lap, in order. The first gate is the start and the finish. The way out of the arena opens with a hit. */
export const LAP: readonly Gate[] = [
  gate('Start', -44, 0, -34, 0, 10, 6),
  gate('Rooftops', -37.5, 2.5, 60, 90, 9),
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
    b.label(String(i * 10), -40, 0.02, z + 1.1, 0, 1.4);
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
  // Shaft: two walls to bounce between, up to the tower
  const base = SHAFT;
  b.slab(44.5, base, -64, 8, 6, 1, 'stone');
  b.box(44.5, 0, -64, 2.6, base - 1, 2.6, 'dark', { climb: false });
  b.box(43.5, base, -61.4, 6, 9.4, 0.8, 'dark', { wallRun: true, climb: false });
  b.box(43.5, base, -66.6, 6, 9.4, 0.8, 'dark', { wallRun: true, climb: false });
  // Free-standing pillar pair in the courtyard, for practice at ground level
  b.box(40, 0, -30, 14, 5, 0.8, 'dark', { wallRun: true, climb: false });
  b.box(40, 0, -25, 14, 5, 0.8, 'dark', { wallRun: true, climb: false });
}

/** Layers to drop down, each fall longer than the last. */
export const TOWER = [15, 12.4, 7.6, 0] as const;
function dropTower(b: LevelBuilder): void {
  b.station('Drop tower', 38, TOWER[0], -64, 270);
  b.box(37.5, 0, -64, 6, TOWER[0], 7, 'stone');
  // Balcony into the shaft, within reach from the last wall jump
  b.slab(41.75, TOWER[0], -64, 2.5, 4.4, 0.6, 'stone');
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
    if (i % 5 === 0) continue;
    const deg = (a * 180) / Math.PI;
    b.box(ARENA.x + Math.sin(a) * (ARENA.radius + 0.6), 0, ARENA.z + Math.cos(a) * (ARENA.radius + 0.6), 4.1, 0.9, 0.5, 'stone', { yaw: deg });
  }
}
