import { Vector3 } from 'three';
import type { Ring } from '../sim/combat/battle';
import type { Gate } from '../sim/course';
import { smoothstep } from '../core/math';
import { type Look, LevelBuilder, type Turn } from './builder';
import { type Bed, type Land, Pencil, type Spot, beside, raise } from './peakGround';
import type { Surface } from '../physics/colliders';

/*
 * The training grounds: one loop around the top of a mountain, over grass and old stone. It always bends the same gentle way,
 * so there is nothing to look for behind a corner, and every part hands its speed on to the next:
 *
 *   sprint -> vaults through a bend -> up over the roofs -> gaps along a bend -> wall runs -> up between two walls and off
 *   the tower -> one long slide down the hill -> straight into the arena and out on its other side -> home
 *
 * Whoever misses a jump lands on grass that leads on and back up. Only the arena asks her to stop.
 */

const RAD = Math.PI / 180;

/** Height of the ground at the sprint, of the roofs' ground, of the platforms before and after the wall runs, of the tower, and of the arena (m). */
export const HIGH = { sprint: 3, roofs: 4.6, walls: 8.8, climb: 8, tower: 15.6, hill: 11, arena: 1 } as const;

/** Length of each platform over the gully, and the gaps between them. */
export const GAPS = [3, 4.5, 6, 7.5] as const;
export const DECKS = [6.5, 7, 7.5, 8, 8.5] as const;
export const GAP_RADIUS = 58;
/** Every platform lies a little lower than the one before it. */
const DECK_DROP = 0.2;
export const ROOFS_END = HIGH.roofs + 5;

/** Steps in front of the tower, above the ground there. The last one is its roof. Two jumps clear each of them in full sprint. */
export const STEPS = [2.5, 5, HIGH.tower - HIGH.climb] as const;
export const STEP_AT = [10, 18, 26] as const;
const TOWER_LONG = 7.5;

export const BEND = { inner: 12, path: 10 } as const;
export const BEAM_CLEARANCE = 1.12;
/** The way down from the tower: metres from its foot to the start of the hill, down the hill, and out onto the flat. */
const HILL = { lip: 2.5, long: 35, beam: 17, out: 9 } as const;

// The line of the loop, one part after the other.

const pencil = new Pencil(-62, -28, 0);
const start = pencil.here;
const vaultsAt = pencil.go(60);
export const VAULT_RADIUS = 30;
const roofsAt = pencil.bend(VAULT_RADIUS, 90);
const gapsAt = pencil.go(43);
const span = [...DECKS, ...GAPS].reduce((a: number, b) => a + b, 0);
const knoll = pencil.bend(GAP_RADIUS, span / GAP_RADIUS / RAD);
const edge = pencil.go(3);
const across = pencil.go(12);
const bendAt = pencil.go(5);
const bendEnd = pencil.bend(BEND.path, 90);
const climbAt = pencil.go(7);
const foot = pencil.go(STEP_AT[2] + TOWER_LONG);
const hillAt = pencil.go(HILL.lip);
pencil.bend(170, 4);
const hillMid = pencil.go(HILL.long - 170 * 4 * RAD);
const hillEnd = pencil.bend(100, 5);
const arenaIn = pencil.go(HILL.out - 100 * 5 * RAD);
const RADIUS = 15;
const middle = pencil.go(RADIUS);
const arenaOut = pencil.go(RADIUS + 0.8);
// Home: straight on, then one wide bend that ends on the line of the sprint.
{
  const turn = 360 - pencil.yaw;
  const wide = 21;
  const reach = wide * (1 - Math.cos(turn * RAD));
  pencil.go((pencil.x - start.x - reach) / -Math.sin(pencil.yaw * RAD));
  pencil.bend(wide, turn);
}
const homeAt = pencil.here;

