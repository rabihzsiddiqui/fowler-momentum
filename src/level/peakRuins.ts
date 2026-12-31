import { DEG } from '../core/math';
import type { LevelBuilder } from './builder';
import { ARENA, HIGH, LAND, LOOP, ROOFS_END, SPOTS, Mason, STEP_AT, SUMMIT, layCourse } from './peak';
import { type Spot, beside, beyondEdge } from './peakGround';
import { scatter } from './relief';

/*
 * What is left of the old school on the mountain: columns, fires, banners, a crystal on the summit and a corner to practise in.
 * All of it stands clear of the loop, so none of it is ever in her way.
 */

const solid = { climb: false } as const;

/** Where the practice corner is. She comes in from the straight. */
export const PRACTICE: Spot = { x: -45, z: 27, yaw: 98 };
/** Middle of the pair of walls there. */
const PAIR = beside(PRACTICE, 17, -4);

export interface Boulder {
  x: number;
  y: number;
  z: number;
  /** Half its width, and its height above the ground (m). */
  wide: number;
  high: number;
  turn: number;
  seed: number;
}

/** Rocks that lie about, in small groups. Most of them are near the edge and on the slopes. */
export const BOULDERS: readonly Omit<Boulder, 'y'>[] = (() => {
  const random = scatter(2203);
  const list: Omit<Boulder, 'y'>[] = [];
  const free = (x: number, z: number, room: number) =>
    LOOP.every((s, i) => {
      const e = LOOP[(i + 1) % LOOP.length];
      const [dx, dz] = [e.x - s.x, e.z - s.z];
      const t = Math.min(1, Math.max(0, ((x - s.x) * dx + (z - s.z) * dz) / Math.max(1e-6, dx * dx + dz * dz)));
      return Math.hypot(x - s.x - dx * t, z - s.z - dz * t) > room;
    }) && Math.hypot(x - ARENA.x, z - ARENA.z) > ARENA.radius + 5 && Math.hypot(x - SUMMIT.x, z - SUMMIT.z) > 13 && Math.hypot(x - PAIR.x, z - PAIR.z) > 19;
  for (let tries = 0; tries < 900 && list.length < 58; tries++) {
    const [x, z] = [(random() - 0.5) * 170, (random() - 0.5) * 160];
    const past = beyondEdge(LAND, x, z);
    if (past > -1.6 || (past < -9 && random() < 0.8) || !free(x, z, 8.5)) continue;
    const size = 0.7 + random() ** 2 * 1.5;
    const group = 1 + Math.floor(random() * 3.4);
    for (let i = 0; i < group; i++) {
      const wide = size * (i ? 0.3 + random() * 0.35 : 1);
      const a = random() * Math.PI * 2;
      const off = i ? size * 0.95 + wide * 0.7 : 0;
      list.push({ x: x + Math.sin(a) * off, z: z + Math.cos(a) * off, wide, high: wide * (0.7 + random() * 0.6), turn: random() * Math.PI * 2, seed: Math.floor(random() * 1000) });
    }
  }
  return list;
})();

/** The training grounds, complete. */
export function buildPeak(): LevelBuilder {
  const b = layCourse();
  ruins(b);
  return b;
}

