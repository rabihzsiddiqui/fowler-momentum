import { Quaternion, Vector3 } from 'three';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { KestrelData } from '../src/anim/kestrel';
import { C, resetConfig } from '../src/config';
import { Her, readModel } from './her';
import { Sim } from './sim';

let data: KestrelData;
beforeAll(async () => void (data = await readModel()));
beforeEach(resetConfig);

const FPS = 60;
const DEG = 180 / Math.PI;
type Arms = 'hands' | 'daggers' | 'sword';
type Wish = Sim['c']['intent'];

/** One picture: seconds since the button, where she is in her steps, and every bone, from its parent and from between her feet. */
interface Picture {
  t: number;
  phase: number;
  local: Quaternion[];
  rot: Quaternion[];
  pos: Vector3[];
}

/** She runs for a second and then does what `wish` says, in 60 pictures a second. */
function film(seconds: number, wish: (intent: Wish, t: number) => void, { sprint = false, arms = 'daggers' as Arms, still = false } = {}): Picture[] {
  const s = Sim.flat().place(0, 0, -60);
  const her = new Her(data, s);
  if (arms === 'hands') s.c.fight.style = 'light';
  else s.c.fight.weapon = arms;
  if (!still) s.move(0, sprint);
  her.play(1, FPS);
  const { intent } = s.c;
  const { model, pose, gait } = her.animator as unknown as { model: { rot: Quaternion[]; pos: Vector3[] }; pose: { rot: Quaternion[] }; gait: { phase: number } };
  const out: Picture[] = [];
  for (let f = 0; f < seconds * FPS; f++) {
    wish(intent, f / FPS);
    intent.look.set(0, 0, 1);
    intent.eye.copy(s.c.pos).add(new Vector3(-0.6, 1.5, -C.aimCamera.distance));
    her.play(1 / FPS, FPS);
    out.push({ t: f / FPS, phase: gait.phase, local: pose.rot.map((q) => q.clone()), rot: model.rot.map((q) => q.clone()), pos: model.pos.map((p) => p.clone()) });
  }
  return out;
}
/** Presses at 0 and holds for so many seconds. */
const fire = (until: number) => (intent: Wish, t: number) => {
  intent.fire = t === 0;
  intent.fireHeld = t < until;
};
const aim = (until: number) => (intent: Wish, t: number) => {
  intent.castHeld = true;
  intent.attack = Math.abs(t - 0.6) < 0.5 / FPS;
  intent.attackHeld = t > 0.59 && t < until;
};
const plainly = () => {};

const bones = () => data.skeleton.b;
const spread = (pictures: Picture[], of: (p: Picture) => number) => Math.max(...pictures.map(of)) - Math.min(...pictures.map(of));
const facing = (q: Quaternion) => {
  const v = new Vector3(0, 0, 1).applyQuaternion(q);
  return Math.atan2(v.x, v.z) * DEG;
};
/** The most that hips and legs differ from a run at the same point of a step (°). */
function unlike(a: Picture[], run: Picture[]): number {
  const b = bones();
  const off = (p: Picture, q: Picture) => Math.abs(((p.phase - q.phase + 1.5) % 1) - 0.5);
  return Math.max(...a.map((p) => {
    const same = run.reduce((best, q) => (off(p, q) < off(p, best) ? q : best));
    return Math.max(...[b.pelvis, b.thigh_l, b.calf_l, b.thigh_r, b.calf_r].map((i) => p.rot[i].angleTo(same.rot[i]) * DEG));
  }));
}
/** The most that the turn of a bone in her casting arm or her back changed from one picture to the next (°), within some time. */
function jerk(pictures: Picture[], from: number, to: number, which?: readonly number[]): number {
  const b = bones();
  const watched = which ?? [b.clavicle_l, b.upperarm_l, b.lowerarm_l, b.hand_l, b.spine_01, b.spine_02, b.spine_03];
  const turn = (i: number, bone: number) => pictures[i].local[bone].clone().multiply(pictures[i - 1].local[bone].clone().invert());
  let most = 0;
  for (let i = 2; i < pictures.length; i++) {
    if (pictures[i].t >= from && pictures[i].t <= to) for (const bone of watched) most = Math.max(most, turn(i, bone).angleTo(turn(i - 1, bone)) * DEG);
  }
  return most;
}

