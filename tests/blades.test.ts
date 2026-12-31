import { afterEach, describe, expect, it } from 'vitest';
import { C, resetConfig } from '../src/config';
import { type Character } from '../src/sim/character';
import type { Foe } from '../src/sim/combat/foe';
import type { WeaponKind } from '../src/sim/combat/fight';
import { rushNumbers } from '../src/sim/combat/strikes';
import { Sim } from './sim';

afterEach(resetConfig);

const WEAPONS = ['daggers', 'sword'] as const;

/** Sprinting straight at a dummy on +z with a blade in her hand. */
function runner(weapon: WeaponKind, at = 60): { s: Sim; c: Character; d: Foe } {
  const s = Sim.flat().place(0, 0, 0);
  s.c.fight.weapon = weapon;
  const d = s.foe('dummy', 0, at);
  d.max = d.health = 1e6;
  s.move(0, true).step(1.2);
  return { s, c: s.c, d };
}
const kinds = (s: Sim) => s.all('strike').map((e) => [e.strike.rush, e.strike.arms]);

describe.each(WEAPONS)('%s out of a movement', (weapon) => {
  it('strikes at the end of the roll and runs on at speed', () => {
    const { s, c } = runner(weapon);
    c.go('roll');
    s.step(0.1).attack();
    s.until((c) => c.state === 'rush', 1);
    const u = 0.5 * C.roll.time;
    const { strike } = c.fight;
    expect(strike!.startup).toBeGreaterThanOrEqual(C.roll.time - u);
    let slowest = Infinity;
    s.until((c) => ((slowest = Math.min(slowest, c.speed)), c.state !== 'rush'), 2);
    expect(kinds(s)).toEqual([['spring', weapon]]);
    expect(c.state).toBe('ground');
    expect(slowest).toBeGreaterThan(C.sprint.speed * 0.75);
  });

  it('strikes out of a slide', () => {
    const { s, c } = runner(weapon);
    s.c.intent.crouchHeld = true;
    c.go('slide');
    s.step(0.15).attack().step(0.05);
    expect(kinds(s)).toEqual([['slide', weapon]]);
    // The knives stay down in the slide, the sword takes her up.
    expect(c.height).toBe(weapon === 'sword' ? C.body.height : C.body.crouchHeight);
  });

  it('leaves a wall run with a cut and goes through whoever is there', () => {
    for (let z = 9; z < 13; z += 0.5) {
      const s = Sim.flat({ at: [3, 0, 10], size: [0.8, 9, 40] });
      s.c.fight.weapon = weapon;
      s.place(1.6, 0, 0);
      const d = s.foe('dummy', -1.2, z);
      d.max = d.health = 1e6;
      s.move(12, true).step(0.5);
      s.jump();
      s.until((c) => c.state === 'wall', 2);
      s.move(0, true).step(0.1);
      s.attack();
      s.until((c) => c.ground.on, 2);
      const what = `${weapon}, target at ${z} m`;
      expect(kinds(s), what).toEqual([['wall', weapon]]);
      expect(s.all('hit').length, what).toBe(1);
      expect(s.c.speed, what).toBeGreaterThan(C.run.speed * 0.6);
    }
  });

  it('works on a wall without anybody around', () => {
    const s = Sim.flat({ at: [3, 0, 10], size: [0.8, 9, 60] });
    s.c.fight.weapon = weapon;
    s.place(1.6, 0, 0).move(12, true).step(0.5);
    s.jump();
    s.until((c) => c.state === 'wall', 2);
    s.move(0, true).step(0.2).attack();
    s.until((c) => c.state === 'rush', 0.1);
    s.until((c) => c.fight.strike!.startup + c.fight.strike!.active < c.time, 1);
    // The whole cut fits into the air under an ordinary wall run.
    expect(s.c.ground.on).toBe(false);
    expect(s.c.vel.x).toBeLessThan(-1);
  });

  it('meets a target from every distance, out of a roll and out of a slide', () => {
    for (const how of ['roll', 'slide'] as const) {
      for (let m = 1.2; m < 5.6; m += 0.4) {
        const { s, c, d } = runner(weapon, 22);
        const near = (far: number) => (c: Character) => Math.hypot(c.pos.x - d.pos.x, c.pos.z - d.pos.z) < far;
        s.until(near(m + (how === 'roll' ? 2 : 1)));
        c.go(how);
        s.until(near(m));
        s.attack().step(0.9);
        const what = `${weapon} ${how} from ${m.toFixed(1)} m`;
        expect(s.all('strike')[0].strike.rush, what).toBe(how === 'roll' ? 'spring' : 'slide');
        expect(s.all('hit').length, what).toBe(1);
        expect(1e6 - d.health, what).toBeGreaterThan(rushNumbers(how === 'roll' ? 'spring' : 'slide', weapon).damage * 0.99);
      }
    }
  });
});

it('the sword waits for the end of a beam, the knives do not', () => {
  for (const weapon of WEAPONS) {
    const s = Sim.flat({ at: [0, 0.95, 16], size: [6, 1, 4] });
    s.c.fight.weapon = weapon;
    s.place(0, 0, 0).move(0, true).step(1);
    s.until((c) => c.pos.z > 12);
    s.c.intent.crouchHeld = true;
    s.c.go('slide');
    s.until((c) => c.pos.z > 14.5, 1);
    s.attack().step(0.05);
    expect(s.c.state).toBe(weapon === 'sword' ? 'slide' : 'rush');
    s.until((c) => c.pos.z > 20, 2);
    expect(kinds(s)).toEqual([['slide', weapon]]);
  }
});
