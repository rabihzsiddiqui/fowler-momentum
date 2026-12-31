import { Vector3 } from 'three';
import { C } from '../../config';
import { TICK } from '../../core/loop';
import { UP, clamp, invLerp, lerp, yawOf } from '../../core/math';
import { RayHit } from '../../physics/colliders';
import type { Character, State } from '../character';
import { WarpPath } from '../path';
import { type Edge, findEdge, hasRoom, headingInto, leftAlong, measureDepth } from '../probes';
import type { Plant, Trick } from '../trick';

const _dir = new Vector3();
const _v = new Vector3();
const DOWNWARD = new Vector3(0, -1, 0);
const _hit = new RayHit();

const plant = (point: Vector3, normal: Vector3, along: Vector3, from: number, to: number): Plant => ({
  point,
  normal: normal.clone(),
  along: along.clone(),
  from,
  to,
});
/** `p` moved by `a` metres along x, and so on. */
const offset = (p: Vector3, x: Vector3, a: number, y: Vector3, b: number) => p.clone().addScaledVector(x, a).addScaledVector(y, b);

function begin(c: Character, trick: Trick): void {
  c.trick = trick;
  c.pivoting = false;
  c.jumpBuffer = 0;
  c.ground.on = false;
  c.lead = trick.side === 1 ? -1 : 1;
  c.events.push({ type: 'trick', kind: trick.kind });
  c.go('trick');
  // She is on her way in this tick already. A tick without moving is a jolt at full speed.
  c.time = TICK;
  trick.path.sample(TICK, c.pos, c.vel);
}

/** Follows a warped path. All contacts were fixed when it started. */
export const trick: State = {
  tick(c, dt) {
    const t = c.trick!;
    t.path.sample(Math.min(c.time, t.duration), c.pos, c.vel);
    c.face(t.yaw, dt, 0.05);
    if (c.time < t.duration) return;
    c.vel.copy(t.exit);
    // The rest of this tick belongs to the run.
    if (t.above !== undefined) c.pos.addScaledVector(t.exit, c.time - t.duration);
    c.peakY = c.pos.y;
    c.jumped = false;
    if (t.grounded && c.probeGround(C.body.step, C.body.step)) {
      c.pos.y = c.ground.y;
      c.vel.y = 0;
      c.ground.on = true;
      c.go('ground');
    } else {
      c.go('air');
    }
  },
};

/** Over the obstacle with a hand or both on top. Returns false when it does not fit. */
export function tryVault(c: Character, edge: Edge): boolean {
  const cfg = C.vault;
  const speed = c.speed;
  _dir.copy(c.vel).setY(0).normalize();
  if (edge.height > cfg.maxHeight || !headingInto(_dir, edge, cfg.maxAngle)) return false;

  const across = _dir.clone().addScaledVector(edge.out, -cfg.straighten).normalize();
  const { depth, behind } = measureDepth(c, edge, across, cfg.maxDepth + 0.1);
  if (depth > cfg.maxDepth) return false;

  const top = edge.point.y;
  const drop = top - behind;
  const grounded = drop < 2.4;
  const mid = edge.point.clone().addScaledVector(across, depth / 2).setY(top + cfg.clearance);
  if (!hasRoom(c, mid, 0.9)) return false;

  // She crosses at the speed she came with. Fast, she takes off early and lands far behind it, and that leaves time to go up and down softly.
  const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
  const first = flat(c.pos, mid);
  const least = depth / 2 + 0.6;
  let T = clamp(Math.max(1.9 * first, first + least) / speed, cfg.minTime, cfg.maxTime);
  const land = new Vector3();
  let fits = false;
  for (let beyond = Math.max(least, speed * T - first); !fits; beyond = Math.max(least, beyond - 0.4)) {
    land.copy(mid).addScaledVector(across, beyond).setY(grounded ? behind : top - 0.5);
    // The ground may go up or down between the obstacle and the place where she lands.
    if (grounded && c.world.down(_v.copy(land).setY(top + 0.4), 3, _hit) && Math.abs(_hit.point.y - behind) < 1) land.y = _hit.point.y;
    fits = !grounded || hasRoom(c, land, C.body.height);
    if (beyond <= least) break;
  }
  if (!fits) return false;
  const length = first + flat(mid, land);
  T = clamp(length / speed, cfg.minTime * 0.75, cfg.maxTime);
  const pace = length / T;
  const over = clamp(first / pace, T * 0.3, T * 0.72);

  const start = _dir.clone().multiplyScalar(pace);
  const end = across.clone().multiplyScalar(pace);
  const path = new WarpPath()
    .key(0, c.pos, start)
    .key(over, mid, end)
    .key(T, land, end.clone().setY(grounded ? 0 : -4));

  // Lead with the hand on the side the wall is closer on, or swap hands when it is straight ahead.
  const left = new Vector3().crossVectors(UP, across);
  const lean = left.dot(edge.out);
  const side: 1 | -1 = Math.abs(lean) > 0.18 ? (lean < 0 ? 1 : -1) : c.lead;
  const kong = depth >= cfg.kongDepth;
  const inward = Math.min(kong ? 0.3 : 0.12, depth * 0.5);
  const alongEdge = leftAlong(edge.out);
  // Hands go down as she comes within an arm of the spot and stay until she has passed it by as much.
  const mark = offset(edge.point, edge.out, -inward, UP, 0);
  const reachAt = clamp(path.passes(mark, across, kong ? -0.9 : -0.5), 0.05, T * 0.45);
  const leaveAt = clamp(path.passes(mark, across, kong ? -0.14 : 0.14), reachAt + 0.06, T * 0.82);
  const width = depth * -across.dot(edge.out);
  const spot = (s: number) => plant(offset(edge.point, alongEdge, s, edge.out, -inward), edge.top, across, reachAt, leaveAt);
  begin(c, {
    kind: kong ? 'kong' : 'vault',
    path,
    duration: T,
    hands: kong ? [spot(0.2), spot(-0.2)] : side === 1 ? [spot(0.27), null] : [null, spot(-0.27)],
    feet: [null, null],
    side,
    yaw: yawOf(across.x, across.z),
    exit: across.multiplyScalar(Math.max(speed * cfg.keep, 3.5)).setY(grounded ? 0 : -4),
    grounded,
    height: edge.height,
    over: { edge: edge.point, out: edge.out, depth: width },
    above: over,
  });
  return true;
}

