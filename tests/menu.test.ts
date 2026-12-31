import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { C, changed, resetConfig, startHandheld } from '../src/config';
import { type Box, type Way, ahead } from '../src/core/ahead';
import { DEEDS, FIXED, type Kit, bind, binds, deedsOf, loadBinds, plainBinds, readBinds, refusal, setBinds } from '../src/core/bindings';
import { FixedLoop } from '../src/core/loop';
import { LEVELS, PARTS, type PartName, choose, chooseLevel, chosen, chosenLevel } from '../src/menu/graphics';
import { controls } from '../src/render/help';
import { marksOf } from '../src/render/hud/marks';
import { fakePad, hands } from './hands';
import { Sim } from './sim';

const FRAME = 1 / 60;
const KITS: Kit[] = ['keys', 'pad'];

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
});
afterEach(() => {
  for (const kit of KITS) setBinds(kit, plainBinds(kit));
  resetConfig();
  vi.unstubAllGlobals();
});

describe('keys and buttons', () => {
  it('start with one job each', () => {
    for (const kit of KITS) {
      const all = Object.values(plainBinds(kit)).flat().filter(Boolean);
      expect(new Set(all).size).toBe(all.length);
      for (const deed of deedsOf(kit)) for (const code of plainBinds(kit)[deed]) if (code) expect(refusal(kit, deed, code)).toBeUndefined();
    }
  });

  it('trade places when one of them is taken', () => {
    const { binds: next, lost, got } = bind(plainBinds('keys'), 'jump', 0, 'KeyR');
    expect([next.jump[0], next.gate[0], lost, got]).toEqual(['KeyR', 'Space', 'gate', 'Space']);
    // Into an empty place there is nothing to trade.
    const more = bind(plainBinds('keys'), 'jump', 1, 'KeyR');
    expect([more.binds.jump, more.binds.gate, more.got]).toEqual([['Space', 'KeyR'], ['', ''], '']);
  });

  it('never have two jobs, whatever is changed', () => {
    const codes = [...Object.values(plainBinds('keys')).flat(), 'KeyP', 'Mouse4', ''];
    let now = plainBinds('keys');
    let seed = 7;
    const any = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 400; i++) {
      const deed = deedsOf('keys')[any(deedsOf('keys').length)];
      const slot = any(2) as 0 | 1;
      const code = codes[any(codes.length)];
      if (code === FIXED.keys || now[deed][slot] === FIXED.keys || refusal('keys', deed, code || 'KeyP')) continue;
      now = bind(now, deed, slot, code).binds;
      const all = Object.values(now).flat().filter(Boolean);
      expect(new Set(all).size).toBe(all.length);
      expect(now.menu[0]).toBe('Escape');
      for (const d of deedsOf('keys')) if (DEEDS[d].held) expect(now[d].some((c) => c.startsWith('Wheel'))).toBe(false);
    }
  });

  it('refuse what can not work', () => {
    expect(refusal('keys', 'jump', 'ControlLeft')).toBeTruthy();
    expect(refusal('keys', 'forward', 'WheelUp')).toBeTruthy();
    expect(refusal('keys', 'jump', 'WheelUp')).toBeUndefined();
    expect(refusal('pad', 'jump', 'KeyA')).toBeTruthy();
  });

  it('are kept, and a broken save does no harm', () => {
    setBinds('pad', bind(binds.pad, 'jump', 0, 'Pad3').binds);
    binds.pad = plainBinds('pad');
    loadBinds();
    expect([binds.pad.jump[0], binds.pad.cast]).toEqual(['Pad3', ['Pad6', 'Pad0']]);
    for (const junk of [null, 5, 'x', [], { jump: 'KeyP' }, { jump: [5, {}] }, { jump: ['KeyW', 'KeyW'], menu: ['', ''], nope: ['KeyP', ''] }]) {
      const read = readBinds('keys', junk);
      expect(read.menu[0]).toBe('Escape');
      const all = Object.values(read).flat().filter(Boolean);
      expect(new Set(all).size).toBe(all.length);
    }
    // One that was saved before something new came keeps its own choice.
    expect(readBinds('keys', { gate: ['KeyM', ''] })).toMatchObject({ gate: ['KeyM', ''], map: ['', ''], jump: ['Space', ''] });
  });

  it('reach her, and the HUD and the list of controls say the new ones', () => {
    const pad = fakePad();
    const h = hands(pad);
    const s = Sim.flat().place(0, 0, 0);
    setBinds('pad', bind(binds.pad, 'jump', 0, 'Pad5').binds);
    setBinds('keys', bind(binds.keys, 'cast', 0, 'KeyP').binds);
    pad.press(0);
    h.play(s, 0.1);
    expect(s.c.ground.on).toBe(true);
    pad.let(0);
    pad.press(5);
    h.play(s, 0.1);
    expect(s.c.ground.on).toBe(false);
    expect(controls('pad', 'xbox').find(([, does]) => does.startsWith('Jump'))![0]).toBe('RB');
    expect(controls('keys', 'xbox').find(([, does]) => does.startsWith('Tap to cast'))![0]).toBe('P');
    expect(marksOf('keys', 'xbox').cast).toEqual({ text: 'P' });
  });

  it('draws the spells in a row when they leave the D-pad', () => {
    expect(marksOf('pad', 'xbox').cross).toBe(true);
    setBinds('pad', bind(binds.pad, 'bolt', 0, 'Pad3').binds);
    expect(marksOf('pad', 'xbox')).toMatchObject({ cross: false, spells: [{ text: 'Y' }, {}, {}] });
  });

  it('name what each does once in the lists', () => {
    for (const kit of KITS) {
      const rows = controls(kit, 'xbox');
      expect(new Set(rows.map(([name]) => name)).size).toBe(rows.length);
      for (const [name] of rows) expect(name).not.toMatch(/undefined|Key|Digit|Pad\d/);
    }
  });
});

