import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { C, resetConfig } from '../src/config';
import type { Input } from '../src/core/input';
import { TICK } from '../src/core/loop';
import { DEG, angleTo, yawOf } from '../src/core/math';
import { RayHit } from '../src/physics/colliders';
import { LAP as PEAK_LAP, HIGH, SPOTS } from '../src/level/peak';
import { ARENA, LAP } from '../src/level/playground';
import { FollowCamera, lineTo } from '../src/render/camera';
import { Course } from '../src/sim/course';
import { Bot } from './bot';
import { fakePad, hands } from './hands';
import { peakSteps } from './peakBot';
import { Sim } from './sim';

beforeEach(resetConfig);
afterEach(() => vi.unstubAllGlobals());

const FRAME = 1 / 60;

/** Runs the lap at 60 frames per second and calls `each` once per frame. */
function lap(each: (s: Sim) => void): Sim {
  const s = Sim.playground();
  s.battle.fill({ ...ARENA, y: 0 });
  const course = new Course(LAP);
  s.place(-44, 0, -42, 0);
  const bot = new Bot(course);
  for (let i = 0; !course.last && s.t < 120; i++) {
    bot.drive(s.c, TICK);
    const seen = s.log.length;
    s.step(TICK);
    if (s.log.slice(seen).some((e) => e.type === 'hit')) course.strike();
    course.tick(s.c, TICK);
    if (i % 2 === 1) each(s);
  }
  return s;
}

