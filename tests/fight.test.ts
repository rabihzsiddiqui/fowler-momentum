import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { C, resetConfig } from '../src/config';
import { TICK } from '../src/core/loop';
import { strikePose } from '../src/anim/strikes';
import { DEG, angleTo } from '../src/core/math';
import { Sim } from './sim';

afterEach(resetConfig);

const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Kestrel at the origin, locked on to a dummy straight ahead (+z). */
function duel(at = 1.6) {
  const s = Sim.flat().place(0, 0, 0);
  const d = s.foe('dummy', 0, at);
  d.max = d.health = 1e6;
  s.lock();
  return { s, d };
}

/** Keeps pressing attack until `n` strikes have begun. `stick` is held relative to the target, like behind the lock-on camera. */
function combo(s: Sim, n: number, stick: number | null = null): string[] {
  const from = s.all('strike').length;
  s.until(() => {
    s.c.intent.attack = true;
    const t = s.c.fight.target;
    if (t && stick !== null) s.move(stick + (s.c.fight.bearing(s.c, t) * 180) / Math.PI);
    return s.all('strike').length >= from + n;
  }, 12);
  return s.all('strike').slice(from).map((e) => `${e.strike.series}${e.strike.step}`);
}

describe('lock-on', () => {
  it('locks the nearest opponent, faces it and lets go on a second press', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.foe('dummy', 6, 6);
    const near = s.foe('dummy', -3, 2);
    s.lock();
    expect(s.c.fight.target).toBe(near);
    s.step(0.5);
    expect(Math.abs(angleTo(s.c.yaw, s.c.fight.bearing(s.c, near)))).toBeLessThan(0.02);
    s.lock();
    expect(s.c.fight.target).toBeNull();
  });

  it('strafes around the target without turning away', () => {
    const { s, d } = duel(4);
    // Always sideways as seen from her, which is a circle.
    s.step(2, (c) => {
      const b = c.fight.bearing(c, d);
      c.intent.move.set(Math.cos(b), 0, -Math.sin(b));
      if (s.t > 1) expect(Math.abs(angleTo(c.yaw, b))).toBeLessThan(0.25);
    });
    expect(s.c.speed).toBeCloseTo(C.lock.speed, 1);
    expect(flat(s.c.pos, d.pos)).toBeGreaterThan(3.8);
    expect(flat(s.c.pos, d.pos)).toBeLessThan(5);
  });

  it('switches with a flick and breaks on distance and on death', () => {
    const s = Sim.flat().place(0, 0, 0);
    const mid = s.foe('dummy', 0, 4);
    const left = s.foe('dummy', 3, 5);
    s.lock();
    expect(s.c.fight.target).toBe(mid);
    s.c.intent.flick = 1;
    s.step(TICK);
    expect(s.c.fight.target).toBe(left);
    s.c.intent.flick = -1;
    s.step(TICK);
    expect(s.c.fight.target).toBe(mid);

    mid.health = 1;
    s.place(0, 0, 2.6).lock();
    combo(s, 1);
    s.step(0.3);
    expect(mid.dead).toBe(true);
    expect(s.c.fight.target).toBeNull();

    s.lock();
    expect(s.c.fight.target).toBe(left);
    left.pos.set(0, 0, 60);
    left.home.set(0, 0, 60);
    s.step(0.1);
    expect(s.c.fight.target).toBeNull();
  });

  it('can be a hold instead of a toggle', () => {
    C.lock.hold = true;
    const s = Sim.flat().place(0, 0, 0);
    s.foe('dummy', 0, 4);
    s.c.intent.lockHeld = true;
    s.lock().step(0.3);
    expect(s.c.fight.target).not.toBeNull();
    s.c.intent.lockHeld = false;
    s.step(0.05);
    expect(s.c.fight.target).toBeNull();
  });
});

