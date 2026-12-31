import { beforeEach, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Animator } from '../src/anim/animator';
import { C, resetConfig } from '../src/config';
import { TICK } from '../src/core/loop';
import { View } from '../src/sim/view';
import { readModel } from './her';
import { Sim } from './sim';

beforeEach(resetConfig);

describe('over and onto low things at a sprint', () => {
  it.each([
    ['a wall', 1, 0.5],
    ['a rail', 0.98, 0.12],
    ['a thick block', 1.05, 1.3],
    ['the edge of a terrace', 0.95, 12],
  ])('keeps her speed over %s, and her hips and her hand do not jerk', async (_name, height, depth) => {
    const s = Sim.flat({ at: [0, 0, 14 + depth / 2], size: [8, height, depth] });
    const her = new Animator(await readModel());
    const view = new View();
    s.place(0, 0, -16).move(0, true);
    const { b } = her.sk;
    const hips = new Vector3();
    const last = new Vector3();
    const speed = new Vector3();
    const now = new Vector3();
    let slowest = Infinity;
    let jerk = 0;
    let held = 0;
    let landing = 1;
    let slip = 0;
    let past = 0;
    for (let f = 0; f < 240 && past < 0.3; f++) {
      const seen = s.log.length;
      s.step(TICK * 2);
      view.update(s.c, 1);
      her.update(s.c, view, s.log.slice(seen), s.world, 1 / 60);
      her.rig.object.updateMatrixWorld(true);
      her.rig.bones[b.pelvis]!.getWorldPosition(hips);
      now.subVectors(hips, last).multiplyScalar(60);
      if (s.all('trick').length) {
        past += s.c.state === 'trick' ? 0 : 1 / 60;
        slowest = Math.min(slowest, s.c.speed, Math.hypot(now.x, now.z));
        jerk = Math.max(jerk, now.distanceTo(speed) * 60);
        for (const k of [0, 1] as const) {
          if (her.plants.hands[k].weight < 0.99) continue;
          // It lands right on the stone. At this speed the arm is long enough for a moment only, then the hand peels off.
          if (!held++) landing = her.plants.error[k];
          slip = Math.max(slip, her.plants.error[k]);
        }
      }
      speed.copy(now);
      last.copy(hips);
    }
    expect(s.all('trick').map((e) => e.kind)).toHaveLength(1);
    expect(slowest).toBeGreaterThan(C.sprint.speed * 0.9);
    expect(jerk).toBeLessThan(150);
    expect(held).toBeGreaterThan(2);
    expect(landing).toBeLessThan(0.01);
    expect(slip).toBeLessThan(0.08);
  });
});
