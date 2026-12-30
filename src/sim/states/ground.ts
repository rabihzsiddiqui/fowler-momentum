import { C } from '../../config';
import { lerp, saturate, yawOf } from '../../core/math';
import type { Character, State } from '../character';
import { groundTricks } from './tricks';

/** Standing, running and sprinting. */
export const ground: State = {
  enter(c) {
    c.airJumps = C.jump.airJumps;
    c.jumped = false;
  },

  tick(c, dt) {
    if (groundTricks(c, c.jumpBuffer > 0)) return;
    if (c.jumpBuffer > 0) {
      c.go('squat');
      return;
    }
    if (c.crouchBuffer > 0) {
      c.go(c.speed > C.slide.minSpeed ? 'slide' : 'roll');
      return;
    }
    groundMove(c, dt);
  },
};

/** Shared by every state that keeps running on its feet. Returns false once she has left the ground. */
export function groundMove(c: Character, dt: number): boolean {
  const { move, sprint } = c.intent;
  c.sprinting = sprint && move.lengthSq() > 0.25;

  const fast = saturate((c.speed - C.run.speed) / Math.max(0.1, C.sprint.speed - C.run.speed));
  const accel = c.speed < C.run.speed ? C.run.accel : C.sprint.accel;
  c.steer(dt, c.topSpeed(), lerp(C.run.turnRate, C.run.turnRateSprint, fast), accel, C.run.decel);

  if (c.speed > 1 && !c.pivoting) c.face(yawOf(c.vel.x, c.vel.z), dt);
  else if (move.lengthSq() > 0.01) c.face(yawOf(move.x, move.z), dt, C.run.facingHalflife * 1.6);
  else c.face(c.yaw, dt);

  // Speed is measured along the slope, so ramps do not make her faster over ground.
  const grade = c.grade();
  c.move(dt, 1 / Math.sqrt(1 + grade * grade));
  return stick(c, grade);
}

/** Follows the ground down steps and slopes, or lets go at an edge. */
export function stick(c: Character, grade: number): boolean {
  if (c.probeGround(C.body.step, C.body.snap)) {
    c.pos.y = c.ground.y;
    return true;
  }
  c.ground.on = false;
  c.vel.y = Math.max(0, grade) * c.speed;
  c.jumped = false;
  c.peakY = c.pos.y;
  c.go('air');
  return false;
}