function ruins(b: LevelBuilder): void {
  const mason = (s: Spot) => new Mason(b, s);
  const ground = (s: { x: number; z: number }) => b.terrain!.height(s.x, s.z);
  const fire = (s: Spot, y = ground(s) - 0.12, power = 1.7) => {
    b.box(s.x, y, s.z, 0.66, 0.24, 0.66, 'trim', { ...solid, yaw: s.yaw });
    b.box(s.x, y + 0.24, s.z, 0.36, 0.72, 0.36, 'trim', { ...solid, yaw: s.yaw });
    b.lamp('brazier', s.x, y + 0.96, s.z, power, undefined, 8);
    b.pillar(s.x, y + 0.96, s.z, 0.46, 0.28);
  };
  /** A column, whole with a head or broken off. */
  const column = (s: Spot, high: number, whole: boolean, tilt = 0) => {
    const y = ground(s) - 0.3;
    b.box(s.x, y, s.z, 1.9, 0.8, 1.9, 'trim', { ...solid, yaw: s.yaw });
    b.box(s.x, y + 0.8, s.z, 1.2, high - 0.5, 1.2, 'stone', { ...solid, yaw: s.yaw, roll: tilt });
    if (whole) b.box(s.x, y + 0.3 + high, s.z, 1.8, 0.45, 1.8, 'trim', { ...solid, yaw: s.yaw });
  };

  // The arch at the start
  const { start, vaultsAt, roofsAt, gapsAt, knoll, bendAt, climbAt, foot, hillAt, arenaIn, arenaOut } = SPOTS;
  for (const s of [-1, 1]) {
    fire(beside(start, -0.2, s * 7.8));
    const p = beside(start, -0.62, s * 5.7);
    b.banner(p.x, HIGH.sprint + 6.1, p.z, start.yaw + 180, 0.95, 3.4);
  }
  // Columns on the inner side of the straight, a few stumps on the side of the cliff
  [[6, 6.6, 1], [18, 6.6, 1], [30, 2.6, 0], [42, 6.6, 1], [54, 4.1, 0]].forEach(([ahead, high, whole]) => column(beside(start, ahead, 10.5), high, !!whole));
  {
    const p = beside(start, 12, 10.5);
    const y = ground(beside(start, 6, 10.5)) + 6.9;
    b.box(p.x, y, p.z, 1.25, 1, 12.6, 'stone', { ...solid, yaw: start.yaw });
    for (const k of [9, 15]) {
      const q = beside(start, k, 9.82);
      b.banner(q.x, y + 0.1, q.z, start.yaw + 270, 1.7, 4);
    }
  }
  column(beside(start, 26, -8.6), 1.6, false);
  column(beside(start, 47, -9), 2.7, false, 4);
  // A piece of old wall on the outside of the bend
  mason(beside(vaultsAt, 6)).box(12, -9.6, HIGH.sprint - 0.5, 0.7, 2.6, 7, 'stone', { ...solid, yaw: 14 });
  mason(beside(vaultsAt, 6)).box(19, -7.4, HIGH.sprint - 0.5, 0.7, 1.6, 4, 'stone', { ...solid, yaw: 24 });

  // Stairs and roofs
  for (const s of [-1, 1]) {
    fire(beside(roofsAt, 2.4, s * 5.6));
    fire(beside(roofsAt, 12.4, s * 3.9), HIGH.roofs + 2.24);
  }
  // Gaps: a sign of where it goes on
  const sign = (s: Spot, y: number, size = 1.8) => b.arrow(s.x, y + 0.01, s.z, s.yaw, size);
  sign(beside(gapsAt, -3), ROOFS_END);
  for (const s of [-1, 1]) {
    const p = beside(knoll, -4.4, s * 4.9);
    b.box(p.x, ground(p) - 0.4, p.z, 0.3, 5.2, 0.3, 'wood', solid);
    b.banner(p.x, ground(p) + 4.6, p.z, knoll.yaw + 180, 1.3, 3.3);
  }
  // Wall runs: the outside of the bent wall has windows onto the clouds, and its end a fire
  sign(beside(bendAt, -2), HIGH.walls, 1.5);
  fire(beside(SPOTS.bendEnd, 6.2, -3.3), HIGH.climb);
  // Tower
  for (const s of [-1, 1]) {
    fire(beside(foot, -0.8, s * 3.8), HIGH.tower);
    const p = beside(foot, 0.02, s * 3);
    b.banner(p.x, HIGH.tower - 0.3, p.z, foot.yaw, 1.3, 3.6);
  }
  sign(beside(climbAt, STEP_AT[2] + 4.6), HIGH.tower);
  column(beside(hillAt, 6, 9.5), 3.4, false, -3);
  column(beside(hillAt, 14, -9.4), 2.2, false);

  // Obelisks and fires around the arena
  for (const turn of [45, 135, 225, 315]) {
    const a = (ARENA.facing! + turn) * DEG;
    const s = { x: ARENA.x + Math.sin(a) * (ARENA.radius + 3.2), z: ARENA.z + Math.cos(a) * (ARENA.radius + 3.2), yaw: ARENA.facing! + turn };
    const y = ground(s) - 0.3;
    b.box(s.x, y, s.z, 1.5, 0.8, 1.5, 'trim', { ...solid, yaw: s.yaw });
    b.box(s.x, y + 0.8, s.z, 0.95, 4.2, 0.95, 'stone', { ...solid, yaw: s.yaw });
    b.box(s.x, y + 5, s.z, 1.25, 0.3, 1.25, 'trim', { ...solid, yaw: s.yaw });
    b.lamp('brazier', s.x, y + 5.3, s.z, 2, undefined, 12);
  }
  for (const s of [-1, 1]) {
    fire(beside(arenaIn, -0.6, s * 5));
    fire(beside(arenaOut, 1.4, s * 5));
  }

  // The way home leads through what was once a gate
  {
    const s = LOOP[LOOP.length - 6];
    const y = ground(s);
    for (const k of [-1, 1]) column(beside(s, 0, k * 5.4), 5.4, true);
    const p = beside(s, 0, 2.6);
    b.box(p.x, y + 5.5, p.z, 7.4, 0.9, 1.3, 'stone', { ...solid, yaw: s.yaw });
    column(beside(s, -6.5, 6.6), 2.1, false, 5);
  }

  summit(b, ground, fire);
  practice(b, mason(PRACTICE), mason(PAIR), ground);

  for (const r of BOULDERS) b.pillar(r.x, ground(r) - 0.5, r.z, r.wide * 0.82, r.high * 0.86 + 0.5);
}

