import { C } from '../../config';
import { DEG, angleTo, clamp, lerp, yawOf } from '../../core/math';
import type { State } from '../character';
import { canStand } from '../probes';
import { stick } from './ground';

/** Out of a big landing, or from a standstill to get out of the way. */
export const roll: State = {
  enter(c) {
    const { move } = c.intent;
    if (move.lengthSq() > 0.05) {
      const yaw = yawOf(move.x, move.z);
      const speed = Math.max(c.speed, C.roll.speed);
      c.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    } else {
      const speed = Math.max(c.speed, C.roll.speed * 0.62);
      c.vel.set(Math.sin(c.yaw) * speed, 0, Math.cos(c.yaw) * speed);
    }
    c.pivoting = false;
    c.crouchBuffer = 0;
  },

  tick(c, dt) {
    const cfg = C.roll;
    const { move } = c.intent;
    const f = c.fight;
    let heading = c.speed > 0.05 ? yawOf(c.vel.x, c.vel.z) : c.yaw;
    if (move.lengthSq() > 0.05) heading += clamp(angleTo(heading, yawOf(move.x, move.z)), -cfg.turnRate * DEG * dt, cfg.turnRate * DEG * dt);
    // Slows a little while she is upside down and leaves at run speed.
    const u = c.time / cfg.time;
    const floor = move.lengthSq() > 0.05 ? C.run.speed * 0.9 : 1.5;
    const speed = Math.max(lerp(c.speed, floor, dt * 3), u > 0.6 && move.lengthSq() < 0.05 ? 0 : floor * 0.8);
    c.vel.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed);
    c.face(heading, dt);
    const grade = c.grade();
    c.move(dt, 1 / Math.sqrt(1 + grade * grade));
    if (!stick(c, grade)) return;

    if (f.attackBuffer > 0 && f.style === 'light') {
      // The press waits until she is far enough around.
      if (u > 0.5 && canStand(c)) return f.startRush(c, 'spring');
      f.attackBuffer = Math.max(f.attackBuffer, dt * 1.5);
    }
    if (u > 0.78 && c.jumpBuffer > 0 && canStand(c)) c.go('squat');
    else if (u >= 1) c.go(canStand(c) ? 'ground' : 'slide');
  },
};
