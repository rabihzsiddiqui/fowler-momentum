import { C } from '../config';

/** What took her into the air: nothing, a jump off something, or a beat of her wings. */
export type Lift = 'none' | 'jump' | 'wings';

/**
 * Vertical acceleration for a vertical speed. Falls are heavier than rises. The top of a jump is lighter than both,
 * but not after a beat of her wings: that throws her up hard and pulls her straight back down.
 */
export function gravityAt(vy: number, lift: Lift): number {
  const g = C.gravity;
  if (lift === 'wings') return vy > 0 ? g.wings : Math.max(g.wings, g.fall);
  const base = vy > 0 ? g.rise : g.fall;
  return lift === 'jump' && Math.abs(vy) < g.hangSpeed ? base * g.hang : base;
}

/** Take-off speed that peaks at exactly `height` under the current gravity settings. */
export function jumpSpeed(height: number, lift: Lift = 'jump'): number {
  const { rise, hang, hangSpeed, wings } = C.gravity;
  if (lift === 'wings') return Math.sqrt(2 * wings * height);
  const slow = (hangSpeed * hangSpeed) / (2 * rise * hang);
  if (height <= slow) return Math.sqrt(2 * rise * hang * height);
  return Math.sqrt(hangSpeed * hangSpeed + 2 * rise * (height - slow));
}

/** Seconds until the ground, falling from `drop` metres up at vertical speed `vy`. */
export function timeToFall(vy: number, drop: number, lift: Lift): number {
  let t = 0;
  const h = 1 / 60;
  while (drop > 0 && t < 4) {
    vy = Math.max(-C.gravity.terminal, vy - gravityAt(vy, lift) * h);
    drop += vy * h;
    t += h;
  }
  return t;
}
