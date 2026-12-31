import { follow, type Keys } from './lob';

/*
 * What her hand does with a Bolt while nothing else is going on, as in Peak Fowler. It always breathes and drifts a little, and the
 * wrist and the fingers follow the arm a moment later. After a while of standing still, the light hops onto her fingertips and rolls
 * along them and back. Anything she does cuts this short.
 */

/** Seconds that it takes to roll there and back, how long she stands still before the first time, and from one time to the next. */
const LENGTH = 2.8, FIRST = 3.5, EVERY = 8;
/** How far along the fingers the light has come: from the thumb, over to the little finger, and back. */
const ROLL: Keys = [[0, 0], [0.16, 0.08], [0.46, 1], [0.56, 1], [0.84, 0.08], [1, 0]];

const { sin, min } = Math;
/** Rises smoothly from 0 to 1 between two moments. */
const rise = (t: number, from: number, to: number) => {
  const s = min(1, Math.max(0, (t - from) / (to - from)));
  return s * s * (3 - 2 * s);
};

/** Changes to a hand. The numbers mean the same as in a gesture in `palm.ts`. */
export interface HandIdle {
  place: [number, number, number];
  arm: [number, number];
  roll: number;
  wrist: [number, number];
  /** For each finger, how much further its first and its middle joint bend, and how far it leans towards the thumb. */
  fingers: [number, number, number][];
  /** Where the light has gone (m): across the palm, off it, and towards the fingertips. */
  light: [number, number, number];
}

export class Idle {
  /** How much of the breathing shows, how far the light is on its way, and how much of that shows. */
  private calm = 1;
  private at = 0;
  private shown = 0;
  private playing = false;
  private quiet = 0;
  private wait = FIRST;

  stop(): void {
    this.playing = false;
    this.shown = this.quiet = 0;
    this.wait = FIRST;
  }

  /** `busy` is whether she does anything at all, and `calm` how much of the breathing should show. */
  update(busy: boolean, calm: number, time: number, dt: number): HandIdle {
    this.calm += (calm - this.calm) * (1 - Math.exp(-dt * (calm < this.calm ? 14 : 4)));
    if (busy) {
      this.quiet = 0;
      this.wait = FIRST;
      this.playing = false;
    } else if (this.playing) {
      this.at += dt / LENGTH;
      if (this.at >= 1) {
        this.playing = false;
        this.shown = this.quiet = 0;
        this.wait = EVERY * (0.75 + Math.random() * 0.5);
      }
    } else if ((this.quiet += dt) >= this.wait) {
      this.playing = true;
      this.at = 0;
      this.shown = 1;
    }
    // What was begun fades from where it is.
    if (!this.playing) this.shown *= Math.exp(-dt * 16);
    return this.now(time);
  }

  private now(t: number): HandIdle {
    const { calm, at, shown } = this;
    const breath = (late: number) => sin(t * 1.7 - late), drift = (late: number) => sin(t * 0.83 - late) + 0.5 * sin(t * 0.47 + 1.3 - late);
    // Every part follows the one before it a little later.
    const now: HandIdle = {
      place: [drift(0) * 0.0032 * calm, breath(0) * (0.0025 + 0.003 * calm), breath(0.6) * 0.003 * calm],
      arm: [breath(0.4) * 0.011 * calm, drift(0.4) * 0.011 * calm],
      roll: drift(0.8) * 0.028 * calm,
      wrist: [breath(1) * 0.032 * calm, drift(1.1) * 0.026 * calm],
      fingers: Array.from({ length: 5 }, (_, i) => [sin(t * 1.25 - i * 0.62) * (0.02 + 0.035 * calm), sin(t * 1.25 - i * 0.62 - 0.7) * 0.05 * calm, sin(t * 0.7 + i) * 0.018 * calm]),
      light: [0, 0, 0],
    };
    if (shown < 0.001) return now;
    // The hand tips, so that the light rolls along the fingertips, and each gives way as it passes.
    const [along] = follow(ROLL, at) as [number], [ahead] = follow(ROLL, min(1, at + 0.09)) as [number];
    const tilt = (ahead - along) * 1.5 + along * 0.35, over = rise(at, 0.05, 0.2) * (1 - rise(at, 0.82, 0.96));
    now.roll -= tilt * 0.55 * shown;
    now.wrist[0] -= over * 0.12 * shown;
    now.wrist[1] -= tilt * 0.12 * shown;
    now.place[0] += along * 0.006 * shown;
    now.place[1] += over * 0.006 * shown;
    now.fingers.forEach((finger, i) => {
      const near = Math.exp(-(((along * 3.4 + 0.75 - i) / 0.75) ** 2)) * rise(at, 0, 0.14) * (1 - rise(at, 0.86, 1)) * shown;
      finger[0] += near * (i ? -0.34 : 0.12);
      if (i) finger[1] += near * 0.12;
    });
    now.light = [along * 0.07 * shown, over * -0.035 * shown, over * (0.06 - along * 0.022) * shown];
    return now;
  }
}