describe('dagger strikes', () => {
  it('follows the held direction', () => {
    for (const [yaw, series] of [[null, 'thrust'], [0, 'chop'], [90, 'left'], [-90, 'right'], [180, 'thrust']] as const) {
      const { s } = duel();
      s.move(yaw);
      expect(combo(s, 3, yaw)).toEqual([`${series}0`, `${series}1`, `${series}2`]);
    }
  });

  it('goes through both sets of a series and back while attack keeps coming', () => {
    for (const [yaw, series] of [[null, 'thrust'], [0, 'chop'], [90, 'left'], [-90, 'right']] as const) {
      const { s } = duel();
      s.move(yaw);
      combo(s, 7, yaw);
      expect(s.all('strike').map(({ strike: k }) => `${k.series}${k.set}${k.step}`)).toEqual(['00', '01', '02', '10', '11', '12', '00'].map((n) => series + n));
    }
  });

  it('starts the first set of another series when the direction changes', () => {
    const { s } = duel();
    combo(s, 4);
    s.move(-90);
    combo(s, 1, -90);
    const { strike } = s.all('strike').at(-1)!;
    expect([strike.series, strike.set, strike.step]).toEqual(['right', 0, 0]);
  });

  it('stays in front of the target through a whole sideways series', () => {
    const { s, d } = duel();
    s.move(-90);
    const from = s.c.fight.bearing(s.c, d);
    combo(s, 6, -90);
    expect(Math.abs(angleTo(from, s.c.fight.bearing(s.c, d)))).toBeLessThan(45 * DEG);
  });

  it('starts over after letting go', () => {
    const { s } = duel();
    combo(s, 2);
    s.step(1.2);
    expect(combo(s, 1)).toEqual(['thrust0']);
  });

  it('hits only in the active frames, once per strike', () => {
    const { s, d } = duel();
    s.attack();
    const strike = s.until((c) => c.state === 'strike');
    expect(strike).toBeLessThan(0.02);
    const hit = s.until(() => s.all('hit').length > 0);
    const st = s.all('strike')[0].strike;
    expect(hit).toBeGreaterThanOrEqual(st.startup - 0.02);
    expect(hit).toBeLessThanOrEqual(st.startup + st.active + 0.02);
    s.step(0.6);
    expect(s.all('hit')).toHaveLength(1);
    expect(d.health).toBe(1e6 - C.thrust.damage);
  });

  it('steps up to the target and stops in front of it', () => {
    const { s, d } = duel(2.4);
    s.attack().step(0.5);
    expect(flat(s.c.pos, d.pos)).toBeGreaterThan(d.radius + C.body.radius - 0.01);
    expect(s.all('hit')).toHaveLength(1);
  });

  it('cannot dodge before the recovery', () => {
    const { s } = duel();
    s.attack().step(0.03);
    s.c.intent.crouch = true;
    s.step(0.03);
    expect(s.c.state).toBe('strike');
    const at = s.until((c) => c.state === 'dodge');
    const st = s.all('strike')[0].strike;
    expect(at + 0.06).toBeGreaterThanOrEqual(st.startup + st.active - 0.01);
  });

  it('knocks the target back smoothly and lets it recover', () => {
    const { s, d } = duel();
    combo(s, 3);
    let last = d.pos.z;
    let most = 0;
    s.step(1, () => {
      most = Math.max(most, Math.abs(d.pos.z - last));
      last = d.pos.z;
    });
    expect(d.pos.z).toBeGreaterThan(2);
    expect(most).toBeLessThan(0.12);
    expect(['idle', 'stun', 'move', 'down', 'rise']).toContain(d.state);
    s.step(8);
    expect(flat(d.pos, d.home)).toBeLessThan(0.1);
  });

  it('charges while attack is held and knocks down on release', () => {
    const { s, d } = duel();
    s.c.intent.attackHeld = true;
    s.attack();
    s.until((c) => c.state === 'charge');
    s.step(C.heavy.charge + 0.1);
    expect(s.c.fight.charge).toBe(1);
    const before = d.health;
    s.c.intent.attackHeld = false;
    s.until(() => s.all('hit').some((e) => e.weight === 'heavy'));
    expect(before - d.health).toBeCloseTo(C.heavy.fullDamage);
    expect(d.state).toBe('down');
    s.until(() => d.state === 'idle', 6);
  });
});

