import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { C, entries, resetConfig } from '../src/config';
import { TICK } from '../src/core/loop';
import { angleTo } from '../src/core/math';
import { ARENA, LAP } from '../src/level/playground';
import { Course } from '../src/sim/course';
import { Sim } from './sim';

// One test for each kind of mistake that a full review of the game found.

afterEach(resetConfig);

/** Seconds she has hung in the air without moving at all. */
function stuckFor(s: Sim, seconds: number): number {
  let still = 0;
  let most = 0;
  const last = s.c.pos.clone();
  s.step(seconds, (c) => {
    still = !c.ground.on && c.state !== 'hang' && c.pos.distanceTo(last) < 1e-5 ? still + TICK : 0;
    most = Math.max(most, still);
    last.copy(c.pos);
  });
  return most;
}

/** Repeatable random numbers. */
function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('landing', () => {
  it('never gets stuck on the side stairs, whatever the timing of two jumps', () => {
    const s = Sim.playground();
    for (let first = 0.5; first < 1.5; first += 0.05) {
      for (const second of [0.25, 0.35, 0.45]) {
        s.place(-36.5, 0, 44, 0).move(0).step(first).jump().step(second).jump();
        expect(stuckFor(s, 2)).toBeLessThan(0.3);
      }
    }
  });

  it.each([0.05, 0.2, 0.8])('lands with a step height of %s', (step) => {
    C.body.step = step;
    for (let h = 0.5; h < 11; h += 0.7) {
      const s = Sim.flat().place(0, h, 0).step(2);
      expect(s.c.pos.y).toBeCloseTo(0, 3);
      expect(s.c.ground.on).toBe(true);
    }
  });

  it('survives random play all over the level', () => {
    const s = Sim.playground();
    const r = dice(7);
    for (let run = 0; run < 60; run++) {
      s.place(-60 + r() * 135, [0, 6, 12][Math.floor(r() * 3)], -70 + r() * 140, r() * 360);
      s.c.depenetrate();
      for (let k = 0; k < 14; k++) {
        const go = r();
        s.move(go < 0.12 ? null : r() * 360, r() < 0.5);
        if (r() < 0.5) s.jump(r() < 0.7);
        if (r() < 0.25) s.c.intent.crouch = true;
        s.c.intent.crouchHeld = r() < 0.2;
        expect(stuckFor(s, 0.3)).toBeLessThan(0.29);
        expect(Number.isFinite(s.c.pos.x + s.c.pos.y + s.c.pos.z + s.c.yaw)).toBe(true);
        // Her chest is never inside of anything.
        expect(s.world.distance(new Vector3(s.c.pos.x, s.c.pos.y + 0.6, s.c.pos.z), 1)).toBeGreaterThan(-0.05);
      }
    }
  });
});

describe('steering', () => {
  it.each([0, 90, 135, 180])('reaches full speed from a standing jump towards %s', (yaw) => {
    const s = Sim.flat().place(0, 0, 0).jump().step(0.12).move(yaw).step(0.5);
    expect(s.c.speed).toBeGreaterThan(4);
  });

  it('still turns round when she pulls back in a running jump', () => {
    const s = Sim.flat().place(0, 0, 0).move(0).step(1).jump().step(0.15).move(180).step(0.5);
    expect(s.c.vel.z).toBeLessThan(0);
  });

  it('rolls into a wall without shooting off to the side', () => {
    const s = Sim.playground().place(37.5, 0, -52, 180).move(180).step(2);
    const { x } = s.c.pos;
    s.c.intent.crouch = true;
    s.step(0.6);
    expect(Math.abs(s.c.pos.x - x)).toBeLessThan(0.1);
  });

  it('works out the turn of a roll over several frames', () => {
    const s = Sim.flat().place(0, 0, 0, 0).move(0).step(0.6).move(180);
    s.c.intent.crouch = true;
    s.step(TICK * 2);
    expect(s.c.state).toBe('roll');
    expect(Math.abs(angleTo(0, s.c.yaw))).toBeLessThan(0.6);
    s.step(0.3);
    expect(Math.abs(angleTo(Math.PI, s.c.yaw))).toBeLessThan(0.1);
  });

  it('keeps a press alive for a moment even without any buffer', () => {
    C.jump.buffer = C.roll.buffer = C.combo.buffer = 0;
    const s = Sim.flat().place(0, 0, 0);
    s.jump().step(0.2);
    expect(s.c.pos.y).toBeGreaterThan(0.3);
    s.step(1).move(0).step(0.6);
    s.c.intent.crouch = true;
    s.step(TICK * 2);
    expect(s.c.state).toBe('roll');
    s.move(null).step(1.2).attack().step(TICK * 2);
    expect(s.c.state).toBe('strike');
  });
});

