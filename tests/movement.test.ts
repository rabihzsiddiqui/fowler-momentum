import { beforeEach, describe, expect, it } from 'vitest';
import { C, resetConfig } from '../src/config';
import { TICK } from '../src/core/loop';
import { GAPS } from '../src/level/playground';
import { Sim } from './sim';

beforeEach(resetConfig);

describe('run and sprint', () => {
  it('reaches run speed quickly and holds it', () => {
    const s = Sim.flat().place(0, 0, 0).move(0);
    const t = s.until((c) => c.speed > C.run.speed * 0.98);
    expect(t).toBeLessThan(0.35);
    s.step(1);
    expect(s.c.speed).toBeCloseTo(C.run.speed, 1);
  });

  it('builds to sprint speed over time', () => {
    const s = Sim.flat().place(0, 0, 0).move(0, true);
    const t = s.until((c) => c.speed > C.sprint.speed * 0.98);
    expect(t).toBeGreaterThan(0.3);
    expect(t).toBeLessThan(0.9);
  });

  it('plants and pivots on a reversal', () => {
    const s = Sim.flat().place(0, 0, 0).move(0, true).step(1.5).move(180, true);
    const t = s.until((c) => c.vel.z < -C.run.speed * 0.9);
    expect(s.log.some((e) => e.type === 'pivot')).toBe(true);
    expect(t).toBeLessThan(0.6);
  });

  it('keeps most of her speed through a right angle', () => {
    const s = Sim.flat().place(0, 0, 0).move(0, true).step(1.5).move(90, true);
    let slowest = Infinity;
    s.step(0.6, (c) => (slowest = Math.min(slowest, c.speed)));
    expect(slowest).toBeGreaterThan(C.sprint.speed * 0.7);
    expect(s.c.vel.x).toBeGreaterThan(C.sprint.speed * 0.9);
  });
});

describe('jump and gravity', () => {
  const arc = (hold: boolean) => {
    const s = Sim.flat().place(0, 0, 0).jump(hold);
    s.until((c) => c.state === 'air' && c.vel.y > 0);
    const start = s.t;
    let peak = 0;
    let peakAt = 0;
    s.until((c) => {
      if (c.pos.y > peak) {
        peak = c.pos.y;
        peakAt = s.t;
      }
      return c.ground.on;
    });
    return { peak, rise: peakAt - start, fall: s.t - peakAt };
  };

  it('peaks at the configured height for any gravity', () => {
    expect(arc(true).peak).toBeCloseTo(C.jump.height, 1);
    C.gravity.rise = 45;
    C.gravity.hang = 0.2;
    expect(arc(true).peak).toBeCloseTo(C.jump.height, 1);
  });

  it('falls faster than it rises', () => {
    const { rise, fall } = arc(true);
    expect(fall).toBeLessThan(rise * 0.95);
  });

  it('hangs at the apex', () => {
    const timeNearTop = () => {
      const s = Sim.flat().place(0, 0, 0).jump(true);
      let n = 0;
      s.step(1.2, (c) => {
        if (c.pos.y > C.jump.height - 0.15) n++;
      });
      return n * TICK;
    };
    const hang = timeNearTop();
    C.gravity.hang = 1;
    expect(hang).toBeGreaterThan(timeNearTop() * 1.25);
  });

  it('a tap jumps lower than a hold', () => {
    expect(arc(false).peak).toBeLessThan(arc(true).peak * 0.65);
  });

  it('crouches before leaving the ground, without losing speed', () => {
    const s = Sim.flat().place(0, 0, 0).move(0).step(1).jump();
    s.step(TICK);
    expect(s.c.state).toBe('squat');
    const t = s.until((c) => c.state === 'air');
    expect(t).toBeCloseTo(C.jump.anticipation, 1);
    expect(s.c.speed).toBeGreaterThan(C.run.speed * 0.97);
  });

  it('forgives a late jump off an edge', () => {
    const s = Sim.flat({ at: [0, 0, 0], size: [6, 3, 6] }).place(0, 3, 0).move(0);
    s.until((c) => !c.ground.on);
    s.step(C.jump.coyote * 0.7).jump().step(TICK * 2);
    expect(s.c.jumped).toBe(true);
    expect(s.c.airJumps).toBe(C.jump.airJumps);
  });

  it('remembers a jump pressed just before landing', () => {
    C.jump.airJumps = 0;
    const s = Sim.flat().place(0, 0, 0).jump();
    s.until((c) => c.vel.y < -5 && c.pos.y < 0.6);
    s.jump();
    s.until((c) => c.ground.on, 0.2);
    s.step(0.1);
    expect(s.c.vel.y).toBeGreaterThan(4);
  });

  it('lands soft from a jump and hard from a storey', () => {
    const s = Sim.flat().place(0, 0, 0).jump();
    s.step(1.2);
    expect(s.c.landing.kind).toBe('soft');
    const h = Sim.flat({ at: [0, 0, 0], size: [4, 3.4, 4] }).place(0, 3.4, 0).move(0);
    h.until((c) => c.pos.y < 0.01);
    expect(h.c.landing.kind).toBe('hard');
  });
});

describe('ground contact', () => {
  it('runs up and down the stairs without leaving them', () => {
    const s = Sim.playground().place(-44, 0, 45).move(0);
    let air = 0;
    s.step(1.6, (c) => (air += c.ground.on ? 0 : 1));
    expect(s.c.pos.y).toBeCloseTo(2.5, 2);
    expect(air).toBe(0);
    s.move(180).step(1.8, (c) => (air += c.ground.on ? 0 : 1));
    expect(s.c.pos.y).toBeCloseTo(0, 2);
    expect(air).toBe(0);
  });

  it('crosses the rooftops at a run', () => {
    const s = Sim.playground().place(-36, 2.5, 60, 90).move(90);
    s.until((c) => {
      if (c.pos.y < 1.5) throw new Error(`fell at x ${c.pos.x}`);
      return c.pos.x > -2;
    }, 8);
    expect(s.c.pos.y).toBeCloseTo(5, 1);
  });

  it('never sinks into walls at full speed', () => {
    const s = Sim.flat({ at: [0, 0, 20], size: [20, 5, 1], yaw: 25 }).place(0, 0, 0).move(0, true);
    s.step(3, (c) => {
      const d = s.world.distance(c.pos.clone().setY(1), 2);
      expect(d).toBeGreaterThan(C.body.radius - 0.02);
    });
  });
});

describe('gaps', () => {
  it.each(GAPS.map((g, i) => [g, i] as const))('clears the %s m gap', (_gap, i) => {
    const s = Sim.playground();
    let x = -3.4;
    const lengths = [7.4, 6.5, 7, 7.5, 8, 11];
    for (let k = 0; k < i; k++) x += lengths[k] + GAPS[k];
    const edge = x + lengths[i];
    s.place(x + 0.4, 5, 60, 90).move(90, true);
    s.until((c) => c.pos.x > edge - 1.15);
    s.jump();
    s.until((c) => c.ground.on && c.pos.x > edge, 2);
    expect(s.c.pos.y).toBeCloseTo(5, 2);
  });
});