/** Up onto the obstacle. Low ones are a quick hop that keeps her speed, high ones a full climb. */
export function tryMantle(c: Character, edge: Edge, hanging = false): boolean {
  const cfg = C.mantle;
  const inward = edge.out.clone().negate();
  const low = !hanging && edge.height <= C.vault.maxHeight;
  const top = edge.point.y;
  const goal = offset(edge.point, inward, low ? 0.62 : 0.5, UP, 0);
  _v.copy(goal).setY(top + 0.02);
  if (!hasRoom(c, _v, C.body.height)) return false;

  const alongEdge = leftAlong(edge.out);
  const side = c.lead;
  const speed = c.speed;
  const height = Math.max(0, edge.height);

  if (low) {
    const travel = _dir.copy(c.vel).setY(0);
    if (speed > 1) travel.normalize();
    else travel.copy(inward);
    travel.addScaledVector(inward, 0.6).normalize();
    // At the speed she came with. Fast, she lands well past the edge, as long as there is room up there.
    const first = Math.max(0.05, _v.subVectors(edge.point, c.pos).setY(0).dot(inward) / travel.dot(inward));
    const pass = Math.max(speed, 2.5);
    const least = 0.62;
    const time = clamp((first + least) / pass, cfg.lowTime, 0.62);
    let beyond = Math.max(least, pass * time - first);
    for (; beyond > least; beyond = Math.max(least, beyond - 0.4)) {
      goal.copy(c.pos).addScaledVector(travel, first + beyond).setY(top + 0.4);
      if (!c.world.down(goal, 0.8, _hit) || Math.abs(_hit.point.y - top) > 0.25) continue;
      goal.y = _hit.point.y;
      if (hasRoom(c, _v.copy(goal).setY(goal.y + 0.02), C.body.height)) break;
    }
    if (beyond <= least) goal.copy(c.pos).addScaledVector(travel, first + least).setY(top);
    const length = first + beyond;
    const T = clamp(length / pass, cfg.lowTime * 0.6, 0.62);
    const pace = travel.clone().multiplyScalar(length / T);
    // Close to a high edge her legs need a moment longer than the way there takes.
    const over = clamp(Math.max((first / length) * T, height / 6.5), T * 0.25, T * 0.7);
    const path = new WarpPath()
      .key(0, c.pos, pace.clone().setY(c.ground.on ? 0 : clamp(c.vel.y, -3, 6)))
      .key(over, _v.copy(c.pos).addScaledVector(pace, over).setY(top + 0.04), pace)
      .key(T, goal, pace);
    // The hand goes down when she is within an arm of the spot, never faster than it can get there, and stays until she has passed it.
    const mark = offset(edge.point, inward, 0.12, UP, 0);
    const reachAt = clamp(path.passes(mark, travel, -0.5), Math.min(C.hands.ease, T * 0.4), T * 0.45);
    const leaveAt = clamp(path.passes(mark, travel, 0.14), reachAt + 0.06, T * 0.82);
    const hand = (s: number) => plant(offset(mark, alongEdge, s, UP, 0), edge.top, inward, reachAt, leaveAt);
    // The other side's foot meets the top where she comes down.
    const step = (s: number) => {
      const at = offset(goal, travel, -0.25, alongEdge, s);
      return plant(at, edge.top, travel, Math.max(over, path.passes(at, travel, -0.45)), T);
    };
    begin(c, {
      kind: 'hop',
      path,
      duration: T,
      hands: side === 1 ? [hand(0.27), null] : [null, hand(-0.27)],
      feet: side === 1 ? [null, step(-0.1)] : [step(0.1), null],
      side,
      yaw: yawOf(travel.x, travel.z),
      exit: travel.clone().multiplyScalar(Math.max(speed * cfg.lowKeep, 2.5)).setY(0),
      grounded: true,
      height: goal.y - c.pos.y,
      over: { edge: edge.point, out: edge.out, depth: Infinity },
      above: over,
      base: c.pos.y,
    });
    return true;
  }

  const T = hanging ? cfg.highTime : lerp(cfg.lowTime * 1.25, cfg.highTime, invLerp(1.3, 2.1, height));
  const start = hanging ? 0 : T * 0.14;
  const path = new WarpPath()
    .key(0, c.pos, hanging ? new Vector3() : c.vel.clone().multiplyScalar(0.35).setY(3.2))
    .key(T * 0.42, offset(edge.point, edge.out, 0.33, DOWNWARD, 0.98), new Vector3(0, 1.9 / T, 0))
    .key(T * 0.74, offset(edge.point, edge.out, 0.06, DOWNWARD, 0.12), inward.clone().multiplyScalar(0.9 / T).setY(0.62 / T))
    .key(T, goal, inward.clone().multiplyScalar(cfg.exitSpeed * 0.8));
  const hand = (s: number, until: number) => plant(offset(edge.point, alongEdge, s, inward, 0.055), edge.top, inward, start, T * until);
  const wall = (s: number, below: number, from: number, to: number) =>
    plant(offset(edge.point, alongEdge, s, DOWNWARD, below), edge.out, UP, T * from, T * to);
  const onTop = (s: number) => plant(offset(edge.point, alongEdge, s, inward, 0.26), edge.top, inward, T * 0.68, T);
  begin(c, {
    kind: 'mantle',
    path,
    duration: T,
    hands: [hand(0.23, side === 1 ? 0.84 : 0.74), hand(-0.23, side === 1 ? 0.74 : 0.84)],
    // One foot pushes off the wall, the other one steps on top.
    feet: side === 1 ? [wall(0.12, 1.5, 0.1, 0.5), onTop(-0.12)] : [onTop(0.12), wall(-0.12, 1.5, 0.1, 0.5)],
    side,
    yaw: yawOf(inward.x, inward.z),
    exit: inward.clone().multiplyScalar(c.intent.move.dot(inward) > 0.3 ? cfg.exitSpeed : 0.6),
    grounded: true,
    height: edge.point.y - c.pos.y,
    over: { edge: edge.point, out: edge.out, depth: Infinity },
  });
  return true;
}

/** Looks for something to vault, hop onto or climb while she runs. */
export function groundTricks(c: Character, jumpPressed: boolean): boolean {
  const { move } = c.intent;
  if (move.lengthSq() < 0.09) return false;
  const speed = c.speed;
  const cfg = C.vault;
  _dir.copy(speed > 1.5 ? c.vel : move).setY(0).normalize();
  if (_dir.dot(move) < 0.2) return false;

  if (speed > cfg.minSpeed && (cfg.auto || jumpPressed)) {
    const lead = cfg.lead * speed * (jumpPressed ? 1.7 : 1) + 0.4;
    const edge = findEdge(c, _dir, lead, C.body.step + 0.06, cfg.maxHeight);
    if (edge && headingInto(_dir, edge, cfg.maxAngle)) {
      if (tryVault(c, edge)) return true;
      if (edge.distance < lead * 0.75 && tryMantle(c, edge)) return true;
    }
  }
  if (jumpPressed) {
    const edge = findEdge(c, _dir, 0.75 + speed * 0.09, C.body.step + 0.06, C.mantle.groundHeight);
    if (edge && headingInto(_dir, edge, 55) && tryMantle(c, edge)) return true;
  }
  return false;
}
