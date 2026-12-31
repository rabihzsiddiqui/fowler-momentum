import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { KestrelData } from '../src/anim/kestrel';
import { Leap } from '../src/anim/leap';
import { PEAK, TOUCH } from '../src/anim/leapMoves';
import { newChannels } from '../src/anim/poser';
import { C } from '../src/config';
import { TICK } from '../src/core/loop';
import { DEG } from '../src/core/math';
import { Her, readModel } from './her';
import { Sim } from './sim';

let data: KestrelData;
beforeAll(async () => {
  data = await readModel();
}, 60_000);

const STAND = 0;
const WALK = 0.3;
const RUN = 1;
const SPRINT = 2;
const ALL = [STAND, WALK, RUN, SPRINT];
const FPS = 60;

interface Frame {
  t: number;
  state: string;
  y: number;
  /** Turn of every joint against the one above it. */
  joints: Record<string, Quaternion>;
  /** Hips over the ground she stands on, or over her feet (m). */
  hips: number;
  /** How far hips, chest and face point down in the world (degrees). */
  down: { hips: number; chest: number; head: number };
  /** The bend of her back forward: lower half, upper half (degrees). */
  back: [number, number];
}

/** What her drawn body does from just before the press until she runs or stands again. */
function jump(how: number, { held = 9, press = 0.8, after = 1.25, second = 0 } = {}): Frame[] {
  const sim = Sim.flat();
  sim.place(0, 0, 0);
  const her = new Her(data, sim);
  const { intent } = sim.c;
  intent.move.set(0, 0, Math.min(1, how));
  intent.sprint = how === SPRINT;
  her.play(press, FPS);
  const { model, sk, rotation, leap } = her.animator;
  const { b } = sk;
  const out: Frame[] = [];
  const turn = (name: number, above: number) => model.rot[above].clone().invert().multiply(model.rot[name]);
  const down = (name: number) => -Math.asin(new Vector3(0, 0, 1).applyQuaternion(model.rot[name]).applyQuaternion(rotation).y) / DEG;
  const see = () => {
    out.push({
      t: out.length / FPS,
      state: sim.c.state,
      y: sim.c.pos.y,
      hips: model.pos[b.pelvis].y,
      down: { hips: down(b.pelvis), chest: down(b.spine_03), head: down(b.head) },
      back: [leap.bend[0], leap.bend[3]],
      joints: {
        hips: model.rot[b.pelvis].clone(),
        chest: turn(b.spine_03, b.pelvis),
        thighL: turn(b.thigh_l, b.pelvis),
        thighR: turn(b.thigh_r, b.pelvis),
        kneeL: turn(b.calf_l, b.thigh_l),
        kneeR: turn(b.calf_r, b.thigh_r),
        armL: turn(b.upperarm_l, b.spine_03),
        armR: turn(b.upperarm_r, b.spine_03),
      },
    });
  };
  see();
  intent.jump = intent.jumpHeld = true;
  her.play(held < after ? held : after, FPS, see);
  if (second) {
    intent.jumpHeld = false;
    her.play(1 / FPS, FPS, see);
    intent.jump = intent.jumpHeld = true;
    her.play(second, FPS, see);
  } else if (held < after) {
    intent.jumpHeld = false;
    her.play(after - held, FPS, see);
  }
  return out;
}

const degrees = (a: Quaternion, b: Quaternion) => (a.angleTo(b) * 180) / Math.PI;
const knee = (f: Frame, side: 'L' | 'R') => degrees(f.joints[`knee${side}`], new Quaternion());

