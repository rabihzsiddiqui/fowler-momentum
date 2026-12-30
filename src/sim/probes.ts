import { Vector3 } from 'three';
import { C } from '../config';
import { DEG, UP } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { Character } from './character';

/** The top edge of something in front of her. */
export interface Edge {
  /** On the edge, straight ahead along the direction she was looking. */
  point: Vector3;
  /** Flat, away from the wall. */
  out: Vector3;
  top: Vector3;
  /** Height above her feet. */
  height: number;
  /** Flat distance from her to the wall, measured along `out`. */
  distance: number;
}

export interface EdgeDepth {
  depth: number;
  /** Ground behind the obstacle. */
  behind: number;
}

const _o = new Vector3();
const _d = new Vector3();
const _hit = new RayHit();
const _top = new RayHit();
const _face = new RayHit();

/**
 * Looks along `dir` for a climbable edge between two heights above her feet.
 * Three rays pin it down: one finds the wall, one finds its top from above, and one
 * just below the top finds the face again, so the edge is exact on any box.
 */
export function findEdge(c: Character, dir: Vector3, reach: number, low: number, high: number): Edge | null {
  const { world, pos } = c;
  let best: RayHit | null = null;
  const steps = Math.max(2, Math.ceil((high - low) / 0.24));
  for (let i = 0; i <= steps; i++) {
    _o.set(pos.x, pos.y + low + ((high - low) * i) / steps - 0.03, pos.z);
    if (!world.sphereCast(_o, dir, 0.1, reach, _hit)) continue;
    if (!_hit.collider?.surface.climb || _hit.normal.y > 0.92 || _hit.normal.y < -0.5) continue;
    if (!best || _hit.distance < best.distance) best = new RayHit().copy(_hit);
  }
  if (!best) return null;

  // From above, a little inside the wall
  _d.copy(best.normal).setY(0);
  if (_d.lengthSq() < 1e-4) return null;
  _d.normalize();
  if (_d.dot(dir) > -0.1) return null;
  _o.copy(best.point).addScaledVector(_d, -0.04).setY(pos.y + high + 0.05);
  if (!world.down(_o, high - low + 0.1, _top) || _top.normal.y < 0.75 || !_top.collider?.surface.climb) return null;

  // Back to the face just below the top
  _o.copy(best.point).addScaledVector(_d, 0.5).setY(_top.point.y - 0.03);
  _d.negate();
  if (!world.raycast(_o, _d, 0.8, _face) || Math.abs(_face.normal.y) > 0.35) return null;
  const out = _face.normal.clone().setY(0).normalize();

  // Slide along the edge to the point she is heading for
  const point = _face.point.clone();
  const distance = _d.subVectors(pos, point).setY(0).dot(out);
  const into = -dir.dot(out);
  if (into < 0.05) return null;
  const ahead = _d.copy(pos).addScaledVector(dir, distance / into).sub(point);
  ahead.addScaledVector(out, -ahead.dot(out)).setY(0);
  if (ahead.length() < 1.2 && onEdge(c, _o.copy(point).add(ahead), out, _top.point.y)) point.add(ahead);
  point.y = _top.point.y;
  // Tilted tops: the height right at the edge.
  const n = _top.normal;
  point.y = _top.point.y - (n.x * (point.x - _top.point.x) + n.z * (point.z - _top.point.z)) / n.y;
  return { point, out, top: n.clone(), height: point.y - pos.y, distance };
}

/** Is there still a top surface just inside of this point of the edge? */
export function onEdge(c: Character, p: Vector3, out: Vector3, y: number): boolean {
  const o = new Vector3().copy(p).addScaledVector(out, -0.06).setY(y + 0.35);
  return c.world.down(o, 0.6, _hit) && Math.abs(_hit.point.y - y) < 0.25 && !!_hit.collider?.surface.climb;
}

/** How far the top reaches back along `dir` from the edge, and what comes after. */
export function measureDepth(c: Character, edge: Edge, dir: Vector3, limit: number): EdgeDepth {
  const y = edge.point.y;
  let depth = limit;
  for (let s = 0.06; s < limit; s += 0.08) {
    _o.copy(edge.point).addScaledVector(dir, s).setY(y + 0.4);
    if (!c.world.down(_o, 0.8, _hit) || Math.abs(_hit.point.y - y) > 0.3) {
      depth = s;
      break;
    }
  }
  _o.copy(edge.point).addScaledVector(dir, depth + 0.7).setY(y + 0.4);
  const behind = c.world.down(_o, 40, _hit) ? _hit.point.y : -Infinity;
  return { depth, behind };
}

/** Room for her at `foot`, for a body of the given height. */
export function hasRoom(c: Character, foot: Vector3, height: number): boolean {
  _o.copy(foot).setY(foot.y + 0.08);
  return !c.world.capsuleOverlaps(_o, height - 0.08, C.body.radius * 0.85);
}

/** Can she stand up where she is? */
export const canStand = (c: Character) => hasRoom(c, _d.copy(c.pos).setY(c.pos.y + C.body.step * 0.4), C.body.height - C.body.step * 0.4);

export const headingInto = (dir: Vector3, edge: Edge, maxAngle: number) => -dir.dot(edge.out) > Math.cos(maxAngle * DEG);

/** Along an edge, to the left of someone facing the wall. */
export const leftAlong = (out: Vector3) => new Vector3().crossVectors(out, UP);