/** Spots on the line where one part hands over to the next. */
export const SPOTS = { start, vaultsAt, roofsAt, gapsAt, knoll, edge, across, bendAt, bendEnd, climbAt, foot, hillAt, hillMid, hillEnd, arenaIn, middle, arenaOut, homeAt } as const;

/** The whole loop as a line, for the trail in the grass. */
export const LOOP: readonly Spot[] = pencil.line;

export const ARENA: Ring = { x: middle.x, y: HIGH.arena, z: middle.z, radius: RADIUS, facing: middle.yaw, row: 0.3, byWall: { left: 9.4, ahead: 0 } };

const gate = (name: string, s: Spot, y: number, width: number, height = 5): Gate => ({ name, at: new Vector3(s.x, y, s.z), yaw: s.yaw * RAD, width, height });

/** One lap, in order. The first gate is the start and the finish. The way out of the arena opens with a hit. */
export const LAP: readonly Gate[] = [
  gate('Start', start, HIGH.sprint, 10, 6),
  gate('Vault line', vaultsAt, HIGH.sprint, 10),
  gate('Rooftops', roofsAt, HIGH.roofs, 10),
  gate('Gaps', beside(gapsAt, 1), ROOFS_END, 7),
  gate('Wall runs', knoll, HIGH.walls, 8),
  gate('Climb', climbAt, HIGH.climb, 8),
  gate('Tower', beside(climbAt, STEP_AT[2] + 3), HIGH.tower, 9),
  gate('Slide', beside(hillAt, 4), HIGH.hill - 1.6, 12, 8),
  gate('Arena', arenaIn, HIGH.arena, 12),
  { ...gate('Way home', arenaOut, HIGH.arena, 10), sealed: true },
];

/** The hill from 0 at its top to 1 at its foot: over a soft lip, straight down, and out onto the flat. */
function downhill(t: number): number {
  const [lip, foot] = [0.14, 0.26];
  const steep = 1 / (1 - lip / 2 - foot / 2);
  if (t < lip) return (steep * t * t) / (2 * lip);
  if (t > 1 - foot) return 1 - (steep * (1 - t) ** 2) / (2 * foot);
  return steep * (t - lip / 2);
}

/** The very top, inside of the loop. */
export const SUMMIT = { x: 4, z: 14 } as const;

