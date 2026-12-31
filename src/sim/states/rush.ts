import { C } from '../../config';
import { DEG, angleTo, approach, clamp, yawOf } from '../../core/math';
import type { Character, State } from '../character';
import type { Foe } from '../combat/foe';
import { type Strike, staysLow } from '../combat/strikes';
import { gravityAt } from '../jump';
import { canStand } from '../probes';
import { groundMove, stick } from './ground';
import { airLedge } from './hang';
import { glide } from './slide';
import { groundTricks } from './tricks';
import { airWall } from './wall';

/** A flying kick stays on its target this long before she springs off (s). */
const PUSH_OFF = 0.05;

/**
 * An attack that grows out of the way she moves. She never stops for it: it bends her path towards a target,
 * hits with the speed she has, and lets go of her in the same movement.
 */
export const rush: State = {
  enter(c) {
    c.pivoting = false;
    c.crouchBuffer = c.jumpBuffer = 0;
    const { strike: s, rush: r } = c.fight;
    // She throws herself at a target. Without one she kicks along the way she was falling.
    if ((s!.rush === 'fly' || s!.rush === 'wall') && r.foe) c.vel.y = Math.min(lob(c, r.foe), Math.max(c.vel.y, 0) + 5);
  },
  tick(c, dt) {
    const f = c.fight;
    const s = f.strike!;
    f.sinceFight = 0;
    if (c.time >= s.startup && c.time - dt < s.startup) c.events.push({ type: 'swing', strike: s });
    if (s.rush === 'fly' || s.rush === 'wall') flying(c, s, dt);
    else if (staysLow(s)) sliding(c, s, dt);
    else running(c, s, dt);
  },
};

/** Turns her path towards the target, or where she meant to go, and brings her up to speed. */
function bend(c: Character, dt: number, rate: number): number {
  const { rush: r, strike } = c.fight;
  if (r.foe && !r.foe.up) r.foe = null;
  const { move } = c.intent;
  if (!r.foe && strike!.arms !== 'hands' && c.ground.on && move.lengthSq() > 0.05) {
    // Nobody to go for: she can still be steered, like in the roll or the slide before it.
    const most = C.roll.turnRate * DEG * dt;
    r.yaw += clamp(angleTo(r.yaw, yawOf(move.x, move.z)), -most, most);
  }
  const heading = c.speed > 0.5 ? yawOf(c.vel.x, c.vel.z) : r.yaw;
  const goal = r.foe ? c.fight.bearing(c, r.foe) : r.yaw;
  const most = rate * DEG * dt;
  return heading + clamp(angleTo(heading, goal), -most, most);
}

function drive(c: Character, heading: number, dt: number, pace = c.fight.rush.speed): void {
  const speed = approach(c.speed, pace, (pace < c.speed ? 140 : 70) * dt);
  c.vel.x = Math.sin(heading) * speed;
  c.vel.z = Math.cos(heading) * speed;
  c.face(heading, dt, 0.03);
}

/** Right in front of somebody she holds back until the blow is ready, or she would run into them while she still winds up. */
function closeIn(c: Character, s: Strike): number {
  const { foe, speed } = c.fight.rush;
  const left = s.startup - c.time;
  if (!foe || left <= 0) return speed;
  const gap = Math.hypot(foe.pos.x - c.pos.x, foe.pos.z - c.pos.z) - foe.radius - C.body.radius - s.reach * 0.35;
  return clamp(gap / left, 1.5, speed);
}

/** Knee, ram, wheel kick, handspring, and blades out of a roll or a slide: over the ground, then on into the run. */
function running(c: Character, s: Strike, dt: number): void {
  const f = c.fight;
  const r = f.rush;
  const over = c.time - s.startup - s.active;
  if (over >= 0) {
    if (f.attackBuffer > 0 && over >= s.chain) return f.attack(c);
    if (groundTricks(c, c.jumpBuffer > 0)) return;
    if (c.jumpBuffer > 0) return c.go('squat');
    if (c.goLow()) return;
    if (groundMove(c, dt) && over >= s.recovery) c.go('ground');
    return;
  }
  const pace = closeIn(c, s);
  drive(c, bend(c, dt, C.momentum.turn * (s.rush === 'wheel' ? 3 : 1)), dt, pace);
  const grade = c.grade();
  c.move(dt, 1 / Math.sqrt(1 + grade * grade));
  if (!stick(c, grade)) return;
  if (c.time >= s.startup) f.reachOut(c);
  // Ran into something that does not give way.
  if (c.speed < pace * 0.3 && (!r.foe || c.time > s.startup + 0.1)) c.go('ground');
}