describe('the sword', () => {
  /** The same with the sword drawn. */
  const armed = (at?: number) => {
    const d = duel(at);
    d.s.c.intent.weapon = true;
    d.s.step(TICK);
    return d;
  };

  it('takes the place of the daggers and gives them back', () => {
    const { s } = armed();
    expect(s.c.fight.arms).toBe('sword');
    s.c.intent.weapon = true;
    s.step(TICK);
    expect(s.c.fight.arms).toBe('daggers');
    expect(s.all('style').map((e) => e.arms)).toEqual(['sword', 'daggers']);
  });

  it('can be picked by name, also from bare hands', () => {
    const { s } = armed();
    for (const arms of ['hands', 'daggers', 'daggers', 'hands', 'sword'] as const) {
      s.c.intent.arms = arms;
      s.step(TICK);
      expect(s.c.fight.arms).toBe(arms);
    }
    // Picking what she holds already is no change.
    expect(s.all('style').map((e) => `${e.from} ${e.arms}`)).toEqual(['daggers sword', 'sword hands', 'hands daggers', 'daggers hands', 'hands sword']);
  });

  it('waits with the change until a strike is over', () => {
    const { s } = duel();
    s.attack().step(0.05);
    s.c.intent.weapon = true;
    s.step(0.05);
    expect(s.c.fight.arms).toBe('daggers');
    s.until((c) => c.state === 'ground');
    s.step(0.05);
    expect(s.c.fight.arms).toBe('sword');
  });

  it('goes through two sets of its own in every direction', () => {
    const seen = new Set<unknown>();
    for (const [yaw, series] of [[null, 'thrust'], [0, 'chop'], [90, 'left'], [-90, 'right']] as const) {
      const { s } = armed();
      s.move(yaw);
      combo(s, 7, yaw);
      const strikes = s.all('strike').map((e) => e.strike);
      expect(strikes.map((k) => `${k.series}${k.set}${k.step}`)).toEqual(['00', '01', '02', '10', '11', '12', '00'].map((n) => series + n));
      // It never changes hands.
      expect(strikes.every((k) => k.arms === 'sword' && k.side === 1)).toBe(true);
      for (const k of strikes) seen.add(strikePose(k).move);
    }
    expect(seen.size).toBe(24);
  });

  it('reaches further than the daggers and strikes harder', () => {
    const hits = [duel, armed].map((start) => {
      const { s, d } = start(1.6);
      // Out of the locked step, to compare the hitboxes alone
      C.combo.lunge = 0;
      s.place(0, 0, 0);
      d.pos.set(0, 0, 2.1);
      s.attack().step(0.5);
      return 1e6 - d.health;
    });
    expect(hits).toEqual([0, C.swordThrust.damage]);
    expect(C.swordThrust.damage).toBeGreaterThan(C.thrust.damage);
  });

  it('turns once around when it was charged', () => {
    const { s, d } = armed();
    const behind = s.foe('dummy', 0, -1.6);
    behind.max = behind.health = 1e6;
    s.c.intent.attackHeld = true;
    s.attack();
    s.until((c) => c.state === 'charge');
    s.step(C.heavy.charge + 0.1);
    d.health = behind.health = 1e6;
    s.c.intent.attackHeld = false;
    s.step(0.6);
    expect(1e6 - d.health).toBeCloseTo(C.swordHeavy.fullDamage);
    expect(1e6 - behind.health).toBeCloseTo(C.swordHeavy.fullDamage);
  });
});

describe('striking out of a run', () => {
  it('goes on into the run while the player steers', () => {
    const s = Sim.flat().place(0, 0, 0).move(0).step(1.2);
    s.attack();
    s.step(0.7);
    expect(s.all('strike')).toHaveLength(1);
    expect(s.c.state).toBe('ground');
    expect(s.c.speed).toBeGreaterThan(C.run.speed * 0.8);
  });
});