/** Where the ground is brought to a height, and the hills between. */
export const LAND: Land = (() => {
  const at = (s: Spot, height: number) => [s.x, s.z, height] as const;
  const through = (from: Spot, to: Spot, height: (share: number) => number) => {
    const a = LOOP.findIndex((s) => s.x === from.x && s.z === from.z);
    const b = LOOP.findIndex((s) => s.x === to.x && s.z === to.z);
    const part = LOOP.slice(a, b + 1);
    let gone = 0;
    const lengths = part.map((s, i) => (gone += i ? Math.hypot(s.x - part[i - 1].x, s.z - part[i - 1].z) : 0));
    return part.map((s, i) => at(s, height(lengths[i] / gone)));
  };
  const beds: Bed[] = [
    // The gully under the gaps, which comes up again to the wall runs, and the one under the walls, which comes up behind them
    { points: through(gapsAt, knoll, (t) => (t < 0.68 ? 4 : 4 + ((t - 0.68) / 0.32) * (HIGH.walls - 4.1))), flat: 7, soft: 13 },
    { points: [...through(edge, bendEnd, (t) => 3.6 + 0.8 * t), at(climbAt, HIGH.climb - 0.2)], flat: 6, soft: 11 },
    { points: [at(roofsAt, HIGH.roofs), at(gapsAt, HIGH.roofs)], flat: 8, soft: 10 },
    // A bank beside the last roof, for the way back up after a fall
    { points: [at(beside(gapsAt, -26, 10), HIGH.roofs), at(beside(gapsAt, -3, 7.5), ROOFS_END - 0.35), at(beside(gapsAt, 1, 7.5), ROOFS_END - 0.35)], flat: 2.2, soft: 6 },
    { points: [at(beside(knoll, -2), HIGH.walls - 0.2), at(beside(edge, -1.5), HIGH.walls - 0.2)], flat: 4.5, soft: 7 },
    { points: [at(beside(climbAt, -6), HIGH.climb - 0.2), at(climbAt, HIGH.climb - 0.2), at(beside(climbAt, 2.5), HIGH.climb), at(beside(climbAt, STEP_AT[2] + 2), HIGH.climb)], flat: 6, soft: 9 },
    { points: [at(beside(foot, -4), HIGH.hill), at(hillAt, HIGH.hill), ...through(hillAt, hillEnd, (t) => HIGH.hill - (HIGH.hill - HIGH.arena) * downhill(t))], flat: 7, soft: 13 },
    { points: [at(arenaOut, HIGH.arena), ...through(arenaOut, homeAt, (t) => HIGH.arena + (HIGH.sprint - HIGH.arena) * t), at(start, HIGH.sprint)], flat: 5, soft: 12 },
    { points: [at(start, HIGH.sprint), at(vaultsAt, HIGH.sprint), ...through(vaultsAt, roofsAt, (t) => HIGH.sprint + (HIGH.roofs - HIGH.sprint) * t)], flat: 8, soft: 11 },
    { points: [at(hillEnd, HIGH.arena), at(arenaIn, HIGH.arena)], flat: 7, soft: 10 },
    { points: [at(middle, HIGH.arena)], flat: RADIUS + 2, soft: 11 },
  ];
  return {
    hills: [{ x: SUMMIT.x, z: SUMMIT.z, radius: 34, height: 9.5 }],
    beds,
    // Room for the arena, which is wider than the way
    rim: LOOP.map((s) => beside(s, 0, -9 * smoothstep(RADIUS + 16, RADIUS - 2, Math.hypot(s.x - middle.x, s.z - middle.z)))),
    margin: 12.5,
  };
})();

type Opts = Surface & Turn & { ghost?: boolean };

/** Builds along the line: `ahead` and `left` are counted from a spot. */
export class Mason {
  constructor(private readonly b: LevelBuilder, private readonly s: Spot) {}
  box(ahead: number, left: number, bottom: number, wide: number, high: number, long: number, look: Look = 'stone', opts: Opts = {}): void {
    const p = beside(this.s, ahead, left);
    this.b.box(p.x, bottom, p.z, wide, high, long, look, { ...opts, yaw: this.s.yaw + (opts.yaw ?? 0) });
  }
  slab(ahead: number, left: number, top: number, wide: number, long: number, thick = 0.6, look: Look = 'stone', opts: Opts = {}): void {
    this.box(ahead, left, top - thick, wide, thick, long, look, opts);
  }
  ramp(from: number, low: number, to: number, high: number, wide: number, look: Look = 'stone', left = 0): void {
    const [a, c] = [beside(this.s, from, left), beside(this.s, to, left)];
    this.b.ramp([a.x, low, a.z], [c.x, high, c.z], wide, look);
  }
  label(text: string, ahead: number, left: number, y: number, size = 1): void {
    const p = beside(this.s, ahead, left);
    this.b.label(text, p.x, y, p.z, this.s.yaw, size);
  }
}

/** The ground and the loop, without anything that only stands beside it. */
export function layCourse(): LevelBuilder {
  const b = new LevelBuilder();
  b.land(raise(LAND));
  const station = (name: string, s: Spot, y: number) => b.station(name, s.x, y, s.z, s.yaw);

  station('Full loop', beside(start, -8), HIGH.sprint);
  startGate(b);
  sprint(b);
  station('Vault line', beside(vaultsAt, -2), HIGH.sprint);
  vaults(b);
  station('Stairs, ramps, rooftops', roofsAt, HIGH.roofs);
  roofs(b);
  station('Gaps', beside(gapsAt, 1), ROOFS_END);
  gaps(b);
  station('Wall runs', beside(knoll, -1), HIGH.walls);
  wallRuns(b);
  station('Climb', climbAt, HIGH.climb);
  climb(b);
  station('Tower', beside(climbAt, STEP_AT[2] + 1.5), HIGH.tower);
  station('Slide', beside(hillAt, 0), HIGH.hill);
  slide(b);
  station('Arena', beside(arenaIn, -2), HIGH.arena);
  arena(b);
  return b;
}

