import { describe, expect, it } from 'vitest';
import { C } from '../src/config';
import { BEND, LEDGES, SHAFT } from '../src/level/playground';
import type { Character } from '../src/sim/character';
import { Sim } from './sim';

/** A long wall on her left at x = 1, running along +z. */
const beside = (length = 40, h = 12) => Sim.flat({ at: [1.4, 0, length / 2], size: [0.8, h, length] });

function runUp(s: Sim, yaw = 0): Sim {
  s.move(yaw).step(0.6).move(12).jump();
  s.until((c) => c.state === 'wall', 2);
  return s;
}

describe('wall run', () => {
  it('starts from a jump next to a wall and holds her height', () => {
    const s = runUp(beside().place(0.3, 0, -4));
    expect(s.c.wall!.run).toBe(true);
    expect(s.c.wall!.side).toBe(1);
    const y0 = s.c.pos.y;
    let low = Infinity;
    s.move(0).step(C.wallRun.hold * 0.98, (c) => (low = Math.min(low, c.pos.y)));
    expect(s.c.state).toBe('wall');
    expect(low).toBeGreaterThan(y0 - 0.05);
    expect(s.c.speed).toBeGreaterThan(C.run.speed);
  });

  it('keeps an exact distance to the wall', () => {
    const s = runUp(beside().place(0.3, 0, -4)).move(0).step(0.3);
    let worst = 0;
    s.step(0.5, (c) => (worst = Math.max(worst, Math.abs(1 - c.pos.x - C.wallRun.gap))));
    expect(worst).toBeLessThan(0.004);
  });

  it('sinks after the hold and ends by itself', () => {
    const s = runUp(beside(80).place(0.3, 0, -4)).move(0);
    s.until((c) => c.state !== 'wall', C.wallRun.time + 0.1);
    s.until((c) => c.ground.on, 2);
    expect(s.c.state).toBe('ground');
  });

  it('does not start while she only runs past on the ground', () => {
    const s = beside().place(0.55, 0, -4).move(0).step(3);
    expect(s.log.some((e) => e.type === 'wall')).toBe(false);
  });

  it('drops off when the stick points away', () => {
    const s = runUp(beside().place(0.3, 0, -4)).move(0).step(0.2).move(-90);
    s.until((c) => c.state === 'air', C.wallRun.letGo + 0.05);
    expect(s.c.vel.x).toBeLessThan(0);
  });

  it('lets go where the wall ends and can still jump off for a moment', () => {
    const s = runUp(beside(8).place(0.3, 0, -4)).move(0);
    s.until((c) => c.state === 'air', 2);
    s.jump().step(0.02);
    expect(s.c.vel.x).toBeLessThan(-3);
    expect(s.c.vel.y).toBeGreaterThan(5);
  });

  it('cannot use the same wall twice without touching something else', () => {
    const s = runUp(beside(80, 30).place(0.3, 0, -4)).move(0).step(0.3);
    s.jump().step(0.3);
    expect(s.c.state).toBe('air');
    s.move(80);
    let again = false;
    s.step(1.2, (c) => (again ||= c.state === 'wall'));
    expect(again).toBe(false);
  });
});

describe('wall jump', () => {
  it('pushes away from the wall and up', () => {
    const s = runUp(beside().place(0.3, 0, -4)).move(0).step(0.4);
    const y = s.c.pos.y;
    s.jump();
    s.until((c) => c.state === 'air', 0.2);
    expect(s.c.vel.x).toBeLessThan(-C.wallJump.out * 0.9);
    expect(s.c.vel.z).toBeGreaterThan(6);
    s.until((c) => c.vel.y <= 0, 1);
    expect(s.c.pos.y - y).toBeGreaterThan(C.wallJump.height * 0.85);
  });

  it('crosses between a pair of walls', () => {
    const s = Sim.playground().place(68, LEDGES[2], -31, 180).move(180, true);
    s.until((c) => c.pos.z < -36.4, 3);
    s.move(200).jump();
    s.until((c) => c.state === 'wall', 1);
    const first = s.c.wall!.normal.clone();
    s.move(180).step(0.2).jump();
    s.until((c) => c.state === 'air', 0.2);
    s.move(160).until((c) => c.state === 'wall' && c.wall!.normal.dot(first) < -0.9, 1.5);
    // Holding on, she either lands on the platform or goes straight into the bent wall behind it.
    s.move(180).until((c) => c.ground.on || (c.state === 'wall' && c.pos.z < BEND.z), 3);
    expect(s.c.pos.y).toBeGreaterThan(LEDGES[2] - 0.1);
  });

  it('climbs the shaft with wall jumps only', () => {
    const base = SHAFT;
    const s = Sim.playground().place(44.6, base, -64, 0).move(0).step(0.12);
    s.jump();
    let jumps = 0;
    s.until((c) => {
      if (c.state === 'wall' && c.wall!.push < 0 && c.time > 0.05) {
        const n = c.wall!.normal;
        c.intent.move.set(-0.25, 0, n.z).normalize();
        c.intent.jump = true;
        jumps++;
      }
      return c.pos.y > base + 6 || jumps > 14;
    }, 12);
    expect(s.c.pos.y).toBeGreaterThan(base + 6);
    expect(jumps).toBeLessThan(8);
  });
});

