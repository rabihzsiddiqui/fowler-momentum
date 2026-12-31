import { C } from '../../config';
import { lerp, saturate, yawOf } from '../../core/math';
import type { Character, State } from '../character';
import type { Foe } from '../combat/foe';
import { canStand } from '../probes';
import { tryDodge } from './strike';
import { groundTricks } from './tricks';

/** Standing, running and sprinting. */
export const ground: State = {
  enter(c) {
    c.airJumps = C.jump.airJumps;
    c.jumped = false;
  },

  tick(c, dt) {
    const f = c.fight;
    if (f.aiming.on) return aimed(c, dt);
    if (f.attackBuffer > 0) return f.attack(c);
    if (f.style === 'lock' && c.intent.guardHeld && !f.cast) return c.go('guard');
    if (f.style === 'lock' && f.held > C.heavy.hold && !f.cast) return c.go('charge');
    const foe = f.engaged(c);
    if (foe) {
      if (tryDodge(c)) return;
      if (c.jumpBuffer > 0) return c.go('squat');
      strafe(c, dt, C.lock.speed * (f.cast ? C.cast.move : 1), foe);
      return;
    }
    // She ducks while the button makes up its mind, so a beam can already be over her.
    if (c.low === 'wait' && !canStand(c)) return c.go('slide');
    if (groundTricks(c, c.jumpBuffer > 0)) return;
    if (c.jumpBuffer > 0) {
      c.go('squat');
      return;
    }
    if (c.goLow()) return;
    groundMove(c, dt);
  },
};

/** With her hand raised she walks any way and looks where the camera does. A roll, a slide or a jump still work. */
function aimed(c: Character, dt: number): void {
  if (c.low === 'wait' && !canStand(c)) return c.go('slide');
  if (c.jumpBuffer > 0) return c.go('squat');
  if (c.goLow()) return;
  strafe(c, dt, C.aim.speed, null, C.aim.facing);
}

/** Shared by every state that keeps running on its feet. Returns false once she has left the ground. */
export function groundMove(c: Character, dt: number): boolean {
  const { move, sprint } = c.intent;
  c.sprinting = sprint && move.lengthSq() > 0.25 && !c.fight.cast;

  const fast = saturate((c.speed - C.run.speed) / Math.max(0.1, C.sprint.speed - C.run.speed));
  const accel = c.speed < C.run.speed ? C.run.accel : C.sprint.accel;
  c.steer(dt, c.topSpeed() * (c.fight.cast ? C.cast.move : 1), lerp(C.run.turnRate, C.run.turnRateSprint, fast), accel, C.run.decel);

  if (c.speed > 1 && !c.pivoting) c.face(yawOf(c.vel.x, c.vel.z), dt);
  else if (move.lengthSq() > 0.01) c.face(yawOf(move.x, move.z), dt, C.run.facingHalflife * 1.6);
  else c.face(c.yaw, dt);

  // Speed is measured along the slope, so ramps do not make her faster over ground.
  const grade = c.grade();
  c.move(dt, 1 / Math.sqrt(1 + grade * grade));
  return stick(c, grade);
}

/** Moves any way while she keeps facing `foe`, or where the camera looks. The baked side and back runs belong to this. */
export function strafe(c: Character, dt: number, top: number, foe: Foe | null, facing: number = C.lock.facing): boolean {
  const { move, lookYaw } = c.intent;
  c.sprinting = c.pivoting = false;
  const dx = move.x * top - c.vel.x;
  const dz = move.z * top - c.vel.z;
  const d = Math.hypot(dx, dz);
  const k = d < 1e-6 ? 0 : Math.min(1, (C.lock.accel * dt) / d);
  c.vel.x += dx * k;
  c.vel.z += dz * k;
  c.face(foe ? c.fight.bearing(c, foe) : lookYaw, dt, facing);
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
