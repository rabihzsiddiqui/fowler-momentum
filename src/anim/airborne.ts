import { C } from '../config';
import { clamp, lerp, saturate, smooth } from '../core/math';
import { type Lift, timeToFall } from '../sim/jump';
import { JUMP_TIMES } from './clips';
import type { KestrelData } from './kestrel';
import { Pose } from './skeleton';

type Kind = 'standing' | 'running' | 'double' | 'fall';

/**
 * The baked jumps, driven by the physics instead of by a clock. The rise of the clip
 * is spread over her actual rise and the drop over her actual drop, so she always
 * reaches for the ground at the right moment, whatever the gravity settings say.
 */
export class Airborne {
  kind: Kind = 'standing';
  /** Play the clip with left and right swapped, to match the foot she took off from. */
  mirrored = false;
  time = 0;
  private launch = 8;
  private falling = 0;
  private readonly data: KestrelData;
  private readonly scratch: Pose;

  constructor(data: KestrelData) {
    this.data = data;
    this.scratch = new Pose(data.skeleton);
  }

  start(kind: Kind, vy: number, mirrored: boolean): void {
    this.kind = kind;
    this.mirrored = mirrored;
    this.launch = Math.max(1, vy);
    this.falling = 0;
    this.time = kind === 'double' ? JUMP_TIMES.doubleSecond : JUMP_TIMES.leave;
  }

  /** `height` is the drop to the ground below her. */
  evaluate(out: Pose, vy: number, height: number, lift: Lift, dt: number): void {
    const double = this.kind === 'double';
    const from = double ? JUMP_TIMES.doubleSecond : JUMP_TIMES.leave;
    const land = double ? JUMP_TIMES.doubleLand : JUMP_TIMES.land;
    const apex = double ? 0.88 : 0.46;
    // Seconds the clip spends falling, matched to a normal jump back to level ground.
    const drop = land - apex;
    const usual = timeToFall(0, C.jump.height, 'jump');

    let t: number;
    if (vy > 0) {
      t = lerp(from, apex, smooth(saturate(1 - vy / this.launch)));
      this.falling = 0;
    } else {
      this.falling += dt;
      const left = timeToFall(vy, Math.max(0, height), lift);
      t = land - (left / usual) * drop;
      // During a long fall the pose drifts instead of freezing.
      t = Math.max(t, apex + 0.06 * (1 - Math.exp(-this.falling * 3)));
    }
    this.time = clamp(Math.max(t, this.time), from, land);

    const clip = double ? this.data.clips.Double_Jump : this.kind === 'standing' ? this.data.clips.Jump : this.data.clips.Jump_Running;
    if (this.mirrored) out.mirrorFrom(clip.sample(this.time, this.scratch), this.data.skeleton);
    else clip.sample(this.time, out);
  }

  /** Seconds spent going down since the apex. */
  get fallTime(): number {
    return this.falling;
  }
}
