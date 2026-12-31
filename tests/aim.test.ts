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
    expect(s.battle.shots[0].magic!.aimed).toBe(false);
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

describe('charging without aiming', () => {
  /** She runs straight ahead and holds the fire button from now on. */
  function running(sprint = false, s = Sim.flat().place(0, 0, 0)): Sim {
    s.move(0, sprint).step(1);
    s.c.intent.fire = s.c.intent.fireHeld = true;
    return s;
  }
  const FULL = () => C.aim.charge + 0.35;
  const GOLD = () => FULL() + C.aim.overcharge;

  it('throws a quick one first, and the next one grows while she runs as fast as ever', () => {
    for (const sprint of [false, true]) {
      const tapped = running(sprint);
      tapped.c.intent.fireHeld = false;
      tapped.step(FULL());
      const s = running(sprint);
      s.step(FULL());
      expect(s.c.fight.aiming.on).toBe(false);
      expect(s.c.fight.aiming.charge).toBe(1);
      // The charge costs her nothing on top of the quick cast.
      expect(s.c.speed).toBeCloseTo(tapped.c.speed, 3);
      expect(s.c.pos.z).toBeCloseTo(tapped.c.pos.z, 3);
      expect(s.all('fire').map((e) => e.charge)).toEqual([0]);
      s.c.intent.fireHeld = false;
      s.step(TICK * 2);
      expect(s.all('fire').map((e) => [e.charge, e.gold, e.aimed])).toEqual([[0, false, false], [1, false, false]]);
    }
  });

  it('is as strong as an aimed one, turns to gold, and flies to whoever is ahead', () => {
    for (const [wait, gold, least] of [[FULL, false, C.aim.chargeDamage], [GOLD, true, C.aim.chargeDamage + 1]] as const) {
      const s = Sim.flat().place(0, 0, 0);
      const ahead = s.foe('brute', 3, 24);
      const behind = s.foe('brute', 0, -6);
      running(false, s);
      s.step(wait());
      const quick = ahead.max - ahead.health;
      expect(s.c.fight.aiming.prey).toBe(ahead);
      s.c.intent.fireHeld = false;
      s.step(0.6);
      expect(s.all('fire').at(-1)!.gold).toBe(gold);
      expect(ahead.max - ahead.health - quick).toBeGreaterThanOrEqual(least);
      expect(behind.health).toBe(behind.max);
    }
  });

  it('is still a quick one when the button is only tapped, or not held for long', () => {
    const s = running();
    s.step(0.2);
    s.c.intent.fireHeld = false;
    s.step(1);
    expect(s.all('fire').map((e) => e.charge)).toEqual([0]);
    expect(s.c.fight.aiming.charge).toBe(0);
  });

  it('stays in her hand through jumps, rolls and slides', () => {
    const s = running();
    s.step(0.7);
    s.jump().step(0.3);
    expect(s.c.state).toBe('air');
    s.jump().step(0.2);
    const { charge } = s.c.fight.aiming;
    expect(charge).toBeGreaterThan(0.6);
    s.until((c) => c.ground.on);
    s.step(0.2);
    s.c.intent.crouch = true;
    s.step(0.1);
    expect(s.c.state).toBe('roll');
    const kept = s.c.fight.aiming.charge;
    expect(kept).toBeGreaterThanOrEqual(charge);
    // It waits while that hand is needed. One that she lets go of there leaves when the hand is free again.
    s.c.intent.fireHeld = false;
    s.step(0.1);
    expect([s.c.state, s.c.fight.aiming.charge]).toEqual(['roll', kept]);
    s.until((c) => c.state !== 'roll');
    s.step(TICK * 2);
    expect(s.all('fire').map((e) => e.charge)).toEqual([0, kept]);
  });

  it('is lost when she strikes, is hurt or takes another spell', () => {
    const ways: ((s: Sim) => void)[] = [
      (s) => (s.c.intent.attack = true),
      (s) => s.c.fight.struck(s.c, { damage: 5, knock: 2, from: new Vector3(0, 0, 99), at: s.c.pos.clone().setY(1) }),
      (s) => (s.c.intent.spell = 2),
    ];
    for (const way of ways) {
      const s = running();
      s.step(0.8);
      expect(s.c.fight.aiming.charge).toBeGreaterThan(0.4);
      way(s);
      s.step(TICK * 3);
      expect(s.c.fight.aiming.charge).toBeLessThan(0.1);
      s.c.intent.fireHeld = false;
      s.step(1);
      expect(s.all('fire').filter((e) => e.charge > 0)).toHaveLength(0);
    }
  });

  it('goes on with a charge when she stops aiming', () => {
    const s = aiming();
    s.c.intent.fire = s.c.intent.fireHeld = true;
    s.step(0.7);
    const { charge } = s.c.fight.aiming;
    s.c.intent.castHeld = false;
    s.step(0.1);
    expect(s.c.fight.aiming.on).toBe(false);
    expect(s.c.fight.aiming.charge).toBeGreaterThan(charge);
    s.c.intent.fireHeld = false;
    s.step(TICK * 2);
    expect(s.all('fire').map((e) => [e.charge > charge, e.aimed])).toEqual([[false, true], [true, false]]);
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

  /** A controller, and her on an open floor. The input hears about her aim as it does in the game. */
  function padded() {
    const pad = fakePad();
    const h = hands(pad);
    const s = Sim.flat().place(0, 0, 0);
    const play = (seconds: number) => {
      for (let t = 0; t < seconds - 1e-6; t += 1 / 60) {
        h.input.aiming = s.c.fight.aiming.on;
        h.play(s, 1 / 60);
      }
    };
    return { pad, h, s, play };
  }
  const [LT, RT] = [6, 7];

  it('aims with the left trigger, and fires and charges with the right one', () => {
    const { pad, s, play } = padded();
    pad.press(LT);
    play(0.4);
    expect(s.c.fight.aiming.on).toBe(true);
    pad.press(RT);
    play(0.6);
    pad.let(RT);
    play(0.1);
    expect(s.all('fire').map((e) => [e.charge > 0, e.aimed])).toEqual([[false, true], [true, true]]);
    pad.let(LT);
    play(0.1);
    expect(s.c.fight.aiming.on).toBe(false);
    expect([...s.all('strike'), ...s.all('charge')]).toHaveLength(0);
  });

  it('casts quickly with a tap on either trigger, and never strikes or sprints with them', () => {
    for (const button of [LT, RT]) {
      const { pad, s, play } = padded();
      s.foe('dummy', 0, 1.5);
      pad.axes[1] = -0.5;
      pad.press(button);
      play(0.08);
      pad.let(button);
      play(0.6);
      expect(s.all('fire').map((e) => e.aimed), String(button)).toEqual([false]);
      expect([s.all('strike').length, s.c.intent.sprint]).toEqual([0, false]);
    }
  });

  it('aims and fires at once when both triggers come together, whichever is first', () => {
    for (const [first, second] of [[LT, RT], [RT, LT]]) {
      const { pad, s, play } = padded();
      pad.press(first);
      play(1 / 30);
      pad.press(second);
      play(0.1);
      expect(s.c.fight.aiming.on, String(first)).toBe(true);
      expect(s.all('fire').map((e) => e.aimed)).toEqual([true]);
    }
  });

  it('takes a charge along when the left trigger comes later, and throws nothing for it', () => {
    const { pad, s, play } = padded();
    pad.press(RT);
    play(0.7);
    expect(s.c.fight.aiming.carries).toBe(true);
    const { charge } = s.c.fight.aiming;
    pad.press(LT);
    play(0.1);
    expect(s.c.fight.aiming.on).toBe(true);
    expect(s.c.fight.aiming.charge).toBeGreaterThan(charge);
    expect(s.all('fire')).toHaveLength(1);
    pad.let(RT);
    play(0.05);
    expect(s.all('fire').map((e) => [e.charge > charge, e.aimed])).toEqual([[false, false], [true, true]]);
  });

  it('charges on the run with the right trigger, or with V', () => {
    const { pad, h, s, play } = padded();
    pad.axes[1] = -1;
    for (const [down, up] of [[() => pad.press(RT), () => pad.let(RT)], [() => h.key('keydown', 'KeyV'), () => h.key('keyup', 'KeyV')]]) {
      const before = s.all('fire').length;
      down();
      play(1);
      expect(s.c.fight.aiming.on).toBe(false);
      expect(s.c.fight.aiming.charge).toBeGreaterThan(0.5);
      up();
      play(0.3);
      expect(s.all('fire').slice(before).map((e) => [e.charge > 0.5, e.aimed])).toEqual([[false, false], [true, false]]);
    }
    expect([...s.all('strike'), ...s.all('charge'), ...s.all('aim')]).toHaveLength(0);
  });

  it('sprints with a click on the left stick, and only with that', () => {
    const { pad, s, play } = padded();
    pad.axes[1] = -1;
    pad.press(RT);
    play(0.5);
    expect(s.c.intent.sprint).toBe(false);
    pad.press(10);
    play(0.1);
    pad.let(10);
    play(0.8);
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
    expect(s.all('shot').map((e) => [e.shot.kind, e.shot.magic!.aimed])).toEqual([['ember', false]]);
    down(1, 'bolt');
    h.play(s, 0.4);
    h.input.touch.up(1);
    h.play(s, 0.3);
    expect(s.c.fight.aiming.on).toBe(true);
    tap('strike');
    expect(s.all('fire').map((e) => e.spell)).toEqual(['ember', 'bolt']);
    // Another one only changes the spell.
    tap('ray');
    expect([s.c.fight.aiming.on, s.c.fight.spell]).toEqual([true, 'ray']);
    h.play(s, 0.2);
    tap('strike');
    expect(s.all('fire').map((e) => e.spell)).toEqual(['ember', 'bolt', 'ray']);
    // The lit one ends it, and casts nothing. Even when the thumb stays on it.
    down(1, 'ray');
    h.play(s, 0.5);
    h.input.touch.up(1);
    h.play(s, 0.3);
    expect(s.c.fight.aiming.on).toBe(false);
    expect(s.all('cast')).toHaveLength(2);
  });
});

describe('locked on while she aims', () => {
  /** The crosshair is on their chest. */
  const on = (s: Sim, x: number, z: number) => look(s, Math.atan2(x + 0.6, z), 0.02);

  it('keeps the lock when she raises her hand, and lets go of it with the same button', () => {
    const s = Sim.flat().place(0, 0, 0);
    const d = s.foe('dummy', 0, 8);
    s.lock();
    aiming('bolt', s);
    expect(s.c.fight.target).toBe(d);
    // The view that is moved off them is no flick to the next one.
    s.foe('dummy', 3, 8);
    s.c.intent.flick = -1;
    s.step(TICK);
    expect(s.c.fight.target).toBe(d);
    s.lock();
    expect(s.c.fight.target).toBeNull();
    expect(s.c.fight.aiming.on).toBe(true);
  });

  it('takes whoever is closest to the crosshair, not whoever is closest to her', () => {
    const s = aiming();
    const near = s.foe('dummy', -4, 3);
    const far = s.foe('dummy', 5, 11);
    on(s, 5, 11);
    s.step(TICK);
    expect(s.c.fight.choice(s.c)).toBe(far);
    s.lock();
    expect(s.c.fight.target).toBe(far);
    s.lock();
    on(s, -4, 3);
    s.step(TICK);
    s.lock();
    expect(s.c.fight.target).toBe(near);
  });

  it.each(SPELLS)('hits somebody who walks across with a %s, straight from the crosshair', (spell) => {
    const s = aiming(spell);
    C.dummy.health = 500;
    const d = s.foe('dummy', -0.6, 12);
    look(s, 0, 0.035);
    s.step(TICK);
    s.lock();
    expect(s.c.fight.target).toBe(d);
    s.c.intent.attack = true;
    // Shots take a moment, and they do not stop for that.
    for (let t = 0; t < 1.2 && !d.hit.count; t += TICK) {
      d.vel.set(3, 0, 0);
      s.step(TICK);
    }
    expect(d.hit.count).toBe(1);
  });

  it('knows whom she could lock on to: near, in sight and on their feet', () => {
    const s = Sim.flat({ at: [6, 0, 6], size: [4, 4, 0.5] }).place(0, 0, 0);
    const seen = s.foe('dummy', 0, 8);
    const hidden = s.foe('dummy', 6, 9);
    const away = s.foe('dummy', 0, C.lock.range + 1);
    const { fight } = s.c;
    expect([seen, hidden, away].map((f) => fight.targetable(s.c, f))).toEqual([true, false, false]);
    expect(fight.choice(s.c)).toBe(seen);
  });
});

describe('the crosshair on a target', () => {
  /** The view as the game moves it: they are at `yaw` and `pitch`, seen from her. */
  function sight() {
    const pad = fakePad();
    const { input } = hands(pad);
    const s = Sim.flat().place(0, 0, 0);
    const foe = {};
    const play = (seconds: number, yaw: number, pitch = 0.1, who: object | null = foe) => {
      for (let t = 0; t < seconds - 1e-6; t += 1 / 60) {
        input.aiming = true;
        input.sample(s.c.intent, 1 / 60);
        input.lockOn(who, yaw, pitch, 1 / 60);
      }
    };
    return { pad, input, play };
  }

  it('gets there quickly, by the shorter way, and then stays on them exactly', () => {
    const { input, play } = sight();
    input.yaw = 3;
    play(1 / 60, -3);
    expect(Math.abs(input.yaw - -3)).toBeGreaterThan(0.1);
    play(0.4, -3);
    expect(input.yaw).toBeCloseTo(-3, 2);
    for (let i = 0; i < 60; i++) {
      play(1 / 60, -3 + i * 0.02);
      expect(input.yaw).toBeCloseTo(-3 + i * 0.02, 2);
    }
    expect(input.pitch).toBeCloseTo(0.1);
  });

  it('can be moved off them a little, and goes back', () => {
    const { pad, input, play } = sight();
    play(0.5, 1);
    // The stick to the right turns the view to smaller angles.
    pad.axes[2] = 1;
    play(1.5, 1);
    expect(1 - input.yaw).toBeCloseTo((C.aimCamera.leash * Math.PI) / 180, 2);
    pad.axes[2] = 0;
    play(C.aimCamera.stay * 0.7, 1);
    expect(1 - input.yaw).toBeGreaterThan(0.1);
    play(C.aimCamera.stay + 1, 1);
    expect(input.yaw).toBeCloseTo(1, 2);
    // Let go of, it stays where it is, and the view is free.
    play(0.5, 2, 0.1, null);
    expect(input.yaw).toBeCloseTo(1, 2);
    pad.axes[2] = 1;
    play(0.5, 2, 0.1, null);
    expect(input.yaw).toBeLessThan(0.5);
  });
});
