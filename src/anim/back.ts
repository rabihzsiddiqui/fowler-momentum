import { TAU } from '../core/math';
import { Flow } from './low';
import { type Key, type V3, newChannels } from './poser';

/**
 * A key pose off the ground. Her back has two halves that can bend against each other, and instead of how her neck
 * bends it says where she looks: down, to her left, tilted to her left, seen from the way she faces.
 */
export type AirKey = Omit<Key, 'spine' | 'head'> & { low: V3; high: V3; look: V3 };

/** Lower half, upper half, look: three angles each, in degrees. */
export type Bend = Float32Array;
export const newBend = (): Bend => new Float32Array(9);

/** A movement runs up her back: the upper half does everything a moment after the lower one (s). */
const LATER = 0.035;

/** Her back and her eyes on their way through the key poses. */
export class Back {
  private readonly flow: Flow;
  private readonly part = newChannels();

  constructor(keys: readonly AirKey[]) {
    this.flow = new Flow(keys.map(({ t, low, high, look }) => ({ t, turn: low, spine: high, head: look })));
  }

  sample(at: number, out: Bend): Bend {
    const { flow, part } = this;
    flow.sample(at, part);
    out.set(part.subarray(3, 6), 0);
    out.set(part.subarray(9, 12), 6);
    flow.sample(at - LATER, part);
    out.set(part.subarray(6, 9), 3);
    return out;
  }
}

/** The rest of her, for everything that knows a back only as a whole. */
export function whole(keys: readonly AirKey[]): Key[] {
  return keys.map(({ low, high, look: _, ...key }) => ({ ...key, spine: [low[0] + high[0], low[1] + high[1], low[2] + high[2]], head: [0, 0, 0] }));
}

export function mixBend(a: Bend, b: Bend, w: number): Bend {
  for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * w;
  return a;
}

/** Her part of `drift`: on a long way down her back goes against her hips. */
export function driftBend(a: Bend, t: number, much: number): void {
  a[1] -= 3 * Math.sin(t * TAU * 0.6) * much;
  a[3] += 2 * Math.cos(t * TAU * 0.6) * much;
}

export function mirrorBend(a: Bend): Bend {
  for (const i of [1, 2, 4, 5, 7, 8]) a[i] = -a[i];
  return a;
}
