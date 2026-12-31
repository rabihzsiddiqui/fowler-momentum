import { Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetConfig } from '../src/config';
import { TICK } from '../src/core/loop';
import { MAPS } from '../src/level/maps';
import { ARENA, HIGH, LAND, LAP, LOOP, SPOTS } from '../src/level/peak';
import { beyondEdge, heightOf } from '../src/level/peakGround';
import { PRACTICE, buildPeak } from '../src/level/peakRuins';
import * as citadel from '../src/level/playground';
import type { RayHit } from '../src/physics/colliders';
import { GroundCollider } from '../src/physics/ground';
import { CollisionWorld } from '../src/physics/world';
import { type Gate, Course } from '../src/sim/course';
import type { Ring } from '../src/sim/combat/battle';
import { Bot, type Step } from './bot';
import { peakSteps } from './peakBot';
import { Sim } from './sim';

beforeEach(resetConfig);

interface Run {
  time: number;
  /** Her speed over the ground in every tick between the start and the finish. */
  speeds: number[];
  states: Set<string>;
  hardest: number;
}

/** One lap with the inputs a player has. */
function lap(s: Sim, gates: readonly Gate[], ring: Ring, from: [number, number, number], script?: (course: Course) => Step[]): Run {
  s.battle.fill(ring);
  s.place(...from);
  const course = new Course(gates);
  const bot = new Bot(course, script);
  const run: Run = { time: 0, speeds: [], states: new Set(), hardest: 0 };
  while (!course.last) {
    try {
      bot.drive(s.c, TICK);
    } catch (e) {
      throw new Error(`${(e as Error).message}\n${bot.log.join('\n')}`);
    }
    const seen = s.log.length;
    s.step(TICK, (c) => run.states.add(c.state));
    for (const e of s.log.slice(seen)) {
      if (e.type === 'hit') course.strike();
      if (e.type === 'land') run.hardest = Math.max(run.hardest, e.fall);
    }
    course.tick(s.c, TICK);
    course.events.length = 0;
    if (course.running) run.speeds.push(s.c.speed);
    if (s.t > 120) throw new Error(`too slow, at ${bot.doing}`);
  }
  run.time = course.last.time;
  return run;
}

const below = (run: Run, speed: number) => run.speeds.filter((v) => v < speed).length * TICK;
/** The longest time she stays under a speed in one go. */
const stall = (run: Run, speed: number) => {
  let longest = 0;
  let now = 0;
  for (const v of run.speeds) longest = Math.max(longest, (now = v < speed ? now + TICK : 0));
  return longest;
};

describe('a lap of the training grounds', () => {
  it('runs in one go and hardly ever loses speed, much less than in the citadel', () => {
    const peak = lap(Sim.peak(), LAP, ARENA, [SPOTS.start.x, HIGH.sprint, SPOTS.start.z - 6], peakSteps);
    const old = lap(Sim.playground(), citadel.LAP, { ...citadel.ARENA, y: 0 }, [-44, 0, -42]);
    expect(peak.time).toBeLessThan(45);
    expect(below(peak, 5)).toBeLessThan(3.5);
    expect(below(peak, 5)).toBeLessThan(below(old, 5) * 0.6);
    expect(stall(peak, 5)).toBeLessThan(1.5);
    const mean = (r: Run) => r.speeds.reduce((a, b) => a + b, 0) / r.speeds.length;
    expect(mean(peak)).toBeGreaterThan(mean(old) * 1.15);
    // It still uses what she can do, and no drop on the way knocks her over.
    for (const state of ['ground', 'air', 'trick', 'wall', 'roll', 'slide']) expect(peak.states).toContain(state);
    expect(peak.states).not.toContain('ragdoll');
  });

  it('has no corner that is easy to miss: the way bends left, a little at a time', () => {
    const turn = (a: number, b: number) => ((((b - a + 180) % 360) + 360) % 360) - 180;
    let round = 0;
    for (let i = 1; i < LOOP.length; i++) {
      const [a, b] = [LOOP[i - 1], LOOP[i]];
      const by = turn(a.yaw, b.yaw);
      round += by;
      expect(by).toBeGreaterThan(-1);
      if (by > 1) expect(Math.hypot(b.x - a.x, b.z - a.z) / ((by * Math.PI) / 180)).toBeGreaterThan(9);
    }
    expect(round).toBeGreaterThan(300);
    // Into the arena she only has to keep going.
    expect(Math.abs(turn(SPOTS.hillEnd.yaw, SPOTS.arenaIn.yaw))).toBeLessThan(20);
    expect(Math.abs(turn(SPOTS.arenaIn.yaw, SPOTS.arenaOut.yaw))).toBeLessThan(20);
  });

  it('has one place to slide, and it lies on its own', () => {
    expect(LAP.filter((g) => /slide|beam|low/i.test(g.name))).toHaveLength(1);
  });

  it('stays on the mountain', () => {
    for (const s of LOOP) expect(beyondEdge(LAND, s.x, s.z), `${s.x.toFixed(0)} ${s.z.toFixed(0)}`).toBeLessThan(0);
    expect(beyondEdge(LAND, PRACTICE.x, PRACTICE.z)).toBeLessThan(-5);
  });
});

