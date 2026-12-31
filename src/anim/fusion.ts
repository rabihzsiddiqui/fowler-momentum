import { C } from '../config';
import { smoothstep } from '../core/math';
import type { StateId } from '../sim/character';
import type { Arms } from '../sim/combat/strikes';

/** Where the two daggers meet and become one, on the way from 0 to 1. */
export const MEET = 0.5;
/** Key time at which her body has settled again. The weapon itself is done at 1. */
export const SETTLED = 1.5;
/** Key time at which the sword parts. That is sooner than its way back would be, so that she can throw her arms open. */
const PART = 0.4;
/** What she does in these states needs the weapon now, and it changes this many times as fast. */
export const AT_ONCE: ReadonlySet<StateId> = new Set<StateId>(['strike', 'rush', 'charge', 'dive', 'guard', 'dodge']);
export const HURRY = 8;
/** Seconds from the switch until the two daggers touch, or the sword parts. */
export const touch = (joins: boolean) => Math.max(0.05, C.weapons.fuse) * (joins ? MEET : PART);

/** The two daggers become the sword, and the sword parts into the two daggers again. */
export class Fusion {
  /** 0 two daggers, 1 one sword. */
  at = 0;
  /** 1 while they come together, -1 while they part, 0 when it is done. */
  way: 1 | -1 | 0 = 0;
  /** Key time of the movement: 0 to 1 while the weapon changes, on to `SETTLED` until her body is done. */
  time = SETTLED;
  /** Whether the movement on screen brings the daggers together. */
  joins = true;

  /** `shown` is false while she holds nothing yet: then the weapon simply appears. `hurry`: she needs it now. */
  update(arms: Arms, shown: boolean, hurry: boolean, dt: number): void {
    const goal = arms === 'hands' ? Math.round(this.at) : arms === 'sword' ? 1 : 0;
    if (!shown || arms === 'hands') {
      this.at = goal;
      this.time = SETTLED;
    } else if (goal !== this.at && (this.way === 0 || goal === 1 !== this.joins)) {
      // From the start, or from wherever the way there was broken off
      this.joins = goal === 1;
      this.time = this.joins ? this.at : this.at > MEET ? ((1 - this.at) / (1 - MEET)) * PART : 1 - (this.at / MEET) * (1 - PART);
    }
    this.time = Math.min(SETTLED, this.time + (dt / Math.max(0.05, C.weapons.fuse)) * (hurry ? HURRY : 1));
    if (this.at !== goal) {
      const t = Math.min(1, this.time);
      this.at = this.joins ? t : t < PART ? 1 - (t / PART) * (1 - MEET) : MEET * (1 - (t - PART) / (1 - PART));
    }
    this.way = goal > this.at ? 1 : goal < this.at ? -1 : 0;
  }

  /** Her body is still busy with it. */
  get moving(): boolean {
    return this.time < SETTLED;
  }

  /** The blades are one. */
  get one(): boolean {
    return this.at >= MEET;
  }

  /** 0 to 1: how far the blade of a dagger has grown into the one of the sword. */
  get grown(): number {
    return smoothstep(MEET + 0.02, MEET + 0.22, this.at);
  }

  /** 0 to 1: light in the steel. Brightest when they meet. */
  get light(): number {
    return this.at < MEET ? smoothstep(0.05, MEET, this.at) : 1 - smoothstep(MEET + 0.1, 0.98, this.at);
  }

  /** 0 to 1: how much her arms belong to it. */
  get arms(): number {
    return smoothstep(0, 0.12, this.time) * (1 - smoothstep(1.05, SETTLED, this.time));
  }

  /** 0 to 1: light behind the blades. */
  get trail(): number {
    return smoothstep(0.1, 0.25, this.time) * (1 - smoothstep(1.05, 1.3, this.time));
  }
}