describe('light style', () => {
  it('switches, closes the gap by itself and ends in a kick', () => {
    const s = Sim.flat().place(0, 0, 0);
    const d = s.foe('dummy', 0.8, 4.2);
    s.c.intent.style = true;
    s.step(TICK);
    expect(s.c.fight.style).toBe('light');
    expect(combo(s, 3)).toEqual(['light0', 'light1', 'light2']);
    s.step(0.4);
    expect(s.all('hit')).toHaveLength(3);
    expect(d.state).toBe('down');
  });

  it('locks on as well, but keeps running freely, because there her run is the attack', () => {
    const s = Sim.flat().place(0, 0, 0);
    const d = s.foe('dummy', 0, 9);
    s.c.fight.style = 'light';
    s.lock();
    expect(s.c.fight.target).toBe(d);
    s.move(90).step(1);
    expect(s.c.speed).toBeGreaterThan(C.run.speed * 0.95);
    expect(s.c.yaw).toBeCloseTo(Math.PI / 2, 1);
    // And a change of weapons does not let go.
    s.c.intent.arms = 'daggers';
    s.step(0.1);
    expect(s.c.fight.target).toBe(d);
  });
});

describe('moving in a fight', () => {
  it('hops sideways and flips back, untouchable for a moment', () => {
    for (const [yaw, side] of [[90, 1], [-90, -1], [180, 0], [null, 0]] as const) {
      const { s, d } = duel(2);
      s.move(yaw);
      s.c.intent.crouch = true;
      s.step(0.08);
      expect(s.c.state).toBe('dodge');
      expect(s.c.fight.dodge).toBe(side);
      expect(s.c.fight.struck(s.c, { damage: 20, knock: 5, from: d.pos, at: s.c.pos.clone() })).toBe('safe');
      s.move(null).until((c) => c.state === 'ground');
      if (side) expect(Math.abs(s.c.pos.x)).toBeGreaterThan(1.7);
      else expect(s.c.pos.z).toBeLessThan(-2.6);
      expect(Math.abs(angleTo(s.c.yaw, s.c.fight.bearing(s.c, d)))).toBeLessThan(0.2);
    }
  });

  it('rolls when nothing is locked', () => {
    const s = Sim.flat().place(0, 0, 0).move(0).step(0.6);
    s.c.intent.crouch = true;
    s.step(0.03);
    expect(s.c.state).toBe('roll');
  });

  it('stays on her feet behind the guard when nothing is locked', () => {
    const s = Sim.flat().place(0, 0, 0).move(0);
    s.c.intent.guardHeld = true;
    s.step(0.6);
    expect(s.c.state).toBe('guard');
    s.c.intent.crouch = true;
    s.step(0.4, (c) => expect(c.state).toBe('guard'));
  });

  it('dives out of a jump onto the target', () => {
    const { s, d } = duel(3.6);
    s.move(0).jump().step(0.3);
    expect(s.c.state).toBe('air');
    s.attack().move(null);
    s.until((c) => c.state === 'dive');
    s.until(() => s.all('hit').length > 0, 1.5);
    expect(d.state).toBe('down');
    expect(s.c.ground.on).toBe(true);
    // Committed until the landing is over.
    s.c.intent.move.set(1, 0, 0);
    s.step(0.15);
    expect(s.c.state).toBe('dive');
    s.until((c) => c.state === 'ground', 1);
  });
});

