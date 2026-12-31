import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { KestrelData } from '../src/anim/kestrel';
import { DEG, angleTo } from '../src/core/math';
import { Her, readModel } from './her';
import { Sim } from './sim';

let data: KestrelData;
beforeAll(async () => {
  data = await readModel();
});

/** Running straight ahead, for long enough that every spring has settled. */
function running(sprint = false, fps = 60) {
  const sim = Sim.flat().place(0, 0, -150);
  const her = new Her(data, sim);
  sim.move(0, sprint);
  her.play(1.5, fps);
  return { sim, her, look: () => look(her) };
}

/** Which way her face points in the world, in degrees. */
function look({ animator: { model, rotation, sk } }: Her): { left: number; down: number; tilt: number } {
  const ahead = new Vector3(0, 0, 1).applyQuaternion(model.rot[sk.b.head]).applyQuaternion(rotation);
  const side = new Vector3(1, 0, 0).applyQuaternion(model.rot[sk.b.head]).applyQuaternion(rotation);
  return { left: Math.atan2(ahead.x, ahead.z) / DEG, down: -Math.asin(ahead.y) / DEG, tilt: Math.asin(side.y) / DEG };
}
const range = (all: number[]) => Math.max(...all) - Math.min(...all);
const mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / all.length;

describe('Her head in a run', () => {
  it('moves with every stride and still looks where she runs', () => {
    for (const sprint of [false, true]) {
      const { her, look } = running(sprint);
      const all: ReturnType<typeof look>[] = [];
      const gaze: number[] = [];
      her.play(2, 60, () => {
        all.push(look());
        gaze.push(look().left + her.animator.gaze.eyes / DEG);
      });
      const left = all.map((a) => a.left);
      expect(range(left)).toBeGreaterThan(9);
      expect(range(left)).toBeLessThan(26);
      expect(Math.abs(mean(left))).toBeLessThan(3);
      expect(range(all.map((a) => a.down))).toBeGreaterThan(5);
      expect(range(all.map((a) => a.down))).toBeLessThan(13);
      expect(range(all.map((a) => a.tilt))).toBeLessThan(20);
      // Her eyes stay on the way.
      expect(range(gaze)).toBeLessThan(range(left) * 0.4);
    }
  });

  it('turns before her body does, and does not look past the new way', () => {
    for (const sprint of [false, true]) {
      for (const angle of [90, -90, -130]) {
        const { sim, her, look } = running(sprint);
        sim.move(angle, sprint);
        const side = Math.sign(angle);
        let quarter = 0;
        let eyes = 0;
        let past = 0;
        her.play(1, 60, () => {
          const body = (sim.c.yaw / DEG) * side;
          const head = body + (angleTo(sim.c.yaw, look().left * DEG) / DEG) * side;
          if (!eyes) eyes = her.animator.gaze.eyes * side;
          if (!quarter && body > Math.abs(angle) / 4) quarter = head - body;
          past = Math.max(past, head - Math.abs(angle));
        });
        expect(eyes).toBeGreaterThan(2 * DEG);
        // Past a right angle her whole body whips round, so there is less time to be ahead of it.
        expect(quarter).toBeGreaterThan(Math.abs(angle) > 90 ? 4 : 15);
        // No more than it sways anyway
        expect(past).toBeLessThan(14);
      }
    }
  }, 20_000);

  it('looks into a long curve', () => {
    for (const side of [1, -1]) {
      const { sim, her, look } = running();
      const off: number[] = [];
      let a = 0;
      her.play(2, 60, () => {
        sim.move((a += (side * 90) / 60));
        off.push(angleTo(sim.c.yaw, look().left * DEG) / DEG);
      });
      expect(mean(off.slice(60)) * side).toBeGreaterThan(8);
    }
  });

  it('never jerks, whatever she does', () => {
    for (const fps of [60, 144]) {
      const { sim, her, look } = running(false, fps);
      const v = new Vector3();
      let before: Vector3 | null = null;
      let speed: Vector3 | null = null;
      let worst = 0;
      const each = () => {
        const { left, down, tilt } = look();
        const now = new Vector3(left, down, tilt);
        if (before) {
          v.subVectors(now, before);
          v.x = angleTo(before.x * DEG, now.x * DEG) / DEG;
          v.multiplyScalar(fps);
          if (speed) worst = Math.max(worst, v.distanceTo(speed) * fps);
          speed = (speed ?? new Vector3()).copy(v);
        }
        before = now;
      };
      her.play(1, fps, each);
      sim.move(90, true);
      her.play(0.6, fps, each);
      sim.move(-60, false);
      her.play(0.6, fps, each);
      sim.move(null);
      her.play(0.6, fps, each);
      expect(worst).toBeLessThan(40000);
    }
  });

  it('is the same at every frame rate', () => {
    const at = [60, 144].map((fps) => {
      const { sim, her, look } = running(false, fps);
      sim.move(90);
      return [0.1, 0.1, 0.3].map((t) => (her.play(t, fps), look().left));
    });
    at[0].forEach((x, i) => expect(Math.abs(x - at[1][i])).toBeLessThan(6));
  });

  it('is left alone while she stands, and stays on whoever she fights', () => {
    const { sim, her } = running();
    sim.move(null);
    her.play(1, 60);
    expect(her.animator.gaze.weight * her.animator.gait.run).toBeLessThan(0.02);
    expect(Math.abs(her.animator.gaze.eyes)).toBeLessThan(0.02);

    const fight = Sim.flat().place(0, 0, 0);
    fight.foe('brute', 0, 9);
    const other = new Her(data, fight);
    fight.lock();
    fight.move(90);
    const off: number[] = [];
    other.play(1, 60, () => off.push(Math.abs(angleTo(fight.c.yaw, look(other).left * DEG)) / DEG));
    expect(Math.max(...off)).toBeLessThan(18);
  });
});
