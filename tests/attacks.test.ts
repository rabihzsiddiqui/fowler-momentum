import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { Animator } from '../src/anim/animator';
import { BALL } from '../src/anim/feet';
import type { KestrelData } from '../src/anim/kestrel';
import { readPalm } from '../src/anim/poser';
import { resetConfig } from '../src/config';
import { TICK } from '../src/core/loop';
import { BoxCollider } from '../src/physics/colliders';
import { CollisionWorld } from '../src/physics/world';
import type { Arms } from '../src/sim/combat/strikes';
import { View } from '../src/sim/view';
import { readModel } from './her';
import { Sim } from './sim';

/** Every attack goes by the rules for her animations: what stands on the ground stays there, the baked run carries her, and nothing jumps. */

let data: KestrelData;
beforeAll(async () => {
  data = await readModel();
});
beforeEach(resetConfig);

const X = new Vector3(1, 0, 0);

interface Seen {
  /** Fastest a foot went while it counted as standing (m/s), and how far all of them slid (m). */
  fast: number;
  slid: number;
  /** Most a leg changed its turn from one picture to the next (°). */
  leg: number;
  /** Speed of her hips over the ground, picture by picture from the one before the attack on. */
  hips: number[];
  /** Places of her palms by the stage of the blow. */
  palms: { stage: number; at: [Vector3, Vector3] }[];
  pictures: number;
  /** The feet that stood on the ground within 0.2 s after an attack. */
  stood: boolean;
}

/** Plays `go` for every picture and watches her while `mine` says it is the attack, and a little longer. */
function watch(s: Sim, go: (f: number) => void, mine: () => boolean, pictures = 260): Seen {
  const her = new Animator(data);
  const view = new View();
  const { b } = her.sk;
  const palm = [readPalm(her.sk, 'l').center, readPalm(her.sk, 'r').center];
  const pose = (her as unknown as { pose: { rot: Quaternion[] } }).pose;
  const legs = [b.thigh_l, b.calf_l, b.thigh_r, b.calf_r];
  const seen: Seen = { fast: 0, slid: 0, leg: 0, hips: [], palms: [], pictures: 0, stood: false };
  let shown = legs.map((i) => pose.rot[i].clone());
  let turned = legs.map(() => new Quaternion());
  const was = [new Vector3(), new Vector3()];
  const down = [false, false];
  const hips = new Vector3();
  let pace = 0;
  let since = Infinity;
  for (let f = 0; f < pictures; f++) {
    go(f);
    const from = s.log.length;
    s.step(TICK * 2);
    view.update(s.c, 1);
    her.update(s.c, view, s.log.slice(from), s.world, 1 / 60);
    her.rig.object.updateMatrixWorld(true);
    const on = mine();
    if (on && since === Infinity) seen.hips.push(pace);
    since = on ? 0 : since + 1;
    const near = since < 12;
    const now = her.rig.bones[b.pelvis]!.getWorldPosition(new Vector3());
    pace = Math.hypot(now.x - hips.x, now.z - hips.z) * 60;
    hips.copy(now);
    const turns = legs.map((i, n) => pose.rot[i].clone().multiply(shown[n].clone().invert()));
    if (near) {
      seen.hips.push(pace);
      turns.forEach((q, n) => (seen.leg = Math.max(seen.leg, (q.angleTo(turned[n]) * 180) / Math.PI)));
    }
    turned = turns;
    shown = legs.map((i) => pose.rot[i].clone());
    for (const k of [0, 1] as const) {
      const ball = her.rig.bones[k === 0 ? b.foot_l : b.foot_r]!.localToWorld(BALL.clone());
      const stands = her.feet.feet[k].down;
      if (stands && down[k] && near) {
        const way = Math.hypot(ball.x - was[k].x, ball.z - was[k].z);
        seen.slid += way;
        seen.fast = Math.max(seen.fast, way * 60);
        if (!on) seen.stood = true;
      }
      down[k] = stands;
      was[k].copy(ball);
    }
    if (on) {
      seen.pictures++;
      const at = [b.hand_l, b.hand_r].map((i, k) => her.rig.bones[i]!.localToWorld(palm[k].clone())) as [Vector3, Vector3];
      seen.palms.push({ stage: her.fighter.swing?.stage ?? 0, at });
    }
    if (since > 14 && since < Infinity) break;
  }
  expect(seen.pictures).toBeGreaterThan(10);
  return seen;
}

/** Flat or sloping ground without an end, rising ahead of her by `deg`. */
function ground(deg = 0): Sim {
  const w = new CollisionWorld();
  const q = new Quaternion().setFromAxisAngle(X, (-deg * Math.PI) / 180);
  w.add(new BoxCollider(new Vector3(0, -1, 0).applyQuaternion(q), new Vector3(300, 2, 300), q));
  return new Sim(w);
}

