import { Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { C, resetConfig } from '../src/config';
import type { Action } from '../src/core/actions';
import { TICK } from '../src/core/loop';
import type { SpellKind } from '../src/sim/combat/shots';
import { SPELLS } from '../src/sim/combat/shots';
import { fakePad, hands } from './hands';
import { Sim } from './sim';

beforeEach(() => resetConfig());
afterEach(() => vi.unstubAllGlobals());

/** She stands at the start and aims, with the camera over her right shoulder. */
function aiming(spell: SpellKind = 'bolt', s = Sim.flat().place(0, 0, 0)): Sim {
  s.c.fight.spell = spell;
  look(s, 0, 0);
  s.c.intent.cast = s.c.intent.castHeld = true;
  s.step(C.aim.hold + 0.05);
  expect(s.c.fight.aiming.on).toBe(true);
  return s;
}
/** Points the camera, which stays behind her shoulder. Positive looks down. */
function look(s: Sim, yaw: number, pitch: number): void {
  const { intent } = s.c;
  intent.lookYaw = yaw;
  intent.look.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  intent.eye.copy(s.c.pos).add(new Vector3(-Math.cos(yaw) * 0.6, 1.5, Math.sin(yaw) * 0.6)).addScaledVector(intent.look, -2);
}
const press = (s: Sim, seconds: number) => {
  s.c.intent.attack = s.c.intent.attackHeld = true;
  s.step(seconds);
  s.c.intent.attackHeld = false;
};
const damage = (s: Sim) => s.battle.foes.map((f) => f.max - f.health);

describe('tap and hold', () => {
  it('casts a tap just as before, and as soon', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.c.intent.cast = s.c.intent.castHeld = true;
    s.step(0.06);
    s.c.intent.castHeld = false;
    const wait = s.until(() => s.battle.shots.length > 0, 1);
    expect(wait + 0.06).toBeCloseTo(C.cast.release, 1);
    expect(s.battle.shots[0].aimed).toBeNull();
    expect(s.battle.shots[0].damage).toBe(C.cast.boltDamage);
    s.step(1);
    expect(s.all('aim')).toHaveLength(0);
  });

  it('casts when the button comes up just before it is a hold', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.c.intent.cast = s.c.intent.castHeld = true;
    s.step(C.aim.hold - 0.03);
    expect(s.all('shot')).toHaveLength(0);
    s.c.intent.castHeld = false;
    s.step(TICK * 2);
    expect(s.all('shot')).toHaveLength(1);
    expect(s.all('aim')).toHaveLength(0);
  });

  it('raises her hand on a hold and throws nothing by itself', () => {
    const s = aiming();
    s.step(1);
    s.c.intent.castHeld = false;
    s.step(1);
    expect(s.all('aim').map((e) => e.on)).toEqual([true, false]);
    expect(s.all('shot')).toHaveLength(0);
  });

  it('aims at once when the second button comes early', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.c.intent.cast = s.c.intent.castHeld = true;
    s.step(0.05);
    s.c.intent.attack = true;
    s.step(TICK * 2);
    expect(s.all('fire')).toHaveLength(1);
    expect(s.all('strike')).toHaveLength(0);
  });

  it('does not strike with what is left of a shot', () => {
    const s = aiming();
    s.c.intent.attack = s.c.intent.attackHeld = true;
    s.step(0.5);
    s.c.intent.castHeld = false;
    s.step(1);
    expect(s.c.state).toBe('ground');
    expect([...s.all('strike'), ...s.all('charge')]).toHaveLength(0);
    s.c.intent.attackHeld = false;
    s.step(0.1);
    s.c.intent.attack = true;
    s.step(0.1);
    expect(s.c.state).toBe('strike');
  });
});