describe('guard', () => {
  it('blocks from the front, lets a little through and does not cover her back', () => {
    const { s, d } = duel(2);
    s.c.intent.guardHeld = true;
    s.step(0.1);
    expect(s.c.state).toBe('guard');
    const f = s.c.fight;
    expect(f.struck(s.c, { damage: 20, knock: 5, from: d.pos, at: s.c.pos.clone() })).toBe('blocked');
    expect(f.health).toBeCloseTo(C.kestrel.health - 20 * C.guard.chip);
    expect(f.struck(s.c, { damage: 20, knock: 5, from: new Vector3(0, 0, -2), at: s.c.pos.clone() })).toBe('hurt');
  });

  it('breaks after enough damage and leaves her staggered', () => {
    const { s, d } = duel(2);
    s.c.intent.guardHeld = true;
    s.step(0.1);
    const blow = { damage: C.guard.strength * 0.6, knock: 3, from: d.pos, at: s.c.pos.clone() };
    expect(s.c.fight.struck(s.c, blow)).toBe('blocked');
    s.step(0.1);
    expect(s.c.fight.struck(s.c, blow)).toBe('broken');
    s.attack().step(C.guard.stagger * 0.8);
    expect(s.c.state).toBe('hurt');
    s.until((c) => c.state !== 'hurt', 1);
  });

  it('is no faster than a walk', () => {
    const { s } = duel(8);
    s.c.intent.guardHeld = true;
    s.move(90).step(1);
    expect(s.c.speed).toBeLessThanOrEqual(C.guard.speed + 0.01);
  });
});

/** Chooses a spell and taps the cast button. */
const cast = (s: Sim, spell: number) => {
  s.c.intent.spell = spell;
  s.c.intent.cast = true;
};

describe('spells', () => {
  it('fly like the aimed ones when they are cast quickly, and do less', () => {
    const { s, d } = duel(12);
    cast(s, 1);
    const hit = s.until(() => d.hit.count > 0, 2);
    expect(hit).toBeCloseTo(C.cast.release + 11 / C.aim.boltSpeed, 1);
    const [{ shot }] = s.all('shot');
    expect(shot.vel.length()).toBeCloseTo(C.aim.boltSpeed, 1);
    expect(shot.magic).toMatchObject({ aimed: false, charge: 0, gold: false, size: 0 });
    expect(d.max - d.health).toBeCloseTo(C.cast.boltDamage);
    // A ray is a line of light that is there at once.
    s.step(0.6);
    cast(s, 3);
    s.until(() => s.all('fire').length > 1, 1);
    const [ray] = s.all('ray');
    expect([ray.foe, s.all('shot').length]).toEqual([d, 1]);
    expect(d.max - d.health).toBeCloseTo(C.cast.boltDamage + C.cast.rayDamage);
  });

  it('lobs embers in an arc that ends on the target', () => {
    const { s, d } = duel(9);
    let top = 0;
    cast(s, 2);
    s.until(() => {
      for (const b of s.battle.shots) top = Math.max(top, b.pos.y);
      return d.hit.count > 0;
    }, 3);
    // It leaves her hand at 0.92 m.
    expect(top).toBeGreaterThan(1.1);
    s.step(0.6);
    cast(s, 3);
    s.until(() => d.hit.count > 1, 1);
  });

  it('can be cast once per jump, and gravity keeps working', () => {
    const plain = Sim.flat().place(0, 0, 0).jump();
    const air = plain.until((c) => c.landing.since < 0.02 && c.state !== 'air', 3);
    const { s } = duel(10);
    s.jump().step(0.25);
    s.c.intent.cast = true;
    s.step(0.2);
    s.c.intent.cast = true;
    const rest = s.until((c) => c.landing.since < 0.02 && c.state !== 'air', 3);
    expect(rest + 0.45).toBeCloseTo(air, 1);
    expect(s.all('shot')).toHaveLength(1);
  });

  it('stops at walls', () => {
    const s = Sim.flat({ at: [0, 0, 4], size: [6, 4, 0.5] }).place(0, 0, 0);
    const d = s.foe('dummy', 0, 7);
    cast(s, 3);
    s.step(1);
    expect(s.all('ray')[0]).toMatchObject({ foe: null, wall: true });
    cast(s, 1);
    s.step(1);
    expect(s.all('burst')).toHaveLength(1);
    expect(d.hit.count).toBe(0);
  });
});

