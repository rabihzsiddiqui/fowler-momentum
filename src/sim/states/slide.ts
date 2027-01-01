import { C } from '../../config';
import { DEG, clamp, angleTo, yawOf } from '../../core/math';
import type { Character, State } from '../character';
import { canStand } from '../probes';
import { stick } from './ground';

/** Low and fast. Slopes feed it, friction ends it, and she stays down while there is no room above. */
export const slide: State = {
  enter(c, from) {
    const speed = c.speed;
    // A slide that a kick interrupted just goes on.
    if (speed < C.slide.maxBoost && from !== 'rush') {
      const k = Math.min(C.slide.maxBoost, speed + C.slide.boost) / Math.max(speed, 0.1);
      c.vel.x *= k;
      c.vel.z *= k;
    }
    c.pivoting = false;
    c.crouchBuffer = 0;
  },

  tick(c, dt) {
    const room = canStand(c);
    const f = c.fight;
    if (f.attackBuffer > 0) {
      if (room || f.arms !== 'sword') return f.startRush(c, 'slide');
      // The sword takes her up onto her feet, so it waits for the end of a beam.
      f.attackBuffer = Math.max(f.attackBuffer, dt * 1.5);
    }
    if (!glide(c, dt) || !room) return;
    if (c.jumpBuffer > 0) c.go('squat');
    else if (c.speed < C.slide.endSpeed || (!c.intent.crouchHeld && c.time > C.slide.minTime)) c.go('ground');
  },
};

/** Moves her along the ground on her back, steered by the player or straight along `towards`. Returns false once she has left the ground. */
export function glide(c: Character, dt: number, towards: number | null = null): boolean {
  const cfg = C.slide;
  const { move } = c.intent;
  const grade = c.grade();
  let speed = c.speed;
  let heading = towards ?? (speed > 0.05 ? yawOf(c.vel.x, c.vel.z) : c.yaw);
  if (towards === null && move.lengthSq() > 0.05) heading += clamp(angleTo(heading, yawOf(move.x, move.z)), -cfg.turnRate * DEG * dt, cfg.turnRate * DEG * dt);
  speed += (-grade * cfg.slope - cfg.friction) * dt;
  if (!canStand(c)) speed = Math.max(speed, cfg.crawl);
  speed = Math.max(0, speed);
  c.vel.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed);
  c.face(heading, dt);
  c.move(dt, 1 / Math.sqrt(1 + grade * grade));
  return stick(c, grade);
}
