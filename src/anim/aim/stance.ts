import { MathUtils } from 'three';
import { Spring } from '../../core/math';

/** An arm in radians: swung forwards, splayed outwards, turned inwards, elbow bent. */
export type Limb = [number, number, number, number];

/**
 * A pose from the hips up, in radians and metres. The body: hips turned left, chest turned left, chest leaning forwards, and how
 * low the hips sink.
 */
export interface Stance {
  right: Limb;
  left: Limb;
  body: Limb;
}

/** An arm part of the way from one pose to another. */
export const between = (a: Limb, b: Limb, t: number): Limb => a.map((v, i) => MathUtils.lerp(v, b[i]!, t)) as Limb;

/** A pose part of the way from one to another. */
export const mix = (a: Stance, b: Stance, t: number): Stance => ({ right: between(a.right, b.right, t), left: between(a.left, b.left, t), body: between(a.body, b.body, t) });

/** Half-lives in seconds and how far each part goes past its goal: the body leads, the arm follows, and the elbow is last. */
const WEIGHT: Record<keyof Stance, readonly [number, number][]> = {
  body: [[0.032, 0.1], [0.036, 0.22], [0.045, 0.1], [0.05, 0.1]],
  right: [[0.036, 0.28], [0.036, 0.2], [0.04, 0.2], [0.046, 0.3]],
  left: [[0.075, 0.38], [0.07, 0.3], [0.07, 0.2], [0.085, 0.38]],
};
const PARTS = ['right', 'left', 'body'] as const;

/** A stance with weight. It never jumps from one to the next: every joint gets there in its own time, a little too far, and settles. */
export class Settling {
  private readonly springs = { right: springs(), left: springs(), body: springs() };

  set(to: Stance): void {
    for (const part of PARTS) this.springs[part].forEach((s, i) => s.set(to[part][i]!));
  }

  update(to: Stance, dt: number): Stance {
    const go = (part: keyof Stance) => this.springs[part].map((s, i) => s.updateBouncy(to[part][i]!, ...WEIGHT[part][i]!, dt)) as Limb;
    return { right: go('right'), left: go('left'), body: go('body') };
  }
}
const springs = () => [0, 1, 2, 3].map(() => new Spring());
