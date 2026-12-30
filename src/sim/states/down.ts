import { C } from '../../config';
import { approach } from '../../core/math';
import type { Character, State } from '../character';
import { stick } from './ground';

/** Slows a sliding body. Returns false once she is off the ground. */
function slide(c: Character, dt: number, friction: number): boolean {
  const s = c.speed;
  const k = s > 1e-4 ? approach(s, 0, friction * dt) / s : 0;
  c.vel.x *= k;
  c.vel.z *= k;
  c.face(c.yaw, dt);
  const grade = c.grade();
  c.move(dt, 1 / Math.sqrt(1 + grade * grade));
  return stick(c, grade);
}

/** Staggers back from a hit, still on her feet. */
export const hurt: State = {
  enter(c) {
    c.fight.cast = null;
    c.fight.charge = 0;
    c.fight.dropCombo();
  },
  tick(c, dt) {
    if (!slide(c, dt, C.kestrel.skid)) return;
    const f = c.fight;
    if (c.time < (f.staggered ? C.guard.stagger : C.kestrel.hurt)) return;
    if (f.staggered) f.guard = C.guard.strength;
    f.staggered = false;
    c.go('ground');
  },
};

/** Off her feet. The animation layer runs a ragdoll here, this only decides where the body goes. */
export const down: State = {
  enter(c) {
    const f = c.fight;
    f.cast = null;
    f.charge = 0;
    f.staggered = false;
    f.dropCombo();
    if (c.vel.y > 0) c.ground.on = false;
    c.peakY = c.pos.y;
  },
  tick(c, dt) {
    const f = c.fight;
    if (!c.ground.on) {
      c.vel.y = Math.max(-C.gravity.terminal, c.vel.y - C.ragdoll.gravity * dt);
      c.move(dt);
      c.peakY = Math.max(c.peakY, c.pos.y);
      if (c.vel.y <= 0 && c.probeGround(C.body.step + 0.02, 0.02)) {
        c.pos.y = c.ground.y;
        c.vel.y = 0;
        c.ground.on = true;
        // Time on the ground counts from the landing.
        c.time = 0;
      }
      return;
    }
    if (!slideDown(c, dt)) return;
    if (c.speed > 0.6 || c.time < C.kestrel.down * (f.beaten ? 2.4 : 1)) return;
    f.recover();
    c.events.push({ type: 'rise' });
    c.go('rise');
  },
};

function slideDown(c: Character, dt: number): boolean {
  const s = c.speed;
  const k = s > 1e-4 ? approach(s, 0, C.kestrel.skidDown * dt) / s : 0;
  c.vel.x *= k;
  c.vel.z *= k;
  const grade = c.grade();
  c.move(dt, 1 / Math.sqrt(1 + grade * grade));
  if (c.probeGround(C.body.step, C.body.snap)) {
    c.pos.y = c.ground.y;
    return true;
  }
  // Slid over an edge, so she keeps falling as she is.
  c.ground.on = false;
  c.vel.y = 0;
  return false;
}

export const rise: State = {
  tick(c, dt) {
    if (!slide(c, dt, C.kestrel.skid)) return;
    if (c.time >= C.kestrel.rise) c.go('ground');
  },
};