describe('between two walls', () => {
  /** The practice pair in the courtyard. She meets the wall on +z. */
  const pair = () => {
    const s = Sim.playground().place(40, 0, -28.6).move(0).step(0.1).jump();
    s.until((c) => c.state === 'wall', 1);
    return s;
  };
  const jumps = (s: Sim) => s.log.filter((e) => e.type === 'jump' && e.wall).length;
  /** Presses jump on every wall, holding it for a moment only. */
  const climb = (s: Sim, times: number) => {
    for (let i = 0; i < times; i++) {
      s.step(0.12).jump().step(0.06).c.intent.jumpHeld = false;
      s.until((c) => c.state === 'air', 0.3);
      s.until((c) => c.state === 'wall', 1.2);
    }
    return s;
  };

  it('climbs with one key held into the first wall and short presses', () => {
    const s = climb(pair(), 3);
    expect(jumps(s)).toBe(3);
    expect(s.c.pos.y).toBeGreaterThan(6);
  });

  it('climbs with no key at all', () => {
    const s = climb(pair().move(null), 3);
    expect(jumps(s)).toBe(3);
    expect(s.c.pos.y).toBeGreaterThan(6);
  });

  it('keeps an early press for the next wall', () => {
    const s = pair().step(0.12).jump();
    s.until((c) => c.pos.z < -28.2, 1);
    expect(s.c.state).toBe('air');
    s.jump();
    s.until((c) => c.vel.z > 3, 0.6);
    expect(jumps(s)).toBe(2);
    expect(s.log.some((e) => e.type === 'jump' && e.air)).toBe(false);
  });

  it('lets the player steer past the next wall', () => {
    const s = pair().step(0.12).jump();
    s.until((c) => c.state === 'air', 0.3);
    s.move(null).step(0.1).move(0);
    s.until((c) => c.ground.on, 3);
    expect(s.log.filter((e) => e.type === 'wall').length).toBe(1);
  });
});

describe('a wall she only passes', () => {
  it('does not catch her without a key into it', () => {
    for (const yaw of [5, 20, 40]) {
      const s = beside(80).place(-1.2, 0, -20).move(yaw).step(0.6);
      s.until((c) => c.pos.x > 0.1, 3);
      s.jump().step(0.05).move(null);
      s.until((c) => c.ground.on, 2);
      expect(s.log.some((e) => e.type === 'wall')).toBe(false);
    }
  });

  it('leaves the second jump alone', () => {
    for (const yaw of [null, 0, -90]) {
      const s = beside().place(-0.6, 0, 0).jump().step(0.1);
      if (yaw !== null) s.move(yaw);
      s.step(0.2).jump().step(0.02);
      expect(s.log.filter((e) => e.type === 'jump').map((e) => e.type === 'jump' && e.air)).toEqual([false, true]);
    }
  });
});

describe('bent wall', () => {
  it('follows the curve all the way round', () => {
    const s = Sim.playground().place(68, LEDGES[2] - 0, -51.5, 180).move(180, true);
    s.until((c) => c.pos.z < -53.4, 2);
    s.move(170).jump();
    s.until((c) => c.state === 'wall', 1);
    const start = s.c.yaw;
    let worst = 0;
    const follow = (c: Character) => {
      if (c.state !== 'wall') return;
      c.intent.move.copy(c.wall!.along);
      if (c.time > 0.3) worst = Math.max(worst, Math.abs(BEND.inner - Math.hypot(c.pos.x - BEND.x, c.pos.z - BEND.z) - C.wallRun.gap));
    };
    s.until((c) => {
      follow(c);
      return c.state !== 'wall';
    }, 4);
    expect(worst).toBeLessThan(0.03);
    expect(Math.abs(s.c.yaw - start)).toBeGreaterThan(1);
    s.move(270).until((c) => c.ground.on, 2);
    expect(s.c.pos.y).toBeCloseTo(SHAFT, 1);
  });
});
