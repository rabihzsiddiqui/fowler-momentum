import { Vector3 } from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { KestrelData } from '../src/anim/kestrel';
import { C, resetConfig } from '../src/config';
import { EMBER_RANGES, drop, shapeOf } from '../src/render/hud/reticle';
import { PAST } from '../src/sim/combat/aiming';
import { Her, readModel } from './her';
import { Sim } from './sim';

let data: KestrelData;
beforeAll(async () => void (data = await readModel()));
afterEach(resetConfig);

const FPS = 60;

/** She stands and aims, with the camera over her right shoulder. Positive looks down. */
function start(pitch = 0) {
  const s = Sim.flat().place(0, 0, 0);
  const her = new Her(data, s);
  const { intent } = s.c;
  const look = () => {
    intent.look.set(0, -Math.sin(pitch), Math.cos(pitch));
    intent.eye.copy(s.c.pos).add(new Vector3(-0.6, 1.5, 0)).addScaledVector(intent.look, -C.aimCamera.distance);
  };
  look();
  her.play(0.3, FPS, look);
  return { s, her, intent, look };
}
/** Where a point on one of her bones is drawn. */
function drawn(her: Her, bone: string, at = new Vector3()): Vector3 {
  const { rig, sk } = her.animator;
  rig.object.updateMatrixWorld(true);
  return at.clone().applyMatrix4(rig.bones[sk.names.indexOf(bone)].matrixWorld);
}

describe('her body while she aims', () => {
  it('points the hand at what the crosshair is on, up and down', () => {
    for (const pitch of [-0.7, -0.3, 0, 0.12]) {
      const { s, her, intent } = start(pitch);
      intent.castHeld = true;
      her.play(1, FPS);
      const { focus } = her.animator.aimBody;
      const shoulder = drawn(her, 'upperarm_r');
      const arm = drawn(her, 'hand_r', new Vector3(-focus.x, focus.y, -focus.z)).sub(shoulder);
      const goal = s.c.fight.aiming.point.clone().sub(shoulder);
      expect((arm.angleTo(goal) * 180) / Math.PI).toBeLessThan(12);
      // It is stretched out, not at her side.
      expect(arm.length()).toBeGreaterThan(0.35);
    }
  });

  it('keeps a planted foot where it landed, whichever way she goes', () => {
    for (const yaw of [0, -90, 90, 180]) {
      const { s, her, intent, look } = start();
      intent.castHeld = true;
      s.move(yaw);
      her.play(0.8, FPS, look);
      const slips: number[] = [];
      let last: Vector3[] | null = null;
      her.play(1, FPS, () => {
        look();
        const now = ['foot_l', 'foot_r'].map((b) => drawn(her, b, new Vector3(0, -0.06, 0.125)));
        const { contact } = her.animator.aimBody;
        if (last) for (const k of [0, 1]) if (contact[k]) slips.push(now[k].distanceTo(last[k]) * FPS);
        last = now;
      });
      expect(s.c.vel.length()).toBeCloseTo(C.aim.speed, 1);
      expect(slips.length).toBeGreaterThan(10);
      expect(slips.sort((a, b) => a - b)[slips.length >> 1]).toBeLessThan(0.7);
    }
  });

  it('raises and lowers her hand out of a run without a jerk of her body', () => {
    const { s, her, intent, look } = start();
    s.move(0);
    her.play(1, FPS, look);
    const places: Vector3[][] = [];
    const watch = () => {
      look();
      places.push(['pelvis', 'head'].map((b) => drawn(her, b).sub(s.c.pos)));
    };
    intent.castHeld = true;
    her.play(0.7, FPS, watch);
    intent.castHeld = false;
    her.play(0.7, FPS, watch);
    for (const k of [0, 1])
      for (let i = 2; i < places.length; i++) {
        const [a, b, c] = [places[i - 2][k], places[i - 1][k], places[i][k]];
        expect(c.clone().add(a).addScaledVector(b, -2).length() * FPS * FPS).toBeLessThan(60);
      }
  });
});

describe('the crosshair', () => {
  it('has the lines of an ember where it really is after 14, 17 and 20 m', () => {
    const s = Sim.flat().place(0, 40, 0);
    s.c.fight.spell = 'ember';
    s.c.intent.castHeld = true;
    s.step(C.aim.hold + 0.05, (c) => {
      c.intent.look.set(0, 0, 1);
      c.intent.eye.copy(c.pos).add(new Vector3(-0.6, 1.5, -C.aimCamera.distance));
    });
    s.c.intent.attack = true;
    s.step(1 / 120);
    const from = s.c.fight.aiming.from.clone();
    const eye = from.z - PAST - C.aimCamera.distance;
    const [shot] = s.battle.shots;
    const seen: number[] = [];
    s.step(1.2, () => {
      const next = EMBER_RANGES[seen.length];
      if (next && shot.pos.z - from.z >= next) seen.push((from.y - shot.pos.y) / (shot.pos.z - eye));
    });
    expect(seen).toHaveLength(3);
    seen.forEach((slope, i) => expect(Math.abs(slope - drop(EMBER_RANGES[i]))).toBeLessThan(0.012));
  });

  it('opens up as a bolt charges, once more for gold, and closes in on somebody', () => {
    const aiming = { charge: 0, over: 0, foe: null };
    const ring = (now: object) => shapeOf({ spell: 'bolt', aiming: { ...aiming, ...now } } as never, 700);
    const [quick, full, gold] = [ring({}), ring({ charge: 1 }), ring({ charge: 1, over: 1 })];
    expect(full.ring).toBeGreaterThan(quick.ring);
    expect(gold.ring).toBeGreaterThan(full.ring);
    expect([quick.gems, gold.gems > 0]).toEqual([0, true]);
    expect(ring({ foe: {} }).line[0].distance).toBeLessThan(quick.line[0].distance);
  });
});
