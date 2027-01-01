import { C } from '../../config';
import { approach, hermiteVelocity, yawOf } from '../../core/math';
import type { Character, State } from '../character';
import { stick, strafe } from './ground';

/** One strike with a blade, fist or foot: wind-up, a short active window, then recovery. */
export const strike: State = {
  tick(c, dt) {
    const f = c.fight;
    const s = f.strike!;
    const p = f.path;
    const t = c.time;

    if (t < p.time) {
      const u = Math.max(0, t - dt / 2) / p.time;
      c.vel.x = hermiteVelocity(p.from.x, p.speed.x, p.to.x, 0, p.time, u);
      c.vel.z = hermiteVelocity(p.from.z, p.speed.z, p.to.z, 0, p.time, u);
    } else {
      c.vel.x = approach(c.vel.x, 0, 60 * dt);
      c.vel.z = approach(c.vel.z, 0, 60 * dt);
    }
    c.face(p.yaw, dt, t < s.startup ? 0.03 : 0.06);
    const grade = c.grade();
    c.move(dt, 1 / Math.sqrt(1 + grade * grade));
    if (!stick(c, grade)) return;

    if (t >= s.startup && t - dt < s.startup) c.events.push({ type: 'swing', strike: s });
    if (t >= s.startup && t < s.startup + s.active) f.sweep();

    // Nothing gets her out of a strike before its recovery.
    const rest = t - s.startup - s.active;
    if (rest < 0) return;
    if (tryDodge(c)) return;
    if (rest >= s.chain) {
      if (f.attackBuffer > 0) return f.startStrike(c);
      if (f.style === 'lock' && s.series !== 'heavy' && f.held > C.heavy.hold) return c.go('charge');
    }
    // A strike out of a run goes on into the run while the player keeps steering.
    const run = p.speed.length();
    if (!(f.target && f.style === 'lock') && s.series !== 'heavy' && run > C.run.speed * 0.6 && c.intent.move.lengthSq() > 0.05 && rest >= Math.max(s.chain, s.recovery * 0.5)) {
      f.sinceFight = 0;
      c.vel.x = Math.sin(p.yaw) * run * C.combo.leave;
      c.vel.z = Math.cos(p.yaw) * run * C.combo.leave;
      return c.go('ground');
    }
    if (rest >= s.recovery) {
      f.sinceFight = 0;
      c.go('ground');
    }
  },
};

/** Holding attack: she keeps the target in front of her and gathers light in the blades. */
export const charge: State = {
  enter(c) {
    c.fight.charge = 0;
    c.events.push({ type: 'charge' });
  },
  tick(c, dt) {
    const f = c.fight;
    const was = f.charge;
    f.charge = Math.min(1, f.charge + dt / Math.max(C.heavy.charge, 0.01));
    if (was < 1 && f.charge >= 1) c.events.push({ type: 'charged' });
    f.sinceFight = 0;
    if (!strafe(c, dt, C.heavy.move, f.threat(c))) return;
    if (tryDodge(c)) return;
    if (c.intent.guardHeld) return c.go('guard');
    if (!c.intent.attackHeld) f.startHeavy(c);
  },
};

/** Weapon up behind a ward. Slow, and only good against what comes from the front. */
export const guard: State = {
  enter(c) {
    c.events.push({ type: 'guard', what: 'up', at: c.pos.clone() });
    c.fight.dropCombo();
  },
  tick(c, dt) {
    const f = c.fight;
    f.sinceFight = 0;
    if (!strafe(c, dt, C.guard.speed, f.threat(c))) return;
    if (tryDodge(c)) return;
    if (f.attackBuffer > 0) return f.startStrike(c);
    if (!c.intent.guardHeld) c.go('ground');
  },
};

/** Side hops and backflips while locked on. Unlocked, crouch rolls instead if she is fast enough. Returns true once she is on her way. */
export function tryDodge(c: Character): boolean {
  const f = c.fight;
  const { target } = f;
  if (!target) {
    if (c.crouchBuffer <= 0 || !c.canRoll) return false;
    f.dropCombo();
    c.go('roll');
    return true;
  }
  const jump = c.jumpBuffer > 0;
  if (!jump && c.crouchBuffer <= 0) return false;
  const d = f.heading(c, f.bearing(c, target));
  if (d === 'forward' || (jump && d === 'none')) {
    if (jump) return false;
    f.dropCombo();
    c.go('roll');
    return true;
  }
  f.dodge = d === 'left' ? 1 : d === 'right' ? -1 : 0;
  f.dropCombo();
  c.jumpBuffer = c.crouchBuffer = 0;
  c.go('dodge');
  return true;
}