describe('Her jumps off the ground', { timeout: 60_000 }, () => {
  it('leave the ground just as fast as the button always did', () => {
    for (const how of ALL) {
      const f = jump(how, { after: 0.2 });
      expect(f.find((k) => k.state === 'air')!.t).toBeLessThan(C.jump.anticipation + 1.5 / FPS);
    }
  });

  it('wind up out of what she was doing', () => {
    const [still, , run] = ALL.map((how) => {
      const f = jump(how);
      const off = f.findIndex((k) => k.state === 'air');
      return { f, low: Math.min(...f.slice(0, off + 1).map((k) => k.hips)), before: f[0].hips };
    });
    // On the spot she really goes down for it, in a run she only sinks into the step.
    expect(still.before - still.low).toBeGreaterThan(0.12);
    expect(run.before - run.low).toBeLessThan(still.before - still.low);
    // From standing both knees push together, in a run one leg does and the other knee is up.
    const top = (f: Frame[]) => f[f.findIndex((k) => k.state === 'air') + 8];
    const apart = (f: Frame[]) => degrees(top(f).joints.thighL, top(f).joints.thighR);
    expect(apart(run.f)).toBeGreaterThan(apart(still.f) + 40);
  });

  it('never hold a pose in the air', () => {
    for (const how of ALL) {
      for (const held of [9, 0.05]) {
        const f = jump(how, { held });
        const air = f.filter((k) => k.state === 'air');
        for (let i = 1; i < air.length; i++) {
          const speed = Object.keys(air[i].joints).map((j) => degrees(air[i].joints[j], air[i - 1].joints[j]) * FPS);
          expect(Math.max(...speed)).toBeGreaterThan(80);
          // And more than one part of her moves.
          expect(speed.filter((v) => v > 30).length).toBeGreaterThan(3);
        }
      }
    }
  });

  it('go through her back from the hips up, and never tilt her as one block', () => {
    for (const how of ALL) {
      const air = jump(how).filter((k) => k.state === 'air');
      const range = (part: (k: Frame) => number) => Math.max(...air.map(part)) - Math.min(...air.map(part));
      // Her back opens and curls again, against her hips.
      expect(range((k) => k.down.chest - k.down.hips)).toBeGreaterThan(25);
      // On the way her lower back is already open while the upper half is still round.
      expect(Math.max(...air.map((k) => Math.min(-k.back[0], k.back[1])))).toBeGreaterThan(3);
    }
  });

  it('keep her eyes on the way while her chest moves under them', () => {
    for (const how of ALL) {
      const f = jump(how);
      const air = f.filter((k) => k.state === 'air');
      const range = (part: (k: Frame) => number) => Math.max(...air.map(part)) - Math.min(...air.map(part));
      expect(range((k) => k.down.head)).toBeLessThan(range((k) => k.down.chest) * 0.7);
      // Never up at the sky, and at the end down to where she lands.
      for (const k of air) expect(k.down.head).toBeGreaterThan(-15);
      expect(air[air.length - 1].down.head).toBeGreaterThan(10);
      // Her neck works for that, and it never jerks.
      expect(range((k) => k.down.head - k.down.chest)).toBeGreaterThan(25);
      for (let i = 1; i < f.length; i++) expect(Math.abs(f[i].down.head - f[i - 1].down.head)).toBeLessThan(7);
    }
  });

  it('take her chin to her chest first in a somersault, and bring her eyes back to the way before she lands', () => {
    for (const how of [STAND, RUN]) {
      const f = jump(how, { held: 0.3, second: 1.6, after: 1.6 });
      const air = f.filter((k) => k.state === 'air');
      const landing = air.length - 1;
      expect(f.some((k) => Math.abs(k.down.hips) > 75)).toBe(true);
      // Ahead again well before the ground, with her body still on its way round.
      const last = air.slice(landing - 8);
      for (const k of last) expect(Math.abs(k.down.head - 6)).toBeLessThan(14);
      expect(Math.max(...last.map((k) => Math.abs(k.down.chest)))).toBeGreaterThan(18);
    }
  });

  it('run on without a jolt, whatever her legs were doing at the press', () => {
    for (const how of ALL) {
      for (const press of [0.8, 0.9, 1, 1.1]) {
        const f = jump(how, { press, after: press === 1 ? 1.25 : 0.3 });
        for (let i = 1; i < f.length; i++) {
          const moved = (j: string) => degrees(f[i].joints[j], f[i - 1].joints[j]);
          expect(moved('hips')).toBeLessThan(12);
          expect(moved('chest')).toBeLessThan(16);
          expect(Math.max(moved('thighL'), moved('thighR'))).toBeLessThan(42);
        }
      }
    }
  });

  it('push with the foot that is on the ground, and the other knee leads', () => {
    const sides = new Set<number>();
    for (let press = 0.8; press < 1.3; press += 0.08) {
      const f = jump(RUN, { press, after: 0.2 });
      const off = f.findIndex((k) => k.state === 'air');
      // Shortly after the take-off the leg that pushed is long, and the other one is bent.
      const [l, r] = [knee(f[off + 2], 'L'), knee(f[off + 2], 'R')];
      expect(Math.abs(l - r)).toBeGreaterThan(30);
      sides.add(Math.sign(l - r));
    }
    expect(sides.size).toBe(2);
  });

  it('go down into her knees on the spot and come up again', () => {
    const f = jump(STAND, { after: 2.2 });
    const down = f.findIndex((k, i) => i > 20 && k.state === 'ground');
    const after = f.slice(down).map((k) => k.hips);
    const low = after.indexOf(Math.min(...after));
    expect(low / FPS).toBeLessThan(0.25);
    expect(after[0] - after[low]).toBeGreaterThan(0.12);
    for (let i = low + 1; i < after.length; i++) expect(after[i]).toBeGreaterThan(after[i - 1] - 0.004);
    expect(after[after.length - 1]).toBeCloseTo(f[0].hips, 1);
  });
});

