import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { Animator } from '../src/anim/animator';
import { BALL } from '../src/anim/feet';
import type { KestrelData } from '../src/anim/kestrel';
import { readPalm } from '../src/anim/poser';
import { C, resetConfig } from '../src/config';
import { TICK } from '../src/core/loop';
import { BoxCollider, RayHit } from '../src/physics/colliders';
import { CollisionWorld } from '../src/physics/world';
import { View } from '../src/sim/view';
import { readModel } from './her';
import { Sim } from './sim';

let data: KestrelData;
beforeAll(async () => {
  data = await readModel();
});
beforeEach(resetConfig);

const X = new Vector3(1, 0, 0);

/** Even ground that rises along z by `degrees`. */
function slope(degrees: number): Sim {
  const w = new CollisionWorld();
  const turn = new Quaternion().setFromAxisAngle(X, (-degrees * Math.PI) / 180);
  w.add(new BoxCollider(new Vector3(0, -1, 0).applyQuaternion(turn), new Vector3(60, 2, 200), turn));
  return new Sim(w).place(0, Math.tan((degrees * Math.PI) / 180) * -14, -14);
}

/** Steps of 15 by 40 cm, up or down along z. */
function stairs(way: 1 | -1): Sim {
  const boxes = Array.from({ length: 80 }, (_, i) => {
    const height = way === 1 ? i : 80 - i;
    return { at: [0, 0, i * 0.4 + 0.2], size: [8, Math.max(0.01, height * 0.15), 0.4] } as { at: [number, number, number]; size: [number, number, number] };
  });
  const s = Sim.flat(...boxes);
  return way === 1 ? s.place(0, 0, -9) : s.place(0, 12, 0.3);
}

interface Seen {
  /** Fastest that a hand or a foot moved while it held on to the ground (m/s), and what came how close to the ground there. */
  slip: number;
  gap: number;
  held: Set<string>;
  /** Hardest push on her hips (m/s²), and the most that the turn of any bone changed from one picture to the next at both ends (°). */
  push: number;
  pop: number;
  /** How far along z her head and back came. */
  front: number;
}

