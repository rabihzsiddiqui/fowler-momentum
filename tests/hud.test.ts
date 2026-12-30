import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetConfig } from '../src/config';
import { marksOf } from '../src/render/hud/marks';
import { ORDER, WEAPONS } from '../src/render/hud/weapons';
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

  it('casts the chosen spell with E, and any of them at once with its number', () => {
    const h = hands();
    const s = Sim.flat().place(0, 0, 0);
    wheel(h.canvas, 100, 0);
    h.play(s, FRAME * 2);
    h.key('keydown', 'KeyE');
    h.play(s, 0.7);
    h.key('keydown', 'Digit3');
    h.play(s, 0.7);
    expect(s.all('cast').map((e) => e.spell)).toEqual(['ember', 'ray']);
    expect(s.c.fight.spell).toBe('ray');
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
  for (const [i, spell] of [[14, 'bolt'], [12, 'ember'], [15, 'ray']] as const) {
    tap(i);
    expect(s.c.fight.spell).toBe(spell);
  }
  tap(13);
  expect(s.c.fight.arms).toBe('sword');
  tap(8);
  expect(s.c.fight.arms).toBe('hands');
  expect(marksOf('pad', 'xbox')).toMatchObject({ cast: { text: 'Y' }, hands: { text: 'View' } });
  expect(marksOf('keys', 'xbox')).toMatchObject({ cast: { text: 'E' }, hands: { text: 'Tab' }, blade: { text: 'X' } });
});