describe('sprint on the controller', () => {
  it('is held on any button but the stick, which turns it on', () => {
    const pad = fakePad();
    const h = hands(pad);
    const s = Sim.flat().place(0, 0, 0);
    pad.axes[1] = -1;
    const tap = (i: number) => {
      pad.press(i);
      h.play(s, FRAME * 2);
      pad.let(i);
      h.play(s, FRAME * 2);
    };
    tap(10);
    expect(s.c.intent.sprint).toBe(true);
    h.play(s, 0.4);
    tap(10);
    expect(s.c.intent.sprint).toBe(false);
    setBinds('pad', bind(binds.pad, 'sprint', 0, 'Pad4').binds);
    pad.press(4);
    h.play(s, FRAME * 2);
    expect(s.c.intent.sprint).toBe(true);
    pad.let(4);
    h.play(s, FRAME * 2);
    expect(s.c.intent.sprint).toBe(false);
  });
});

it('swaps the sticks', () => {
  const pad = fakePad();
  const { input } = hands(pad);
  C.pad.swap = true;
  pad.axes[3] = -1;
  input.pad.read(FRAME, false);
  expect(input.pad.y).toBeGreaterThan(0.9);
  expect(input.pad.pitch).toBe(0);
  pad.axes = [1, 0, 0, 0];
  input.pad.read(FRAME, false);
  expect([input.pad.x, input.pad.yaw > 0]).toEqual([0, true]);
});

describe('pause', () => {
  it('stands still, and goes on where it was', () => {
    const ticks: number[] = [];
    const frames: number[] = [];
    const loop = new FixedLoop((dt) => ticks.push(dt), (dt, alpha) => frames.push(dt, alpha));
    loop.advance(0.02);
    const before = ticks.length;
    const [, alpha] = frames.splice(0);
    loop.paused = true;
    for (let i = 0; i < 20; i++) loop.advance(0.5);
    expect(ticks.length).toBe(before);
    expect(new Set(frames)).toEqual(new Set([0, alpha]));
    loop.paused = false;
    loop.advance(FRAME);
    expect(ticks.length).toBe(before + 2);
  });

  it('keeps what is held in the menu away from her, until it is let go', () => {
    const pad = fakePad();
    const h = hands(pad);
    const s = Sim.flat().place(0, 0, 0);
    h.input.sleep();
    pad.press(0);
    h.input.idle(FRAME);
    expect(h.input.pad.went).toEqual([0]);
    h.key('keydown', 'KeyW');
    h.input.wake();
    h.play(s, 0.2);
    expect([s.c.ground.on, Math.hypot(s.c.vel.x, s.c.vel.z)]).toEqual([true, 0]);
    pad.let(0);
    h.play(s, FRAME);
    pad.press(0);
    h.play(s, 0.1);
    expect(s.c.ground.on).toBe(false);
  });

  it('ends a sprint and a key that was held when it began', () => {
    const h = hands();
    const s = Sim.flat().place(0, 0, 0);
    h.key('keydown', 'KeyW');
    h.play(s, 0.3);
    expect(Math.hypot(s.c.vel.x, s.c.vel.z)).toBeGreaterThan(1);
    h.input.sleep();
    h.input.wake();
    h.play(s, 1.5);
    expect(Math.hypot(s.c.vel.x, s.c.vel.z)).toBeLessThan(0.05);
  });
});

describe('graphics', () => {
  it('begins with everything on a computer', () => {
    expect(LEVELS[chosenLevel()].name).toBe('High');
  });

  it('knows what is set, for each choice and each level', () => {
    for (const part of Object.keys(PARTS) as PartName[]) {
      PARTS[part].choices.forEach((_, i) => {
        choose(part, i);
        expect(chosen(part)).toBe(i);
      });
    }
    LEVELS.forEach((_, i) => {
      chooseLevel(i);
      expect(chosenLevel()).toBe(i);
    });
    choose('grass', 0);
    expect(chosenLevel()).toBe(-1);
    C.meadow.density = 0.7;
    expect(chosen('grass')).toBe(-1);
  });

  it('leaves no trace once everything is back', () => {
    chooseLevel(0);
    expect(changed()).not.toEqual({});
    chooseLevel(2);
    expect(changed()).toEqual({});
  });
});

it('finds the way around a page', () => {
  const box = (left: number, top: number, width = 100, height = 30): Box => ({ left, top, right: left + width, bottom: top + height });
  // A wide button on top, two next to each other, and a long one below.
  const boxes = [box(0, 0, 200), box(0, 50, 90), box(110, 50, 90), box(0, 100, 300)];
  const go = (from: number, way: Way) => {
    const others = boxes.filter((_, i) => i !== from);
    const to = ahead(boxes[from], others, way);
    return to < 0 ? -1 : boxes.indexOf(others[to]);
  };
  expect([go(1, 'right'), go(2, 'left'), go(1, 'left'), go(2, 'right')]).toEqual([2, 1, -1, -1]);
  expect([go(1, 'up'), go(2, 'up'), go(1, 'down'), go(2, 'down')]).toEqual([0, 0, 3, 3]);
  expect([go(0, 'up'), go(3, 'down')]).toEqual([-1, -1]);
});

// The last one, because the defaults stay those of a phone.
it('begins with the middle on a phone', () => {
  startHandheld();
  expect(LEVELS[chosenLevel()].name).toBe('Medium');
  expect(changed()).toEqual({});
});
