import { Vector3 } from 'three';
import { GAPS, LEDGES, TOWER } from '../src/level/playground';
import type { Character } from '../src/sim/character';
import type { Course } from '../src/sim/course';

export type Step = { name: string; act: (c: Character) => void; done: (c: Character) => boolean; limit?: number };

const to = new Vector3();

/** Holds the stick towards a point. */
export const steer = (c: Character, x: number, z: number, sprint = true) => {
  to.set(x - c.pos.x, 0, z - c.pos.z).normalize();
  c.intent.move.copy(to);
  c.intent.sprint = sprint;
};
export const hold = (c: Character, yawDeg: number, sprint = true) => {
  const a = (yawDeg * Math.PI) / 180;
  c.intent.move.set(Math.sin(a), 0, Math.cos(a));
  c.intent.sprint = sprint;
};
export const jump = (c: Character) => {
  c.intent.jump = c.intent.jumpHeld = true;
};

/** Runs one lap of the loop with the same inputs a player has. */
export function lapSteps(course: Course): Step[] {
  const steps: Step[] = [];
  const go = (name: string, act: Step['act'], done: Step['done'], limit = 8) => steps.push({ name, act, done, limit });

  go('sprint', (c) => hold(c, 0), (c) => c.pos.z > 50, 14);
  go('stairs', (c) => hold(c, 0, false), (c) => c.pos.z > 58.5);
  go('landing', (c) => steer(c, -33, 60, false), (c) => c.pos.x > -35);
  go('roofs', (c) => steer(c, c.pos.x + 3, 60, false), (c) => c.pos.x > -2);

  // Gaps: jump off just before every edge.
  let edge = -3.4;
  [7.4, 6.5, 7, 7.5, 8].forEach((length, i) => {
    edge += length;
    const at = edge;
    edge += GAPS[i];
    const beyond = edge;
    go(`gap ${GAPS[i]}`, (c) => steer(c, c.pos.x + 6, 60), (c) => c.pos.x > at - 1.1);
    go(`over ${GAPS[i]}`, (c) => {
      steer(c, c.pos.x + 6, 60);
      if (c.ground.on && c.state === 'ground') jump(c);
    }, (c) => c.pos.x > beyond && c.ground.on);
  });

  go('to the ramp', (c) => steer(c, 68, 54, false), (c) => c.pos.z < 55.5);
  go('vaults', (c) => steer(c, 68, c.pos.z - 6), (c) => c.pos.z < -12.8, 12);

  for (const h of LEDGES) {
    let waited = 0;
    go(`ledge ${h}`, (c) => {
      steer(c, 68, c.pos.z - 4, false);
      waited = c.speed < 0.6 && c.ground.on ? waited + 1 : 0;
      if (waited > 4) jump(c);
    }, (c) => c.ground.on && c.state === 'ground' && Math.abs(c.pos.y - h) < 0.02, 6);
  }

  // Pair of walls
  go('run-up', (c) => steer(c, 68, c.pos.z - 6), (c) => c.pos.z < -36.3);
  go('onto the wall', (c) => (hold(c, 200), c.ground.on && jump(c)), (c) => c.state === 'wall', 2);
  go('along', (c) => hold(c, 180), (c) => c.time > 0.25, 2);
  go('across', (c) => (hold(c, 160), c.state === 'wall' && c.wall!.normal.x > 0 && jump(c)), (c) => c.state === 'wall' && c.wall!.normal.x < 0, 2);
  // Bent wall, straight from the last one or by way of the platform in between
  go('bend', (c) => {
    if (c.state === 'wall') c.intent.move.copy(c.wall!.along);
    else if (c.pos.x > 64 && c.pos.z > -58) hold(c, c.ground.on ? 175 : 180);
    else hold(c, 270);
    if (c.ground.on && c.pos.x > 64 && c.pos.z < -54.8) jump(c);
  }, (c) => c.ground.on && c.pos.x < 56 && c.pos.y > 7, 8);
  // Shaft
  go('to the shaft', (c) => steer(c, 45.2, -64, false), (c) => c.pos.x < 46.2);
  go('at the wall', (c) => (steer(c, 44.8, -61, false), c.pos.z > -63 && c.ground.on && jump(c)), (c) => c.state === 'wall', 4);
  go('climb', (c) => {
    if (c.pos.y > TOWER[0]) hold(c, 270, false);
    else if (c.state === 'wall' && c.wall!.push < 0 && c.time > 0.04) {
      c.intent.move.set(-0.05, 0, c.wall!.normal.z).normalize();
      jump(c);
    }
  }, (c) => c.ground.on && c.pos.y > TOWER[0] - 0.05, 14);

  // Drops
  go('tower', (c) => steer(c, c.pos.x - 6, -64, false), (c) => c.pos.x < 17.4 && !c.ground.on, 12);
  go('last drop', (c) => {
    steer(c, c.pos.x - 6, -64, false);
    if (c.pos.y < 1.6) c.intent.crouch = true;
  }, (c) => c.ground.on, 4);
  go('to the beams', (c) => steer(c, c.pos.x - 6, -64), (c) => c.pos.x < 8.2 && c.state === 'ground', 4);
  go('under the beams', (c) => {
    steer(c, c.pos.x - 6, -64);
    // Presses again whenever she is back on her feet.
    if (!c.intent.crouchHeld || (c.state === 'ground' && c.time < 0.01)) c.intent.crouch = true;
    c.intent.crouchHeld = true;
  }, (c) => c.pos.x < -17, 9);

  // Arena and home
  go('to the arena', (c) => {
    c.intent.crouchHeld = false;
    steer(c, -21, -57);
  }, (c) => c.pos.z > -58.5, 5);
  // One hit on a dummy opens the gate on the far side.
  go('through the arena', (c) => {
    steer(c, -14.6, -42.8);
    if (Math.hypot(c.pos.x + 13.2, c.pos.z + 42.8) < 2.6 && c.state === 'ground') c.intent.attack = true;
  }, () => !course.shut, 6);
  go('out', (c) => steer(c, c.pos.x > -34 ? -34 : -39, -38), (c) => c.pos.x < -37, 6);
  go('home', (c) => steer(c, -44, -31), (c) => c.pos.z > -33.4, 6);
  return steps;
}

/** Feeds the steps to her one after the other. Call once per tick, before the tick. */
export class Bot {
  private readonly steps: Step[];
  private at = 0;
  private time = 0;
  /** How every step ended, for finding out where a lap goes wrong. */
  readonly log: string[] = [];

  constructor(course: Course, steps = lapSteps) {
    this.steps = steps(course);
  }

  get finished(): boolean {
    return this.at >= this.steps.length;
  }
  get doing(): string {
    return this.steps[this.at]?.name ?? 'done';
  }

  drive(c: Character, dt: number): void {
    while (!this.finished && this.steps[this.at].done(c) && this.time > 0) {
      this.log.push(`${this.steps[this.at].name}: ${this.time.toFixed(2)} s, ${c.state} at ${c.pos.toArray().map((v) => v.toFixed(1))}, ${c.speed.toFixed(1)} m/s`);
      this.at++;
      this.time = 0;
    }
    if (this.finished) return;
    const s = this.steps[this.at];
    this.time += dt;
    if (this.time > (s.limit ?? 8)) throw new Error(`stuck at "${s.name}" in ${c.state} at ${c.pos.toArray().map((v) => v.toFixed(2))}`);
    s.act(c);
  }
}
