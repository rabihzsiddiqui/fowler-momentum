import { Vector3 } from 'three';
import { C } from '../../config';
import { DEG, UP, approach, damp, yawOf } from '../../core/math';
import { type Collider, RayHit } from '../../physics/colliders';
import type { Character, State } from '../character';
import { gravityAt } from '../jump';

/** The wall she runs along or clings to. */
export interface Wall {
  /** Closest point on the wall at foot height. */
  point: Vector3;
  normal: Vector3;
  /** Direction of travel along the wall. */
  along: Vector3;
  /** 1 when the wall is on her left, -1 on her right. */
  side: 1 | -1;
  run: boolean;
  collider: Collider;
  /** Seconds since she pressed jump, or -1. */
  push: number;
  /** Seconds the stick has not asked for this wall. */
  idle: number;
}

const _p = new Vector3();
const _q = new Vector3();
const _n = new Vector3();
const _v = new Vector3();
const _hit = new RayHit();
const CHEST = 1.05;

/** Nearest runnable wall around her, or null. It has to be there at the feet and at the chest. */
function nearWall(c: Character, reach: number): { normal: Vector3; collider: Collider; distance: number } | null {
  let best: { normal: Vector3; collider: Collider; distance: number } | null = null;
  _p.copy(c.pos).setY(c.pos.y + CHEST);
  for (const w of c.world.near(_p, reach)) {
    if (!w.surface.wallRun) continue;
    const d = w.closest(_p, _q, _n);
    if (d <= 0 || d > (best?.distance ?? reach) || Math.abs(_n.y) > 0.25) continue;
    const normal = _n.clone().setY(0).normalize();
    // Beside the end of a wall the closest point is on its corner. That is not something to run on.
    if (!w.raycast(_p, _v.copy(normal).negate(), reach + 0.1, _hit) || _hit.normal.dot(normal) < 0.98) continue;
    _v.copy(c.pos).setY(c.pos.y + 0.25);
    if (w.closest(_v, _q, _n) > reach + 0.05 || Math.abs(_n.y) > 0.25) continue;
    best = { normal, collider: w, distance: d };
  }
  return best;
}

/** The wall she left last cannot be used again right away. */
const justLeft = ({ lastWall: w }: Character, collider: Collider | null, n: Vector3) => !!w && w.how !== 'touched' && w.collider === collider && w.normal.dot(n) > 0.7;

/**
 * In the air next to a wall: run along it, or catch it when she meets it head on. With jump pressed she takes
 * it whatever the keys say. Coming off another wall she does too, unless the player steers away from it.
 * A wall she flies at and does not take stays good for a jump for a moment.
 */
export function airWall(c: Character): boolean {
  const cfg = C.wallRun;
  const { move } = c.intent;
  if (c.vel.y < -16) return false;
  const near = nearWall(c, cfg.reach);
  if (!near) return false;
  const { normal: n, collider } = near;
  if (justLeft(c, collider, n)) return false;
  const into = -c.vel.dot(n);
  if (into < -1.2) return false;
  const last = c.lastWall;
  const pressed = c.jumpBuffer > 0;
  const key = -move.dot(n);
  const sure = pressed || (last?.how === 'jumped' && (last.held || key > -0.45));

  const along = _v.copy(c.vel).setY(0).addScaledVector(n, into);
  const speed = along.length();
  const wish = move.dot(along) / Math.max(speed, 1e-3);
  const run = speed > cfg.minSpeed && Math.atan2(Math.max(0, into), speed) < cfg.maxAngle * DEG && wish > 0.25 && (sure || key > -0.45);
  // Head on: only when she really flies at it. Pushed against it already, a press is enough.
  if (!run) {
    const from = key > 0.5 ? (pressed ? -0.1 : 1.5) : sure ? 0.5 : move.lengthSq() < 0.09 ? Math.max(C.wallJump.clingSpeed, speed) : Infinity;
    if (into < from || C.wallJump.clingTime <= 0) {
      if (into > 0.5) leave(c, { collider, normal: n, side: 1 }, 'touched');
      return false;
    }
  }
  // A ledge she is about to reach comes first.
  if (!run && collider.surface.climb && c.vel.y > 0) return false;
  if (run && c.world.down(_p.copy(c.pos).setY(c.pos.y + 0.1), 0.45, _hit)) return false;

  if (run) along.multiplyScalar(1 / speed);
  else along.crossVectors(UP, n);
  const side = _q.crossVectors(UP, along).dot(n) < 0 ? 1 : -1;
  c.wall = {
    point: c.pos.clone().addScaledVector(n, -near.distance),
    normal: n,
    along: along.clone(),
    side,
    run,
    collider,
    push: c.jumpBuffer > 0 ? 0 : -1,
    idle: 0,
  };
  c.jumpBuffer = 0;
  c.airJumps = C.jump.airJumps;
  if (run) {
    const flat = Math.max(speed, c.speed * 0.94);
    c.vel.copy(along).multiplyScalar(flat).setY(Math.min(cfg.maxRise, Math.max(-2, c.vel.y) + cfg.lift));
  } else {
    c.vel.set(0, Math.min(2.5, Math.max(-6, c.vel.y)), 0);
  }
  c.events.push({ type: 'wall', run, side, speed: Math.max(speed, into) });
  c.go('wall');
  return true;
}

