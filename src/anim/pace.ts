import { TAU, clamp, saturate } from '../core/math';
import { type Lift, timeToFall, timeToRise } from '../sim/jump';

/** Key poses that run with the physics: one key is the top of a jump, a later one the ground, wherever that is. */
export interface Course {
  top: number;
  ground: number;
  /** In a long fall she eases off at this key, and goes on when the ground is close. */
  wait: number;
  /** How much slower or faster than drawn the keys may run. */
  least: number;
  most: number;
}

/** Below this share of the drawn speed the ground is still far away. */
const CLOSE = 0.6;

/** How fast the keys have to run now, as a share of the speed they were drawn at. */
export function pace(at: number, vy: number, drop: number, lift: Lift, { top, ground, wait, least, most }: Course): { rate: number; least: number } {
  if (vy > 0 && at < top) return { rate: clamp((top - at) / Math.max(timeToRise(vy, lift), 1e-3), least, most), least };
  // The speed that brings her to the last key together with the ground. Only far above it she goes ahead of that and
  // then takes her time.
  const need = (ground - at) / Math.max(timeToFall(vy, drop, lift), 1e-3);
  least *= saturate((CLOSE - need) / 0.1);
  return { rate: clamp(need * Math.min(1, need / CLOSE), least * saturate((wait - at) / 0.08), most), least };
}

/** A long way down: she sways slowly and her legs tread the air a little. Her arms stay where they are. */
export function drift(keys: Float32Array, t: number, much: number): void {
  if (much <= 0) return;
  const [a, b] = [Math.sin(t * TAU * 0.6) * much, Math.cos(t * TAU * 0.6) * much];
  keys[4] += 4 * a;
  keys[7] -= 3 * a;
  keys[13] += 3 * b;
  keys[18] -= 3 * b;
  keys[22] -= 14 * a;
  keys[25] += 12 * b;
  keys[27] += 14 * a;
  keys[30] -= 12 * b;
}
