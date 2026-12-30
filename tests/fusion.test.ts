import { describe, expect, it } from 'vitest';
import { Fusion, MEET } from '../src/anim/fusion';
import { C } from '../src/config';

const DT = 1 / 60;

describe('daggers and sword', () => {
  it('become one and part again in the time the slider says', () => {
    const f = new Fusion();
    for (const [arms, end] of [['sword', 1], ['daggers', 0]] as const) {
      let t = 0;
      do {
        f.update(arms, true, false, DT);
        t += DT;
        expect(f.one).toBe(f.at >= MEET);
      } while (f.at !== end && t < 5);
      expect(t).toBeCloseTo(C.weapons.fuse, 1);
      expect(f.grown).toBe(end);
      f.update(arms, true, false, DT);
      expect(f.way).toBe(0);
      expect(f.arms).toBe(0);
    }
  });

  it('are ready before a strike needs them', () => {
    const f = new Fusion();
    let t = 0;
    while (f.grown < 1 && t < 5) f.update('sword', true, true, (t += DT, DT));
    // The quickest wind-up is 7 ticks of 1/60 s.
    expect(t).toBeLessThan(0.1);
  });

  it('simply appear out of bare hands, as what was picked', () => {
    const f = new Fusion();
    f.update('sword', false, false, DT);
    expect(f.at).toBe(1);
    // Putting them away changes nothing about them.
    f.update('hands', true, false, DT);
    expect([f.at, f.way]).toEqual([1, 0]);
  });
});
