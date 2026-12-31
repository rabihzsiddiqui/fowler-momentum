import { describe, expect, it } from 'vitest';
import { Low, type LowKind } from '../src/anim/low';
import { newChannels } from '../src/anim/poser';
import { C } from '../src/config';

/** Every picture of one slide or roll. */
function play(low: Low, kind: LowKind, seconds: number, turning = 0, fps = 60): Float32Array[] {
  low.start(kind);
  const all: Float32Array[] = [];
  for (let i = 0; i < seconds * fps; i++) {
    const keys = newChannels();
    low.update(11, turning, 1 / fps, keys);
    all.push(keys);
  }
  return all;
}
/** Feet and back take turns on the ground, so the lowest point of her jumps about as she turns. */
const floor = (k: Float32Array) => 0.4 + 0.3 * Math.abs(Math.cos((k[3] * Math.PI) / 180)) + (k[25] > 60 ? 0.15 : 0);
const apart = (a: Float32Array, b: Float32Array) => Math.max(...Array.from(a, (x, i) => Math.abs(x - b[i])));

describe('Slides and rolls', () => {
  it('take turns, each kind on its own', () => {
    const low = new Low(floor);
    const slides = [0, 1, 2].map(() => play(low, 'slide', 0.3).at(-1)!);
    const rolls = [0, 1, 2].map(() => play(low, 'roll', 0.2).at(-1)!);
    for (const [a, b, c] of [slides, rolls]) {
      expect(apart(a, b)).toBeGreaterThan(30);
      expect(apart(a, c)).toBeLessThan(1e-3);
    }
  });

  it('never stand still or jump, however long a slide is', () => {
    const low = new Low(floor);
    for (const fps of [60, 144]) {
      for (const _ of [0, 1]) {
        const all = play(low, 'slide', 3, 0, fps);
        for (let i = 1; i < all.length; i++) {
          expect(all[i].every(Number.isFinite)).toBe(true);
          expect(apart(all[i], all[i - 1])).toBeLessThan(1500 / fps);
          if (i > fps * 0.3) expect(apart(all[i], all[i - Math.round(fps * 0.2)])).toBeGreaterThan(0.3);
        }
      }
    }
  });

  it('go around once and never backwards', () => {
    const low = new Low(floor);
    for (const _ of [0, 1]) {
      const all = play(low, 'roll', C.roll.time);
      expect(all[0][3]).toBeLessThan(60);
      // The way up is the last part of the same turn. An attack out of the roll goes on with it.
      for (let t = 1 / 60; t < 0.3; t += 1 / 60) {
        const keys = newChannels();
        low.ahead(t, keys);
        all.push(keys);
      }
      expect(all.at(-1)![3]).toBeGreaterThan(360);
      for (let i = 1; i < all.length; i++) expect(all[i][3]).toBeGreaterThan(all[i - 1][3] - 1);
    }
  });

  it('carry her hips on a smooth way, whatever touches the ground', () => {
    const low = new Low(floor);
    for (const kind of ['slide', 'roll', 'slide', 'roll'] as const) {
      const y = play(low, kind, 0.4, 0, 240).map((k) => k[1]);
      for (let i = 2; i < y.length; i++) expect(Math.abs(y[i] - 2 * y[i - 1] + y[i - 2]) * 240 ** 2).toBeLessThan(220);
    }
  });

  it('lean into a curve', () => {
    const low = new Low(floor);
    const left = play(low, 'slide', 0.5, 0.4).at(-1)!;
    low.start('slide');
    const right = play(low, 'slide', 0.5, -0.4).at(-1)!;
    expect(Math.abs(left[5] - right[5])).toBeGreaterThan(10);
  });

  it('end in a way up that fades into the run', () => {
    const low = new Low(floor);
    play(low, 'slide', 0.4);
    expect(low.rise(1 / 60, newChannels())).toBe(0);
    low.leave();
    let left = 1;
    for (let t = 0; t < C.low.rise + 0.05; t += 1 / 60) {
      const now = low.rise(1 / 60, newChannels());
      expect(now).toBeLessThanOrEqual(left);
      left = now;
    }
    expect(left).toBe(0);
  });
});