describe('opponents', () => {
  it('the brute winds up in plain sight before every slam', () => {
    const s = Sim.flat().place(0, 0, 0);
    const b = s.foe('brute', 0, 6);
    s.until(() => b.state === 'windup', 12);
    const hurt = s.until(() => s.all('hurt').length > 0, 3);
    expect(hurt).toBeGreaterThan(C.brute.windup);
    expect(s.c.fight.health).toBe(C.kestrel.health - C.brute.damage);
    expect(s.c.state).toBe('down');
    s.until((c) => c.state === 'ground', 5);
  });

  it('a side hop during the wind-up avoids the slam', () => {
    const s = Sim.flat().place(0, 0, 0);
    const b = s.foe('brute', 0, 4);
    s.lock();
    s.until(() => b.state === 'windup' && b.warning > 0.8, 12);
    s.move(90);
    s.c.intent.crouch = true;
    s.step(0.1).move(null).step(0.6);
    expect(s.all('slam')).toHaveLength(1);
    expect(s.all('hurt')).toHaveLength(0);
  });

  it('a jump clears the slam', () => {
    const s = Sim.flat().place(0, 0, 0);
    const b = s.foe('brute', 0, 4);
    s.until(() => b.state === 'windup' && b.warning > 0.85, 12);
    s.jump().step(0.4);
    expect(s.all('slam')).toHaveLength(1);
    expect(s.all('hurt')).toHaveLength(0);
  });

  it('the caster keeps its distance and its orbs can be guarded', () => {
    const s = Sim.flat().place(0, 0, 0);
    const f = s.foe('caster', 0, 3);
    f.wait = 9;
    s.step(2.5);
    expect(flat(f.pos, s.c.pos)).toBeGreaterThan(C.caster.near - 0.8);
    f.wait = 0;
    s.lock();
    s.c.intent.guardHeld = true;
    s.until(() => s.all('guard').some((e) => e.what === 'hit'), 12);
    expect(s.all('hurt')).toHaveLength(0);
  });

  it('an orb misses someone who keeps moving', () => {
    const s = Sim.flat().place(0, 0, 0);
    const f = s.foe('caster', 0, 9);
    s.until(() => f.state === 'recover', 12);
    s.move(90).step(1.6);
    expect(s.all('hurt')).toHaveLength(0);
  });

  it('she gets back up with full health after being beaten', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.c.fight.health = 5;
    s.c.fight.struck(s.c, { damage: 30, knock: 4, from: new Vector3(0, 0, 3), at: new Vector3(0, 1, 0) });
    expect(s.c.state).toBe('down');
    s.until((c) => c.state === 'ground', 6);
    expect(s.c.fight.health).toBe(C.kestrel.health);
  });

  it('nobody ends up inside of anybody', () => {
    const s = Sim.flat().place(0, 0, 0);
    const foes = [s.foe('brute', 0, 3), s.foe('caster', 1, 6), s.foe('dummy', -1, 2)];
    C.brute.aggression = 1;
    C.caster.aggression = 1;
    s.lock();
    s.step(12, (c) => {
      const k = Math.floor(s.t * 7);
      c.intent.move.set(Math.sin(k), 0, Math.cos(k * 1.7));
      if (k % 3 === 0) c.intent.attack = true;
      for (const f of foes) {
        if (f.state === 'down' || c.pos.y > 0.5 || c.state === 'down') continue;
        expect(flat(f.pos, c.pos)).toBeGreaterThan(f.radius + C.body.radius - 0.05);
      }
    });
  });
});

describe('big falls', () => {
  it('drops her into a ragdoll unless she rolls', () => {
    const s = Sim.flat().place(0, 14, 0);
    s.until((c) => c.state === 'down', 4);
    s.until((c) => c.state === 'ground', 5);
    const r = Sim.flat().place(0, 14, 0);
    r.until((c) => c.pos.y < 2, 4);
    r.c.intent.crouch = true;
    r.until((c) => c.state === 'roll', 1);
  });
});
