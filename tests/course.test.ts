import { beforeEach, describe, expect, it } from 'vitest';
import { resetConfig } from '../src/config';
import { TICK } from '../src/core/loop';
import { ARENA, LAP } from '../src/level/playground';
import { Course, clock, gap } from '../src/sim/course';
import { Bot } from './bot';
import { Sim } from './sim';

beforeEach(resetConfig);

describe('the loop', () => {
  it('can be run in one go, and the clock agrees', () => {
    const s = Sim.playground();
    s.battle.fill({ ...ARENA, y: 0 });
    const course = new Course(LAP);
    s.place(-44, 0, -42, 0);
    const bot = new Bot(course);
    const names: string[] = [];
    let started = -1;
    const states = new Set<string>();
    const tricks = new Set<string>();
    while (!course.last) {
      try {
        bot.drive(s.c, TICK);
      } catch (e) {
        throw new Error(`${(e as Error).message}\n${bot.log.join('\n')}`);
      }
      const seen = s.log.length;
      s.step(TICK, (c) => states.add(c.state));
      if (s.log.slice(seen).some((e) => e.type === 'hit')) course.strike();
      course.tick(s.c, TICK);
      for (const e of course.events.splice(0)) {
        if (e.type === 'start' && started < 0) started = s.t;
        if (e.type === 'gate') names.push(`${LAP[e.index].name} ${clock(e.time)}`);
        if (e.type === 'finish') names.push(`finish ${clock(e.lap.time)}`);
      }
      if (s.t > 200) throw new Error(`too slow, at ${bot.doing}`);
    }
    for (const e of s.log) if (e.type === 'trick') tricks.add(e.kind);
    if (process.env.LAP) console.log(names.join('\n'));
    expect(course.last.splits).toHaveLength(LAP.length);
    expect(course.last.time).toBeCloseTo(s.t - started, 1);
    expect(course.last.time).toBeLessThan(110);
    // A lap uses all of it.
    for (const state of ['ground', 'air', 'trick', 'wall', 'hang', 'roll', 'slide']) expect(states).toContain(state);
    for (const kind of ['vault', 'kong', 'mantle']) expect(tricks).toContain(kind);
  });
});

describe('the clock', () => {
  const at = (s: Sim, course: Course, x: number, y: number, z: number, vx: number, vz: number) => {
    s.c.prevPos.set(x, y, z);
    s.c.pos.set(x + vx * TICK, y, z + vz * TICK);
    course.tick(s.c, TICK);
  };
  const run = (s: Sim, course: Course, index: number) => {
    const g = LAP[index];
    const dx = Math.sin(g.yaw);
    const dz = Math.cos(g.yaw);
    at(s, course, g.at.x - dx * 0.05, g.at.y, g.at.z - dz * 0.05, dx * 12, dz * 12);
  };

  it('starts at the first gate and measures within a tick', () => {
    const s = Sim.flat();
    const course = new Course(LAP);
    at(s, course, -44, 0, -34.05, 0, 12);
    expect(course.running).toBe(true);
    // Half of this tick was spent before the line.
    expect(course.time).toBeCloseTo(TICK / 2, 5);
  });

  it('ignores gates from behind, beside, above, and out of order', () => {
    const s = Sim.flat();
    const course = new Course(LAP);
    at(s, course, -44, 0, -33.95, 0, -12);
    at(s, course, -44 + 5.2, 0, -34.05, 0, 12);
    at(s, course, -44, 7, -34.05, 0, 12);
    run(s, course, 3);
    expect(course.running).toBe(false);
    run(s, course, 0);
    run(s, course, 2);
    expect(course.next).toBe(1);
    run(s, course, 1);
    expect(course.next).toBe(2);
  });

  it('keeps the way out of the arena shut until a hit lands', () => {
    const s = Sim.flat();
    const course = new Course(LAP);
    const last = LAP.length - 1;
    course.strike();
    for (let i = 0; i < last; i++) run(s, course, i);
    expect(course.shut).toBe(true);
    run(s, course, last);
    expect(course.next).toBe(last);
    course.strike();
    run(s, course, last);
    expect(course.next).toBe(0);
  });

  it('keeps the best lap and compares every gate with it', () => {
    const s = Sim.flat();
    const course = new Course(LAP);
    const lap = (pause: number) => {
      for (let i = course.running ? 1 : 0; i <= LAP.length; i++) {
        s.c.prevPos.copy(s.c.pos.set(0, 50, 0));
        for (let n = 0; n < pause; n++) course.tick(s.c, TICK);
        if (course.shut) course.strike();
        run(s, course, i % LAP.length);
      }
    };
    lap(20);
    const slow = course.best!.time;
    expect(course.events.at(-2)).toMatchObject({ type: 'finish', best: true, delta: null });
    lap(10);
    expect(course.best!.time).toBeLessThan(slow);
    course.events.length = 0;
    lap(14);
    expect(course.best!.time).toBeLessThan(course.last!.time);
    for (const e of course.events) if (e.type === 'gate') expect(e.delta).toBeCloseTo(4 * e.index * TICK, 5);
    expect(course.events.find((e) => e.type === 'finish')).toMatchObject({ best: false });
  });
});

it('writes times down properly', () => {
  expect(clock(83.456)).toBe('1:23.45');
  expect(clock(0)).toBe('0:00.00');
  expect(clock(59.999)).toBe('0:59.99');
  expect(gap(-0.5)).toBe('-0.50');
  expect(gap(1.234)).toBe('+1.23');
});