describe('her aimed spells', () => {
  it('fires a bolt with every press, and charges one that is held', () => {
    const s = aiming();
    for (let i = 0; i < 5; i++) press(s, TICK), s.step(C.aim.boltEvery);
    expect(s.all('fire').map((e) => e.charge)).toEqual([0, 0, 0, 0, 0]);
    // The press gives a quick one, then it builds up.
    press(s, 0.12 + C.aim.charge * 0.5);
    s.step(0.2);
    const [quick, half] = s.all('fire').slice(5);
    expect(quick.charge).toBe(0);
    expect(half.charge).toBeCloseTo(0.5, 1);
    press(s, 0.12 + C.aim.charge + C.aim.overcharge + 0.05);
    s.step(0.2);
    expect(s.all('gold')).toHaveLength(1);
    expect(s.all('fire').at(-1)).toMatchObject({ charge: 1, gold: true });
  });

  it.each([[0, 'boltDamage'], [0.9, 'chargeDamage'], [1.4, 'goldDamage']] as const)('hits with the numbers of Peak Fowler after %f s', (held, which) => {
    const s = aiming();
    C.dummy.health = 500;
    s.foe('dummy', -0.6, 12);
    press(s, held ? 0.12 + held : TICK);
    s.step(0.5);
    // Held, a quick one went ahead of it.
    expect(damage(s)[0]).toBeCloseTo((held ? C.aim.boltDamage : 0) + C.aim[which], 0);
  });

  it('hits what the crosshair is on, not what her hand points at', () => {
    for (const [x, z] of [[-0.6, 5], [3, 9], [-7, 16], [1, 3]]) {
      for (const spell of SPELLS) {
        const s = aiming(spell);
        C.dummy.health = 500;
        const d = s.foe('dummy', x, z);
        // Straight at its chest, from where the camera is.
        for (let i = 0; i < 30; i++) {
          const to = new Vector3(x, 1.1, z).sub(s.c.intent.eye);
          look(s, Math.atan2(to.x, to.z), spell === 'ember' ? 0 : -Math.atan2(to.y, Math.hypot(to.x, to.z)));
          s.step(TICK);
        }
        if (spell !== 'ember') expect(s.c.fight.aiming.foe).toBe(d);
        press(s, TICK);
        s.step(1);
        expect(d.health, `${spell} at ${x} ${z}`).toBeLessThan(d.max);
      }
    }
  });

  it('has the ray there at once, up to a wall', () => {
    const s = aiming('ray', Sim.flat({ at: [0, 0, 20], size: [30, 6, 0.5] }).place(0, 0, 0));
    const [near, far] = [s.foe('dummy', -0.6, 10), s.foe('dummy', -0.6, 25)];
    press(s, TICK);
    expect(near.max - near.health).toBe(C.aim.rayDamage);
    look(s, 0.6, 0);
    s.step(C.aim.rayEvery);
    press(s, TICK);
    const [, wall] = s.all('ray');
    expect(wall.to.z).toBeCloseTo(19.75, 1);
    expect(wall.wall).toBe(true);
    expect(far.health).toBe(far.max);
  });

  it('lands an ember where its arc from her eyes would, and hurts less towards the edge', () => {
    const s = aiming('ember');
    C.dummy.health = 500;
    press(s, TICK);
    s.until(() => s.all('burst').length > 0, 4);
    const at = s.all('burst')[0].shot.pos;
    // 24 m/s forward and 3 up from 1.5 m, under a gravity of 16.
    const t = (3 + Math.sqrt(9 + 2 * 16 * 1.5)) / 16;
    expect(at.z).toBeCloseTo(24 * t + 0.45, 0);
    expect(at.x).toBeCloseTo(-0.6, 1);
    const [near, far] = [s.foe('dummy', at.x + 1.2, at.z), s.foe('dummy', at.x - 2.6, at.z)];
    s.step(1);
    press(s, TICK);
    s.until(() => s.all('burst').length > 1, 4);
    expect(near.max - near.health).toBeGreaterThan(far.max - far.health);
    expect(far.max - far.health).toBeGreaterThan(5);
  });

  it('throws her with an ember at her feet, at a price', () => {
    const s = aiming('ember');
    look(s, 0, 1.3);
    s.step(0.1);
    press(s, TICK);
    let top = 0;
    s.step(1, (c) => (top = Math.max(top, c.pos.y)));
    expect(top).toBeGreaterThan(1.3);
    expect(s.c.fight.health).toBeLessThan(C.kestrel.health);
    expect(s.c.fight.health).toBeGreaterThan(C.kestrel.health - C.aim.emberSelf - 0.1);
    expect(s.all('hurt')).toHaveLength(0);
    // She still aims.
    expect(s.c.fight.aiming.on).toBe(true);
  });

  it('bends a gold bolt towards somebody it would just miss, and no other', () => {
    for (const [held, hit] of [[1.45, true], [0.95, false]] as const) {
      const s = aiming();
      const d = s.foe('dummy', -0.6, 25);
      look(s, 0.045, 0);
      press(s, 0.12 + held);
      s.step(0.6);
      expect(d.health < d.max, `held for ${held}`).toBe(hit);
    }
  });

  it('starts over with another spell', () => {
    const s = aiming();
    s.c.intent.attack = s.c.intent.attackHeld = true;
    s.step(0.8);
    expect(s.c.fight.aiming.charge).toBeGreaterThan(0.5);
    s.c.intent.spell = 3;
    s.step(TICK);
    expect(s.c.fight.aiming.charge).toBe(0);
    expect(s.all('ray')).toHaveLength(0);
    s.step(0.2);
    expect(s.all('ray')).toHaveLength(1);
  });
});

