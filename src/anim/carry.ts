import { approach, clamp, saturate, smooth } from '../core/math';
import type { Strike } from '../sim/combat/strikes';
import { momentOf, stageOf } from './fighter';
import type { Locomotion } from './locomotion';
import { type StrikePose, strikePose } from './strikes';

/** Seconds the leg that pushes takes to leave the run for the blow, the one that strikes, and both to come back. */
const LEAVES = 0.065;
const SWINGS = 0.15;
const COMES = 0.08;
/** The leg that strikes leaves the run this long before the other one has pushed her off (s). */
const SOON = 0.12;
/** Her steps are at most this much slower or quicker so that the push meets the blow. */
const SLOW = 0.75;
const QUICK = 1.35;
/** Fastest the run goes on while nobody sees it, in flight. */
const HURRY = 3.5;

/**
 * The baked run under an attack that grows out of it. Her legs belong to the run until a foot has pushed her off, and
 * again from the moment one comes down, with the run's own steps: the clip only waits in flight until she is there.
 * In between they belong to the blow. An attack out of a roll or a slide has only the second half of that.
 */
export class Carry {
  on = false;
  /** 0 to 1: how much each leg belongs to the blow. */
  readonly legs: [number, number] = [0, 0];
  private readonly way: [number, number] = [0, 0];
  private pose: StrikePose | null = null;
  private strike: Strike | null = null;
  /** When a foot leaves the ground and when one comes down (s), and which ones. */
  private off = 0;
  private down = 0;
  private push: 0 | 1 = 0;
  private foot: 0 | 1 = 1;

  /**
   * An attack begins. `side` is -1 for one that is drawn mirrored, or null if she may choose: then the foot whose push
   * comes at the right moment decides. Returns the side.
   */
  begin(s: Strike, gait: Locomotion, side: 1 | -1 | null): 1 | -1 {
    const pose = strikePose(s);
    const { leaves, lands } = pose;
    this.pose = pose;
    this.strike = s;
    this.on = lands !== undefined;
    if (!lands) return side ?? 1;
    this.down = momentOf(s, lands.at);
    if (leaves && gait.run > 0.5) {
      const want = momentOf(s, leaves.at);
      // The push that fits best, the one that was just now included.
      let least = Infinity;
      for (const k of [0, 1] as const) {
        if (side !== null && k !== this.turned(leaves.foot, side)) continue;
        for (const round of [-1, 0, 1]) {
          const at = (gait.until(k, 'off') + round) / gait.rate;
          const miss = at < 0 ? Math.abs(want - at) * 1.2 : Math.abs(want - clamp(want, at / QUICK, at / SLOW));
          if (at < -0.12 || miss >= least) continue;
          least = miss;
          this.push = k;
          this.off = at < 0 ? at : clamp(want, at / QUICK, at / SLOW);
        }
      }
      side ??= this.push === leaves.foot ? 1 : -1;
    } else {
      // Out of a roll, a slide or the air: nothing of the run is on screen yet.
      this.off = -1;
      this.push = lands.foot === 0 ? 1 : 0;
      this.way[0] = this.way[1] = 1;
    }
    side ??= 1;
    this.foot = this.turned(lands.foot, side);
    return side;
  }

  private turned(foot: 0 | 1, side: 1 | -1): 0 | 1 {
    return (side === 1 ? foot : 1 - foot) as 0 | 1;
  }

  /** When she is off the ground, in stages of the blow. */
  get air(): readonly [number, number] {
    const s = this.strike!;
    return [stageOf(s, this.off), stageOf(s, this.down)];
  }

  /** How fast the run goes on now, compared to her speed. `t` is how long ago the attack began. */
  pace(t: number, gait: Locomotion): number {
    if (!this.on) return 1;
    if (t < this.off) return clamp(gait.until(this.push, 'off') / gait.rate / (this.off - t), SLOW, QUICK);
    if (t < this.down) return clamp(gait.until(this.foot, 'down') / gait.rate / Math.max(this.down - t, 1e-3), 0, HURRY);
    return 1;
  }

  /** The blow is over and she is back on a foot: from here on it is only the run. */
  over(t: number): boolean {
    return this.on && t >= Math.max(this.down, momentOf(this.strike!, this.pose!.lands!.out ?? 2.3));
  }

  update(t: number, dt: number): void {
    for (const k of [0, 1] as const) {
      const from = k === this.push ? this.off : this.off - SOON;
      const blow = t >= from && t < this.down - COMES * 0.9;
      this.way[k] = approach(this.way[k], blow ? 1 : 0, dt / (blow ? (k === this.push ? LEAVES : SWINGS) : COMES));
      this.legs[k] = smooth(saturate(this.way[k]));
    }
  }

  stop(): void {
    this.on = false;
    this.way[0] = this.way[1] = this.legs[0] = this.legs[1] = 0;
  }
}