/** Where a lap begins. */
function startGate(b: LevelBuilder): void {
  const m = new Mason(b, start);
  for (const s of [-1, 1]) {
    m.box(0, s * 5.7, HIGH.sprint - 0.4, 1.1, 6.8, 1.1, 'trim', { climb: false });
    m.box(0, s * 5.7, HIGH.sprint - 0.4, 1.5, 0.9, 1.5, 'trim', { climb: false });
  }
  m.box(0, 0, HIGH.sprint + 6.4, 13.4, 0.8, 1.3, 'trim', { climb: false });
}

/** A flat straight with a line every 10 m. */
function sprint(b: LevelBuilder): void {
  const m = new Mason(b, start);
  for (let i = 1; i <= 6; i++) {
    m.box(i * 10, 0, HIGH.sprint - 0.2, 7, 0.215, 0.5, 'stone', { climb: false });
    m.label(String(i * 10), i * 10 - 1.1, 2.4, HIGH.sprint + 0.02, 1.2);
  }
}

/** Things to go over, one after the other through a wide bend. Each stands straight across her way. */
export const VAULTS = [12, 36, 60, 82] as const;
function vaults(b: LevelBuilder): void {
  const centre = beside(vaultsAt, 0, VAULT_RADIUS);
  VAULTS.forEach((turn, i) => {
    const yaw = vaultsAt.yaw + turn;
    const s = beside({ ...centre, yaw }, 0, -VAULT_RADIUS);
    const m = new Mason(b, s);
    const y = HIGH.sprint + (HIGH.roofs - HIGH.sprint) * (turn / 90);
    if (i % 2 === 0) m.box(0, 0, y - 0.6, 7.5, 0.6 + (i ? 1.05 : 1), i ? 1.3 : 0.5, 'stone');
    else {
      m.box(0, 0, y + 0.88, 7.5, 0.1, 0.12, 'rail');
      for (const k of [-3.5, 0, 3.5]) m.box(0, k, y - 0.4, 0.12, 1.28, 0.12, 'rail', { climb: false });
    }
  });
}

/** Steps, then old roofs that tilt every way. */
function roofs(b: LevelBuilder): void {
  const y = HIGH.roofs;
  const s = roofsAt;
  const m = new Mason(b, s);
  const foot = beside(s, 4);
  b.stairs(foot.x, y - 0.05, foot.z, s.yaw, 9, 10, 0.23, 0.42);
  m.box(10.7, 0, y - 0.5, 9, 2.75, 5, 'stone', { climb: false });
  m.ramp(13.2, y + 2.25, 20.2, y + 4.2, 7);
  m.slab(21.7, 0, y + 4.2, 7, 3.1, 0.5);
  m.ramp(23.2, y + 4.2, 27.6, y + 3.3, 7, 'roof');
  m.slab(30.4, 0, y + 3.75, 7, 5, 0.45, 'roof', { roll: 7, pitch: -4 });
  m.ramp(33.4, y + 3.9, 37.2, y + 5.3, 7, 'roof');
  m.ramp(37.2, y + 5.3, 41, y + 5, 7, 'roof');
}

