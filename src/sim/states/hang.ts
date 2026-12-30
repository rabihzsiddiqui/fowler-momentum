import { Vector3 } from 'three';
import { C } from '../../config';
import { UP, yawOf } from '../../core/math';
import { RayHit } from '../../physics/colliders';
import type { Character, State } from '../character';
import { WarpPath } from '../path';
import { type Edge, findEdge, hasRoom, leftAlong, onEdge } from '../probes';
import { tryMantle } from './tricks';

const _dir = new Vector3();
const _p = new Vector3();
const _v = new Vector3();
const HAND = 0.23;
const _low = new RayHit();

const hangPoint = (edge: Vector3, out: Vector3) => edge.clone().addScaledVector(out, C.ledge.wallGap).addScaledVector(UP, -C.ledge.hangDrop);

/** Hanging from an edge by both hands. */
export const hang: State = {
  enter(c) {
    const h = c.hang!;
    h.path = new WarpPath().key(0, c.pos, c.vel.clone().clampLength(0, 5)).key(Math.max(0.02, C.ledge.snapTime), hangPoint(h.edge, h.out), new Vector3());
    h.held = 0;
    c.airJumps = C.jump.airJumps;
  },

  tick(c, dt) {
    const h = c.hang!;
    const cfg = C.ledge;
    const { move } = c.intent;
    const into = -move.dot(h.out);
    c.face(yawOf(-h.out.x, -h.out.z), dt, 0.045);

    if (c.time < cfg.snapTime) h.path.sample(c.time, c.pos, c.vel);
    else {
      c.vel.set(0, 0, 0);
      const left = leftAlong(h.out);
      const side = move.dot(left);
      if (Math.abs(side) > 0.45 && cfg.shimmy > 0) {
        const s = Math.sign(side);
        _p.copy(h.edge).addScaledVector(left, s * cfg.shimmy * dt);
        if (onEdge(c, _v.copy(_p).addScaledVector(left, s * 0.36), h.out, h.edge.y) && hasRoom(c, _v.copy(hangPoint(_p, h.out)).setY(h.edge.y - 1.5), 1.2)) {
          c.vel.copy(left).multiplyScalar(s * cfg.shimmy);
          h.edge.copy(_p);
          // Hands walk along the edge one after the other.
          for (const k of [0, 1] as const) {
            _v.copy(h.edge).addScaledVector(left, k === 0 ? HAND : -HAND);
            if (h.hands[k].distanceTo(_v) > 0.2 && h.step === k) {
              h.hands[k].copy(_v).addScaledVector(left, s * 0.16);
              h.step = 1 - k;
            }
          }
        }
      }
      c.pos.copy(hangPoint(h.edge, h.out));
    }

    h.held = into > 0.55 ? h.held + dt : 0;
    const away = into < -0.3;
    if (c.jumpBuffer > 0 && away) {
      c.vel.copy(h.out).multiplyScalar(cfg.kickOut);
      c.setFacing(yawOf(h.out.x, h.out.z));
      release(c);
      c.launch(cfg.kickUp, false);
      return;
    }
    const wantsUp = c.jumpBuffer > 0 || h.held > cfg.autoClimb;
    if (wantsUp && c.time > cfg.snapTime * 0.8) {
      const edge: Edge = { point: h.edge.clone(), out: h.out.clone(), top: UP.clone(), height: cfg.hangDrop, distance: cfg.wallGap };
      if (tryMantle(c, edge, true)) return;
      c.jumpBuffer = 0;
    }
    if (c.crouchBuffer > 0) {
      c.crouchBuffer = 0;
      c.vel.copy(h.out).multiplyScalar(0.8);
      release(c);
      c.go('air');
    }
  },
};

function release(c: Character): void {
  c.noGrab = C.ledge.dropDelay;
  c.jumped = false;
  c.peakY = c.pos.y;
}

/** While falling past or rising to an edge: hop over it when it is low, otherwise grab it. */
export function airLedge(c: Character): boolean {
  if (c.noGrab > 0 || c.vel.y < -C.ledge.maxFallSpeed) return false;
  const { move } = c.intent;
  const speed = c.speed;
  if (move.lengthSq() < 0.05 && speed < 1.5) return false;
  _dir.copy(move.lengthSq() > 0.05 ? move : c.vel).setY(0).normalize();
  const edge = findEdge(c, _dir, C.ledge.grabDistance + Math.min(0.35, speed * 0.03), 0.22, C.ledge.reach);
  if (!edge || -_dir.dot(edge.out) < 0.3) return false;

  // Still rising and about to clear it: leave her alone.
  if (c.vel.y > 0) {
    const apex = c.pos.y + (c.vel.y * c.vel.y) / (2 * C.gravity.rise);
    if (apex > edge.point.y - 0.05) return false;
  }
  if (edge.height < C.vault.maxHeight * 0.9) return tryMantle(c, edge);
  // No room for her legs between the edge and the ground: climb instead of hanging.
  if (c.world.down(_p.copy(hangPoint(edge.point, edge.out)).setY(edge.point.y - 0.5), C.ledge.hangDrop - 0.6, _low)) return tryMantle(c, edge);
  if (!hasRoom(c, _p.copy(hangPoint(edge.point, edge.out)).setY(edge.point.y - 1.5), 1.2)) return false;

  const left = leftAlong(edge.out);
  c.hang = {
    edge: edge.point.clone(),
    out: edge.out.clone(),
    hands: [edge.point.clone().addScaledVector(left, HAND), edge.point.clone().addScaledVector(left, -HAND)],
    step: 0,
    path: new WarpPath(),
    held: 0,
  };
  c.events.push({ type: 'grab', speed: c.vel.length() });
  c.go('hang');
  return true;
}