/** One roll out of a run, looked at in 60 pictures a second. */
function roll(s: Sim, which: 0 | 1, { sprint = false, wait = 1.2, arms = 'hands' as 'hands' | 'daggers' | 'sword' } = {}): Seen {
  const her = new Animator(data);
  const view = new View();
  const { sk } = her;
  const { b } = sk;
  if (arms === 'hands') s.c.fight.style = 'light';
  else s.c.fight.weapon = arms;
  const limbs = [
    { name: 'handL', bone: b.hand_l, at: readPalm(sk, 'l').center, hold: her.plants.hands[0] },
    { name: 'handR', bone: b.hand_r, at: readPalm(sk, 'r').center, hold: her.plants.hands[1] },
    { name: 'footL', bone: b.foot_l, at: BALL, hold: her.plants.feet[0] },
    { name: 'footR', bone: b.foot_r, at: BALL, hold: her.plants.feet[1] },
  ].map((l) => ({ ...l, last: new Vector3(), held: 0, slip: 0, gap: 0 }));
  const seen: Seen = { slip: 0, gap: 0, held: new Set(), push: 0, pop: 0, front: -Infinity };
  const [hips, last, pace, before] = [0, 1, 2, 3].map(() => new Vector3());
  const hit = new RayHit();
  s.move(0, sprint);
  let since = 0;
  const { low, pose: body } = her as unknown as { low: { next: { roll: number } }; pose: { rot: Quaternion[] } };
  const bones = Object.entries(b).filter(([name]) => /pelvis|spine|thigh|calf|upperarm|lowerarm|neck|head/.test(name)).map(([, i]) => i as number);
  let shown = body.rot.map((q) => q.clone());
  let turned = bones.map(() => new Quaternion());

  for (let f = 0; since < 0.35; f++) {
    if (f === Math.round(wait * 60)) {
      low.next.roll = which;
      s.c.intent.crouch = true;
    }
    if (f > 400) throw new Error('She never rolled');
    const from = s.log.length;
    s.step(TICK * 2);
    s.c.intent.crouch = false;
    view.update(s.c, 1);
    her.update(s.c, view, s.log.slice(from), s.world, 1 / 60);
    her.rig.object.updateMatrixWorld(true);
    const rolling = s.c.state === 'roll';
    if (seen.held.size && !rolling) since += 1 / 60;
    her.rig.bones[b.pelvis]!.getWorldPosition(hips);
    pace.subVectors(hips, last).multiplyScalar(60);
    if (rolling) for (const i of [b.pelvis, b.spine_03, b.head]) seen.front = Math.max(seen.front, her.rig.bones[i]!.getWorldPosition(new Vector3()).z);
    if (rolling || since > 0) seen.push = Math.max(seen.push, s.c.time > 0.03 ? pace.distanceTo(before) * 60 : 0);
    before.copy(pace);
    last.copy(hips);
    // Into the roll and out of it: how suddenly any bone changes the way it turns.
    const { rot } = body;
    const turns = bones.map((i) => rot[i].clone().multiply(shown[i].clone().invert()));
    const near = (rolling && s.c.time < 0.05) || (!rolling && since > 0 && since < 0.05);
    if (near) turns.forEach((q, n) => (seen.pop = Math.max(seen.pop, (q.angleTo(turned[n]) * 180) / Math.PI)));
    turned = turns;
    shown = rot.map((q) => q.clone());
    for (const l of limbs) {
      const now = her.rig.bones[l.bone]!.localToWorld(l.at.clone());
      l.held = rolling && l.hold.weight > 0.99 && now.distanceTo(l.hold.point) < 0.08 ? l.held + 1 : 0;
      if (l.held) seen.held.add(l.name);
      // The picture in which it lifts off again is no slip, so each one waits for the next.
      if (l.held > 3) {
        seen.slip = Math.max(seen.slip, l.slip);
        seen.gap = Math.max(seen.gap, l.gap);
      }
      l.slip = now.distanceTo(l.last) * 60;
      s.world.down(now.clone().setY(now.y + 0.5), 2, hit);
      l.gap = Math.abs(now.y - hit.point.y);
      l.last.copy(now);
    }
  }
  return seen;
}

describe('Rolls', () => {
  const grounds: [string, () => Sim][] = [
    ['even ground', () => Sim.flat().place(0, 0, -16)],
    ['a slope up', () => slope(18)],
    ['a slope down', () => slope(-18)],
    ['stairs up', () => stairs(1)],
    ['stairs down', () => stairs(-1)],
  ];
  it.each(grounds)('put her hands and feet on %s and keep them there', (_name, make) => {
    for (const which of [0, 1] as const) {
      for (const sprint of [false, true]) {
        for (const wait of [1.2, 1.36]) {
          const seen = roll(make(), which, { sprint, wait });
          expect([...seen.held].filter((n) => n.startsWith('foot'))).toHaveLength(2);
          expect(seen.slip).toBeLessThan(1.6);
          expect(seen.gap).toBeLessThan(0.13);
          expect(seen.push).toBeLessThan(200);
          expect(seen.pop).toBeLessThan(55);
        }
      }
    }
  }, 60000);

  it('land on both hands and hardly slide on even ground', () => {
    for (const which of [0, 1] as const) {
      for (const arms of ['hands', 'daggers', 'sword'] as const) {
        const seen = roll(Sim.flat().place(0, 0, -16), which, { arms });
        expect([...seen.held].sort()).toEqual(['footL', 'footR', 'handL', 'handR']);
        expect(seen.slip).toBeLessThan(0.6);
        expect(seen.pop).toBeLessThan(20);
      }
    }
  }, 60000);

  it('do not take her into a wall', () => {
    const into = () => roll(Sim.flat({ at: [0, 0, 1], size: [8, 4, 2] }).place(0, 0, -14), 1, { sprint: true, wait: 1 }).front;
    // Going ahead of her place in the dive brings her no closer than she comes without it.
    const front = into();
    C.low.warp = 0;
    expect(front).toBeLessThan(into() + 0.03);
  });
});