function sliding(c: Character, s: Strike, dt: number): void {
  const f = c.fight;
  const over = c.time - s.startup - s.active;
  const most = s.arms === 'hands' ? Infinity : closeIn(c, s);
  if (c.speed > most) c.vel.multiplyScalar(approach(c.speed, most, 140 * dt) / c.speed);
  if (!glide(c, dt, f.rush.foe ? bend(c, dt, C.momentum.turn * 0.5) : null)) return;
  // What she holds back in front of a target she gets back with the blow.
  if (most >= f.rush.speed) f.rush.speed = c.speed;
  if (c.time >= s.startup && over < 0) f.reachOut(c);
  if (!canStand(c)) {
    if (over >= 0) c.go('slide');
    return;
  }
  if (c.jumpBuffer > 0 && c.time > s.startup) return c.go('squat');
  if (over < 0 && (s.arms !== 'hands' || c.speed > C.slide.endSpeed)) return;
  if (f.attackBuffer > 0) return c.intent.crouchHeld ? f.startRush(c, 'slide') : f.attack(c);
  if (c.intent.crouchHeld && c.speed > C.slide.endSpeed) c.go('slide');
  else if (over >= s.recovery || c.speed <= C.slide.endSpeed || c.intent.move.lengthSq() > 0.05) c.go('ground');
}

/** Flying kick and everything off a wall. */
function flying(c: Character, s: Strike, dt: number): void {
  const f = c.fight;
  const r = f.rush;
  c.ground.on = false;
  if (r.hit >= 0) {
    r.hit += dt;
    c.vel.x *= Math.exp(-14 * dt);
    c.vel.z *= Math.exp(-14 * dt);
    c.vel.y = 0;
    c.move(dt);
    if (r.hit >= PUSH_OFF) springOff(c);
    return;
  }
  const over = c.time - s.startup - s.active;
  const heading = bend(c, dt, C.momentum.turn);
  drive(c, heading, dt, s.arms === 'hands' ? r.speed : closeIn(c, s));
  const pull = () => (c.vel.y = Math.max(-C.gravity.terminal, c.vel.y - gravityAt(c.vel.y, 'none') * C.momentum.float * (dt / 2)));
  pull();
  if (r.foe) {
    // Thrown at the chest of the target. Gravity does the rest, the correction only makes up for a bend in her path.
    c.vel.y = approach(c.vel.y, lob(c, r.foe), 45 * dt);
  } else if (airLedge(c) || airWall(c)) return;
  c.move(dt);
  pull();
  c.peakY = Math.max(c.peakY, c.pos.y);
  if (c.time >= s.startup && over < 0 && f.reachOut(c) && s.arms === 'hands') {
    // A foot stays on whoever it met. A blade goes through, and she flies on.
    r.hit = 0;
    return;
  }
  if (c.vel.y <= 0 && c.probeGround(C.body.step + 0.02, 0.02)) return c.land();
  if (over >= s.recovery) c.go('air');
}

/** How fast she has to rise or fall now to come in at the height of the chest, falling like anything else on the way. */
export function lob(c: Character, foe: Foe): number {
  const far = Math.hypot(foe.pos.x - c.pos.x, foe.pos.z - c.pos.z) - foe.radius - 0.4;
  const time = Math.max(0.05, far / Math.max(1, c.fight.rush.speed));
  const g = 0.5 * (C.gravity.rise + C.gravity.fall) * C.momentum.float;
  return clamp((foe.pos.y + 0.3 - c.pos.y) / time + (g * time) / 2, -14, C.momentum.lob);
}

/** Off the target and up: on over it, or back when she is held back. She can jump and kick again. */
function springOff(c: Character): void {
  const f = c.fight;
  const r = f.rush;
  const m = C.momentum;
  const { move } = c.intent;
  const back = move.x * Math.sin(r.yaw) + move.z * Math.cos(r.yaw) < -0.3;
  const speed = back ? -r.speed * m.carry * 0.6 : r.speed * m.carry;
  c.vel.set(Math.sin(r.yaw) * speed, 0, Math.cos(r.yaw) * speed);
  c.airJumps = C.jump.airJumps;
  f.flown = false;
  c.launch(m.bounce, true);
  c.cutDone = true;
}
