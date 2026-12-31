import type { Vector3 } from 'three';
import type { Character } from './character';

/** A line she has to run through. */
export interface Gate {
  name: string;
  /** Middle of the line, on the ground. */
  at: Vector3;
  yaw: number;
  width: number;
  height: number;
  /** Stays shut until she has landed a hit since the gate before it. */
  sealed?: boolean;
}

export interface Lap {
  time: number;
  /** Time at every gate after the start. The last one is the finish. */
  splits: number[];
}

export type CourseEvent =
  | { type: 'start' }
  /** `delta` is the difference to the best lap at this gate, or null without one. */
  | { type: 'gate'; index: number; time: number; delta: number | null }
  /** A sealed gate opened. */
  | { type: 'open'; index: number }
  | { type: 'finish'; lap: Lap; delta: number | null; best: boolean };

/** Times laps. Counts simulated time, down to the moment within a tick at which she crosses a gate. */
export class Course {
  running = false;
  time = 0;
  /** Gate she has to reach next. 0 is the start line, and the finish of a running lap. */
  next = 0;
  splits: number[] = [];
  best: Lap | null = null;
  last: Lap | null = null;
  readonly events: CourseEvent[] = [];
  private hit = false;

  constructor(public gates: readonly Gate[]) {}

  /** Another map with another lap. */
  lay(gates: readonly Gate[], best: Lap | null): void {
    this.gates = gates;
    this.best = best;
    this.last = null;
    this.events.length = 0;
    this.reset();
  }

  /** Gives up the current lap. */
  reset(): void {
    this.running = false;
    this.time = 0;
    this.next = 0;
    this.splits = [];
    this.hit = false;
  }

  /** She landed a hit on somebody. */
  strike(): void {
    if (!this.shut) return;
    this.hit = true;
    this.events.push({ type: 'open', index: this.next });
  }

  /** The next gate is still waiting for a hit. */
  get shut(): boolean {
    return this.running && !!this.gates[this.next].sealed && !this.hit;
  }

  /** The gate she passed last, where a restart puts her. */
  get checkpoint(): Gate | null {
    return this.running ? this.gates[(this.next + this.gates.length - 1) % this.gates.length] : null;
  }

  tick(c: Character, dt: number): void {
    if (this.running) this.time += dt;
    if (this.shut) return;
    const share = this.crossed(this.gates[this.next], c.prevPos, c.pos);
    if (share < 0) return;
    /** What is left of this tick after the line. */
    const rest = (1 - share) * dt;
    if (!this.running) return this.begin(rest);
    const time = this.time - rest;
    const delta = this.best ? time - this.best.splits[this.splits.length] : null;
    this.splits.push(time);
    this.hit = false;
    if (this.next !== 0) {
      this.events.push({ type: 'gate', index: this.next, time, delta });
      this.next = (this.next + 1) % this.gates.length;
      return;
    }
    const lap = { time, splits: this.splits };
    const best = !this.best || time < this.best.time;
    this.last = lap;
    if (best) this.best = lap;
    this.events.push({ type: 'finish', lap, delta, best });
    // The finish is the start of the next lap.
    this.begin(rest);
  }

  private begin(time: number): void {
    this.running = true;
    this.time = time;
    this.splits = [];
    this.next = 1;
    this.events.push({ type: 'start' });
  }

  /** Share of the way from `a` to `b` at which the line is crossed forwards, or -1. */
  private crossed(g: Gate, a: Vector3, b: Vector3): number {
    const s = Math.sin(g.yaw);
    const k = Math.cos(g.yaw);
    const before = (a.x - g.at.x) * s + (a.z - g.at.z) * k;
    const after = (b.x - g.at.x) * s + (b.z - g.at.z) * k;
    if (before >= 0 || after < 0) return -1;
    const t = before / (before - after);
    const x = a.x + (b.x - a.x) * t - g.at.x;
    const z = a.z + (b.z - a.z) * t - g.at.z;
    const y = a.y + (b.y - a.y) * t - g.at.y;
    return Math.abs(x * k - z * s) <= g.width / 2 && y > -0.6 && y < g.height ? t : -1;
  }
}

/** 0.5 becomes +0.50. */
export const gap = (seconds: number): string => `${seconds < 0 ? '-' : '+'}${Math.abs(seconds).toFixed(2)}`;

/** 83.456 becomes 1:23.45. */
export function clock(seconds: number): string {
  const cs = Math.floor(seconds * 100 + 1e-6);
  const m = Math.floor(cs / 6000);
  return `${m}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}