/** Will she reach a wall within the next moment? Then a jump press waits for it. */
export function wallAhead(c: Character): boolean {
  const speed = c.speed;
  if (speed < 2 || C.wallJump.early <= 0) return false;
  _p.copy(c.pos).setY(c.pos.y + CHEST);
  _v.copy(c.vel).setY(0).normalize();
  if (!c.world.sphereCast(_p, _v, 0.15, speed * C.wallJump.early + C.wallRun.reach, _hit)) return false;
  return !!_hit.collider?.surface.wallRun && Math.abs(_hit.normal.y) < 0.25 && !justLeft(c, _hit.collider, _hit.normal);
}

/** Off the wall: along it and away from it. Steering away makes it wider, the key into the wall changes nothing. */
export function wallJump(c: Character, n: Vector3, side: number): void {
  const cfg = C.wallJump;
  const away = c.intent.move.dot(n);
  _v.copy(c.vel).setY(0);
  _v.addScaledVector(n, -_v.dot(n)).multiplyScalar(cfg.keep);
  _v.addScaledVector(n, cfg.out * (1 + Math.max(0, away) * cfg.steer));
  c.vel.copy(_v);
  c.steerLock = cfg.steerLock;
  c.launch(cfg.height, false, side);
  // Always the full height, or a short press would not reach the next wall.
  c.cutDone = true;
  c.wallGrace = 0;
  c.lastWall!.how = 'jumped';
  c.lastWall!.held = away < 0;
}

/** Off the wall and straight into a kick or a cut, at whoever is there. Without a target she flies away from it at a slant. */
function wallStrike(c: Character): void {
  const w = c.wall!;
  const f = c.fight;
  const m = C.momentum;
  _v.copy(w.along).multiplyScalar(w.run ? 0.7 : 0).add(w.normal).normalize();
  const foe = f.nearest(c, m.airAim, yawOf(_v.x, _v.z), 100, 1.2);
  if (foe) {
    _v.subVectors(foe.pos, c.pos).setY(0).normalize();
    // Never into the wall she stands on.
    const out = _v.dot(w.normal);
    if (out < 0.12) _v.addScaledVector(w.normal, 0.12 - out).normalize();
  }
  const speed = Math.max(c.speed, C.run.speed);
  c.vel.copy(_v).multiplyScalar(speed).setY(C[f.arms === 'hands' ? 'wallKick' : f.arms === 'sword' ? 'swordWallCut' : 'wallCut'].rise);
  c.setFacing(yawOf(_v.x, _v.z));
  c.airJumps = C.jump.airJumps;
  f.startRush(c, 'wall');
  if (f.arms !== 'hands' && !f.rush.foe && c.world.down(_p.copy(c.pos).setY(c.pos.y + 0.2), 3, _hit)) {
    // A cut takes as long as it takes. Low above the ground she leaps higher, so that it still fits.
    const time = f.strike!.startup + f.strike!.active;
    const g = 0.5 * (C.gravity.rise + C.gravity.fall) * m.float;
    c.vel.y = Math.max(c.vel.y, (g * time) / 2 - (c.pos.y - _hit.point.y) / time);
  }
  c.wallGrace = 0;
  c.lastWall!.how = 'jumped';
}

