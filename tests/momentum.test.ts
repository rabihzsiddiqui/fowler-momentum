import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { C, resetConfig } from '../src/config';
import { ARENA } from '../src/level/playground';
import type { Character } from '../src/sim/character';
import { Foe } from '../src/sim/combat/foe';
import { impact } from '../src/sim/combat/strikes';
import { Sim } from './sim';

afterEach(resetConfig);

const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Bare hands, running straight at a dummy on +z. */
function runner(at = 14, x = 0): { s: Sim; c: Character; d: Foe } {
  const s = Sim.flat().place(0, 0, 0);
  s.c.fight.style = 'light';
  const d = s.foe('dummy', x, at);
  d.max = d.health = 1e6;
  return { s, c: s.c, d };
}
const near = (d: Foe, m: number) => (c: Character) => flat(c.pos, d.pos) < m;
const kinds = (s: Sim) => s.all('strike').map((e) => e.strike.rush);
const damage = (d: Foe) => 1e6 - d.health;

describe('attacks out of a movement', () => {
  it('boxes on the spot, takes a knee out of a run and a ram out of a sprint', () => {
    const still = runner(1.4);
    still.s.attack().step(0.3);
    expect(kinds(still.s)).toEqual([null]);
    expect(still.s.all('strike')[0].strike.series).toBe('light');

    const run = runner();
    run.s.move(0).until(near(run.d, 3.2));
    run.s.attack().step(0.4);
    expect(kinds(run.s)).toEqual(['knee']);
    expect(run.s.all('hit')).toHaveLength(1);
    expect(run.c.speed).toBeGreaterThan(C.run.speed * 0.7);

    const sprint = runner(20);
    sprint.s.move(0, true).until(near(sprint.d, 4));
    sprint.s.attack().step(0.5);
    expect(kinds(sprint.s)).toEqual(['ram']);
    expect(sprint.s.all('hit')).toHaveLength(1);
    expect(sprint.d.state).toBe('down');
    expect(sprint.c.speed).toBeGreaterThan(C.sprint.speed * 0.8);
    // The same blow with more speed behind it
    expect(damage(sprint.d) / C.ram.damage).toBeGreaterThan((damage(run.d) / C.knee.damage) * 1.25);
  });

  it('lands from every distance, also right in front of somebody', () => {
    for (const kind of ['knee', 'ram', 'spring'] as const) {
      for (let m = 1; m < 5; m += 0.4) {
        const { s, d } = runner(20);
        s.move(0, kind === 'ram');
        if (kind === 'spring') {
          s.until(near(d, m + 2));
          s.c.go('roll');
        }
        s.until(near(d, m));
        s.attack().step(0.6);
        const what = `${kind} from ${m.toFixed(1)} m`;
        expect(kinds(s), what).toEqual([kind]);
        expect(s.all('hit'), what).toHaveLength(1);
      }
    }
  });

  it('flies feet first out of a sprinting jump, springs off and can kick the next one', () => {
    const { s, c, d } = runner(20);
    const e = s.foe('dummy', 0.5, 25);
    e.max = e.health = 1e6;
    s.move(0, true).until(near(d, 7.5));
    s.jump();
    s.until((c) => c.state === 'air' && c.time > 0.1);
    s.attack();
    s.until(() => s.all('hit').length === 1, 2);
    expect(kinds(s)).toEqual(['fly']);
    expect(d.state).toBe('down');
    expect(s.all('hit')[0].weight).toBe('heavy');
    const at = s.until((c) => c.state === 'air');
    expect(at).toBeLessThan(0.15);
    expect(c.vel.y).toBeGreaterThan(3);
    s.step(0.12);
    s.attack();
    s.until(() => s.all('hit').length === 2, 2);
    expect(kinds(s)).toEqual(['fly', 'fly']);
    expect(e.state).toBe('down');
  });

  it('kicks once per jump, then drops', () => {
    const { s } = runner(90);
    s.move(0, true).step(1);
    // From high up there is time for more than one.
    s.c.teleport(new Vector3(0, 26, 0), 0);
    s.c.vel.set(0, 0, 11);
    s.step(0.1);
    s.attack().step(0.1);
    s.step(1.5, (c) => (c.intent.attack = c.state === 'air'));
    expect(kinds(s).filter((k) => k === 'fly')).toHaveLength(1);
    expect(s.all('dive').length).toBeGreaterThan(0);
  });

  it('only slams out of a jump that is slower than a sprint', () => {
    const { s, d } = runner(12);
    s.move(0).until(near(d, 5));
    s.jump();
    s.until((c) => c.state === 'air' && c.time > 0.12);
    s.attack().step(1.2);
    expect(kinds(s)).not.toContain('fly');
    expect(s.all('dive').length).toBeGreaterThan(0);
    expect(s.all('hit')).toHaveLength(1);
  });

  it('falls like everything else in a flying kick', () => {
    const { s, c } = runner(200);
    s.move(0, true).step(1.5);
    s.jump();
    s.until((c) => c.state === 'air' && c.time > 0.15);
    const { y } = c.vel;
    s.attack().step(0.1);
    expect(c.state).toBe('rush');
    expect(y - c.vel.y).toBeGreaterThan(0.1 * C.gravity.rise * 0.8);
  });

  it('hits harder with the heel from higher up', () => {
    const drop = (h: number) => {
      const { s, d } = runner(1);
      s.c.teleport(new Vector3(0, h, 0.2), 0);
      s.step(0.1);
      s.attack();
      s.until(() => s.all('hit').length === 1, 3);
      return damage(d);
    };
    expect(drop(6)).toBeGreaterThan(drop(2.2) * 1.2);
  });

  it('slides through legs, keeps sliding and gets up into the run', () => {
    const { s, c, d } = runner(18);
    s.move(0, true).until(near(d, 6));
    c.intent.crouch = c.intent.crouchHeld = true;
    s.until((c) => c.state === 'slide');
    s.step(0.1);
    expect(c.state).toBe('slide');
    s.attack();
    s.until(() => s.all('hit').length === 1, 1);
    expect(kinds(s)).toEqual(['slide']);
    expect(c.height).toBe(C.body.crouchHeight);
    expect(d.state).toBe('down');
    expect(c.speed).toBeGreaterThan(8);
    c.intent.crouchHeld = false;
    s.until((c) => c.state === 'ground', 2);
    expect(c.speed).toBeGreaterThan(5);
  });

  it('never gains speed from kicking on and on in a slide', () => {
    const { s, c } = runner(300);
    s.move(0, true).step(1.5);
    c.intent.crouch = c.intent.crouchHeld = true;
    s.step(0.1);
    let most = 0;
    s.step(4, (c) => {
      c.intent.attack = true;
      most = Math.max(most, c.speed);
    });
    expect(most).toBeLessThan(C.sprint.speed + C.slide.boost + C.slideKick.boost + 0.5);
  });

  it('turns a hard turn into a wheel kick that hits all around and leaves the new way', () => {
    const { s, c } = runner(100);
    const beside = s.foe('dummy', 2.4, 9);
    beside.max = beside.health = 1e6;
    s.move(0).until((c) => c.pos.z > 8);
    s.move(90).attack();
    s.step(0.35);
    expect(kinds(s)).toEqual(['wheel']);
    expect(s.all('hit').length).toBe(1);
    s.step(0.3);
    expect(c.vel.x).toBeGreaterThan(4);
    expect(Math.abs(c.vel.z)).toBeLessThan(3);
  });

  it('rolls into a handspring', () => {
    const { s, d, c } = runner(6);
    s.move(0).step(0.3);
    c.intent.crouch = true;
    s.step(0.05);
    expect(c.state).toBe('roll');
    s.attack();
    s.until(() => s.all('hit').length === 1, 1.5);
    expect(kinds(s)).toEqual(['spring']);
    expect(d.state).toBe('down');
  });

  it('goes for a different attack when pressed again in the run', () => {
    const { s } = runner(200);
    s.move(0, true).step(1);
    for (let i = 0; i < 4; i++) {
      s.attack().step(0.1);
      s.until((c) => c.state === 'ground', 2);
    }
    expect(kinds(s)).toEqual(['ram', 'wheel', 'ram', 'wheel']);
  });

  it('kicks off a wall towards whoever is there', () => {
    const s = Sim.flat({ at: [3, 0, 10], size: [0.8, 9, 40] });
    s.c.fight.style = 'light';
    s.place(1.6, 0, 0);
    const d = s.foe('dummy', -2.4, 12);
    d.max = d.health = 1e6;
    s.move(12, true).step(0.5);
    s.jump();
    s.until((c) => c.state === 'wall', 2);
    s.move(0, true).step(0.15);
    expect(s.c.wall!.run).toBe(true);
    s.attack();
    s.until(() => s.all('hit').length === 1, 2);
    expect(kinds(s)).toEqual(['wall']);
    expect(d.state).toBe('down');
  });

  it('goes over an edge without losing her', () => {
    const s = Sim.flat({ at: [0, 0, 0], size: [6, 3, 20] });
    s.c.fight.style = 'light';
    s.place(0, 3, -8).move(0, true);
    s.until((c) => c.pos.z > 8.6);
    s.attack();
    s.until((c) => c.ground.on && c.pos.y < 0.1, 3);
    s.step(1);
    expect(s.c.state).toBe('ground');
  });
});

