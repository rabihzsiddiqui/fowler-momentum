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

/** In the air next to a wall: run along it, or catch it when she meets it head on. */
export function airWall(c: Character): boolean {
  const cfg = C.wallRun;
  const { move } = c.intent;
  if (move.lengthSq() < 0.09 || c.vel.y < -16) return false;
  const near = nearWall(c, cfg.reach);
  if (!near) return false;
  const { normal: n, collider } = near;
  const last = c.lastWall;
  if (last && last.collider === collider && last.normal.dot(n) > 0.7) return false;
  if (move.dot(n) > 0.45) return false;

  const into = -c.vel.dot(n);
  if (into < -1.2) return false;
  const along = _v.copy(c.vel).setY(0).addScaledVector(n, into);
  const speed = along.length();
  const wish = move.dot(along) / Math.max(speed, 1e-3);
  const run = speed > cfg.minSpeed && Math.atan2(Math.max(0, into), speed) < cfg.maxAngle * DEG && wish > 0.25;
  // Head on: only when she really flies at it.
  if (!run && (into < 1.5 || -move.dot(n) < 0.5 || C.wallJump.clingTime <= 0)) return false;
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
  if (speed < 2 || C.wallJump.early <= 0 || c.intent.move.lengthSq() < 0.09) return false;
  _p.copy(c.pos).setY(c.pos.y + CHEST);
  _v.copy(c.vel).setY(0).normalize();
  if (!c.world.sphereCast(_p, _v, 0.15, speed * C.wallJump.early + C.wallRun.reach, _hit)) return false;
  if (!_hit.collider?.surface.wallRun || Math.abs(_hit.normal.y) > 0.25 || c.intent.move.dot(_hit.normal) > 0.45) return false;
  return !(c.lastWall && c.lastWall.collider === _hit.collider && c.lastWall.normal.dot(_hit.normal) > 0.7);
}

/** Off the wall: along it and away from it, with the stick shaping how much of each. */
export function wallJump(c: Character, n: Vector3, side: number): void {
  const cfg = C.wallJump;
  const away = c.intent.move.dot(n);
  _v.copy(c.vel).setY(0);
  _v.addScaledVector(n, -_v.dot(n)).multiplyScalar(cfg.keep);
  _v.addScaledVector(n, cfg.out * (1 + away * cfg.steer));
  c.vel.copy(_v);
  c.wallGrace = 0;
  c.steerLock = cfg.steerLock;
  c.launch(cfg.height, false, side);
}

export const wall: State = {
  exit(c) {
    const w = c.wall!;
    c.lastWall = { collider: w.collider, normal: w.normal.clone(), side: w.side };
    c.peakY = c.pos.y;
  },

  tick(c, dt) {
    const w = c.wall!;
    const cfg = C.wallRun;
    const { move } = c.intent;

    // Stay on the surface. On a bent wall the direction follows it.
    _p.copy(c.pos).setY(c.pos.y + 0.6);
    if (!w.collider.raycast(_p, _v.copy(w.normal).negate(), cfg.reach + 0.25, _hit) || Math.abs(_hit.normal.y) > 0.3) return letGo(c);
    const d = _hit.distance;
    w.normal.copy(_hit.normal).setY(0).normalize();
    w.along.addScaledVector(w.normal, -w.along.dot(w.normal)).setY(0).normalize();
    w.point.copy(_hit.point).setY(c.pos.y);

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
      } else vy -= gravityAt(vy, false) * cfg.after * dt;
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

    const blocked = w.run && c.speed < before * 0.6;
    const over = c.time > (w.run ? cfg.time : C.wallJump.clingTime);
    if (over || blocked || w.idle > cfg.letGo || c.crouchBuffer > 0) letGo(c);
  },
};

function letGo(c: Character): void {
  const w = c.wall!;
  c.wallGrace = C.wallJump.grace;
  c.crouchBuffer = 0;
  c.jumped = false;
  if (w.idle > 0 || !w.run) c.vel.addScaledVector(w.normal, 1.6);
  c.go('air');
}
