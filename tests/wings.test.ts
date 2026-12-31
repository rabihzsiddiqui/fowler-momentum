import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LANDED, TOP } from '../src/anim/moves';
import { newChannels } from '../src/anim/poser';
import type { ModelSpace, Skeleton } from '../src/anim/skeleton';
import { Soar } from '../src/anim/soar';
import { Wings, track } from '../src/anim/wings';
import { C } from '../src/config';
import { TICK } from '../src/core/loop';
import { CollisionWorld } from '../src/physics/world';
import { Sim } from './sim';

const CHEST = new Vector3(0, 1.25, 0);
const skeleton = { b: { spine_03: 0 }, parents: [-1], restPos: [CHEST] } as unknown as Skeleton;
const model = { rot: [new Quaternion()], pos: [CHEST] } as unknown as ModelSpace;
const still = { model, position: new Vector3(), rotation: new Quaternion(), velocity: new Vector3() };

/** One flap, frame by frame. */
function flap(fps: number, each: (w: Wings, t: number) => void, world = new CollisionWorld(), until = 1): Wings {
  const w = new Wings(skeleton);
  w.flap();
  for (let i = 1; i <= until * fps; i++) {
    w.update(still, world, 1 / fps);
    each(w, i / fps);
  }
  return w;
}

const whole = () => C.wings.open + C.wings.beat + C.wings.hold + C.wings.fold;
/** How far every feather is on its way from the cape to the wing. */
const morphs = (w: Wings) => w.quills.map((_, i) => (w.out ? w.looks[i * 4 + 3] : 0));
const step = (a: readonly number[], b: readonly number[]) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));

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
    flap(120, (w, t) => {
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

  it('are made of the whole cape, without a hole', () => {
    const { quills } = new Wings(skeleton);
    for (const side of [1, -1]) {
      for (let y = 0.04; y <= 1; y += 0.01) {
        for (let x = 0; x <= 1; x += 0.01) {
          expect(quills.some((q) => q.side === side && x >= q.piece[0] && x <= q.piece[1] && y >= q.piece[2] && y <= q.piece[3])).toBe(true);
        }
      }
    }
  });

  it('grow out of the cape and turn back into it, feather by feather and without a jump', () => {
    let before = morphs(new Wings(skeleton));
    let mixed = 0;
    const w = flap(120, (wings, t) => {
      const now = morphs(wings);
      expect(step(now, before)).toBeLessThan(0.36);
      // Cape above and wing below at the same time.
      if (t > whole() - C.wings.fold && Math.min(...now) < 0.05 && Math.max(...now) > 0.8) mixed += 1 / 120;
      // All of them are wings through most of the beat, until they fold.
      if (t > C.wings.open + 0.05 && t < whole() - C.wings.fold) expect(Math.min(...now)).toBeGreaterThan(0.999);
      if (t > whole() - 0.02) expect(Math.max(...now)).toBeLessThan(0.05);
      before = now;
    });
    expect(mixed).toBeGreaterThan(0.04);
    expect([w.out, w.open]).toEqual([false, 0]);
  });

  it('keep the size of every feather while they fold', () => {
    const first: number[] = [];
    flap(120, (w, t) => {
      if (!w.out || t < C.wings.open + C.wings.beat) return;
      w.quills.forEach((_, i) => {
        const long = Math.hypot(w.places[i * 16 + 4], w.places[i * 16 + 5], w.places[i * 16 + 6]);
        first[i] ??= long;
        expect(long).toBeCloseTo(first[i], 5);
      });
    });
  });

  it('stay small for a small jump, and are a cape again sooner', () => {
    const sizes = (tap: number) => {
      const seen: { t: number; long: number }[] = [];
      flap(120, (w, t) => {
        if (t >= tap) w.small();
        if (w.out) seen.push({ t, long: Math.hypot(w.places[4], w.places[5], w.places[6]) });
      });
      return seen;
    };
    const big = sizes(9);
    const most = Math.max(...big.map((s) => s.long));
    for (const tap of [0.05, 0.09, 0.13]) {
      const seen = sizes(tap);
      expect(seen[seen.length - 1].t).toBeLessThan(big[big.length - 1].t * 0.75);
      const down = seen.filter((s) => s.t > C.wings.open + C.wings.beat).map((s) => s.long);
      expect(Math.max(...down)).toBeLessThan(most * 0.55);
      // Small, but not shrinking away.
      expect(Math.min(...down)).toBeGreaterThan(Math.max(...down) * 0.85);
      if (tap <= C.wings.open) expect(Math.max(...seen.map((s) => s.long))).toBeLessThan(most * 0.8);
    }
    // Later than that it is too late, and nothing changes any more.
    expect(sizes(C.wings.open + C.wings.beat + 0.02)).toEqual(big);
  });

  it('look the same at every frame rate', () => {
    const at = (fps: number) => {
      let tip = new Vector3();
      flap(fps, (w, t) => void (Math.abs(t - 0.2) < 1e-6 && (tip = w.joints[0].now[4].clone())));
      return tip;
    };
    expect(at(30).distanceTo(at(60))).toBeLessThan(1e-6);
    expect(at(60).distanceTo(at(120))).toBeLessThan(1e-6);
  });

  it('close at once when something else needs her, from any moment', () => {
    for (const cut of [0.05, 0.15, 0.25, 0.4]) {
      const w = new Wings(skeleton);
      w.flap();
      let before = morphs(w);
      for (let t = 0; t < cut + C.wings.quick + 0.02; t += 1 / 120) {
        if (t >= cut) w.fold();
        w.update(still, new CollisionWorld(), 1 / 120);
        expect(step(morphs(w), before)).toBeLessThan(0.36);
        before = morphs(w);
      }
      expect(w.out).toBe(false);
    }
  });

  it('beat again from where they are when she jumps once more', () => {
    const w = new Wings(skeleton);
    w.flap();
    let before = morphs(w);
    for (let t = 0; t < 1.4; t += 1 / 120) {
      if (Math.abs(t - 0.45) < 0.004) w.flap();
      w.update(still, new CollisionWorld(), 1 / 120);
      expect(step(morphs(w), before)).toBeLessThan(0.36);
      before = morphs(w);
    }
    expect(w.out).toBe(false);
  });

  it('do not reach through a wall next to her', () => {
    const { world } = Sim.flat({ at: [1.1, 0, 0], size: [0.4, 6, 6] });
    flap(120, (w, t) => {
      if (t < 0.06) return;
      expect(w.joints[0].now[4].x).toBeLessThan(0.9);
      if (Math.abs(t - 0.2) < 0.005) expect(w.joints[1].now[4].x).toBeLessThan(-0.9);
    }, world, 0.5);
  });

  it('are one fan without a gap, all the way across her back', () => {
    flap(120, (w, t) => {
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

  it('is higher than the first one, faster on the way up, and turns over the top instead of hanging there', () => {
    /** Seconds up, down and near the top, for a jump back to the same height. */
    const fly = (s: Sim, from: number) => {
      let [up, down, slow] = [0, 0, 0];
      while (s.c.pos.y > from && s.c.state === 'air') {
        if (s.c.vel.y > 0) up += TICK;
        else down += TICK;
        if (Math.abs(s.c.vel.y) < C.gravity.hangSpeed) slow += TICK;
        s.step(TICK);
      }
      return { up, down, slow };
    };
    const first = falling(12, 0);
    first.c.launch(C.jump.height, false);
    first.c.intent.jumpHeld = true;
    first.step(TICK);
    const speed = first.c.vel.y;
    const one = fly(first, 12);

    const s = falling(12, 0);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    while (!of(s, 'beat').length) s.step(TICK);
    expect(s.c.vel.y).toBeGreaterThan(speed * 1.15);
    const two = fly(s, 12);
    expect(C.jump.airJumpHeight).toBeGreaterThan(C.jump.height * 1.2);
    expect(two.down).toBeLessThan(two.up);
    expect(two.slow).toBeLessThan(one.slow * 0.7);
    // Neither a brick nor a balloon.
    expect(two.up + two.down).toBeGreaterThan(0.62);
    expect(two.up + two.down).toBeLessThan(0.8);
  });

  it('back to the ground she came from costs her no speed', () => {
    const s = Sim.flat().place(0, 0, 0);
    const { intent } = s.c;
    intent.move.set(0, 0, 1);
    intent.sprint = true;
    s.step(1.5);
    const speed = s.c.speed;
    intent.jump = intent.jumpHeld = true;
    s.step(0.35);
    intent.jump = true;
    s.step(1.2, (c) => void (intent.jump = false, c));
    expect(of(s, 'beat')).toHaveLength(1);
    const land = s.log.find((e) => e.type === 'land');
    expect(land?.type === 'land' && land.kind).toBe('soft');
    expect(s.c.speed).toBeGreaterThan(speed * 0.98);
  });

  it('starts from the ground when she gets there before the beat', () => {
    const s = falling(0.12, -9);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    s.step(0.1);
    expect(of(s, 'land')).toHaveLength(0);
    expect(of(s, 'beat')).toHaveLength(1);
    expect(s.c.vel.y).toBeGreaterThan(5);
  });

  it('is lower after a quick tap, and full once the button was held long enough', () => {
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
    expect(top(C.jump.fullPress + 0.02)).toBeCloseTo(top(0.4), 2);
    // Pressing again right away doesn't turn a small one into a full one.
    const s = falling(12, 0);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    s.step(0.05);
    s.c.intent.jumpHeld = false;
    s.step(0.03);
    s.c.intent.jumpHeld = true;
    s.step(0.5);
    expect([s.c.full, s.c.light]).toEqual([false, true]);
    expect(s.log.find((e) => e.type === 'beat')).toMatchObject({ light: true });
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

/** How often a value changes direction by more than `much`. */
function turns(values: number[], much: number): number {
  let [n, way, last] = [0, 0, values[0]];
  for (const v of values) {
    if (way === 0 ? Math.abs(v - last) > much : (v - last) * way < -much) {
      if (way !== 0) n++;
      way = Math.sign(v - last);
      last = v;
    } else if ((v - last) * way > 0) last = v;
  }
  return n;
}

describe('Her body in the second jump', () => {
  /** What her body does until she lands, frame by frame. `held` is how long the button is down, `step` a floor that comes up below her. */
  function flight(y: number, held = 9, step = { at: 9, up: 0 }, speed = 0, side: 1 | -1 = 1) {
    const s = falling(y, 0);
    s.c.intent.jump = s.c.intent.jumpHeld = true;
    const soar = new Soar();
    soar.start(speed, side);
    const out: { t: number; at: number; vy: number; turned: number; full: boolean; keys: number[] }[] = [];
    let t = 0;
    s.step(4, (c) => {
      t += TICK;
      if (t >= held) c.intent.jumpHeld = false;
      const drop = c.pos.y - (t >= step.at ? step.up : 0);
      if (c.state !== 'air' || (drop <= 0 && c.vel.y < 0)) return;
      const keys = newChannels();
      soar.update({ gather: c.gather, vy: c.vel.y, drop: Math.max(0, drop), lift: c.lift, full: c.full, light: c.light }, TICK, keys);
      out.push({ t, at: soar.at, vy: c.gather > 0 ? 1 : c.vel.y, turned: soar.turned, full: c.full, keys: [...keys] });
    });
    return out;
  }

  it('is at the top of the keys at the top of the jump, and at their end on the ground', () => {
    for (const held of [9, 0.1]) {
      for (const y of [0.6, 1.4, 3, 9]) {
        const f = flight(y, held);
        if (held > 1) expect(f.find((k) => k.vy <= 0)!.at).toBeCloseTo(TOP, 1);
        expect(f[f.length - 1].at).toBeGreaterThan(LANDED - 0.04);
        for (let i = 1; i < f.length; i++) expect(f[i].at).toBeGreaterThanOrEqual(f[i - 1].at);
      }
    }
  });

  it('leads the somersault with her head, and keeps her chin down until she is over', () => {
    const f = flight(3);
    const first = (channel: number, share: number) => {
      const most = Math.max(...f.map((k) => k.keys[channel]));
      return f.find((k) => k.full && k.keys[channel] > most * share)!.t;
    };
    expect(first(9, 0.4)).toBeLessThan(first(6, 0.4) - 0.01);
    for (const k of f) if (k.turned > 60 && k.turned < 230) expect(k.keys[9]).toBeGreaterThan(30);
    expect(Math.abs(f[f.length - 1].keys[9])).toBeLessThan(12);
  });

  it('never stands still, however long she falls', () => {
    for (const held of [9, 0.1]) {
      for (const y of [1.4, 3, 9, 16]) {
        const f = flight(y, held);
        const span = Math.round(0.1 / TICK);
        for (let i = 0; i + span < f.length; i += 4) {
          // Arms and legs, in degrees within 0.1 s.
          let most = 0;
          for (let c = 12; c < 32; c++) most = Math.max(most, Math.abs(f[i + span].keys[c] - f[i].keys[c]));
          expect(most).toBeGreaterThan(3);
        }
      }
    }
  });

  it('flows down to the ground, and no part of her waits for it', () => {
    /** Hips, chest, thighs and knees. */
    const parts = [3, 6, 22, 25, 27, 30];
    for (const y of [0.8, 1.4, 2.1, 3]) {
      for (const held of [9, 0.09]) {
        const f = flight(y, held);
        const speed = (i: number, c: number) => Math.abs(f[i].keys[c] - f[i - 1].keys[c]) / TICK;
        for (let i = f.findIndex((k) => k.vy <= 0); i < f.length; i++) {
          // Never all of them slow in the same moment, and her feet meet the ground in the middle of a movement.
          expect(Math.max(...parts.map((c) => speed(i, c)))).toBeGreaterThan(40);
        }
        const end = f.length - 1;
        expect(parts.filter((c) => speed(end, c) > 40).length).toBeGreaterThan(3);
        // The turn still has some speed there, and never more than it had.
        if (held > 1) expect(speed(end, 3)).toBeGreaterThan(100);
      }
    }
  });

  it('unrolls once in a small hop, and nothing in her back swings to and fro', () => {
    for (const speed of [0, 3, 9]) {
      for (const y of [0.8, 1.4, 2.1, 3]) {
        const f = flight(y, 0.09, undefined, speed);
        const bend = f.map((k) => k.keys[6]);
        const open = bend.indexOf(Math.min(...bend));
        // Round for the beat, and long just over the top.
        expect(Math.max(...bend.slice(0, open))).toBeGreaterThan(8);
        expect(bend[open]).toBeLessThan(-12);
        expect(f[open].vy).toBeLessThan(2.5);
        for (const c of [3, 4, 5, 6, 7, 8]) {
          // Every part of her trunk goes out once after the beat and comes back once.
          expect(turns(f.filter((k) => k.t > C.wings.open + 0.02).map((k) => k.keys[c]), 2)).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('brings the other leg to the front in a small hop out of a run', () => {
    for (const side of [1, -1] as const) {
      const f = flight(1.4, 0.09, undefined, 8.5, side);
      const [front, back] = side === 1 ? [27, 22] : [22, 27];
      const split = f.map((k) => k.keys[front] - k.keys[back]);
      expect(split[Math.round(0.05 / TICK)]).toBeLessThan(20);
      expect(Math.max(...split)).toBeGreaterThan(110);
      // On the spot she only lifts a knee.
      const still = flight(1.4, 0.09, undefined, 0, side);
      expect(Math.max(...still.map((k) => k.keys[front] - k.keys[back]))).toBeLessThan(100);
    }
  });

  it('swings her arms once in a small hop, low, and never flaps them', () => {
    for (const y of [1.4, 3, 9, 16]) {
      const f = flight(y, 0.09).filter((k) => k.t > C.wings.open + 0.02);
      for (const arm of [12, 17]) {
        // A little up until she is over the top, and from there only down: in front of her, and out to the side.
        expect(Math.max(...f.map((k) => k.keys[arm]))).toBeLessThan(50);
        for (const c of [arm, arm + 1]) {
          const seen = f.map((k) => k.keys[c]);
          const from = seen.indexOf(Math.max(...seen));
          expect(f[from].t).toBeLessThan(0.5);
          let low = seen[from];
          for (const x of seen.slice(from)) {
            expect(x).toBeLessThan(low + 8);
            low = Math.min(low, x);
          }
        }
      }
    }
  });

  it('turns over once when the button is held, and not after a quick tap', () => {
    for (const y of [0.6, 1.4, 3, 9]) {
      const f = flight(y);
      expect(f[f.length - 1].turned).toBeGreaterThan(355);
      for (let i = 1; i < f.length; i++) expect(f[i].turned).toBeGreaterThanOrEqual(f[i - 1].turned);
      // It begins when the wings are down and goes on while they turn back into the cape.
      const { open, beat, hold, fold } = C.wings;
      expect(f.find((k) => k.turned > 20)!.t).toBeGreaterThan(open + beat);
      expect(f.find((k) => k.turned > 60)!.t).toBeLessThan(open + beat + hold + fold * 0.2);
      expect(f.find((k) => k.turned > 270)!.t).toBeLessThan(open + beat + hold + fold + 0.05);
      for (const held of [0.03, 0.1, 0.17]) expect(Math.max(...flight(y, held).map((k) => k.turned))).toBe(0);
    }
    // Held long enough, it stays a full one when she lets go before the turn is over.
    expect(flight(1.4, C.jump.fullPress + 0.02).pop()!.turned).toBeGreaterThan(355);
  });

  it('eases into the turn and out of it, and her body rolls through it part by part', () => {
    const f = flight(1.4);
    const speed = f.slice(1).map((k, i) => (k.turned - f[i].turned) / TICK);
    const most = Math.max(...speed);
    expect(most).toBeLessThan(950);
    // No jerk: the speed never changes by more than a small part of itself from one tick to the next.
    for (let i = 1; i < speed.length; i++) expect(Math.abs(speed[i] - speed[i - 1])).toBeLessThan(most * 0.12);
    const at = (turned: number) => f.find((k) => k.turned >= turned)!.keys;
    // Head first and legs behind her, then in a ball, then one leg after the other reaches out while her back is still round.
    expect(at(50)[6]).toBeGreaterThan(8);
    expect(Math.min(at(50)[22], at(50)[27])).toBeLessThan(30);
    expect(Math.min(at(160)[22], at(160)[27])).toBeGreaterThan(60);
    expect(Math.abs(at(270)[22] - at(270)[27])).toBeGreaterThan(20);
    expect(at(270)[6]).toBeGreaterThan(at(345)[6] + 10);
  });

  it('is on her feet again when a step comes up below her', () => {
    for (const up of [0.6, 1.2, 1.7]) {
      for (const at of [0.25, 0.4, 0.5]) {
        const last = flight(1.4, 9, { at, up: 1.4 + up }).pop()!;
        expect(last.turned).toBeGreaterThan(340);
      }
    }
  });

  it('leaves the somersault out when there is no room for it', () => {
    const turns = (vy: number, drop: number) => {
      const soar = new Soar();
      soar.start();
      const { lift } = falling(1, 0).c;
      for (let t = 0; t < 0.3; t += TICK) soar.update({ gather: Math.max(0, C.wings.open - t), vy, drop, lift, full: t > C.jump.fullPress, light: false }, TICK, newChannels());
      return soar.flips;
    };
    // Her head just hit a ceiling, and the ground is right below her.
    expect(turns(0, 0.8)).toBe(false);
    expect(turns(8, 1.4)).toBe(true);
  });
});