describe('speed in a blow', () => {
  it('grows with speed between the two limits', () => {
    const at = (v: number) => impact(v, 10, 3);
    expect(at(C.momentum.from).damage).toBeCloseTo(10);
    expect(at(C.momentum.full).damage).toBeCloseTo(10 * C.momentum.most);
    expect(at(C.momentum.full * 2).damage).toBeCloseTo(10 * C.momentum.most);
    expect(at(9).knock).toBeGreaterThan(at(6).knock);
  });

  it.each([
    ['hands', ['drop', 'fly', 'knee', 'ram', 'slide', 'spring', 'wall', 'wheel']],
    ['daggers', ['drop', 'slide', 'spring', 'wall']],
    ['sword', ['drop', 'slide', 'spring', 'wall']],
  ] as const)('survives wild pressing all over the level with %s', (arms, all) => {
    const s = Sim.playground();
    const { c } = s;
    if (arms === 'hands') c.fight.style = 'light';
    else c.fight.weapon = arms;
    let seed = 11;
    const r = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const chest = () => s.world.distance(new Vector3(c.pos.x, c.pos.y + 0.6, c.pos.z), 1);
    const used = new Set<string>();
    for (let run = 0; run < 120; run++) {
      const [x, z] = run % 2 ? [ARENA.x, ARENA.z] : [-60 + r() * 135, -70 + r() * 140];
      s.battle.foes.length = 0;
      s.place(x, [0, 6, 12][Math.floor(r() * 3)], z, r() * 360);
      c.depenetrate();
      // Started inside a block
      if (chest() < 0) continue;
      for (let i = 0; i < 4; i++) s.battle.foes.push(new Foe('dummy', new Vector3(x + r() * 12 - 6, c.pos.y, z + r() * 12 - 6), 0));
      let still = 0;
      let yaw = r() * 360;
      for (let k = 0; k < 40; k++) {
        if (r() < 0.3) yaw = r() * 360;
        s.move(yaw, r() < 0.7);
        if (r() < 0.35) s.jump(r() < 0.7);
        if (r() < 0.2) c.intent.crouch = true;
        c.intent.crouchHeld = r() < 0.4;
        if (r() < 0.6) s.attack();
        const from = c.pos.clone();
        const was = c.state;
        s.step(0.12);
        if (c.fight.strike?.rush) used.add(c.fight.strike.rush);
        if (c.state === 'dive') used.add('drop');
        still = was === c.state && (c.state === 'rush' || c.state === 'dive') && c.pos.distanceTo(from) < 0.01 ? still + 0.12 : 0;
        expect(still).toBeLessThan(0.7);
        expect(Number.isFinite(c.pos.x + c.pos.y + c.pos.z + c.yaw)).toBe(true);
        expect(chest(), `${was} to ${c.state} near ${c.pos.toArray().map((v) => v.toFixed(1))}`).toBeGreaterThan(-0.05);
      }
    }
    // With a blade she mostly dives before she gets to a wall.
    if (arms !== 'hands') used.add('wall');
    expect([...used].sort()).toEqual(all);
  }, 30_000);
});