/** A crystal over three steps, inside a ring of standing stones. It shows from everywhere on the mountain. */
function summit(b: LevelBuilder, ground: (s: { x: number; z: number }) => number, fire: (s: Spot, y?: number, power?: number) => void): void {
  const { x, z } = SUMMIT;
  const y = ground(SUMMIT);
  [10, 7.6, 5.2].forEach((w, i) => b.box(x, y - 1.4, z, w, 1.5 + 0.28 * (i + 1), w, 'stone', { ...solid, yaw: 30 }));
  const top = y + 0.94;
  b.box(x, top, z, 2.1, 0.6, 2.1, 'trim', { ...solid, yaw: 30 });
  b.crystal(x, top + 4.1, z, 2.1);
  b.lamp('glow', x, top + 3.4, z, 5, 0x4a86ff, 18);
  for (let i = 0; i < 7; i++) {
    const yaw = 12 + (i * 360) / 7;
    const s = beside({ x, z, yaw }, 9.6);
    const high = [3.4, 2.7, 3.8, 1.5, 3.1, 3.6, 2.2][i];
    b.box(s.x, ground(s) - 0.6, s.z, 1.5, high + 0.6, 0.75, 'stone', { ...solid, yaw, roll: [2, -3, 0, 5, -2, 3, -4][i] });
  }
  for (const yaw of [120, 300]) fire(beside({ x, z, yaw }, 6.2));
}

/** Ledges of every height, two walls to climb between, and platforms that need the second jump. */
function practice(b: LevelBuilder, m: Mason, pair: Mason, ground: (s: { x: number; z: number }) => number): void {
  const y = ground(PRACTICE);
  b.station('Practice corner', PRACTICE.x, y, PRACTICE.z, PRACTICE.yaw);
  [1.5, 1.9, 2.6, 3.2, 3.6].forEach((high, i) => {
    const at = beside(PRACTICE, 10 + i * 3, 6);
    m.box(10 + i * 3, 6, ground(at) - 0.6, 4, high + 0.6, 3, 'stone');
  });
  // Bright bars show the way up between the walls, one here and the next one higher up across.
  const floor = ground(PAIR) + 0.12;
  pair.slab(0, 0, floor, 4.2, 15, 1.2, 'stone', solid);
  for (const side of [-2.5, 2.5]) pair.box(0, side, floor - 1.2, 0.8, 10.4, 13, 'dark', { wallRun: true, climb: false });
  for (let i = 0; i < 5; i++) pair.box(0, i % 2 ? 2.07 : -2.07, floor + 1.3 + i * 1.75, 0.06, 0.2, 2.4 - i * 0.15, 'accent', { ghost: true });
  pair.label('Jump on each wall', -6.2, 0, floor + 0.02, 0.62);
  // From the top of the walls over three platforms to the summit
  [[11, 0, 7.4], [18.5, -1, 9], [26, -2, 11]].forEach(([ahead, left, up]) => {
    const top = floor + up;
    pair.slab(ahead, left, top, 4, 4, 0.8);
    const s = beside(PAIR, ahead, left);
    pair.box(ahead, left, ground(s) - 0.6, 1.5, top - 0.8 - ground(s) + 0.6, 1.5, 'dark', solid);
  });
}

