import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { COLS, HALF, ROWS, SEWN } from '../src/anim/capeCut';
import type { ModelSpace, Skeleton } from '../src/anim/skeleton';
import { Wings, track } from '../src/anim/wings';
import { C } from '../src/config';
import { CollisionWorld } from '../src/physics/world';
import { Sim } from './sim';

const CHEST = new Vector3(0, 1.25, 0);
const skeleton = { b: { spine_03: 0 }, parents: [-1], restPos: [CHEST] } as unknown as Skeleton;
const model = { rot: [new Quaternion()], pos: [CHEST] } as unknown as ModelSpace;
const still = { model, position: new Vector3(), rotation: new Quaternion(), velocity: new Vector3() };

/** A cape that hangs straight down her back. */
function hanging(): Float64Array {
  const out = new Float64Array(HALF * 2 * 3);
  for (const k of [0, 1]) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) out.set([(k ? -1 : 1) * (0.02 + c * 0.05), 1.4 - r * 0.06, -0.15], (k * HALF + r * COLS + c) * 3);
  }
  return out;
}

/** One flap, frame by frame. `each` gets what is drawn. */
function flap(fps: number, each: (w: Wings, shown: Float64Array, t: number) => void, world = new CollisionWorld(), until = 1): Wings {
  const w = new Wings(skeleton);
  w.flap();
  for (let i = 1; i <= until * fps; i++) {
    const shown = hanging();
    w.update(still, shown, world, 1 / fps);
    each(w, shown, i / fps);
  }
  return w;
}

const whole = () => C.wings.open + C.wings.beat + C.wings.hold + C.wings.fold;
const furthest = (a: Float64Array, b: Float64Array, from = 0) => {
  let most = 0;
  for (let i = from; i < a.length; i += 3) most = Math.max(most, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]));
  return most;
};

describe('Her wings', () => {
  it('follow a curve that never swings past its keys', () => {
    const times = [0, 0.1, 0.3, 0.35, 0.6];
    const values = [-74, 52, -34, -38, -74];
    times.forEach((t, i) => expect(track(times, values, t)).toBeCloseTo(values[i], 6));
    for (let t = 0; t < 0.6; t += 0.005) {
      expect(track(times, values, t)).toBeLessThanOrEqual(52 + 1e-6);
      expect(track(times, values, t)).toBeGreaterThanOrEqual(-74 - 1e-6);
    }
  });

  it('beat once: up, down, and that is all', () => {
    const turns: number[] = [];
    let before = NaN;
    let way = 0;
    flap(120, (w, _, t) => {
      if (!w.open) return;
      const [, shoulder, , , tip] = w.joints[0].now;
      const angle = Math.atan2(tip.y - shoulder.y, tip.x - shoulder.x);
      const now = Math.sign(Math.round((angle - before) * 1e4));
      if (now && now !== way) turns.push((way = now));
      before = angle;
      if (Math.abs(t - C.wings.open - C.wings.beat) < 0.005) expect(w.open).toBeCloseTo(1, 2);
    });
    expect(turns).toEqual([1, -1]);
  });

  it('turn back into exactly the cape that was there, without a jump on the way', () => {
    const rest = hanging();
    let before = rest;
    const w = flap(120, (wings, shown, t) => {
      // The seam at her neck stays where it is all the time.
      for (const k of [0, 1]) for (let i = 0; i < SEWN * COLS * 3; i++) expect(shown[k * HALF * 3 + i]).toBe(rest[k * HALF * 3 + i]);
      expect(furthest(shown, before)).toBeLessThan(0.36);
      if (t > whole() - 0.02) expect(furthest(shown, before)).toBeLessThan(0.03);
      before = shown.slice();
      if (t > whole()) {
        expect([wings.open, wings.melt]).toEqual([0, 0]);
        expect(furthest(shown, rest)).toBe(0);
      }
    });
    expect(w.open).toBe(0);
  });

  it('look the same at every frame rate', () => {
    const at = (fps: number) => {
      let tip = new Vector3();
      flap(fps, (w, _, t) => void (Math.abs(t - 0.2) < 1e-6 && (tip = w.joints[0].now[4].clone())));
      return tip;
    };
    expect(at(30).distanceTo(at(60))).toBeLessThan(1e-6);
    expect(at(60).distanceTo(at(120))).toBeLessThan(1e-6);
  });

  it('close at once when something else needs her, from any moment', () => {
    for (const cut of [0.05, 0.15, 0.25, 0.4]) {
      const w = new Wings(skeleton);
      w.flap();
      let before = hanging();
      for (let t = 0; t < cut + C.wings.quick + 0.02; t += 1 / 120) {
        if (t >= cut) w.fold();
        const shown = hanging();
        w.update(still, shown, new CollisionWorld(), 1 / 120);
        // The hem has almost three metres to go in that time. Most of the cloth is out of sight while the wings are open.
        if (w.melt < 0.6) expect(furthest(shown, before)).toBeLessThan(0.45);
        before = shown;
      }
      expect(w.open).toBe(0);
      expect(furthest(before, hanging())).toBe(0);
    }
  });

  it('do not reach through a wall next to her', () => {
    const { world } = Sim.flat({ at: [1.1, 0, 0], size: [0.4, 6, 6] });
    flap(120, (w, _, t) => {
      if (t < 0.06) return;
      expect(w.joints[0].now[4].x).toBeLessThan(0.9);
      if (Math.abs(t - 0.2) < 0.005) expect(w.joints[1].now[4].x).toBeLessThan(-0.9);
    }, world, 0.5);
  });

  it('are for the second jump only, which goes as high as before', () => {
    const s = Sim.flat().place(0, 0, 0);
    const jumps = () => s.log.filter((e) => e.type === 'jump').map((e) => e.wings);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    s.step(0.4);
    expect(jumps()).toEqual([false]);
    const y = s.c.pos.y;
    s.c.intent.jump = true;
    let top = 0;
    for (let i = 0; i < 60; i++) {
      s.step(1 / 120);
      top = Math.max(top, s.c.pos.y);
    }
    expect(jumps()).toEqual([false, true]);
    expect(top - y).toBeGreaterThan(C.jump.airJumpHeight - 0.06);
    expect(top - y).toBeLessThan(C.jump.airJumpHeight + 0.06);
  });
});
