import type { ClipName } from '../clips';
import { type Key, Move } from '../poser';

/**
 * Key poses for everything she strikes with. Time in a strike counts in stages:
 *
 *   0 to 1  wind-up        1 to 2  blade is out        2 to 3  recovery
 *
 * so the frames in config.ts stretch and squeeze each part without touching the poses.
 * Hips, torso, arm and blade are sampled one after the other, see `Chain` in poser.ts.
 */

type Window = readonly [number, number];

/** Parts of her body that strike without a weapon, besides her hands. Written for her right leg and left shoulder. */
const LIMBS = { foot: ['foot_r', 'foot_l'], knee: ['calf_r', 'calf_l'], shoulder: ['upperarm_l', 'upperarm_r'] } as const;
export type Limb = keyof typeof LIMBS;
export type StrikingBone = (typeof LIMBS)[Limb][number] | 'hand_l' | 'hand_r';
/** The bone at the end of whatever carries a blow. Two hands count as the right one. */
export function strikingBone(hand: StrikePose['hand'], mirrored: boolean): StrikingBone {
  if (hand in LIMBS) return LIMBS[hand as Limb][mirrored ? 1 : 0];
  return (hand === 'l') !== mirrored ? 'hand_l' : 'hand_r';
}
export const isLimb = (hand: StrikePose['hand']): hand is Limb => hand in LIMBS;

export interface StrikePose {
  move: Move;
  /** When each foot is off the ground: out into the strike, and later back home. */
  steps: { l?: readonly Window[]; r?: readonly Window[] };
  /** When a leg follows its angles instead of a spot on the ground, for kicks and spins. */
  free?: { l?: Window; r?: Window };
  /** Baked cast underneath: its cloth, face and part of the upper body. `at` is its moment for the start of stage 1. */
  clip: ClipName;
  at: number;
  /** Baked clip plays with left and right swapped. */
  swap?: boolean;
  /** What carries the blow: trails are drawn from it, and the flash of a hit is where it is. */
  hand: 'l' | 'r' | 'both' | Limb;
  /** Turns all the way around. The slider for the twist leaves it alone. */
  spins?: boolean;
  /** When the edge of a blade starts to turn into the way of the cut, and when it lets go. Null for a thrust. */
  edge?: Window | null;
  /** Height of a hop, and when she is off the ground for it. */
  hop?: number;
  air?: Window;
  /** Grows out of the roll or slide she is in, which goes on underneath until these stages: her arms and chest, then hips and legs. */
  outOf?: { arms: Window; legs: Window };
  /** When her left hand is on the grip of the sword as well. */
  grip?: Window;
  /** Out of her run: the foot that pushes her off, 0 left and 1 right, and when it does. Until then her legs belong to the baked run. */
  leaves?: { foot: 0 | 1; at: number };
  /** The foot she comes down on and when. From there on they do again, and from `out` on all of her. */
  lands?: { foot: 0 | 1; at: number; out?: number };
  /** When both palms are on the ground and carry her. They stay on one spot for as long. */
  palms?: Window;
  /** She stays down: her height is worked out so that she lies on the ground, and in the recovery she is back in her slide. */
  low?: boolean;
}

/** Fight stance: left foot in front, weight low, daggers up. */
export const READY: Omit<Key, 't'> = {
  pelvis: [0, 0.88, 0], turn: [6, -24, 0], spine: [8, 8, 0], head: [-10, 16, 0],
  armL: [54, 6, -20, 74, 10], armR: [16, 26, -6, 92, 0],
  footL: [0.1, 0.24, 6, 0], footR: [-0.16, -0.22, -40, 8],
  bladeL: [-0.45, 0.62, 0.65], bladeR: [0.25, 0.42, 0.85],
  legL: [30, 6, 4, 42, 0], legR: [4, 10, 24, 34, 8],
};
/** Same stance for bare hands: open palms, a little higher. */
export const READY_HANDS: Omit<Key, 't'> = {
  ...READY,
  armL: [74, 34, -30, 66, 20], armR: [30, 34, -20, 112, 20],
  bladeL: [0, 0, 0], bladeR: [0, 0, 0],
};

/** Sword arm forward, the point at the enemy's eyes, the left hand open beside her hip. */
export const SWORD_READY: Omit<Key, 't'> = {
  pelvis: [0, 0.88, 0.01], turn: [4, -32, 0], spine: [4, 5, 0], head: [-2, 28, 0],
  armL: [-26, 28, -25, 16, 20], armR: [38, 29, -34, 71, 0],
  footL: [0.1, 0.24, 6, 0], footR: [-0.16, -0.24, -44, 8],
  bladeL: [0, 0, 0], bladeR: [0.18, 0.35, 0.92],
  legL: [30, 6, 4, 42, 0], legR: [4, 10, 24, 34, 8],
};

export const pose = (keys: readonly Key[], rest: Omit<StrikePose, 'move'>): StrikePose => ({ move: new Move(keys), ...rest });
/** Both feet, for a strike that goes forward and one that goes to her right. */
export const STEP = { l: [[0.25, 1]], r: [[2.15, 2.8]] } as const;
export const SIDE_STEP = { r: [[0.2, 1], [2.68, 2.98]], l: [[0.5, 1.5], [2.36, 2.72]] } as const;

/** Three strikes in a row, the last one a finisher. */
export type StrikeSet = readonly [StrikePose, StrikePose, StrikePose];