describe('ledges', () => {
  it('stops at a wall when she moves along the edge', () => {
    for (const side of [90, 270]) {
      const s = Sim.playground().place(68.5, 7.3, -37.35, 0).move(0);
      if (s.c.state !== 'hang') s.until((c) => c.state === 'hang', 2);
      s.move(null).step(0.3).move(side).step(3);
      expect(s.c.state).toBe('hang');
      expect(s.world.distance(new Vector3(s.c.pos.x, s.c.pos.y + 1, s.c.pos.z), 1)).toBeGreaterThan(0.2);
    }
  });

  it('never hangs with her feet below the ground', () => {
    for (let t = 0.3; t < 0.8; t += 0.02) {
      const s = Sim.playground().place(58.8, 0, -16, 270).jump().step(t).move(270).step(0.12).move(null);
      s.step(0.3, (c) => c.state === 'hang' && expect(c.pos.y).toBeGreaterThan(-0.06));
    }
  });
});

describe('the course', () => {
  it.each([-46, -41, -38.7, -37, -35])('counts the way up the stairs at x %s', (x) => {
    const course = new Course(LAP);
    const s = Sim.playground().place(-44, 0, -42, 0).move(0, true);
    const until = (done: () => boolean) => {
      for (let i = 0; i < 2400 && !done(); i++) {
        s.step(TICK);
        course.tick(s.c, TICK);
      }
      expect(done()).toBe(true);
    };
    until(() => s.c.pos.z > -20);
    expect(course.next).toBe(1);
    s.c.teleport(new Vector3(x, 0, 48), 0);
    s.move(0);
    until(() => s.c.pos.z > 60);
    s.move(90);
    until(() => s.c.pos.x > -30);
    expect(course.next).toBe(2);
  });
});

describe('the fight', () => {
  it.each(['bolt', 'ember', 'ray'] as const)('stops a %s at a wall she stands against', (spell) => {
    const s = Sim.flat({ at: [0, 0, 2], size: [6, 3, 0.4] }).place(0, 0, 0).move(0).step(1).move(null).step(0.2);
    const d = s.foe('dummy', 0, 5);
    s.c.fight.spell = spell;
    s.c.intent.cast = true;
    s.step(1.5);
    expect(s.all(spell === 'ray' ? 'ray' : 'burst')).toHaveLength(1);
    expect(d.health).toBe(d.max);
  });

  it('charges a heavy when attack is held through a dodge', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.foe('dummy', 0, 3);
    s.lock().move(180);
    s.c.intent.crouch = true;
    s.step(0.1);
    expect(s.c.state).toBe('dodge');
    s.move(null).attack();
    s.c.intent.attackHeld = true;
    s.step(1);
    expect(s.c.state).toBe('charge');
  });

  it('drops guard and charge with the daggers', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.c.intent.guardHeld = true;
    s.step(0.2);
    expect(s.c.state).toBe('guard');
    s.c.intent.style = true;
    s.step(0.1);
    expect(s.c.state).toBe('ground');
  });

  it('breaks the ward when she only ever holds it', () => {
    const s = Sim.playground();
    s.battle.fill({ ...ARENA, y: 0 });
    const brute = s.battle.foes.find((f) => f.kind === 'brute')!;
    s.place(brute.pos.x, 0, brute.pos.z + 3, 180);
    s.c.fight.target = brute;
    s.c.intent.guardHeld = true;
    s.step(90);
    const seen = s.all('guard').map((e) => e.what);
    expect(seen).toContain('hit');
    expect(seen).toContain('break');
  });

  it('is pushed aside gently by a body that gets up', () => {
    const s = Sim.flat().place(0, 0, 0);
    const f = s.foe('brute', 0, 0.2);
    f.max = f.health = 1e6;
    f.take(s.battle, 1, new Vector3(0, 0, 1), 0.01, new Vector3(0, 1, 0), true);
    f.state = 'down';
    f.time = 0;
    let largest = 0;
    s.step(4, (c) => (largest = Math.max(largest, Math.hypot(c.pos.x - c.prevPos.x, c.pos.z - c.prevPos.z))));
    expect(largest).toBeLessThan(0.08);
  });
});

describe('the config', () => {
  it('has no slider that nothing reads', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && f !== 'config.ts');
    const code = files.map((f) => readFileSync(join('src', f), 'utf8')).join('\n');
    const idle = entries().filter((e) => !new RegExp(`\\b${e.key}\\b`).test(code));
    expect(idle.map((e) => `${e.group}.${e.key}`)).toEqual([]);
  });
});
