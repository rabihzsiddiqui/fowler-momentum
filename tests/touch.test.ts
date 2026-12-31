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

describe('thumbs in her hands', () => {
  /** Two thumbs on a phone. */
  function phone() {
    const { input, play } = hands();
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
});