const between = (pictures: Picture[], from: number, to: number) => pictures.filter((p) => p.t >= from && p.t <= to);
/** How far a hand or a shoulder travels against her hips, in cm. */
const travel = (pictures: Picture[], bone: number, axis: 'x' | 'y' | 'z') => spread(pictures, (p) => (p.pos[bone][axis] - p.pos[bones().pelvis][axis]) * 100);

describe('a bolt that she charges on the run', () => {
  for (const sprint of [false, true]) {
    for (const arms of ['hands', 'daggers', 'sword'] as const) {
      it(`leaves her ${sprint ? 'sprint' : 'run'} as it was baked, with ${arms}`, () => {
        const b = bones();
        const plain = film(3, plainly, { sprint, arms });
        const all = film(3.2, fire(2), { sprint, arms });
        const charged = between(all, 0.6, 1.9);
        // Hips and legs are those of the run.
        expect(unlike(charged, plain)).toBeLessThan(8);
        // The other arm swings on, and her chest turns against her hips.
        expect(travel(charged, b.hand_r, 'z')).toBeGreaterThan(0.8 * travel(plain, b.hand_r, 'z'));
        const chest = (p: Picture) => facing(p.rot[b.spine_03]);
        expect(spread(charged, chest)).toBeGreaterThan(0.8 * spread(plain, chest));
        // The light floats: it goes with her steps, and a lot less than a hand that swings.
        expect(travel(charged, b.hand_l, 'z')).toBeGreaterThan(4);
        expect(travel(charged, b.hand_l, 'z')).toBeLessThan(0.4 * travel(plain, b.hand_l, 'z'));
        expect(travel(charged, b.hand_l, 'y')).toBeLessThan(0.6 * travel(plain, b.hand_l, 'y'));
        // Her arm never jumps: when it starts, while the light grows and turns to gold, at the shot and on the way back.
        expect(jerk(all, 0, 0.5)).toBeLessThan(25);
        expect(jerk(all, 0.6, 1.9)).toBeLessThan(8);
        expect(jerk(all, 1.95, 2.3)).toBeLessThan(38);
        expect(jerk(all, 2.35, 3.2)).toBeLessThan(10);
      });
    }
  }

  it('keeps the arm fluent through jumps, a slide, a start from standing, and the aim', () => {
    const tap = (t: number, at: number) => Math.abs(t - at) < 0.5 / FPS;
    const jumps = film(2.4, (i, t) => {
      fire(5)(i, t);
      i.jump = tap(t, 0.8) || tap(t, 1.3);
      i.jumpHeld = t > 0.79 && t < 1.5;
    });
    expect(jerk(jumps, 0.6, 2.4)).toBeLessThan(25);
    const slide = film(2.4, (i, t) => {
      fire(5)(i, t);
      i.crouch = tap(t, 0.8);
      i.crouchHeld = t > 0.79 && t < 1.4;
    }, { sprint: true });
    expect(jerk(slide, 0.6, 2.4)).toBeLessThan(25);
    const off = film(2.4, (i, t) => {
      fire(5)(i, t);
      i.move.set(0, 0, t > 1 ? 1 : 0);
    }, { still: true });
    expect(jerk(off, 0.8, 2.4)).toBeLessThan(10);
    const aimed = film(2.3, (i, t) => {
      fire(5)(i, t);
      i.aimHeld = t > 0.9 && t < 1.7;
    });
    expect(jerk(aimed, 0.6, 2.3)).toBeLessThan(20);
  });

  it('runs on her baked legs while she aims, too', () => {
    C.run.speed = C.aim.speed;
    const b = bones();
    const plain = film(3, plainly);
    const aimed = film(2.2, aim(5));
    expect(unlike(between(aimed, 1, 2.2), plain)).toBeLessThan(10);
    // Her steps go on where they were when she raises her hand, and no leg jumps.
    const ahead = (pictures: Picture[]) => pictures.slice(1).map((p, i) => (p.phase - pictures[i].phase + 1) % 1);
    expect(Math.max(...ahead(aimed))).toBeLessThan(1.5 * Math.max(...ahead(plain)));
    const legs = [b.pelvis, b.thigh_l, b.calf_l, b.thigh_r, b.calf_r];
    expect(jerk(aimed, 0, 2.2, legs)).toBeLessThan(1.5 * jerk(plain, 0, 2.2, legs));
  });
});