/** Platforms over the gully, along a bend. Each gap is wider than the last. */
function gaps(b: LevelBuilder): void {
  const centre = beside(gapsAt, 0, GAP_RADIUS);
  let gone = -2.2;
  DECKS.forEach((deck, i) => {
    const long = i ? deck : deck + 2.2;
    const yaw = gapsAt.yaw + (gone + long / 2) / GAP_RADIUS / RAD;
    const m = new Mason(b, beside({ ...centre, yaw }, 0, -GAP_RADIUS));
    const top = ROOFS_END - i * DECK_DROP;
    m.slab(0, 0, top, i === 4 ? 8 : 6.5, long, 1);
    if (i < 4) m.box(0, 0, 2, 2.6, top - 3, long * 0.42, 'dark', { climb: false });
    if (i < GAPS.length) {
      m.label(`${GAPS[i]} m`, long / 2 - 1.2, 0, top + 0.02, 1.1);
      m.box(long / 2 - 0.09, 0, top, 6.5, 0.012, 0.14, 'accent', { ghost: true });
    }
    gone += long + (GAPS[i] ?? 0);
  });
}

/** Two walls over a drop, then one that carries her through the bend. */
function wallRuns(b: LevelBuilder): void {
  const y = HIGH.walls;
  new Mason(b, edge).slab(-1.45, 0, y + 0.012, 9, 3.1, 1);
  const m = new Mason(b, across);
  for (const side of [-2.5, 2.5]) m.box(-6, side, 2, 0.8, y + 3.4, 13.5, 'dark', { wallRun: true, climb: false });
  m.slab(3.4, 0.3, y, 5.6, 7, 1);
  m.box(3, 0, 1.5, 2.6, y - 2.5, 2.6, 'dark', { climb: false });
  const c = beside(bendAt, 0, BEND.path);
  b.arc(c.x, 2, c.z, BEND.inner, BEND.inner + 0.8, y + 3.4, bendAt.yaw - 90, 90, 'dark', { wallRun: true });
  new Mason(b, bendEnd).slab(3, 0, HIGH.climb, 8, 8, 1);
}

/** Up between two walls. The way through the air is the fast one, and the steps at the end are there for everybody else. */
function climb(b: LevelBuilder): void {
  const y = HIGH.climb;
  const m = new Mason(b, climbAt);
  for (const side of [-2.6, 2.6]) m.box(12.6, side, y - 1, 0.8, 11.5, 22, 'dark', { wallRun: true, climb: false });
  STEP_AT.slice(0, 2).forEach((at, i) => {
    const long = STEP_AT[i + 1] - at;
    m.box(at + long / 2, 0, y - 1, 4.4, STEPS[i] + 1, long, 'stone');
  });
  m.box(STEP_AT[2] + TOWER_LONG / 2, 0, y - 1, 9, STEPS[2] + 1, TOWER_LONG, 'stone');
}

/** One beam across the top of the hill to go under, and then nothing but grass. */
function slide(b: LevelBuilder): void {
  const s = beside(hillAt, HILL.beam);
  const ground = b.terrain!.height(s.x, s.z);
  const m = new Mason(b, s);
  m.box(0, 0, ground + BEAM_CLEARANCE, 9, 0.6, 0.6, 'wood', { climb: false });
  for (const side of [-4.2, 4.2]) m.box(0, side, ground - 0.8, 0.7, BEAM_CLEARANCE + 0.8, 0.8, 'wood', { climb: false });
}

/** An open ring that the way leads straight through. */
function arena(b: LevelBuilder): void {
  const m = new Mason(b, middle);
  const open = 24;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * 360;
    const off = Math.min(a, 360 - a, Math.abs(a - 180));
    if (off < open) continue;
    m.box(Math.cos(a * RAD) * (RADIUS + 0.6), Math.sin(a * RAD) * (RADIUS + 0.6), HIGH.arena - 0.5, 3.5, 1.35, 0.5, 'stone', { yaw: a });
  }
  // A wall to kick off from. The dummy beside it is in `ARENA`.
  m.box(-0.25, 12.8, HIGH.arena - 0.5, 0.8, 5.1, 13.5, 'dark', { wallRun: true, climb: false });
}
