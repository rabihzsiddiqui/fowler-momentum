import { C } from '../config';
import { lerp, saturate, smoothstep } from '../core/math';
import type { Cue } from './cues';

/** After a landing her feet are quiet for this long (s). */
const HUSH = 0.12;
/** Two feet that come down together are one sound (s). */
const APART = 0.06;

/** Hears a foot come down, from which feet are planted in each picture. */
export class Footfalls {
  private was: readonly [boolean, boolean] = [true, true];
  private since = 9;
  private quiet = 0;

  /** Something louder than a step happens now. */
  hush(): void {
    this.quiet = HUSH;
  }

  /** Whether a foot came down since the last picture. */
  update(planted: readonly [boolean, boolean], dt: number): boolean {
    const [left, right] = [planted[0] && !this.was[0], planted[1] && !this.was[1]];
    this.was = [planted[0], planted[1]];
    this.since += dt;
    this.quiet = Math.max(0, this.quiet - dt);
    if (!(left || right) || this.quiet > 0 || this.since < APART) return false;
    this.since = 0;
    return true;
  }
}

/** One step in heels at a speed (m/s): soft when she only shifts her weight, hard and a little deeper in a sprint. */
export function step(speed: number): Cue {
  const fast = saturate((speed - C.run.speed) / Math.max(0.1, C.sprint.speed - C.run.speed));
  const volume = lerp(0.35, 1, saturate(speed / C.run.speed)) + 0.45 * fast;
  return { name: 'step', mix: 'steps', volume, pitch: 1.05 - 0.12 * fast };
}

export interface Bed {
  /** 0 to 1. */
  volume: number;
  rate: number;
}

/** The ground under a slide. */
export function scrape(speed: number): Bed {
  const k = saturate(speed / C.slide.maxBoost);
  return { volume: smoothstep(0, 0.9, k), rate: lerp(0.75, 1.2, k) };
}

/** Air past her ears, in any direction, so a long fall roars too. */
export function rush(speed: number): Bed {
  const { windFrom, windFull } = C.sound;
  const k = saturate((speed - windFrom) / Math.max(0.1, windFull - windFrom));
  return { volume: k ** 0.8, rate: lerp(0.8, 1.35, k) };
}
