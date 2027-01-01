import { Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { C, resetConfig } from '../src/config';
import type { Action } from '../src/core/actions';
import { type Landing, Touch } from '../src/core/touch';
import { hands } from './hands';
import { Sim } from './sim';

afterEach(() => {
  vi.unstubAllGlobals();
  resetConfig();
});

const DT = 1 / 60;
const RING = 60;
const page = { ring: RING, width: 844, height: 390 };
const glass: Landing = { on: null, left: true, ...page };
const right: Landing = { on: null, left: false, ...page };
const button = (on: Action): Landing => ({ on, left: false, ...page });
/** Pushes a new stick this many rings upwards. */
const push = (t: Touch, rings: number, id = 1) => {
  t.down(id, 150, 250, glass);
  t.move(id, 150, 250 - RING * rings);
};

describe('stick on the glass', () => {
  it('comes up under the thumb and says nothing until it is pushed', () => {
    const t = new Touch();
    t.down(1, 200, 150, glass);
    expect(t.stick).toMatchObject({ x: 200, y: 150 });
    expect(Math.hypot(t.x, t.y)).toBe(0);
    t.move(1, 200 + RING / 2, 150);
    expect(t.x).toBeGreaterThan(0.3);
    expect(t.x).toBeLessThan(0.6);
    expect(t.y).toBeCloseTo(0);
    t.up(1);
    expect(t.stick).toBe(null);
    expect(t.x).toBe(0);
  });

  it('sprints past the ring, and keeps on when the thumb slips back a little', () => {
    const t = new Touch();
    push(t, 1.1);
    expect([t.y, t.held('sprint')]).toEqual([1, false]);
    t.move(1, 150, 250 - RING * 1.4);
    expect(t.held('sprint')).toBe(true);
    t.move(1, 150, 250 - RING * 0.95);
    expect(t.held('sprint')).toBe(true);
    t.move(1, 150, 250 - RING * 0.7);
    expect(t.held('sprint')).toBe(false);
  });

  it('can still be pushed all the way next to the edge of the glass', () => {
    const t = new Touch();
    t.down(1, 40, 250, glass);
    t.move(1, 8, 250);
    expect(t.x).toBeCloseTo(-1);
    expect(t.held('sprint')).toBe(true);
  });

  it('belongs to one thumb, a second one on the left turns the camera', () => {
    const t = new Touch();
    push(t, 1);
    t.down(2, 300, 100, glass);
    t.move(2, 320, 100);
    expect(t.y).toBeCloseTo(1);
    expect(t.drag()).toEqual({ x: 20, y: 0 });
    t.up(2);
    expect(t.y).toBeCloseTo(1);
  });
});

describe('the right thumb', () => {
  it('turns the camera on the free glass at once, and from a button only after a real drag', () => {
    const t = new Touch();
    t.down(1, 600, 200, right);
    t.move(1, 603, 201);
    expect(t.drag()).toEqual({ x: 3, y: 1 });
    expect(t.drag()).toEqual({ x: 0, y: 0 });
    expect(t.resting).toBe(true);
    t.up(1);
    expect(t.resting).toBe(false);

    t.down(1, 700, 300, button('strike'));
    t.move(1, 704, 303);
    expect(t.drag()).toEqual({ x: 0, y: 0 });
    t.move(1, 715, 303);
    t.move(1, 725, 303);
    expect(t.drag()).toEqual({ x: 10, y: 0 });
    expect(t.held('strike')).toBe(true);
  });

  it('presses once and holds until the finger leaves', () => {
    const t = new Touch();
    t.down(1, 700, 300, button('guard'));
    expect([t.hit('guard'), t.held('guard')]).toEqual([true, true]);
    t.next(DT);
    expect([t.hit('guard'), t.held('guard')]).toEqual([false, true]);
    t.up(1);
    expect(t.held('guard')).toBe(false);
    // Down and up between two frames still counts.
    t.down(1, 700, 300, button('cast'));
    t.up(1);
    expect(t.hit('cast')).toBe(true);
  });

  it('lets go of everything when the phone takes the fingers away', () => {
    const t = new Touch();
    push(t, 1.5);
    t.down(2, 700, 300, button('jump'));
    t.down(3, 700, 200, button('slide'));
    t.release();
    expect([t.count, t.stick, t.x, t.y]).toEqual([0, null, 0, 0]);
    for (const a of ['sprint', 'jump', 'slide'] as const) expect(t.held(a), a).toBe(false);
  });
});

describe('the spell button', () => {
  /** Lands on it, moves by this much in two steps, and stays for this long. */
  const press = (t: Touch, dx = 0, dy = 0, seconds = 0.06) => {
    t.down(5, 700, 200, button('spell'));
    t.move(5, 700 + dx / 2, 200 + dy / 2);
    t.move(5, 700 + dx, 200 + dy);
    for (let at = 0; at < seconds - 1e-6; at += DT) t.next(DT);
  };
  const ASKS = ['nextSpell', 'lastSpell', 'bolt', 'ember', 'ray'] as const;
  const asked = (t: Touch) => ASKS.filter((a) => t.hit(a));

  it('brings the next spell with a tap, when the thumb leaves', () => {
    const t = new Touch();
    press(t, 4, -5);
    expect(t.choice).toMatchObject({ open: false, at: -1 });
    expect(asked(t)).toEqual([]);
    t.up(5);
    expect(asked(t)).toEqual(['nextSpell']);
    expect(t.choice).toBe(null);
    t.next(DT);
    expect(asked(t)).toEqual([]);
  });

  it.each([
    [-40, 0, 'bolt'], [-30, 14, 'bolt'], [-30, -26, 'bolt'], [0, -40, 'ember'], [-22, -30, 'ember'], [22, -30, 'ember'], [40, 0, 'ray'], [30, 14, 'ray'], [30, -26, 'ray'],
  ] as const)('picks with a flick by %i, %i: %s', (dx, dy, spell) => {
    // So fast that no picture lies between down and up, and slowly out of the open selector.
    for (const seconds of [0, 0.06, 0.6]) {
      const t = new Touch();
      press(t, 0, 0, seconds);
      t.move(5, 700 + dx, 200 + dy);
      expect(t.choice!.open).toBe(true);
      t.up(5);
      expect(asked(t)).toEqual([spell]);
    }
  });

  it('opens after a hold and changes nothing when the thumb stays in the middle, comes back to it or goes down', () => {
    const t = new Touch();
    press(t, 0, 0, C.touch.open + 0.05);
    expect(t.choice).toMatchObject({ open: true, at: -1 });
    t.up(5);
    expect(asked(t)).toEqual([]);
    press(t, -40, 0);
    expect(t.choice!.at).toBe(0);
    // It does not flicker at the edge.
    t.move(5, 700 - C.touch.flick + 3, 200);
    expect(t.choice!.at).toBe(0);
    t.move(5, 698, 200);
    expect(t.choice!.at).toBe(-1);
    t.up(5);
    expect(asked(t)).toEqual([]);
    press(t, 3, 50);
    t.up(5);
    expect(asked(t)).toEqual([]);
  });

  it('changes its mind while the thumb is down', () => {
    const t = new Touch();
    press(t, -40, 0, 0.4);
    t.move(5, 740, 205);
    t.up(5);
    expect(asked(t)).toEqual(['ray']);
  });

  it('keeps the camera still, and picks nothing when the phone takes the finger away', () => {
    const t = new Touch();
    press(t, -60, -10);
    expect(t.drag()).toEqual({ x: 0, y: 0 });
    t.up(5, true);
    expect([asked(t), t.choice]).toEqual([[], null]);
    press(t);
    t.release();
    expect([asked(t), t.choice, t.count]).toEqual([[], null, 0]);
  });

  it('belongs to one finger', () => {
    const t = new Touch();
    press(t, -40, 0);
    t.down(6, 702, 202, button('spell'));
    t.move(6, 760, 202);
    t.up(6);
    expect([asked(t), t.choice!.at]).toEqual([[], 0]);
    t.up(5);
    expect(asked(t)).toEqual(['bolt']);
  });
});

describe('thumbs in her hands', () => {
  /** Two thumbs on a phone. */
  function phone() {
    const { input, play } = hands();
    input.device = 'touch';
    const s = Sim.flat().place(0, 0, 0);
    const t = input.touch;
    const tap = (on: Action, seconds = 0.06) => {
      t.down(9, 700, 300, button(on));
      play(s, seconds);
      t.up(9);
    };
    return { input, play, s, t, tap };
  }
  const rushes = (s: Sim) => s.all('strike').map((e) => e.strike.rush);

  it('jumps as high with a tap as with a finger that stays', () => {
    const height = (seconds: number) => {
      const { s, t, play } = phone();
      let top = 0;
      t.down(9, 700, 300, button('jump'));
      for (let at = 0; at < 1; at += DT) {
        if (at > seconds) t.up(9);
        play(s, DT);
        top = Math.max(top, s.c.pos.y);
      }
      return top;
    };
    expect(height(0.06)).toBeGreaterThan(1);
    expect(height(0.06)).toBeCloseTo(height(0.8), 2);
  });

  it('sprints, jumps and kicks with two thumbs', () => {
    const { s, t, tap, play } = phone();
    s.c.fight.style = 'light';
    push(t, 1.5);
    play(s, 1.2);
    expect(s.c.speed).toBeGreaterThan(C.sprint.speed * 0.97);
    tap('jump');
    play(s, 0.12);
    tap('strike');
    play(s, 0.1);
    expect(rushes(s)).toEqual(['fly']);
  });

  it('kicks out of a slide although the thumb has to leave the slide button first', () => {
    const { s, t, tap, play } = phone();
    s.c.fight.style = 'light';
    push(t, 1.5);
    play(s, 1.2);
    tap('slide', 0.25);
    play(s, 0.1);
    tap('strike');
    play(s, 0.05);
    expect(rushes(s)).toEqual(['slide']);
  });

  it('dodges around a locked opponent however far the thumb goes, and sprints without one', () => {
    const { s, t, tap, play } = phone();
    s.foe('dummy', 0, 4);
    tap('lock');
    play(s, 0.2);
    expect(s.c.fight.target).not.toBe(null);
    t.down(1, 150, 250, glass);
    t.move(1, 150 + RING * 1.6, 250);
    play(s, 0.5);
    expect(s.c.intent.sprint).toBe(false);
    tap('slide');
    expect(s.c.state).toBe('dodge');
    play(s, 1);
    tap('lock');
    play(s, 0.3);
    expect(s.c.fight.target).toBe(null);
    expect(s.c.intent.sprint).toBe(true);
  });

  it('turns the camera to the right when the thumb goes right, and swings behind her when it rests', () => {
    const { input, s, t, play } = phone();
    t.down(2, 600, 200, right);
    t.move(2, 700, 200);
    play(s, DT);
    expect(input.yaw).toBeCloseTo(-100 * C.touch.look);
    expect(input.lookIdle).toBe(0);
    play(s, 0.5);
    expect(input.lookIdle).toBe(0);
    t.up(2);
    play(s, 0.5);
    expect(input.lookIdle).toBeGreaterThan(0.4);
  });

  it('aims with a tap, at once, until the next one', () => {
    const { input, s, tap, play } = phone();
    tap('aim', DT);
    expect(s.c.fight.aiming.on).toBe(true);
    expect(input.aims).toBe(true);
    play(s, 1);
    expect(s.c.fight.aiming.on).toBe(true);
    tap('aim');
    expect([s.c.fight.aiming.on, input.aims]).toEqual([false, false]);
    play(s, 0.5);
    // The button only aims. It never throws anything.
    expect([...s.all('cast'), ...s.all('fire')]).toHaveLength(0);
  });

  it('aims for as long after a thumb that stayed on the button, and turns the camera with it', () => {
    const { input, s, t, play } = phone();
    t.down(9, 700, 200, button('aim'));
    play(s, 0.5);
    t.move(9, 720, 200);
    t.move(9, 760, 200);
    play(s, DT);
    expect(input.yaw).toBeLessThan(-0.05);
    t.up(9);
    play(s, 0.3);
    expect(s.c.fight.aiming.on).toBe(true);
  });

  it('fires with its own button: quickly without aiming, and what the crosshair is on while she aims', () => {
    const { s, tap, play } = phone();
    tap('fire');
    play(s, 0.5);
    expect(s.all('shot').map((e) => e.shot.magic!.aimed)).toEqual([false]);
    tap('aim');
    play(s, 0.2);
    tap('fire');
    play(s, 0.2);
    expect(s.all('fire').map((e) => [e.spell, e.aimed])).toEqual([['bolt', false], ['bolt', true]]);
    expect(s.all('strike')).toHaveLength(0);
  });

  it('charges a bolt while Fire is held, on the run and while she aims, also when the thumb turns the camera from it', () => {
    for (const aims of [false, true]) {
      const { input, s, t, tap, play } = phone();
      if (aims) tap('aim');
      push(t, 1);
      play(s, 0.3);
      t.down(9, 700, 200, button('fire'));
      play(s, 0.5);
      expect(s.c.fight.aiming.charge, `aims ${aims}`).toBeGreaterThan(0.1);
      t.move(9, 720, 200);
      t.move(9, 740, 200);
      play(s, 1.5);
      expect(input.yaw).toBeLessThan(-0.02);
      t.up(9);
      play(s, 0.1);
      const shots = s.all('fire');
      expect(shots.at(-1), `aims ${aims}`).toMatchObject({ spell: 'bolt', charge: 1, gold: true, aimed: aims });
    }
  });

  it('does not swallow a quick cast that has just begun when she starts to aim', () => {
    const { s, tap, play } = phone();
    tap('fire', DT);
    play(s, DT);
    tap('aim', DT);
    play(s, 0.6);
    expect(s.all('shot')).toHaveLength(1);
    expect(s.c.fight.aiming.on).toBe(true);
  });

  it('goes to the next spell and picks one, with and without aiming, and casts none of them', () => {
    const { s, t, tap, play } = phone();
    const { fight } = s.c;
    const pick = (dx: number, dy: number) => {
      t.down(9, 700, 200, button('spell'));
      play(s, 0.4);
      t.move(9, 700 + dx, 200 + dy);
      play(s, DT);
      t.up(9);
      play(s, DT * 2);
      return fight.spell;
    };
    for (const aims of [false, true]) {
      if (aims) tap('aim');
      const seen = [0, 1, 2].map(() => {
        tap('spell');
        play(s, 0.1);
        return fight.spell;
      });
      expect(seen).toEqual(['ember', 'ray', 'bolt']);
      expect([pick(40, 0), pick(0, -40), pick(-40, 0), pick(0, 0)]).toEqual(['ray', 'ember', 'bolt', 'bolt']);
      expect(fight.aiming.on).toBe(aims);
    }
    expect([...s.all('cast'), ...s.all('fire')]).toHaveLength(0);
  });

  it.each(['strike', 'guard', 'slide'] as const)('lowers her hand for %s, and does that at once', (action) => {
    const { input, s, t, tap, play } = phone();
    tap('aim');
    play(s, 0.3);
    t.down(9, 700, 200, button(action));
    play(s, 0.1);
    expect([input.aims, s.c.fight.aiming.on]).toEqual([false, false]);
    if (action === 'strike') expect(s.all('strike')).toHaveLength(1);
    if (action === 'guard') expect(s.c.state).toBe('guard');
    t.up(9);
    play(s, 1.5);
    expect(s.c.fight.aiming.on).toBe(false);
    expect(s.all('fire')).toHaveLength(0);
  });

  it('winds up for a heavy strike out of the aim, and charges no bolt with that button', () => {
    const { s, t, tap, play } = phone();
    tap('aim');
    play(s, 0.3);
    t.down(9, 700, 200, button('strike'));
    play(s, 1.2);
    expect(s.c.state).toBe('charge');
    expect(s.c.fight.aiming.charge).toBe(0);
  });

  it('stops aiming when the player goes on with keys or a controller, and after a fall', () => {
    const { input, s, tap, play } = phone();
    tap('aim');
    play(s, 0.3);
    input.device = 'pad';
    play(s, 0.1);
    expect(s.c.fight.aiming.on).toBe(false);
    input.device = 'touch';
    play(s, 0.1);
    expect(s.c.fight.aiming.on).toBe(false);
    tap('aim');
    input.rest(s.c.intent);
    play(s, 0.1);
    expect(s.c.fight.aiming.on).toBe(false);
  });

  it('goes on charging under the same thumb after a hit, and when Fire goes down while her hands are busy', () => {
    for (const aims of [false, true]) {
      const { s, t, tap, play } = phone();
      if (aims) tap('aim');
      play(s, 0.2);
      t.down(9, 700, 200, button('fire'));
      play(s, 0.5);
      s.c.fight.struck(s.c, { damage: 5, knock: 3, from: new Vector3(0, 0, 3), at: new Vector3(0, 1, 0) });
      play(s, DT * 2);
      expect([s.c.state, s.c.fight.aiming.charge], `aims ${aims}`).toEqual(['hurt', 0]);
      play(s, 2.5);
      expect(s.c.fight.aiming.charge, `aims ${aims}`).toBe(1);
      t.up(9);
      play(s, 0.1);
      expect(s.all('fire').at(-1), `aims ${aims}`).toMatchObject({ charge: 1, gold: true, aimed: aims });
    }
    const { s, t, tap, play } = phone();
    tap('strike');
    tap('aim');
    t.down(9, 700, 200, button('fire'));
    play(s, 2.5);
    expect(s.c.fight.aiming.on).toBe(true);
    expect(s.c.fight.aiming.charge).toBe(1);
  });

  it('fires nothing with a Strike that was already held when she starts to aim', () => {
    for (const spell of ['bolt', 'ember'] as const) {
      const { s, t, play } = phone();
      s.c.fight.style = 'light';
      s.c.fight.spell = spell;
      t.down(9, 700, 300, button('strike'));
      play(s, 0.5);
      for (const wait of [1.5, 0.6]) {
        t.down(8, 700, 200, button('aim'));
        play(s, 0.05);
        t.up(8);
        play(s, wait);
        expect(s.c.fight.aiming.charge).toBe(0);
      }
      t.up(9);
      play(s, 0.3);
      expect(s.all('fire')).toHaveLength(0);
    }
  });

  it('does not raise her hand again where she comes back', () => {
    const { input, s, tap, play } = phone();
    tap('aim');
    play(s, 0.3);
    const back = s.all('respawn').length;
    const aims = s.all('aim').length;
    s.c.pos.y = -31;
    // In the order of the game: ticks, then the devices, then what happened.
    for (let i = 0; i < 6; i++) {
      const falls = s.all('respawn').length;
      s.step(DT);
      input.sample(s.c.intent, DT);
      if (s.all('respawn').length > falls) input.rest(s.c.intent);
    }
    expect(s.all('respawn')).toHaveLength(back + 1);
    expect(s.all('aim')).toHaveLength(aims);
    expect(s.c.fight.aiming.on).toBe(false);
  });
});
