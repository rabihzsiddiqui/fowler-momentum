import { C } from '../../config';
import { DEG, clamp, angleTo, yawOf } from '../../core/math';
import type { State } from '../character';
import { canStand } from '../probes';
import { stick } from './ground';

/** Low and fast. Slopes feed it, friction ends it, and she stays down while there is no room above. */
export const slide: State = {
  enter(c) {
    const speed = c.speed;
    if (speed < C.slide.maxBoost) {
      const k = Math.min(C.slide.maxBoost, speed + C.slide.boost) / Math.max(speed, 0.1);
      c.vel.x *= k;
      c.vel.z *= k;
    }
    c.pivoting = false;
    c.crouchBuffer = 0;
  },

  tick(c, dt) {
    const cfg = C.slide;
    const { move, crouchHeld } = c.intent;
    const grade = c.grade();
    let speed = c.speed;
    let heading = c.speed > 0.05 ? yawOf(c.vel.x, c.vel.z) : c.yaw;
    if (move.lengthSq() > 0.05) heading += clamp(angleTo(heading, yawOf(move.x, move.z)), -cfg.turnRate * DEG * dt, cfg.turnRate * DEG * dt);
    speed += (-grade * cfg.slope - cfg.friction) * dt;

    const room = canStand(c);
    if (!room) speed = Math.max(speed, cfg.crawl);
    speed = Math.max(0, speed);
    c.vel.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed);
    c.face(heading, dt);
    c.move(dt, 1 / Math.sqrt(1 + grade * grade));
    if (!stick(c, grade)) return;

    if (!room) return;
    if (c.jumpBuffer > 0) c.go('squat');
    else if (speed < cfg.endSpeed || (!crouchHeld && c.time > cfg.minTime)) c.go('ground');
  },
};
