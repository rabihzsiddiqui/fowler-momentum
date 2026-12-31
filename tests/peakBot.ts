import { DECKS, GAPS, GAP_RADIUS, HIGH, SPOTS, STEPS, STEP_AT, VAULT_RADIUS } from '../src/level/peak';
import { type Spot, beside } from '../src/level/peakGround';
import type { Character } from '../src/sim/character';
import type { Course } from '../src/sim/course';
import { type Step, hold, jump, steer } from './bot';

const DEG = Math.PI / 180;
/** Metres she has come past a spot, along its direction. */
export const past = (c: Character, s: Spot) => (c.pos.x - s.x) * Math.sin(s.yaw * DEG) + (c.pos.z - s.z) * Math.cos(s.yaw * DEG);
/** Metres to the left of the line through a spot. */
export const aside = (c: Character, s: Spot) => (c.pos.x - s.x) * Math.cos(s.yaw * DEG) - (c.pos.z - s.z) * Math.sin(s.yaw * DEG);
const to = (c: Character, s: Spot, sprint = true) => steer(c, s.x, s.z, sprint);
/** Along the line through a spot, a few metres ahead of her. */
const follow = (c: Character, s: Spot, sprint = true) => to(c, beside(s, past(c, s) + 6), sprint);
/** Around a bend to the left with its middle `radius` metres to the left of a spot. Returns how far she is through it (degrees). */
function around(c: Character, s: Spot, radius: number, sprint = true): number {
  const m = beside(s, 0, radius);
  const at = Math.atan2(c.pos.x - m.x, c.pos.z - m.z) / DEG + 90 - s.yaw;
  const turned = ((((at + 180) % 360) + 360) % 360) - 180;
  to(c, beside({ x: m.x, z: m.z, yaw: s.yaw + turned + (5 / radius) / DEG }, 0, -radius), sprint);
  return turned;
}

/** One lap of the training grounds, with the same inputs a player has. */
export function peakSteps(course: Course): Step[] {
  const steps: Step[] = [];
  const go = (name: string, act: Step['act'], done: Step['done'], limit = 8) => steps.push({ name, act, done, limit });
  const { start, vaultsAt, roofsAt, gapsAt, knoll, edge, across, bendAt, bendEnd, climbAt, foot, hillAt, hillEnd, arenaIn, middle, arenaOut } = SPOTS;

  go('sprint', (c) => follow(c, start), (c) => past(c, vaultsAt) > 0, 14);
  go('vaults', (c) => void around(c, vaultsAt, VAULT_RADIUS), (c) => past(c, roofsAt) > 0, 12);
  go('roofs', (c) => follow(c, roofsAt), (c) => past(c, gapsAt) > 0);
  let edgeAt = 0;
  GAPS.forEach((gap, i) => {
    edgeAt += DECKS[i];
    const from = edgeAt / GAP_RADIUS / DEG;
    edgeAt += gap;
    const until = edgeAt / GAP_RADIUS / DEG;
    let at = 0;
    go(`gap ${gap}`, (c) => (at = around(c, gapsAt, GAP_RADIUS)), () => at > from - 1.1 / GAP_RADIUS / DEG);
    go(`over ${gap}`, (c) => {
      at = around(c, gapsAt, GAP_RADIUS);
      if (c.ground.on && c.state === 'ground' && at < until) jump(c);
    }, (c) => at > until && c.ground.on);
  });
  go('knoll', (c) => follow(c, knoll), (c) => past(c, edge) > -1.2);
  go('onto the wall', (c) => (hold(c, edge.yaw + 20), c.ground.on && jump(c)), (c) => c.state === 'wall', 2);
  go('along', (c) => hold(c, edge.yaw), (c) => c.time > 0.25, 2);
  go('across', (c) => (hold(c, edge.yaw - 20), c.state === 'wall' && c.wall!.side > 0 && jump(c)), (c) => c.state === 'wall' && c.wall!.side < 0, 2);
  go('bend', (c) => {
    if (c.state === 'wall') c.intent.move.copy(c.wall!.along);
    else if (past(c, bendAt) < 2) hold(c, bendAt.yaw - (c.ground.on ? 5 : 0));
    else around(c, bendAt, 10);
    c.intent.sprint = true;
    if (c.ground.on && past(c, across) > 4 && past(c, bendEnd) < -2) jump(c);
  }, (c) => c.ground.on && past(c, bendEnd) > -1.5, 8);
  // Up between the walls: two jumps for every step, without slowing down.
  go('to the climb', (c) => follow(c, climbAt), (c) => past(c, climbAt) > STEP_AT[0] - 6.2);
  STEP_AT.forEach((at, i) => go(`step ${i + 1}`, (c) => {
    follow(c, climbAt);
    const top = HIGH.climb + STEPS[i];
    if (c.state === 'ground' && c.pos.y < top - 0.5 && past(c, climbAt) > at - 6.2) jump(c);
    else if (c.state === 'air' && c.vel.y < 1.2 && c.pos.y < top) jump(c);
  }, (c) => c.ground.on && c.pos.y > HIGH.climb + STEPS[i] - 0.05, 4));
  go('off the tower', (c) => follow(c, climbAt), (c) => past(c, foot) > 1 && c.ground.on, 6);
  go('slide', (c) => {
    follow(c, past(c, hillEnd) < -6 ? hillAt : hillEnd);
    if (c.state !== 'roll') {
      if (!c.intent.crouchHeld) c.intent.crouch = true;
      c.intent.crouchHeld = true;
    }
  }, (c) => past(c, arenaIn) > 1, 9);
  go('through the arena', (c) => {
    c.intent.crouchHeld = false;
    if (course.shut) {
      to(c, beside(middle, -2, 2.4));
      if (past(c, middle) > -6 && c.state === 'ground') c.intent.attack = true;
    } else follow(c, middle);
  }, (c) => past(c, arenaOut) > 0.5, 8);
  go('home', (c) => {
    const turn = 360 - arenaOut.yaw;
    const bend = beside(start, -21 * Math.sin(turn * DEG) + 0, 0);
    if (past(c, arenaOut) < 8) follow(c, arenaOut);
    else if (c.pos.x > start.x + 6) to(c, { ...bend, x: start.x, z: bend.z + 10, yaw: 0 });
    else follow(c, start);
  }, (c) => past(c, start) > 0.4, 9);
  return steps;
}
