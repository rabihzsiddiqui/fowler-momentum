import { Vector3 } from 'three';
import { C } from '../config';
import { UP, clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import type { Cue } from './cues';

/** After a landing her feet are quiet for this long (s). */
const HUSH = 0.12;
/** Two feet that come down together are one sound (s). */
const APART = 0.06;
/**
 * How fast a foot was is forgotten by half in this time (s). In a run it is fastest well before it stands, and slows down to meet the
 * ground. In a fight it often waits just above the ground first, and then what it did before that does not count.
 */
const RECALL = { run: 0.25, fight: 0.08 };
/** Faster than this her foot was put somewhere else, by a new start for example (m/s). */
const PLACED = 30;
/** The hardest a foot comes down in a fight. Otherwise it depends on how fast she goes: a foot that hurries back under her is no stomp (m/s). */
const HARDEST = 6;
const hardest = (speed: number) => 2 + speed / 4;
/** What a foot coming down and the way she makes count in a step, both per m/s. Together they are 1 at a run. */
const DOWN = 0.3, ALONG = 0.06;

const _v = new Vector3();
const _down = new Vector3();

/** A foot in one picture. */
export interface Footing {
  /** It stands on something. */
  down: boolean;
  /** Where its ankle is in the world. */
  at: Vector3;
}

/** How a foot met the ground, in m/s. */
export interface Tread {
  /** Down onto it. */
  drop: number;
  /** Along it. */
  sweep: number;
}

class Tracked {
  down = true;
  known = false;
  readonly was = new Vector3();
  drop = 0;
  sweep = 0;
}

/** Hears a foot come down, and how, from where her feet are in each picture. */
export class Footfalls {
  private readonly feet = [new Tracked(), new Tracked()];
  private since = 9;
  private quiet = 0;

  /** Something louder than a step happens now. */
  hush(): void {
    this.quiet = HUSH;
  }

  /** The foot that came down since the last picture, if one did. `normal` points out of what she steps on. */
  update(feet: readonly Footing[], dt: number, fighting = false, normal: Vector3 = UP): Tread | null {
    let tread: Tread | null = null;
    const keep = 1 - damp(fighting ? RECALL.fight : RECALL.run, dt);
    this.since += dt;
    this.quiet = Math.max(0, this.quiet - dt);
    feet.forEach((foot, k) => {
      const t = this.feet[k];
      const fresh = foot.down && !t.down;
      // A foot that stood until now starts from nothing.
      if (!foot.down && t.down) t.drop = t.sweep = 0;
      if (dt > 0 && (!foot.down || fresh)) {
        t.drop *= keep;
        t.sweep *= keep;
        _v.subVectors(foot.at, t.was).divideScalar(dt);
        if (t.known && _v.length() < PLACED) {
          const drop = -_v.dot(normal);
          t.drop = Math.max(t.drop, drop);
          t.sweep = Math.max(t.sweep, _down.copy(normal).multiplyScalar(drop).add(_v).length());
        }
      }
      // The harder one is heard when both come down.
      if (fresh && (!tread || t.drop > tread.drop)) tread = { drop: t.drop, sweep: t.sweep };
      t.was.copy(foot.at);
      t.known = true;
      t.down = foot.down;
    });
    if (!tread || this.quiet > 0 || this.since < APART) return null;
    this.since = 0;
    return tread;
  }
}

/** Heels sink into grass and earth: the click is gone, and what is left is deeper. */
const SOFT = { pitch: 0.72, dull: 950 };

/**
 * One step in heels. It is as hard as her foot really comes down, and harder the faster she goes: soft when she only shifts her weight,
 * hard and a little deeper in a sprint. In a fight she hardly travels, so there it is the foot itself that counts: a lunge lands hard,
 * a shuffle hardly at all.
 */
export function step({ drop, sweep }: Tread, speed: number, fighting: boolean, soft = false): Cue {
  const s = C.sound;
  const force = DOWN * Math.min(drop, fighting ? HARDEST : hardest(speed)) * s.stepForce + ALONG * (fighting ? sweep : speed) * s.stepSpeed;
  const volume = clamp(0.9 * force ** 1.25, 0.06, 1.7) * (fighting ? s.stepsFight : 1);
  const pitch = clamp(1.15 - 0.14 * force, 0.9, 1.12);
  return soft ? { name: 'step', mix: 'steps', volume: volume * s.stepsSoft, pitch: pitch * SOFT.pitch, dull: SOFT.dull } : { name: 'step', mix: 'steps', volume, pitch };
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