describe('The line of a jump', () => {
  /** Key poses of a flight, tick by tick. `launch` is the speed up at take-off, `floor` how much lower the ground is. */
  function fly(speed: number, side: 1 | -1, launch: number, floor = 0) {
    const leap = new Leap();
    const out: { at: number; vy: number; keys: number[] }[] = [];
    leap.wind(speed, side);
    for (let t = 0; t < C.jump.anticipation; t += TICK) leap.update({ vy: 0, drop: 0, lift: 'jump', y: 0 }, t / C.jump.anticipation, TICK, newChannels());
    leap.launch(speed, side, 0);
    let [y, vy] = [0, launch];
    while (y > -floor || vy > 0) {
      const keys = newChannels();
      leap.update({ vy, drop: y + floor, lift: 'jump', y }, 1, TICK, keys);
      out.push({ at: leap.at, vy, keys: [...keys] });
      vy -= (vy > 0 ? C.gravity.rise : C.gravity.fall) * TICK;
      y += vy * TICK;
    }
    return out;
  }

  it('is at the top of the keys at the top of the jump, and at their end on the ground', () => {
    for (const speed of [0, 3, 8, 11]) {
      for (const floor of [0, 1, 5]) {
        const f = fly(speed, 1, 9, floor);
        expect(f.find((k) => k.vy <= 0)!.at).toBeCloseTo(PEAK, 1);
        expect(f[f.length - 1].at).toBeGreaterThan(TOUCH - 0.05);
        for (let i = 1; i < f.length; i++) expect(f[i].at).toBeGreaterThanOrEqual(f[i - 1].at);
      }
    }
  });

  it('is the same on both sides, and smaller in a small jump', () => {
    const wide = (f: { keys: number[] }[]) => Math.max(...f.map((k) => Math.abs(k.keys[22] - k.keys[27])));
    const [a, b] = [fly(8, 1, 9), fly(8, -1, 9)];
    a.forEach((k, i) => {
      expect(k.keys[22]).toBeCloseTo(b[i].keys[27], 3);
      expect(k.keys[4]).toBeCloseTo(-b[i].keys[4], 3);
    });
    expect(wide(fly(8, 1, 4))).toBeLessThan(wide(a) - 15);
    expect(wide(fly(11, 1, 9))).toBeGreaterThan(wide(a));
    expect(wide(fly(0, 1, 9))).toBeLessThan(wide(a) - 30);
  });
});
