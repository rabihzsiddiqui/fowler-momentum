import { beforeEach, describe, expect, it } from 'vitest';
import { C, resetConfig } from '../src/config';
import { TICK } from '../src/core/loop';
import { BEAM_CLEARANCE, LEDGES, TOWER } from '../src/level/playground';
import { Sim } from './sim';

beforeEach(resetConfig);

const wall = (h: number, d: number, yaw = 0) => Sim.flat({ at: [0, 0, 20], size: [12, h, d], yaw });
const kinds = (s: Sim) => s.log.flatMap((e) => (e.type === 'trick' ? [e.kind] : []));

describe('vault', () => {
  it.each([
    [0.95, 0.12, 0, false],
    [1.0, 0.45, 0, true],
    [1.1, 0.5, 20, true],
    [1.0, 0.12, -25, true],
    [1.25, 0.5, 35, false],
    [1.05, 1.4, 0, true],
  ])('height %s, depth %s, angle %s, sprint %s', (h, d, yaw, sprint) => {
    const s = wall(h, d, yaw).place(0, 0, 8).move(0, sprint);
    s.until((c) => c.state === 'trick', 3);
    const speed = s.c.speed;
    const t = s.c.trick!;
    // The plant has to sit exactly on the top edge.
    for (const p of t.hands) if (p) expect(s.world.distance(p.point, 1)).toBeCloseTo(0, 3);
    s.until((c) => c.state !== 'trick', 1);
    expect(s.c.state).toBe('ground');
    expect(s.c.pos.z).toBeGreaterThan(20);
    expect(s.c.speed).toBeGreaterThan(speed * 0.9);
    expect(kinds(s)).toEqual([d >= C.vault.kongDepth ? 'kong' : 'vault']);
  });

  it('clears the whole line in the playground', () => {
    const s = Sim.playground().place(68, 0, 33, 180).move(180, true);
    s.until((c) => c.pos.z < -12, 8);
    expect(kinds(s)).toEqual(['vault', 'vault', 'vault', 'vault', 'kong', 'vault', 'vault']);
  });
});

describe('mantle and ledge', () => {
  it('hops onto a low block and keeps running', () => {
    const s = wall(1.0, 8).place(0, 0, 8).move(0);
    s.until((c) => c.state === 'trick');
    s.until((c) => c.state === 'ground');
    expect(kinds(s)).toEqual(['hop']);
    expect(s.c.pos.y).toBeCloseTo(1.0, 3);
    expect(s.c.speed).toBeGreaterThan(C.run.speed * 0.8);
  });

  it.each([1.6, 2.0, 2.3])('climbs %s m from the ground', (h) => {
    const s = wall(h, 8).place(0, 0, 14.6).move(0);
    s.until((c) => c.speed < 0.5 && c.time > 0.2 && c.pos.z > 15.5, 3);
    s.jump();
    s.until((c) => c.state === 'ground' && c.pos.y > 1, 2);
    expect(kinds(s)).toEqual(['mantle']);
    expect(s.c.pos.y).toBeCloseTo(h, 3);
  });

  it.each([2.8, 3.3, 3.7])('grabs a %s m ledge and climbs up', (h) => {
    const s = wall(h, 8).place(0, 0, 14.2).move(0);
    s.until((c) => c.pos.z > 15);
    s.jump();
    s.until((c) => c.state === 'hang', 2);
    expect(s.c.hang!.edge.y).toBeCloseTo(h, 4);
    s.until((c) => c.state === 'ground', 2);
    expect(s.c.pos.y).toBeCloseTo(h, 3);
  });

  it('stays on the ledge, shimmies, and can drop', () => {
    const s = wall(3.2, 8).place(0, 0, 14.6).move(0);
    s.until((c) => c.pos.z > 15);
    s.jump();
    s.until((c) => c.state === 'hang', 2);
    const x = s.c.pos.x;
    s.move(90).step(1);
    expect(s.c.state).toBe('hang');
    expect(s.c.pos.x - x).toBeGreaterThan(1);
    for (const h of s.c.hang!.hands) expect(s.world.distance(h, 1)).toBeCloseTo(0, 3);
    s.move(null).step(0.3);
    s.c.intent.crouch = true;
    s.until((c) => c.ground.on, 2);
    expect(s.c.pos.y).toBeCloseTo(0, 3);
  });

  it('leaves the ledge alone when she clears it anyway', () => {
    const s = wall(1.4, 8).place(0, 0, 9).move(0, true);
    s.until((c) => c.pos.z > 12.6);
    s.jump();
    s.until((c) => c.ground.on && c.pos.y > 1, 2);
    expect(s.log.some((e) => e.type === 'grab')).toBe(false);
  });

  it('climbs the whole ledge course', () => {
    const s = Sim.playground().place(68, 0, -14, 180).move(180);
    for (const h of LEDGES) {
      s.until((c) => c.speed < 0.6 && c.ground.on && c.time > 0.15, 3);
      s.jump();
      s.until((c) => c.ground.on && Math.abs(c.pos.y - h) < 0.01, 4);
    }
  });
});

