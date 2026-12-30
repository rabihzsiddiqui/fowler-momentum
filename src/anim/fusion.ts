import { Vector3 } from 'three';
import { C } from '../config';
import { approach, smoothstep } from '../core/math';
import type { Arms } from '../sim/combat/strikes';
import { type LimbTarget, solveLimb } from './ik';
import type { Grip } from './poser';
import type { ModelSpace, Pose, Skeleton } from './skeleton';

/** Where the two daggers meet and become one, on the way from 0 to 1. */
export const MEET = 0.4;
/** From her right hand to where the point of a dagger is, and how much further her left hand follows the light (m). */
const HAND_FROM = 0.06;
const HAND_TO = 0.5;

/** The two daggers become the sword, and the sword parts into the two daggers again. The same way there and back. */
export class Fusion {
  /** 0 two daggers, 1 one sword. */
  at = 0;
  /** 1 while they come together, -1 while they part, 0 when it is done. */
  way: 1 | -1 | 0 = 0;
  private readonly reach: LimbTarget = { position: new Vector3(), pole: new Vector3(0.8, -1, 0).normalize(), hinge: new Vector3(0, 1, 0) };

  /** `shown` is false while she holds nothing yet: then the weapon simply appears. `hurry`: she needs it now. */
  update(arms: Arms, shown: boolean, hurry: boolean, dt: number): void {
    const goal = arms === 'hands' ? Math.round(this.at) : arms === 'sword' ? 1 : 0;
    if (!shown) this.at = goal;
    this.way = goal > this.at ? 1 : goal < this.at ? -1 : 0;
    this.at = approach(this.at, goal, (dt / Math.max(0.05, C.weapons.fuse)) * (hurry ? 6 : 1));
  }

  /** The blades are one. */
  get one(): boolean {
    return this.at >= MEET;
  }

  /** 0 to 1: how far the blade of a dagger has grown into the one of the sword. */
  get grown(): number {
    return smoothstep(MEET + 0.03, 0.78, this.at);
  }

  /** 0 to 1: light in the steel. Brightest when they meet. */
  get light(): number {
    return this.at < MEET ? smoothstep(0.05, MEET, this.at) : 1 - smoothstep(MEET + 0.1, 0.95, this.at);
  }

  /** 0 to 1: how much her arms belong to it. */
  get arms(): number {
    return smoothstep(0, 0.16, this.at) * (1 - smoothstep(0.76, 1, this.at));
  }

  /** Her open left hand runs along the blade while it grows. */
  guide(sk: Skeleton, pose: Pose, model: ModelSpace, grips: readonly [Grip, Grip]): void {
    const w = smoothstep(MEET - 0.06, MEET + 0.06, this.at) * (1 - smoothstep(0.6, 0.72, this.at));
    if (w <= 0) return;
    const { b } = sk;
    model.solve(pose);
    const { position } = this.reach;
    const along = HAND_FROM + (HAND_TO - HAND_FROM) * smoothstep(MEET, 0.66, this.at);
    position.copy(grips[1].axis).applyQuaternion(model.rot[b.hand_r]).multiplyScalar(along).add(model.pos[b.hand_r]);
    // Beside the blade, on her left
    position.x += 0.07;
    position.lerpVectors(model.pos[b.hand_l], position, w);
    solveLimb(sk, pose, model, b.upperarm_l, b.lowerarm_l, b.hand_l, this.reach);
  }
}