describe('moving while she aims', () => {
  it('walks any way and keeps facing where the camera looks', () => {
    const s = aiming();
    look(s, 1, 0);
    s.move(180, true).step(0.6);
    expect(s.c.yaw).toBeCloseTo(1, 1);
    expect(s.c.speed).toBeCloseTo(C.aim.speed, 1);
    expect(s.c.vel.z).toBeLessThan(-4);
  });

  it('fires in the air as often as she wants', () => {
    const s = aiming();
    s.jump().step(0.15);
    expect(s.c.state).toBe('air');
    for (let i = 0; i < 3; i++) press(s, TICK), s.step(C.aim.boltEvery);
    expect(s.all('fire')).toHaveLength(3);
    expect(s.c.state).toBe('air');
  });

  it('rolls out of it and raises her hand again', () => {
    const s = aiming();
    s.move(90).step(0.3);
    s.c.intent.crouch = true;
    s.step(0.1);
    expect(s.c.state).toBe('roll');
    expect(s.c.fight.aiming.on).toBe(false);
    s.until((c) => c.fight.aiming.on, 2);
  });

  it('lets go when she is hurt', () => {
    const s = aiming();
    s.c.intent.attackHeld = true;
    s.step(0.6);
    s.c.fight.struck(s.c, { damage: 5, knock: 2, from: new Vector3(0, 0, 3), at: new Vector3(0, 1, 0.3) });
    s.step(TICK);
    expect(s.c.fight.aiming.on).toBe(false);
    expect(s.c.fight.aiming.charge).toBe(0);
  });
});

describe('the buttons for it', () => {
  it('fires with the left mouse button while E is held', () => {
    const h = hands();
    const s = Sim.flat().place(0, 0, 0);
    h.key('keydown', 'KeyE');
    h.play(s, 0.4);
    h.key('keydown', 'KeyF');
    h.play(s, 0.03);
    h.key('keyup', 'KeyF');
    h.play(s, 0.2);
    h.key('keyup', 'KeyE');
    h.play(s, 0.2);
    expect(s.all('fire')).toHaveLength(1);
    expect(s.all('strike')).toHaveLength(0);
  });

  it.each([3, 4])('aims with controller button %i and fires with the right trigger, which does not sprint then', (button) => {
    const pad = fakePad();
    const h = hands(pad);
    const s = Sim.flat().place(0, 0, 0);
    // Game tells it after every tick.
    const play = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        h.input.aiming = s.c.fight.aiming.on;
        h.play(s, 1 / 60);
      }
    };
    // Still sprinting when she raises her hand: that is no shot.
    pad.axes[1] = -1;
    pad.press(7);
    play(0.5);
    pad.press(button);
    play(0.6);
    expect(s.c.fight.aiming.on).toBe(true);
    expect(s.c.speed).toBeLessThan(C.aim.speed + 0.1);
    expect(s.all('fire')).toHaveLength(0);
    pad.let(7);
    play(0.1);
    pad.press(7);
    play(0.6);
    pad.let(7);
    play(0.1);
    expect(s.all('fire').map((e) => e.charge > 0)).toEqual([false, true]);
    pad.let(button);
    play(0.1);
    pad.press(7);
    play(0.6);
    expect(s.c.sprinting).toBe(true);
  });

  it('casts with a tap on a spell of the phone and goes on aiming after a hold', () => {
    const h = hands();
    const s = Sim.flat().place(0, 0, 0);
    const down = (id: number, on: Action) => h.input.touch.down(id, 700, 300, { on, left: false, ring: 60, width: 844, height: 390 });
    const tap = (on: Action) => {
      down(2, on);
      h.play(s, 0.05);
      h.input.touch.up(2);
      h.play(s, 0.1);
    };
    tap('ember');
    h.play(s, 0.5);
    expect(s.all('shot').map((e) => [e.shot.kind, e.shot.aimed])).toEqual([['ember', null]]);
    down(1, 'bolt');
    h.play(s, 0.4);
    h.input.touch.up(1);
    h.play(s, 0.3);
    expect(s.c.fight.aiming.on).toBe(true);
    tap('strike');
    expect(s.all('fire').map((e) => e.spell)).toEqual(['bolt']);
    // Another one only changes the spell.
    tap('ray');
    expect([s.c.fight.aiming.on, s.c.fight.spell]).toEqual([true, 'ray']);
    h.play(s, 0.2);
    tap('strike');
    expect(s.all('fire').map((e) => e.spell)).toEqual(['bolt', 'ray']);
    // The lit one ends it, and casts nothing. Even when the thumb stays on it.
    down(1, 'ray');
    h.play(s, 0.5);
    h.input.touch.up(1);
    h.play(s, 0.3);
    expect(s.c.fight.aiming.on).toBe(false);
    expect(s.all('cast')).toHaveLength(2);
  });
});