export const dodge: State = {
  enter(c) {
    const f = c.fight;
    f.cast = null;
    f.sinceFight = 0;
    c.ground.on = false;
    c.jumped = false;
    c.peakY = c.pos.y;
    c.setFacing(f.target ? f.bearing(c, f.target) : c.yaw);
    c.events.push({ type: 'dodge', side: f.dodge });
  },
  tick(c, dt) {
    const f = c.fight;
    const back = f.dodge === 0;
    const cfg = C.dodge;
    const time = back ? cfg.backTime : cfg.sideTime;
    const far = back ? cfg.back : cfg.side;
    const height = back ? cfg.backHeight : cfg.sideHeight;
    const u = Math.min(1, (c.time - dt / 2) / time);
    const yaw = f.target ? f.bearing(c, f.target) : c.yaw;
    c.face(yaw, dt, 0.03);
    // Quick to leave, slower to arrive.
    const speed = (far / time) * (1.35 - 0.7 * u);
    const dx = back ? -Math.sin(yaw) : Math.cos(yaw) * f.dodge;
    const dz = back ? -Math.cos(yaw) : -Math.sin(yaw) * f.dodge;
    c.vel.set(dx * speed, ((4 * height) / time) * (1 - 2 * u), dz * speed);
    c.move(dt);
    c.peakY = Math.max(c.peakY, c.pos.y);
    if (u > 0.5 && c.probeGround(C.body.step + 0.02, 0.02)) return touch(c);
    if (c.time < time) return;
    if (c.probeGround(C.body.step, C.body.snap)) touch(c);
    else c.go('air');
  },
};

function touch(c: Character): void {
  c.vel.y = -3;
  c.land();
  c.vel.x *= 0.35;
  c.vel.z *= 0.35;
}

/** Blades first, out of a jump. Commits her until the landing is over. */
export const dive: State = {
  enter(c) {
    const f = c.fight;
    f.attackBuffer = 0;
    f.sinceFight = 0;
    f.landed = -1;
    c.ground.on = false;
    c.events.push({ type: 'dive', landed: false });
  },
  tick(c, dt) {
    const f = c.fight;
    const hands = f.arms === 'hands';
    const cfg = hands ? C.heelDrop : C.dive;
    if (f.landed >= 0) {
      f.landed += dt;
      f.sinceFight = 0;
      c.vel.x = approach(c.vel.x, 0, 50 * dt);
      c.vel.z = approach(c.vel.z, 0, 50 * dt);
      c.move(dt);
      if (!stick(c, c.grade())) return;
      // Bare-handed she is on her way again sooner.
      if (hands && f.landed > cfg.recovery * 0.5 && c.intent.move.lengthSq() > 0.05) {
        c.vel.set(c.intent.move.x, 0, c.intent.move.z).multiplyScalar(C.run.speed * 0.6);
        return c.go('ground');
      }
      if (f.landed >= cfg.recovery) c.go('ground');
      else if (f.landed > cfg.recovery * 0.5) tryDodge(c);
      return;
    }
    const foe = f.aim(c, 7);
    const yaw = foe ? f.bearing(c, foe) : c.speed > 1 ? yawOf(c.vel.x, c.vel.z) : c.yaw;
    c.face(yaw, dt, 0.035);
    // Bare hands take the speed of the run along.
    const most = hands ? Math.max(cfg.forward, Math.min(c.speed, C.momentum.fly)) : cfg.forward;
    let forward = Math.min(most, Math.max(c.speed, 3));
    if (foe) {
      // Falls short of the target or right in front of it, never past it.
      const gap = Math.max(0, Math.hypot(foe.pos.x - c.pos.x, foe.pos.z - c.pos.z) - foe.radius - f.spacing * 0.8);
      const v = Math.max(1, -c.vel.y, cfg.speed);
      const left = Math.max(dt, (Math.sqrt(v * v + 2 * cfg.pull * Math.max(0, c.pos.y - foe.pos.y)) - v) / cfg.pull + Math.max(0, cfg.delay - c.time));
      forward = Math.min(most, gap / left);
    }
    const hang = c.time < cfg.delay;
    // Falls like a weight that is pulled down hard: slow over the top, then faster and faster. Height makes the slam heavier.
    const fall = Math.min(cfg.top, cfg.speed + cfg.pull * (c.time - cfg.delay));
    c.vel.set(Math.sin(yaw) * forward, hang ? cfg.rise * (1 - c.time / cfg.delay) : -fall, Math.cos(yaw) * forward);
    c.move(dt);
    c.peakY = Math.max(c.peakY, c.pos.y);
    if (hang || !c.probeGround(C.body.step + 0.02, 0.02)) return;
    if (c.peakY - c.ground.y > C.land.ragdollHeight) return c.land();
    c.pos.y = c.ground.y;
    // The blow freezes the game on this tick: show her on the ground, not where the last one left her.
    c.prevPos.copy(c.pos);
    c.ground.on = true;
    c.vel.y = 0;
    c.vel.x *= 0.3;
    c.vel.z *= 0.3;
    c.jumped = false;
    f.landed = 0;
    c.events.push({ type: 'dive', landed: true });
    f.crash(fall);
  },
};