describe('slide and roll', () => {
  it('goes under the beams and through the tunnel', () => {
    const s = Sim.playground().place(16, 0, -64, 270).move(270, true);
    s.until((c) => c.pos.x < 7.5);
    s.c.intent.crouch = s.c.intent.crouchHeld = true;
    let top = 0;
    s.until((c) => {
      if (c.pos.x > -1.5) top = Math.max(top, c.height);
      return c.pos.x < -2;
    }, 4);
    expect(top).toBeLessThan(BEAM_CLEARANCE);
    s.c.intent.crouch = true;
    s.until((c) => c.pos.x < -17, 6);
  });

  it('stays low while there is no room', () => {
    const s = Sim.playground().place(-6, 0, -64, 270).move(270, true).step(0.05);
    s.c.vel.set(-9, 0, 0);
    s.c.intent.crouch = s.c.intent.crouchHeld = true;
    s.until((c) => c.pos.x < -10);
    s.c.intent.crouchHeld = false;
    s.until((c) => {
      if (c.pos.x > -15.7) expect(c.state).toBe('slide');
      return c.pos.x < -16.5;
    }, 4);
    s.step(0.2);
    expect(s.c.state).toBe('ground');
  });

  it('rolls out of a big drop and keeps moving', () => {
    const s = Sim.playground().place(29, TOWER[1], -64, 270).move(270);
    s.until((c) => c.state === 'roll', 3);
    expect(s.c.landing.kind).toBe('roll');
    s.until((c) => c.state === 'ground', 1);
    expect(s.c.speed).toBeGreaterThan(C.run.speed * 0.75);
  });

  it('a crouch just before landing turns a small drop into a roll', () => {
    const s = Sim.flat({ at: [0, 0, 0], size: [4, 2, 4] }).place(0, 2, 0).move(0);
    s.until((c) => c.pos.y < 1);
    s.c.intent.crouch = true;
    s.step(TICK);
    s.until((c) => c.ground.on);
    expect(s.c.state).toBe('roll');
  });
});

describe('one button for rolls and slides', () => {
  /** Presses for this long while she sprints, and tells what she did. */
  const press = (seconds: number, from = 1.2) => {
    const s = Sim.flat().place(0, 0, 0).move(0, true).step(from);
    const seen: string[] = [];
    const { intent } = s.c;
    intent.crouch = intent.crouchHeld = true;
    let t = 0;
    s.step(1.6, (c) => {
      t += TICK;
      intent.crouchHeld = t < seconds;
      if (seen.at(-1) !== c.state) seen.push(c.state);
    });
    return { s, seen };
  };

  it('rolls on a tap and slides on a hold', () => {
    for (const tap of [0.02, 0.06, C.roll.tap - 0.02]) expect(press(tap).seen, `${tap} s`).toEqual(['ground', 'roll', 'ground']);
    for (const hold of [C.roll.tap + 0.03, 0.4, 0.9]) expect(press(hold).seen, `${hold} s`).toEqual(['ground', 'slide', 'ground']);
  });

  it('works without any buffer', () => {
    C.roll.buffer = 0;
    expect(press(0.06).seen).toContain('roll');
    expect(press(0.5).seen).toContain('slide');
  });

  it('keeps most of her speed in a roll', () => {
    const { s } = press(0.06);
    let least = 99;
    s.c.intent.crouch = true;
    s.step(C.roll.time * 0.98, (c) => (least = Math.min(least, c.speed)));
    expect(s.c.state).toBe('roll');
    // The ground brakes her on her back, and she is up to speed again once she is on her feet.
    expect(least).toBeGreaterThan(C.sprint.speed * C.roll.carry * (1 - C.roll.dip));
    expect(s.c.speed).toBeGreaterThan(C.sprint.speed * C.roll.carry * 0.98);
  });

  it('does nothing when she stands or walks, held or not', () => {
    for (const stick of [0, 0.25, 0.55]) {
      for (const held of [false, true]) {
        const s = Sim.flat().place(0, 0, 0);
        s.c.intent.move.set(0, 0, stick);
        s.step(0.6);
        expect(s.c.speed).toBeLessThan(C.roll.minSpeed);
        s.c.intent.crouch = true;
        s.c.intent.crouchHeld = held;
        s.step(0.6, (c) => expect(c.state, `stick ${stick}`).toBe('ground'));
      }
    }
  });

  it('rolls when she starts to run right after the tap', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.c.intent.crouch = true;
    s.step(TICK).move(0);
    s.until((c) => c.state === 'roll', 0.3);
    expect(s.c.rolling).toBeGreaterThanOrEqual(C.roll.minSpeed);
  });

  it('slides out of a small drop when the button is held', () => {
    const drop = (held: number) => {
      const s = Sim.flat({ at: [0, 0, 0], size: [6, 3, 6] }).place(0, 3, 0).move(0, true);
      let pressed = -1;
      let t = 0;
      s.until((c) => {
        t += TICK;
        if (pressed < 0 && !c.ground.on && c.pos.y < 1.9) (pressed = t), (c.intent.crouch = true);
        c.intent.crouchHeld = pressed >= 0 && t < pressed + held;
        return c.ground.on && c.pos.y < 0.1;
      }, 4);
      s.step(0.2, (c) => {
        t += TICK;
        c.intent.crouchHeld = t < pressed + held;
      });
      return s.c.state;
    };
    // The second tap is still down when she lands.
    for (const tap of [0.05, 0.13]) expect(drop(tap), `${tap} s`).toBe('roll');
    expect(drop(2)).toBe('slide');
  });
});