/** Remembers a wall she no longer touches. */
function leave(c: Character, { collider, normal, side }: Pick<Wall, 'collider' | 'normal' | 'side'>, how: 'touched' | 'dropped'): void {
  c.lastWall = { collider, normal: normal.clone(), side, how, held: false };
  c.wallGrace = C.wallJump.grace;
}

export const wall: State = {
  exit(c) {
    leave(c, c.wall!, 'dropped');
    c.peakY = c.pos.y;
  },

  tick(c, dt) {
    const w = c.wall!;
    const cfg = C.wallRun;
    const { move } = c.intent;

    // Stay on the surface. On a bent wall the direction follows it.
    _p.copy(c.pos).setY(c.pos.y + 0.6);
    let d: number = cfg.gap;
    if (w.collider.raycast(_p, _v.copy(w.normal).negate(), cfg.reach + 0.25, _hit) && Math.abs(_hit.normal.y) <= 0.3) {
      d = _hit.distance;
      w.normal.copy(_hit.normal).setY(0).normalize();
      w.along.addScaledVector(w.normal, -w.along.dot(w.normal)).setY(0).normalize();
      w.point.copy(_hit.point).setY(c.pos.y);
    } else if (c.time > 0.05) return letGo(c); // Caught by its very edge, it can be a step away still.

    if (c.fight.attackBuffer > 0) return wallStrike(c);
    if (c.jumpBuffer > 0 && w.push < 0) {
      w.push = 0;
      c.jumpBuffer = 0;
    }
    if (w.push >= 0) {
      w.push += dt;
      if (w.push >= C.wallJump.compress) {
        wallJump(c, w.normal, w.side);
        return;
      }
    }

    if (w.run) {
      let speed = c.vel.dot(w.along);
      speed = approach(speed, cfg.speed, (speed > cfg.speed ? 3 : cfg.accel) * dt);
      let vy = c.vel.y;
      if (w.push >= 0) vy *= 1 - damp(0.05, dt);
      else if (c.time < cfg.hold) {
        // The wall carries her: a climb fades out slowly and a fall is caught.
        if (vy > 0) vy = Math.max(0, vy - C.gravity.rise * cfg.gravity * dt);
        else vy *= 1 - damp(0.07, dt);
      } else vy -= gravityAt(vy, 'none') * cfg.after * dt;
      c.vel.copy(w.along).multiplyScalar(speed).setY(vy);
      c.face(yawOf(w.along.x, w.along.z), dt, 0.05);
      w.idle = move.dot(w.along) < 0.15 || move.dot(w.normal) > 0.75 ? w.idle + dt : 0;
    } else {
      c.vel.set(0, approach(c.vel.y, w.push >= 0 ? 0 : -C.wallJump.clingSlide, 30 * dt), 0);
      c.face(yawOf(-w.normal.x, -w.normal.z), dt, 0.045);
      w.idle = move.dot(w.normal) > 0.3 ? w.idle + dt : 0;
    }

    const before = c.speed;
    c.move(dt);
    c.pos.addScaledVector(w.normal, (cfg.gap - d) * damp(0.035, dt));
    c.peakY = Math.max(c.peakY, c.pos.y);
    if (c.vel.y <= 0 && c.probeGround(C.body.step * 0.6, 0.02)) return c.land();
    if (w.push >= 0) return;

    if (w.run && c.speed < before * 0.6 && C.wallJump.clingTime > 0) {
      // Something is in the way. She holds on, ready to jump.
      w.run = false;
      w.idle = c.time = 0;
      c.events.push({ type: 'wall', run: false, side: w.side, speed: before });
      return;
    }
    const over = c.time > (w.run ? cfg.time : C.wallJump.clingTime);
    if (over || w.idle > (w.run ? cfg.letGo : C.wallJump.clingLetGo) || c.crouchBuffer > 0) letGo(c);
  },
};

function letGo(c: Character): void {
  const w = c.wall!;
  c.crouchBuffer = 0;
  c.jumped = false;
  if (w.idle > 0 || !w.run) c.vel.addScaledVector(w.normal, 1.6);
  c.go('air');
}
