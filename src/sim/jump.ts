import { C } from '../config';

/** What took her into the air: nothing, a jump off something, or a beat of her wings. */
export type Lift = 'none' | 'jump' | 'wings';

/**
 * Vertical acceleration for a vertical speed. Falls are heavier than rises. The top of a jump is lighter than both.
 * A beat of her wings throws her up harder and higher, and the top of that is only a little lighter, so that she turns
 * over it instead of hanging there.
 */
export function gravityAt(vy: number, lift: Lift): number {
  const g = C.gravity;
  const base = vy <= 0 ? g.fall : lift === 'wings' ? g.wings : g.rise;
  return lift !== 'none' && Math.abs(vy) < g.hangSpeed ? base * (lift === 'wings' ? g.wingsTop : g.hang) : base;
}

/** Take-off speed that peaks at exactly `height` under the current gravity settings. */
export function jumpSpeed(height: number, lift: Lift = 'jump'): number {
  const { hangSpeed } = C.gravity;
  const top = gravityAt(1e-6, lift);
  const rise = gravityAt(hangSpeed + 1e-6, lift);
  const slow = (hangSpeed * hangSpeed) / (2 * top);
  if (height <= slow) return Math.sqrt(2 * top * height);
  return Math.sqrt(hangSpeed * hangSpeed + 2 * rise * (height - slow));
}

/** Seconds until the top. */
export function timeToRise(vy: number, lift: Lift): number {
  if (vy <= 0) return 0;
  const { hangSpeed } = C.gravity;
  return Math.min(vy, hangSpeed) / gravityAt(1e-6, lift) + Math.max(0, vy - hangSpeed) / gravityAt(hangSpeed + 1e-6, lift);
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

/** How much higher she gets. */
export function riseLeft(vy: number, lift: Lift): number {
  if (vy <= 0) return 0;
  const { hangSpeed } = C.gravity;
  const slow = Math.min(vy, hangSpeed);
  return (slow * slow) / (2 * gravityAt(1e-6, lift)) + (vy * vy - slow * slow) / (2 * gravityAt(hangSpeed + 1e-6, lift));
}
