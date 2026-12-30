import { describe, expect, it } from 'vitest';
import { MouseFilter } from '../src/core/mouse';

const LIMIT = 2.5;

/** Feeds movements, `ms` apart, and returns what the camera saw per event. */
function run(moves: readonly (readonly [number, number])[], ms = 16, limit = LIMIT) {
  let x = 0;
  let y = 0;
  const f = new MouseFilter((dx, dy) => {
    x += dx;
    y += dy;
  });
  const steps = moves.map(([mx, my], i) => {
    const [bx, by] = [x, y];
    f.feed(mx, my, 1000 + i * ms, limit);
    return [x - bx, y - by] as const;
  });
  return { x, y, steps, dropped: f.dropped };
}
const flat = (list: readonly number[]) => list.map((x) => [x, 0] as const);

describe('mouse', () => {
  it('drops the hop to the middle of the window during a steady turn', () => {
    // A window 1400 wide: the cursor goes back 490 every 490 of travel.
    const moves: number[] = [];
    let since = 0;
    let real = 0;
    for (let i = 0; i < 120; i++) {
      const v = 28 + 6 * Math.sin(i / 5);
      real += v;
      since += v;
      if (since > 490) {
        moves.push(v - 490);
        since = 0;
      } else moves.push(v);
    }
    const r = run(flat(moves));
    expect(r.dropped).toBe(6);
    // The turn neither jumps nor stalls, and ends where the hand ended.
    for (const [dx] of r.steps.slice(1)) {
      expect(dx).toBeGreaterThan(15);
      expect(dx).toBeLessThan(45);
    }
    expect(Math.abs(r.x - real)).toBeLessThan(real * 0.02);
  });

  it('drops a hop that comes as an event of its own, or as a pair', () => {
    expect(run(flat([30, 30, -480, 30, 30, 30])).x).toBeCloseTo(180, 0);
    const pair = run(flat([30, 30, 480, -480, 30, 30, 30]));
    expect(Math.max(...pair.steps.map(([dx]) => Math.abs(dx)))).toBeLessThan(40);
  });

  it('drops a jump right after the mouse was captured', () => {
    expect(run(flat([-420, 2, 3, 4])).x).toBe(9);
  });

  it('keeps every pixel of a real flick', () => {
    const flick = [4, 30, 140, 420, 700, 610, 380, 150, 40, 6];
    const sum = flick.reduce((a, b) => a + b, 0);
    expect(run(flat(flick)).x).toBeCloseTo(sum, 6);
    expect(run(flat(flick.map((v) => -v)), 7).x).toBeCloseTo(-sum, 6);
    expect(run(flat(flick)).dropped).toBe(0);
  });

  it('keeps a mouse that is shaken left and right', () => {
    const shake = Array.from({ length: 90 }, (_, i) => Math.round(260 * Math.sin((i * Math.PI) / 7)));
    const r = run(flat(shake));
    expect(r.dropped).toBe(0);
    expect(r.x).toBeCloseTo(shake.reduce((a, b) => a + b, 0), 6);
  });

  it('keeps the movement that a slow frame gathered', () => {
    let x = 0;
    const f = new MouseFilter((dx) => (x += dx));
    let now = 0;
    for (const [v, ms] of [[30, 16], [30, 16], [30, 16], [150, 80], [30, 16], [30, 16]]) f.feed(v, 0, (now += ms), LIMIT);
    expect(x).toBe(300);
  });

  it('believes everything when it is switched off', () => {
    expect(run(flat([30, -480, 30]), 16, 0).x).toBe(-420);
  });
});
