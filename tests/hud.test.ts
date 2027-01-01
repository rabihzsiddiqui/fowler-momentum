import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetConfig } from '../src/config';
import { marksOf } from '../src/render/hud/marks';
import { PLACES } from '../src/render/hud/spellSelect';
import { lineOf, stateOf } from '../src/render/hud/spellState';
import { ORDER, WEAPONS } from '../src/render/hud/weapons';
import { SPELLS } from '../src/sim/combat/shots';
import { fakePad, hands } from './hands';
import { Sim } from './sim';

afterEach(() => {
  vi.unstubAllGlobals();
  resetConfig();
});

const FRAME = 1 / 60;
const wheel = (canvas: EventTarget, deltaY: number, timeStamp: number, ctrlKey = false) => {
  const e = Object.assign(new Event('wheel', { cancelable: true }), { deltaY, ctrlKey });
  Object.defineProperty(e, 'timeStamp', { value: timeStamp });
  canvas.dispatchEvent(e);
  return e;
};

describe('spell select', () => {
  it('turns through the spells with the mouse wheel, both ways, without casting', () => {
    const h = hands();
    const s = Sim.flat().place(0, 0, 0);
    const seen: string[] = [];
    [100, 100, 100, -100, -100].forEach((by, i) => {
      wheel(h.canvas, by, i * 200);
      h.play(s, FRAME * 2);
      seen.push(s.c.fight.spell);
    });
    expect(seen).toEqual(['ember', 'ray', 'bolt', 'ray', 'ember']);
    expect(s.all('cast')).toHaveLength(0);
  });

  it('takes one stroke on a trackpad for one step', () => {
    const h = hands();
    const s = Sim.flat().place(0, 0, 0);
    for (let t = 0; t < 100; t += 10) wheel(h.canvas, 4, t);
    h.play(s, FRAME * 2);
    expect(s.c.fight.spell).toBe('ember');
  });

  it('leaves the wheel with Ctrl to the browser', () => {
    const h = hands();
    const s = Sim.flat().place(0, 0, 0);
    expect(wheel(h.canvas, 100, 0, true).defaultPrevented).toBe(false);
    expect(wheel(h.canvas, 100, 0).defaultPrevented).toBe(true);
    h.play(s, FRAME * 2);
    expect(s.c.fight.spell).toBe('ember');
  });

  it('casts the chosen spell with a tap of E, and only chooses one with its number', () => {
    const h = hands();
    const s = Sim.flat().place(0, 0, 0);
    wheel(h.canvas, 100, 0);
    h.play(s, FRAME * 2);
    h.key('keydown', 'KeyE');
    h.play(s, 0.05);
    h.key('keyup', 'KeyE');
    h.play(s, 0.7);
    h.key('keydown', 'Digit3');
    h.play(s, 0.7);
    expect(s.c.fight.spell).toBe('ray');
    expect(s.all('cast').map((e) => e.spell)).toEqual(['ember']);
    expect(s.all('shot')).toHaveLength(1);
  });
});

it('shows the spells of 1 2 3 from left to right', () => {
  const h = hands();
  const s = Sim.flat().place(0, 0, 0);
  const xs = ['Digit1', 'Digit2', 'Digit3'].map((code) => {
    h.key('keydown', code);
    h.play(s, 0.7);
    return PLACES.keys.at[SPELLS.indexOf(s.c.fight.spell)][0];
  });
  expect(xs).toEqual([...xs].sort((a, b) => a - b));
  expect(new Set(xs).size).toBe(3);
});

