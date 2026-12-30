import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { COLS, HALF, ROWS, SEWN } from '../src/anim/capeCut';
import type { ModelSpace, Skeleton } from '../src/anim/skeleton';
import { Wings, track } from '../src/anim/wings';
import { C } from '../src/config';
import { TICK } from '../src/core/loop';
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
      // They snap open, and the hem has almost three metres to go.
      expect(furthest(shown, before)).toBeLessThan(0.5);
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

  it('are one fan without a gap, all the way across her back', () => {
    flap(120, (w, _, t) => {
      if (Math.abs(t - C.wings.open) > 0.03 && Math.abs(t - C.wings.open - C.wings.beat) > 0.03) return;
      const tips = w.quills.flatMap(({ row, side, at, width }, i) => {
        if (row !== 0 || at > 2) return [];
        const p = w.places;
        const tip = (n: number) => p[i * 16 + 12 + n] + p[i * 16 + 4 + n] * 0.75;
        return [{ along: side * (at + 1), width: width * C.wings.size, at: new Vector3(tip(0), tip(1), tip(2)) }];
      });
      tips.sort((a, b) => a.along - b.along);
      // Each one overlaps the next at three quarters of its length.
      for (let i = 1; i < tips.length; i++) expect(tips[i].at.distanceTo(tips[i - 1].at)).toBeLessThan((tips[i].width + tips[i - 1].width) / 2);
    }, new CollisionWorld(), 0.3);
  });
});

/** In the air at a height and a vertical speed, with the second jump left. */
function falling(y: number, vy: number, sim = Sim.flat()): Sim {
  const s = sim.place(0, 20, 0);
  s.c.airJumps = 1;
  s.c.offGround = 1;
  s.c.pos.y = y;
  s.c.vel.set(0, vy, 0);
  s.log.length = 0;
  return s;
}
const of = (s: Sim, type: string) => s.log.filter((e) => e.type === type);

describe('The second jump', () => {
  it('is the only one with wings', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    s.step(0.4);
    s.c.intent.jump = true;
    s.step(0.2);
    expect(s.log.flatMap((e) => (e.type === 'jump' ? [e.wings] : []))).toEqual([false, true]);
    expect(of(s, 'beat')).toHaveLength(1);
  });

  it('catches her first, and the beat throws her up to its height', () => {
    for (const vy of [3, 0, -6, -14]) {
      const s = falling(12, vy);
      s.c.intent.jump = s.c.intent.jumpHeld = true;
      let low = 0;
      s.step(C.wings.open - 0.01, (c) => void (low = c.vel.y));
      expect(of(s, 'beat')).toHaveLength(0);
      expect(Math.abs(low)).toBeLessThan(1);
      let from = 0;
      while (!of(s, 'beat').length) {
        from = s.c.pos.y;
        s.step(TICK);
      }
      expect(s.c.vel.y).toBeGreaterThan(10);
      let top = 0;
      s.step(0.5, (c) => void (top = Math.max(top, c.pos.y)));
      expect(top - from).toBeGreaterThan(C.jump.airJumpHeight - 0.03);
      expect(top - from).toBeLessThan(C.jump.airJumpHeight + 0.03);
      // Even from a fast fall it takes her higher than she was.
      expect(top).toBeGreaterThan(13);
    }
  });

  it('has weight: it does not hang at the top and comes down as fast as it went up', () => {
    const s = falling(12, 0);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    while (!of(s, 'beat').length) s.step(TICK);
    let [up, down, slow] = [0, 0, 0];
    while (s.c.pos.y > 12) {
      s.step(TICK);
      if (s.c.vel.y > 0) up += TICK;
      else down += TICK;
      if (Math.abs(s.c.vel.y) < C.gravity.hangSpeed) slow += TICK;
    }
    expect(up).toBeLessThan(0.28);
    expect(down).toBeLessThan(0.28);
    // The first jump spends more than 0.3 s that slowly.
    expect(slow).toBeLessThan(0.13);
  });

  it('starts from the ground when she gets there before the beat', () => {
    const s = falling(0.12, -9);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    s.step(0.1);
    expect(of(s, 'land')).toHaveLength(0);
    expect(of(s, 'beat')).toHaveLength(1);
    expect(s.c.vel.y).toBeGreaterThan(5);
  });

  it('is lower when the button is let go', () => {
    const top = (held: number) => {
      const s = falling(12, 0);
      s.c.intent.jump = s.c.intent.jumpHeld = true;
      let most = 0;
      s.step(held);
      s.c.intent.jumpHeld = false;
      s.step(0.6, (c) => void (most = Math.max(most, c.pos.y)));
      return most - 12;
    };
    expect(top(0.02)).toBeLessThan(C.jump.airJumpHeight * 0.65);
    expect(top(0.02)).toBeGreaterThan(0.5);
  });

  it('turns her to where the stick points, at the beat', () => {
    const s = falling(12, 0);
    s.c.vel.set(0, 0, 8);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    s.c.intent.move.set(1, 0, 0);
    s.step(C.wings.open + 0.02);
    expect(s.c.vel.x).toBeGreaterThan(7);
    expect(Math.abs(s.c.vel.z)).toBeLessThan(0.5);
  });

  it('keeps an attack for after the beat, and forgets it when something else catches her', () => {
    const s = falling(12, 0);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    s.step(0.02);
    s.c.intent.attack = true;
    s.step(C.wings.open);
    expect(of(s, 'beat')).toHaveLength(1);
    s.step(0.1);
    expect(s.c.state).not.toBe('air');

    const r = falling(12, 0);
    r.c.intent.jump = true;
    r.step(0.02);
    expect(r.c.gather).toBeGreaterThan(0);
    r.c.teleport(new Vector3(0, 5, 0), 0);
    expect(r.c.gather).toBe(0);
    r.step(0.1);
    expect(of(r, 'beat')).toHaveLength(0);
  });
});