describe('the wall in the arena', () => {
  const f = (ARENA.facing! * Math.PI) / 180;
  /** Metres to the left of the way in, and ahead of the middle. */
  const at = (left: number, ahead: number): [number, number, number] => [ARENA.x + left * Math.cos(f) + ahead * Math.sin(f), HIGH.arena + 0.1, ARENA.z - left * Math.sin(f) + ahead * Math.cos(f)];

  it.each(['hands', 'daggers', 'sword'] as const)('has somebody to hit out of a wall run, with %s', (arms) => {
    for (const way of [1, -1]) {
      for (const wait of [0.1, 0.4]) {
        const s = Sim.peak();
        s.battle.fill(ARENA);
        if (arms === 'hands') s.c.fight.style = 'light';
        else s.c.fight.weapon = arms;
        s.place(...at(9.4, -10 * way), ARENA.facing! + (way > 0 ? 0 : 180));
        s.move(ARENA.facing! + (way > 0 ? 24 : 156), true);
        s.until((c) => way * ((c.pos.x - ARENA.x) * Math.sin(f) + (c.pos.z - ARENA.z) * Math.cos(f)) > -7, 2);
        s.jump();
        s.until((c) => c.state === 'wall', 1);
        s.step(wait);
        expect(s.c.wall!.run).toBe(true);
        s.attack();
        s.until(() => s.all('hit').length > 0, 1.5);
        const { foe } = s.all('hit')[0]!;
        expect(foe.kind).toBe('dummy');
        expect(foe.home.distanceTo(new Vector3(...at(9.4, 0)))).toBeLessThan(0.3);
      }
    }
  });

  it('leaves the way through free', () => {
    const s = Sim.peak();
    s.battle.fill(ARENA);
    for (const foe of s.battle.foes.filter((f) => f.kind === 'dummy')) {
      const [x, , z] = at(0, 0);
      expect(Math.abs((foe.pos.x - x) * Math.cos(f) - (foe.pos.z - z) * Math.sin(f))).toBeGreaterThan(3.5);
    }
  });
});

describe('hilly ground', () => {
  const slope = () => new GroundCollider(-20, -20, 41, 41, 1, (x, z) => 0.2 * x + Math.sin(z / 4));
  const hit = { distance: 0, point: new Vector3(), normal: new Vector3() } as RayHit;

  it('is as high as its corners, and nothing beside it', () => {
    const g = slope();
    expect(g.height(5, 8)).toBeCloseTo(1 + Math.sin(2), 5);
    expect(g.height(5.5, 8)).toBeCloseTo(1.1 + Math.sin(2), 5);
    expect(g.height(30, 0)).toBe(-Infinity);
    expect(g.closest(new Vector3(30, 0, 0), new Vector3(), new Vector3())).toBe(Infinity);
  });

  it('stops a ray where it is, from above and at a low angle', () => {
    const g = slope();
    expect(g.raycast(new Vector3(3, 10, 4), new Vector3(0, -1, 0), 20, hit)).toBe(true);
    expect(hit.point.y).toBeCloseTo(g.height(3, 4), 4);
    expect(hit.normal.y).toBeGreaterThan(0.9);
    expect(g.raycast(new Vector3(-18, 2, 6), new Vector3(1, -0.02, 0).normalize(), 60, hit)).toBe(true);
    expect(hit.point.y).toBeCloseTo(g.height(hit.point.x, hit.point.z), 2);
    expect(g.raycast(new Vector3(0, 10, 0), new Vector3(0, 1, 0), 50, hit)).toBe(false);
    expect(g.raycast(new Vector3(0, 10, 0), new Vector3(0, -1, 0), 3, hit)).toBe(false);
  });

  it('carries her up and down without a hop', () => {
    const world = new CollisionWorld();
    const g = slope();
    world.add(g);
    const s = new Sim(world).place(-10, g.height(-10, -12) + 0.05, -12, 0);
    let off = 0;
    s.move(20, true).step(2.2, (c) => {
      if (!c.ground.on) off++;
      expect(c.pos.y - g.height(c.pos.x, c.pos.z)).toBeLessThan(0.12);
      expect(c.pos.y - g.height(c.pos.x, c.pos.z)).toBeGreaterThan(-0.05);
    });
    expect(s.c.speed).toBeGreaterThan(9);
    expect(off).toBeLessThan(6);
  });

  it('is the shape the course was planned on', () => {
    const land = buildPeak().colliders.find((c) => c instanceof GroundCollider) as GroundCollider;
    for (const s of [SPOTS.start, SPOTS.arenaOut]) expect(land.height(s.x, s.z)).toBeCloseTo(heightOf(LAND, s.x, s.z), 1);
  });
});

describe('the maps', () => {
  it('starts on the training grounds and keeps the citadel as a choice', () => {
    expect(MAPS.map((m) => m.id)).toEqual(['peak', 'citadel']);
    expect(MAPS[1].lap).toBe(citadel.LAP);
  });

  it('keeps a best lap for each, and the old one where it was', () => {
    expect(new Set(MAPS.map((m) => m.best)).size).toBe(MAPS.length);
    expect(MAPS[1].best).toBe('kestrel.best');
  });
});