describe('what the spells show', () => {
  /** She holds the right trigger from now on. `line` is what stands below the name. */
  function firing() {
    const pad = fakePad();
    const h = hands(pad);
    const s = Sim.flat().place(0, 0, 0);
    const state = () => stateOf(s.c.fight, false);
    const line = () => lineOf(state()).map(({ key, text }) => `${marksOf('pad', 'xbox')[key].text} ${text}`);
    return { pad, h, s, state, line };
  }
  const RT = 7;
  const LT = 6;

  it('follows a bolt on the run from the press to the shot', () => {
    const { pad, h, s, state, line } = firing();
    expect(state()).toMatchObject({ ready: 1, charge: 0, over: 0 });
    expect(line()).toEqual(['LT Aim', 'RT Fire, hold to charge']);
    pad.axes[1] = -1;
    pad.press(RT);
    const seen: { full: number; over: number; text: string }[] = [];
    for (let t = 0; t < 1.8; t += FRAME) {
      h.play(s, FRAME);
      const { charge, ready, over } = state();
      seen.push({ full: charge || ready, over, text: line().at(-1)! });
    }
    // Whole until the quick one leaves, then empty, and from there it only grows.
    const gone = seen.findIndex((x) => x.full < 1);
    expect(gone * FRAME).toBeGreaterThan(0.05);
    expect(seen[gone].full).toBeLessThan(0.1);
    for (let i = gone + 1; i < seen.length; i++) expect(seen[i].full).toBeGreaterThanOrEqual(seen[i - 1].full - 0.06);
    expect([...new Set(seen.map((x) => x.text))]).toEqual(['RT Fire, hold to charge', 'RT Charging', 'RT Gold, let go']);
    expect(seen.at(-1)).toMatchObject({ full: 1, over: 1 });
    pad.let(RT);
    h.play(s, FRAME * 3);
    expect(state()).toMatchObject({ charge: 0, over: 0 });
    expect(state().ready).toBeLessThan(0.5);
    h.play(s, 0.3);
    expect(state().ready).toBe(1);
  });

  it('says when the charge has to wait for a roll', () => {
    const { pad, h, s, state, line } = firing();
    pad.axes[1] = -1;
    pad.press(RT);
    h.play(s, 0.8);
    expect(state().waits).toBe(false);
    pad.press(1);
    h.play(s, FRAME * 3);
    pad.let(1);
    h.play(s, 0.1);
    expect(s.c.state).toBe('roll');
    expect([state().waits, line()]).toEqual([true, ['RT On hold']]);
    s.until((c) => c.state !== 'roll');
    h.play(s, FRAME * 2);
    expect([state().waits, line()]).toEqual([false, ['RT Charging']]);
  });

  it('names only what fires while she aims, and never charges another spell', () => {
    const { pad, h, s, state, line } = firing();
    pad.press(LT);
    h.play(s, 0.5);
    expect(line()).toEqual(['RT Fire, hold to charge']);
    pad.press(RT);
    h.play(s, 0.6);
    expect([state().aiming, line()]).toEqual([true, ['RT Charging']]);
    pad.let(RT);
    pad.press(15);
    h.play(s, 0.1);
    pad.press(RT);
    h.play(s, 0.4);
    expect([state().spell, state().charge, line()]).toEqual(['ray', 0, ['RT Fire']]);
    // The ray needs longer until the next one.
    expect(state().ready).toBeGreaterThan(0);
    expect(state().ready).toBeLessThan(1);
  });

  it('keeps the chosen spell clear of the D-pad', () => {
    for (const [x, y] of PLACES.pad.at) expect(Math.hypot(x, y)).toBeGreaterThan(21 + 26.5 * 0.84 + 6);
  });
});

describe('weapon select', () => {
  it('has a button for each weapon on the glass', () => {
    const h = hands();
    const s = Sim.flat().place(0, 0, 0);
    for (const arms of ['sword', 'hands', 'daggers', 'sword'] as const) {
      h.input.touch.down(1, 700, 40, { on: arms, left: false, ring: 60, width: 844, height: 390 });
      h.play(s, FRAME * 2);
      h.input.touch.up(1);
      expect(s.c.fight.arms).toBe(arms);
    }
  });

  it('shows them in one order, under the names Rabih gave them', () => {
    expect(ORDER.map((a) => WEAPONS[a].name)).toEqual(['Unarmed', 'Janah', 'Janahayn']);
  });
});

it('names the buttons that really do it', () => {
  const pad = fakePad();
  const h = hands(pad);
  const s = Sim.flat().place(0, 0, 0);
  const tap = (i: number) => {
    pad.press(i);
    h.play(s, FRAME * 2);
    pad.let(i);
    h.play(s, 0.6);
  };
  // Left, up and right on the D-pad, then down, then View.
  for (const [i, x, y] of [[14, -1, 0], [12, 0, -1], [15, 1, 0]] as const) {
    tap(i);
    // The spell is drawn on the side of the D-pad that was pressed.
    expect(PLACES.pad.at[SPELLS.indexOf(s.c.fight.spell)].map(Math.sign)).toEqual([x, y]);
  }
  // It only chooses. Y casts.
  expect(s.all('cast')).toHaveLength(0);
  tap(3);
  expect(s.all('cast')).toHaveLength(1);
  tap(13);
  expect(s.c.fight.arms).toBe('sword');
  tap(8);
  expect(s.c.fight.arms).toBe('hands');
  expect(marksOf('pad', 'xbox')).toMatchObject({ cast: { text: 'LT' }, fire: { text: 'RT' }, loose: { text: 'RT' }, hands: { text: 'View' } });
  expect(marksOf('keys', 'xbox')).toMatchObject({ cast: { text: 'E' }, loose: { text: 'V' }, hands: { text: 'Tab' }, blade: { text: 'X' } });
});
