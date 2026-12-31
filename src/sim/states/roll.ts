import { C } from '../../config';
import { DEG, angleTo, clamp, smoothstep, yawOf } from '../../core/math';
import type { State } from '../character';
import { canStand } from '../probes';
import { stick } from './ground';

/** Out of a run or a big landing, or towards somebody she is locked onto. */
export const roll: State = {
  enter(c) {
    const { move } = c.intent;
    if (move.lengthSq() > 0.05) {
      const yaw = yawOf(move.x, move.z);
      // Turning on the spot costs what does not go the new way.
      const speed = Math.max(c.vel.x * Math.sin(yaw) + c.vel.z * Math.cos(yaw), C.roll.speed);
      c.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    } else {
      const speed = Math.max(c.speed, C.roll.speed * 0.62);
      c.vel.set(Math.sin(c.yaw) * speed, 0, Math.cos(c.yaw) * speed);
    }
    c.rolling = c.pace = c.speed;
    c.pivoting = false;
    c.crouchBuffer = 0;
  },

  tick(c, dt) {
    const cfg = C.roll;
    const { move } = c.intent;
    const f = c.fight;
    let heading = c.speed > 0.05 ? yawOf(c.vel.x, c.vel.z) : c.yaw;
    if (move.lengthSq() > 0.05) heading += clamp(angleTo(heading, yawOf(move.x, move.z)), -cfg.turnRate * DEG * dt, cfg.turnRate * DEG * dt);
    // The ground brakes her while she is on it, and her legs push her back up to speed. Out of a sprint she keeps most of it.
    const u = c.time / cfg.time;
    const steering = move.lengthSq() > 0.05;
    const floor = steering ? Math.max(C.run.speed * 0.9, c.rolling * cfg.carry) : 1.5;
    c.pace += (floor - c.pace) * Math.min(1, dt * 3);
    if (steering) c.pace = Math.max(c.pace, floor * 0.8);
    const speed = c.pace * (1 - cfg.dip * smoothstep(0.2, 0.42, u) * (1 - smoothstep(0.62, 0.95, u)));
    c.vel.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed);
    c.face(heading, dt);
    const grade = c.grade();
    c.move(dt, 1 / Math.sqrt(1 + grade * grade));
    if (!stick(c, grade)) return;

    if (f.attackBuffer > 0) {
      // The press waits until she is far enough around. A blade comes out of the end of the roll.
      if (u > 0.5 && canStand(c)) {
        // The blow goes on with the speed of the roll, which she takes up again as she comes off the ground.
        const braked = c.speed / Math.max(c.pace, 0.01);
        c.vel.multiplyScalar(1 / Math.max(braked, 0.1));
        f.startRush(c, 'spring', f.arms === 'hands' ? 0 : (1 - u) * cfg.time + C.momentum.late);
        c.vel.multiplyScalar(braked);
        return;
      }
      f.attackBuffer = Math.max(f.attackBuffer, dt * 1.5);
    }
    if (u > 0.78 && c.jumpBuffer > 0 && canStand(c)) c.go('squat');
    else if (u >= 1) c.go(canStand(c) ? 'ground' : 'slide');
  },
};
