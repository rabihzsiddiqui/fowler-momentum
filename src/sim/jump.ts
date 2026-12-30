import { C } from '../config';

/** Vertical acceleration for a vertical speed. Falls are heavier than rises and the apex is lighter than both. */
export function gravityAt(vy: number, hang: boolean): number {
  const g = C.gravity;
  const base = vy > 0 ? g.rise : g.fall;
  return hang && Math.abs(vy) < g.hangSpeed ? base * g.hang : base;
}

/** Take-off speed that peaks at exactly `height` under the current gravity settings. */
export function jumpSpeed(height: number): number {
  const { rise, hang, hangSpeed } = C.gravity;
  const slow = (hangSpeed * hangSpeed) / (2 * rise * hang);
  if (height <= slow) return Math.sqrt(2 * rise * hang * height);
  return Math.sqrt(hangSpeed * hangSpeed + 2 * rise * (height - slow));
}

/** Seconds until the ground, falling from `drop` metres up at vertical speed `vy`. */
export function timeToFall(vy: number, drop: number, hang: boolean): number {
  let t = 0;
  const h = 1 / 60;
  while (drop > 0 && t < 4) {
    vy = Math.max(-C.gravity.terminal, vy - gravityAt(vy, hang) * h);
    drop += vy * h;
    t += h;
  }
  return t;
}