const arm = (s: Sim, arms: Arms) => {
  if (arms === 'hands') s.c.fight.style = 'light';
  else s.c.fight.weapon = arms;
};

type Out = 'run' | 'sprint' | 'roll' | 'slide' | 'jump';

/** An attack out of a movement, with nobody around. */
function rush(out: Out, arms: Arms, deg = 0): Seen {
  const s = ground(deg);
  arm(s, arms);
  const start = -14;
  s.place(0, start * Math.tan((deg * Math.PI) / 180), start);
  let done = false;
  let low = false;
  return watch(
    s,
    (f) => {
      const { intent: i } = s.c;
      i.attack = i.jump = false;
      s.move(0, out !== 'run');
      const ready = f >= 70;
      if (out === 'run' || out === 'sprint') i.attack = f === 70;
      else if (out === 'jump') {
        if (f === 70) i.jump = i.jumpHeld = true;
        if (!done && s.c.state === 'air' && s.c.time > 0.14) done = i.attack = true;
      } else {
        if (ready && !low) {
          low = true;
          s.c.go(out);
        }
        i.crouchHeld = out === 'slide' && low && !done;
        if (!done && s.c.state === out && s.c.time > 0.2) done = i.attack = true;
      }
    },
    () => s.c.state === 'rush',
  );
}

describe('attacks out of a movement', () => {
  const all: [string, Out, Arms][] = [
    ['knee', 'run', 'hands'],
    ['ram', 'sprint', 'hands'],
    ['handspring', 'roll', 'hands'],
    ['flying kick', 'jump', 'hands'],
    ['knives out of a roll', 'roll', 'daggers'],
    ['sword out of a roll', 'roll', 'sword'],
    ['sword out of a slide', 'slide', 'sword'],
  ];
  it.each(all)('%s: a foot that stands stays where it is, and she is back on one in her run', (_, out, arms) => {
    const seen = rush(out, arms);
    expect(seen.fast).toBeLessThan(3);
    expect(seen.slid).toBeLessThan(0.2);
    expect(seen.leg).toBeLessThan(70);
    expect(seen.stood).toBe(true);
  });

  it.each([12, -12])('holds on to a slope of %i° as well', (deg) => {
    for (const [out, arms] of [['run', 'hands'], ['roll', 'daggers'], ['roll', 'sword'], ['slide', 'sword']] as const) expect(rush(out, arms, deg).slid, `${out} ${arms}`).toBeLessThan(0.45);
  });

  it('plants both palms in a handspring and goes over them', () => {
    const held = rush('roll', 'hands').palms.filter((p) => p.stage > 0.62 && p.stage < 0.88);
    expect(held.length).toBeGreaterThan(2);
    for (const k of [0, 1] as const) {
      const way = held[0].at[k].distanceTo(held.at(-1)!.at[k]);
      expect(way).toBeLessThan(0.1);
      for (const p of held) {
        expect(p.at[k].y).toBeGreaterThan(-0.01);
        expect(p.at[k].y).toBeLessThan(0.13);
      }
    }
  });

  it('never stops her hips for a picture when one begins', () => {
    for (const [out, arms] of [['run', 'hands'], ['sprint', 'hands'], ['slide', 'sword']] as const) {
      const { hips } = rush(out, arms);
      const before = hips[0];
      for (const v of hips.slice(1, 5)) expect(v, `${out} ${arms}`).toBeGreaterThan(before * 0.8);
    }
  });
});

describe('combos', () => {
  it.each([['daggers', null], ['daggers', -90], ['daggers', 90], ['daggers', 0], ['sword', null], ['sword', -90], ['sword', 90], ['sword', 0], ['hands', null]] as const)('%s, stick at %s: her feet stand still or step', (arms, stick) => {
    const s = ground();
    arm(s, arms);
    s.place(0, 0, 0);
    const d = s.foe('dummy', 0, 1.3);
    d.max = d.health = 1e7;
    if (arms !== 'hands') s.lock();
    const seen = watch(
      s,
      (f) => {
        if (stick === null) s.move(null);
        else s.move(stick + (s.c.fight.bearing(s.c, d) * 180) / Math.PI);
        s.c.intent.attack = f > 20 && f < 200 && f % 6 === 0;
      },
      () => s.c.state === 'strike',
    );
    expect(seen.pictures).toBeGreaterThan(60);
    expect(seen.slid).toBeLessThan(0.3);
    // A knee that flips over makes more than 120, the quickest whirl 87.
    expect(seen.leg).toBeLessThan(95);
  });
});