describe('camera', () => {
  it('has the target of her aim right in the middle, while both of them run', () => {
    const { world } = Sim.flat();
    const cam = new FollowCamera();
    const input = { yaw: 0, pitch: 0, lookIdle: 0 } as Input;
    const subject = { pos: new Vector3(), vel: new Vector3(5, 0, 0), speed: 5, grounded: true, low: false, roll: 0, bounce: null, target: null, heavy: 0, aiming: true, charge: 0 };
    cam.snap(subject.pos);
    const chest = new Vector3();
    const line = new Vector3();
    let worst = 0;
    for (let i = 0; i < 240; i++) {
      subject.pos.x += 5 * FRAME;
      // From far away to right in front of her, across her way.
      chest.set(12 - i * 0.05, 1, 9 - i * 0.02);
      const to = chest.clone().sub(subject.pos);
      Object.assign(input, lineTo(to, cam.pivot));
      cam.update(subject, input, world, FRAME);
      cam.camera.updateMatrixWorld();
      cam.camera.getWorldDirection(line);
      const past = chest.clone().sub(cam.camera.position);
      if (i > 60 && to.length() > 2) worst = Math.max(worst, past.addScaledVector(line, -past.dot(line)).length());
    }
    expect(worst).toBeLessThan(0.05);
  });

  /** She has locked on to somebody `far` away, aims at them for a second and stops. Calls `each` with where her chest is in the picture. */
  function aimAt(far: number, side: number, speed: number, world: Sim['world'], each: (at: { x: number; y: number; ahead: number }, aiming: boolean) => void): void {
    const { input } = hands(fakePad());
    const { intent } = Sim.flat().c;
    const cam = new FollowCamera();
    const pos = new Vector3();
    const vel = new Vector3(speed, 0, 0);
    const foe = new Vector3(0, 0, far);
    input.yaw = side * 0.4;
    cam.snap(pos);
    cam.camera.aspect = 16 / 9;
    cam.camera.updateProjectionMatrix();
    cam.acquire();
    for (let i = -180; i < 180; i++) {
      const aiming = i >= 0 && i < 60;
      pos.addScaledVector(vel, FRAME);
      foe.x = pos.x;
      input.aiming = aiming;
      input.sample(intent, FRAME);
      const { yaw, pitch } = lineTo(foe.clone().setY(1.1).sub(pos), cam.pivot);
      input.lockOn(aiming ? foe : null, yaw, pitch, FRAME);
      cam.update({ pos, vel, speed, grounded: true, low: false, roll: 0, bounce: null, target: aiming ? null : foe, heavy: 0, aiming, charge: 0 }, input, world, FRAME);
      cam.camera.updateMatrixWorld();
      if (i < 0) continue;
      const chest = pos.clone().setY(1.1);
      const ahead = -chest.clone().applyMatrix4(cam.camera.matrixWorldInverse).z;
      const { x, y } = chest.project(cam.camera);
      each({ x, y, ahead }, aiming);
    }
  }

  it('keeps her in the picture on its way in to aim at a target and back out', () => {
    const { world } = Sim.flat();
    const worst: string[] = [];
    for (const speed of [0, 6])
      for (const far of [1.5, 5, 8, 14])
        for (const side of [1, -1])
          aimAt(far, side, speed, world, ({ x, y, ahead }, aiming) => {
            // It used to go past her when the target was far away, so that she was next to the picture or behind it.
            if (ahead < 1.6 || Math.abs(x) > 0.65 || Math.abs(y) > 0.65) worst.push(`${far} m, side ${side}, at ${speed} m/s, ${aiming ? 'in' : 'out'}: ${x.toFixed(2)} ${y.toFixed(2)}, ${ahead.toFixed(2)} m ahead`);
          });
    expect(worst).toEqual([]);
  });

  it('never gets in front of her with a wall at her back', () => {
    for (const gap of [0.6, 1.5, 3]) {
      const { world } = Sim.flat({ at: [0, 0, -gap - 0.5], size: [60, 6, 1] });
      for (const far of [5, 14]) aimAt(far, 1, 0, world, ({ ahead }) => expect(ahead).toBeGreaterThan(0.25));
    }
  });

  it('does not jump while the view turns, anywhere on the lap', () => {
    const spots: Vector3[] = [];
    let wait = 0;
    const { world } = lap((s) => {
      wait -= FRAME;
      if (wait > 0 || !s.c.ground.on) return;
      spots.push(s.c.pos.clone());
      wait = 0.5;
    });
    expect(spots.length).toBeGreaterThan(60);
    const worst: string[] = [];
    let far = 0;
    let frames = 0;
    for (const at of spots) {
      for (const pitch of [0.22, 0]) {
        const cam = new FollowCamera();
        const input = { yaw: -30 * DEG, pitch, lookIdle: 0 } as Input;
        const subject = { pos: at, vel: new Vector3(), speed: 0, grounded: true, low: false, roll: 0, bounce: null, target: null, heavy: 0, aiming: false, charge: 0 };
        cam.snap(at);
        for (let i = 0; i < 40; i++) cam.update(subject, input, world, FRAME);
        let last = 0;
        for (let i = -20; i < 240; i++) {
          input.yaw += 90 * DEG * FRAME;
          cam.update(subject, input, world, FRAME);
          const d = cam.camera.position.distanceTo(at);
          if (i > 0 && Math.abs(d - last) > 0.45) worst.push(`${at.toArray().map((v) => v.toFixed(0))} pitch ${pitch} at ${(i * 1.5 - 0).toFixed(0)}°: ${(d - last).toFixed(2)} m`);
          last = d;
          far += d;
          frames++;
        }
      }
    }
    if (process.env.CAM) process.stderr.write(`mean distance ${(far / frames).toFixed(2)}\n${worst.join('\n')}\n`);
    expect(worst).toEqual([]);
    // It does not hug her all the time either.
    expect(far / frames).toBeGreaterThan(C.camera.distance * 0.9);
  });

  it('follows the lap without jumping', () => {
    const cam = new FollowCamera();
    const input = { yaw: 0, pitch: 0.22, lookIdle: 99 } as Input;
    const last = new Vector3();
    const now = new Vector3();
    const worst: string[] = [];
    const sizes: number[] = [];
    let first = true;
    lap((s) => {
      const { c } = s;
      if (first) cam.snap(c.pos);
      cam.update({ pos: c.pos, vel: c.vel, speed: c.speed, grounded: c.ground.on, low: c.height < C.body.height, roll: 0, bounce: c.lastWall?.how === 'jumped' ? c.lastWall.normal : null, target: null, heavy: 0, aiming: false, charge: 0 }, input, s.world, FRAME);
      now.subVectors(cam.camera.position, c.pos);
      const jump = now.distanceTo(last);
      if (!first) {
        sizes.push(jump);
        if (jump > 1.2) worst.push(`${s.t.toFixed(2)} s, ${c.state} at ${c.pos.toArray().map((v) => v.toFixed(0))}: ${jump.toFixed(2)} m`);
      }
      last.copy(now);
      first = false;
    });
    if (process.env.CAM) process.stderr.write(`largest ${sizes.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([v, i]) => `${v.toFixed(2)} at ${(i * FRAME).toFixed(1)} s`).join(', ')}\nover .2: ${sizes.filter((v) => v > 0.2).length} over .3: ${sizes.filter((v) => v > 0.3).length}\n${worst.join('\n')}\n`);
    expect(worst).toEqual([]);
    expect(sizes.filter((v) => v > 0.55).length).toBeLessThan(3);
  });

  // A hand that leaves the mouse alone, one that turns it after her, and one that also swings it about.
  it.each(['rests', 'follows', 'swings'] as const)('stays out of the walls she runs on and turns with them, while the hand %s', (hand) => {
    const s = Sim.peak().place(SPOTS.start.x, HIGH.sprint, SPOTS.start.z - 6, 0);
    const course = new Course(PEAK_LAP);
    const bot = new Bot(course, peakSteps);
    const cam = new FollowCamera();
    const input = { yaw: 0, pitch: 0.22, lookIdle: 99 } as Input;
    cam.snap(s.c.pos);
    const hit = new RayHit();
    const before = new Vector3();
    const speed = new Vector3();
    const now = new Vector3();
    const wrong: string[] = [];
    let walls = 0;
    let bend = 0;
    for (let f = 0; f < 27.5 / FRAME; f++) {
      for (let k = 0; k < 2; k++) {
        bot.drive(s.c, TICK);
        s.battle.tick(TICK);
        course.tick(s.c, TICK);
      }
      const { c } = s;
      c.events.length = 0;
      const way = yawOf(c.vel.x, c.vel.z);
      if (hand === 'rests') input.lookIdle += FRAME;
      else {
        input.yaw += angleTo(input.yaw, way) * (1 - 2 ** (-FRAME / 0.35)) + (hand === 'swings' ? Math.cos(f / 14) * 0.06 : 0);
        input.lookIdle = 0;
      }
      const run = c.state === 'wall' && c.wall!.run;
      cam.update({ pos: c.pos, vel: c.vel, speed: c.speed, grounded: c.ground.on, low: c.height < C.body.height, roll: 0, wall: run ? c.wall : null, bounce: c.lastWall?.how === 'jumped' ? c.lastWall.normal : null, target: null, heavy: 0, aiming: false, charge: 0 }, input, s.world, FRAME);
      const eye = cam.camera.position;
      now.subVectors(eye, before).multiplyScalar(1 / FRAME);
      const jerk = now.distanceTo(speed) / FRAME;
      before.copy(eye);
      speed.copy(now);
      if (f * FRAME < 18.5) continue;
      const when = `${(f * FRAME).toFixed(2)} s, ${c.state}`;
      const near = s.world.distance(eye, 1);
      if (near < 0.17) wrong.push(`${when}: ${near.toFixed(2)} m from a wall`);
      now.copy(c.pos).setY(c.pos.y + 1.3);
      const far = now.distanceTo(eye);
      if (far < 1.8) wrong.push(`${when}: only ${far.toFixed(2)} m from her`);
      if (s.world.raycast(now, eye.clone().sub(now).normalize(), far, hit)) wrong.push(`${when}: something is in front of her`);
      if (!run) continue;
      walls++;
      if (hand !== 'swings' && jerk > 700) wrong.push(`${when}: jumps, ${jerk.toFixed(0)} m/s²`);
      if (c.time < 0.5) continue;
      bend++;
      const off = Math.abs(angleTo(input.yaw, way)) / DEG;
      if (hand !== 'swings' && off > 8) wrong.push(`${when}: looks ${off.toFixed(0)}° past her way`);
    }
    expect(walls).toBeGreaterThan(100);
    expect(bend).toBeGreaterThan(60);
    expect(wrong).toEqual([]);
  });
});
