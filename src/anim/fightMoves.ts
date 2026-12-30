import type { ClipName } from './clips';
import { type Key, Move, otherHand } from './poser';

/**
 * Key poses for the fight. Time in a strike counts in stages:
 *
 *   0 to 1  wind-up        1 to 2  blade is out        2 to 3  recovery
 *
 * so the frames in config.ts stretch and squeeze each part without touching the poses.
 * Hips, torso, arm and blade are sampled one after the other, see `Chain` in poser.ts.
 */

type Window = readonly [number, number];

export interface StrikePose {
  move: Move;
  /** When each foot is off the ground. */
  steps: { l?: Window; r?: Window };
  /** When a leg follows its angles instead of a spot on the ground, for kicks and spins. */
  free?: { l?: Window; r?: Window };
  /** Baked cast underneath: its cloth, face and part of the upper body. `at` is its moment for the start of stage 1. */
  clip: ClipName;
  at: number;
  /** Baked clip plays with left and right swapped. */
  swap?: boolean;
  /** Hand that carries the blow: trails are drawn from it. */
  hand: 'l' | 'r' | 'both' | 'foot';
  /** Height of a small hop at the middle of stage 1. */
  hop?: number;
}

/** Fight stance: left foot in front, weight low, daggers up. */
const READY: Omit<Key, 't'> = {
  pelvis: [0, 0.88, 0], turn: [6, -24, 0], spine: [8, 8, 0], head: [-10, 16, 0],
  armL: [54, 6, -20, 74, 10], armR: [16, 26, -6, 92, 0],
  footL: [0.1, 0.24, 6, 0], footR: [-0.16, -0.22, -40, 8],
  bladeL: [-0.45, 0.62, 0.65], bladeR: [0.25, 0.42, 0.85],
  legL: [30, 6, 4, 42, 0], legR: [4, 10, 24, 34, 8],
};
/** Same stance for bare hands: open palms, a little higher. */
const READY_HANDS: Omit<Key, 't'> = {
  ...READY,
  armL: [62, 8, -24, 82, 20], armR: [38, 16, -20, 108, 20],
  bladeL: [0, 0, 0], bladeR: [0, 0, 0],
};

export const STANCE = new Move([{ t: 0, ...READY }]);
export const STANCE_HANDS = new Move([{ t: 0, ...READY_HANDS }]);

/** Daggers crossed in front of her, behind the ward. */
export const GUARD = new Move([
  {
    t: 0,
    ...READY,
    pelvis: [0, 0.83, -0.02], turn: [10, -10, 0], spine: [12, 4, 0], head: [-14, 6, 0],
    armL: [72, -4, -44, 84, 0], armR: [66, -6, -44, 90, 0],
    bladeL: [-0.62, 0.74, 0.3], bladeR: [0.62, 0.74, 0.34],
    footL: [0.14, 0.26, 10, 0], footR: [-0.18, -0.2, -34, 4],
  },
]);

/** Gathering light: coiled low, both daggers drawn back. Time is the charge. */
export const CHARGE = new Move([
  {
    t: 0,
    ...READY,
    pelvis: [0, 0.84, -0.03], turn: [8, -34, 0], spine: [8, -8, 0], head: [-10, 40, 0],
    armL: [40, 34, -20, 84, 0], armR: [-18, 38, 0, 70, 0], bladeL: [0.25, 0.5, 0.8], bladeR: [-0.35, 0.2, 0.9],
  },
  {
    t: 1,
    ...READY,
    pelvis: [-0.02, 0.76, -0.06], turn: [16, -46, 0], spine: [12, -14, 0], head: [-18, 58, 0],
    armL: [26, 52, -10, 66, 0], armR: [-38, 50, 0, 48, 0], bladeL: [0.7, 0.25, 0.65], bladeR: [-0.75, 0.1, -0.65],
    footL: [0.14, 0.3, 8, 0], footR: [-0.2, -0.28, -48, 6],
  },
]);

// Neutral: thrusts

const THRUST: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.6,
    pelvis: [-0.03, 0.85, -0.07], turn: [2, -48, 0], spine: [2, -24, 0], head: [-4, 66, 0],
    armL: [70, 8, -26, 70, 10], armR: [-38, 20, 0, 122, 0],
    footL: [0.1, 0.24, 6, 0], footR: [-0.16, -0.22, -44, 0],
    bladeL: [-0.45, 0.6, 0.65], bladeR: [0.05, 0.05, 1],
  },
  {
    t: 1.1,
    pelvis: [0.02, 0.8, 0.13], turn: [14, 16, 0], spine: [8, 22, 0], head: [-14, -30, 0],
    armL: [18, 26, -10, 104, 0], armR: [98, -10, -10, 8, 0],
    footL: [0.1, 0.36, 4, 0], footR: [-0.16, -0.2, -34, 34],
    bladeL: [-0.2, 0.55, 0.8], bladeR: [0.04, 0.02, 1],
  },
  {
    t: 1.9,
    pelvis: [0.03, 0.79, 0.16], turn: [16, 26, 0], spine: [10, 28, 0], head: [-16, -44, 0],
    armL: [6, 28, -10, 108, 0], armR: [102, -14, -12, 0, 0],
    footL: [0.1, 0.36, 4, 0], footR: [-0.16, -0.18, -30, 38],
    bladeL: [-0.2, 0.55, 0.8], bladeR: [0.06, 0, 1],
  },
  { t: 3, ...READY },
];

const DOUBLE_THRUST: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.62,
    pelvis: [0, 0.78, -0.12], turn: [16, -6, 0], spine: [14, 0, 0], head: [-26, 6, 0],
    armL: [-34, 22, 0, 124, 0], armR: [-34, 22, 0, 124, 0],
    footL: [0.12, 0.24, 6, 0], footR: [-0.16, -0.24, -36, 0],
    bladeL: [-0.05, 0.05, 1], bladeR: [0.05, 0.05, 1],
  },
  {
    t: 1.1,
    pelvis: [0, 0.76, 0.2], turn: [24, 0, 0], spine: [6, 0, 0], head: [-24, 0, 0],
    armL: [98, -6, -10, 8, 0], armR: [98, -6, -10, 8, 0],
    footL: [0.12, 0.44, 4, 0], footR: [-0.16, -0.26, -24, 42],
    bladeL: [-0.12, 0, 1], bladeR: [0.12, 0, 1],
  },
  {
    t: 2.15,
    pelvis: [0, 0.75, 0.23], turn: [26, 0, 0], spine: [8, 0, 0], head: [-26, 0, 0],
    armL: [100, -8, -10, 2, 0], armR: [100, -8, -10, 2, 0],
    footL: [0.12, 0.44, 4, 0], footR: [-0.16, -0.24, -22, 44],
    bladeL: [-0.16, 0, 1], bladeR: [0.16, 0, 1],
  },
  { t: 3, ...READY },
];

// Forward: verticals

const CHOP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.66,
    pelvis: [-0.02, 0.93, -0.06], turn: [-8, -36, 0], spine: [-14, -14, 0], head: [6, 46, 0],
    armL: [70, 12, -20, 60, 0], armR: [160, 18, 0, 78, 0],
    footL: [0.1, 0.26, 6, 0], footR: [-0.16, -0.2, -40, 14],
    bladeL: [-0.4, 0.6, 0.7], bladeR: [0.1, 0.55, -0.85],
  },
  {
    t: 1.15,
    pelvis: [0.02, 0.83, 0.1], turn: [18, 6, 0], spine: [18, 14, 0], head: [-24, -16, 0],
    armL: [16, 28, -10, 96, 0], armR: [96, 0, -6, 14, 0],
    footL: [0.1, 0.38, 4, 0], footR: [-0.16, -0.18, -34, 30],
    bladeL: [-0.2, 0.5, 0.8], bladeR: [0.08, 0.45, 0.9],
  },
  {
    t: 1.75,
    pelvis: [0.04, 0.76, 0.15], turn: [28, 22, 0], spine: [30, 20, 0], head: [-34, -34, 0],
    armL: [-4, 32, -10, 100, 0], armR: [34, -26, -10, 14, 0],
    footL: [0.1, 0.38, 4, 0], footR: [-0.16, -0.16, -30, 36],
    bladeL: [-0.2, 0.5, 0.8], bladeR: [0.45, -0.72, 0.55],
  },
  {
    t: 2.2,
    pelvis: [0.04, 0.76, 0.15], turn: [28, 26, 0], spine: [32, 22, 0], head: [-36, -40, 0],
    armL: [-6, 32, -10, 100, 0], armR: [22, -30, -10, 20, 0], bladeR: [0.75, -0.6, 0.2],
  },
  { t: 3, ...READY },
];

const DOUBLE_CHOP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.66,
    pelvis: [0, 0.96, -0.05], turn: [-10, -4, 0], spine: [-18, 0, 0], head: [10, 4, 0],
    armL: [164, 8, 0, 74, 0], armR: [164, 8, 0, 74, 0],
    footL: [0.12, 0.24, 6, 20], footR: [-0.16, -0.18, -30, 24],
    bladeL: [-0.5, 0.45, -0.75], bladeR: [0.5, 0.45, -0.75],
    legL: [46, 6, 4, 70, 10], legR: [18, 8, 14, 74, 24],
  },
  {
    t: 1.2,
    pelvis: [0, 0.8, 0.12], turn: [26, 0, 0], spine: [22, 0, 0], head: [-34, 0, 0],
    armL: [92, -8, -10, 14, 0], armR: [92, -8, -10, 14, 0],
    footL: [0.13, 0.4, 6, 0], footR: [-0.17, -0.2, -26, 26],
    bladeL: [-0.45, 0.35, 0.85], bladeR: [0.45, 0.35, 0.85],
  },
  {
    t: 1.8,
    pelvis: [0, 0.66, 0.14], turn: [38, 0, 0], spine: [34, 0, 0], head: [-48, 0, 0],
    armL: [36, -30, -14, 16, 0], armR: [36, -30, -14, 16, 0],
    footL: [0.13, 0.4, 6, 0], footR: [-0.17, -0.2, -26, 40],
    bladeL: [-0.72, -0.6, 0.4], bladeR: [0.72, -0.6, 0.4],
  },
  {
    t: 2.3,
    pelvis: [0, 0.68, 0.13], turn: [36, 0, 0], spine: [32, 0, 0], head: [-46, 0, 0],
    armL: [28, -30, -14, 22, 0], armR: [28, -30, -14, 22, 0], bladeL: [-0.85, -0.45, 0.2], bladeR: [0.85, -0.45, 0.2],
  },
  { t: 3, ...READY },
];

// Sideways: written for cuts that travel to her right, mirrored for the left

/** Right dagger, backhand. */
const SWEEP_OUT: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.6,
    pelvis: [0.05, 0.83, 0], turn: [8, 34, 4], spine: [6, 26, 4], head: [-8, -46, 0],
    armL: [30, 34, -10, 84, 0], armR: [78, -38, -50, 104, 0],
    footL: [0.12, 0.22, 6, 0], footR: [-0.2, -0.16, -20, 10],
    bladeL: [0.1, 0.6, 0.8], bladeR: [0.85, 0.2, -0.45],
  },
  {
    t: 1.15,
    pelvis: [-0.02, 0.8, 0.04], turn: [12, -8, -4], spine: [8, -4, -2], head: [-10, 6, 0],
    armL: [6, 46, -10, 70, 0], armR: [82, -4, -24, 20, 0],
    footL: [0.14, 0.18, 0, 12], footR: [-0.26, -0.02, -28, 0],
    bladeL: [0.4, 0.45, 0.8], bladeR: [0.2, 0.05, 1],
  },
  {
    t: 1.8,
    pelvis: [-0.07, 0.8, 0.03], turn: [12, -44, -8], spine: [8, -26, -6], head: [-8, 58, 4],
    armL: [-8, 50, -10, 60, 0], armR: [80, 74, -10, 6, 0],
    footL: [0.14, 0.18, -8, 24], footR: [-0.26, -0.02, -36, 0],
    bladeL: [0.5, 0.4, 0.75], bladeR: [-0.95, 0, 0.25],
  },
  {
    t: 2.2,
    turn: [12, -50, -8], spine: [8, -30, -6], head: [-8, 66, 4], armR: [74, 88, -10, 12, 0], bladeR: [-0.95, 0.05, -0.2],
  },
  { t: 3, ...READY },
];

/** Left dagger, forehand across. */
const SWEEP_IN: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.6,
    pelvis: [0.05, 0.84, -0.02], turn: [6, 18, 4], spine: [4, 26, 4], head: [-6, -36, 0],
    armL: [74, 82, 0, 46, 0], armR: [28, 30, -10, 96, 0],
    footL: [0.14, 0.22, 10, 0], footR: [-0.2, -0.16, -24, 8],
    bladeL: [0.85, 0.35, -0.35], bladeR: [0.2, 0.55, 0.8],
  },
  {
    t: 1.15,
    pelvis: [-0.02, 0.8, 0.05], turn: [12, -20, -4], spine: [8, -10, -2], head: [-12, 26, 0],
    armL: [84, 8, -20, 16, 0], armR: [6, 40, -10, 84, 0],
    footL: [0.14, 0.2, 0, 14], footR: [-0.26, -0.04, -30, 0],
    bladeL: [-0.1, 0.05, 1], bladeR: [-0.2, 0.5, 0.8],
  },
  {
    t: 1.8,
    pelvis: [-0.07, 0.79, 0.05], turn: [14, -52, -8], spine: [10, -32, -6], head: [-12, 72, 4],
    armL: [80, -40, -40, 26, 0], armR: [-14, 44, -10, 76, 0],
    footL: [0.14, 0.2, -16, 32], footR: [-0.26, -0.04, -40, 0],
    bladeL: [-0.95, 0, 0.25], bladeR: [-0.4, 0.45, 0.8],
  },
  {
    t: 2.2,
    turn: [14, -56, -8], spine: [10, -36, -6], head: [-12, 78, 4], armL: [74, -46, -46, 40, 0], bladeL: [-0.95, 0.1, -0.25],
  },
  { t: 3, ...READY },
];

/** Both daggers out, once around. */
const SPIN: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.55,
    pelvis: [0.04, 0.8, 0], turn: [8, 26, 4], spine: [8, 30, 4], head: [-10, -40, 0],
    armL: [50, 40, -30, 90, 0], armR: [70, -40, -50, 100, 0],
    footL: [0.13, 0.2, 10, 0], footR: [-0.18, -0.18, -24, 8],
    bladeL: [0.6, 0.3, 0.7], bladeR: [0.8, 0.25, -0.5],
    legL: [34, 8, 0, 48, 0], legR: [2, 12, 10, 44, 20],
  },
  {
    t: 1.1,
    pelvis: [-0.02, 0.9, 0], turn: [6, -80, -4], spine: [4, -26, 0], head: [-6, 70, 0],
    armL: [70, 34, -20, 30, 0], armR: [80, 66, -10, 10, 0],
    footL: [0.13, 0.1, -30, 30], footR: [-0.18, 0, -60, 20],
    bladeL: [0.2, 0, 1], bladeR: [-0.7, 0, 0.7],
    legL: [14, 12, 0, 30, 20], legR: [20, 10, 0, 62, 30],
  },
  {
    t: 1.6,
    pelvis: [-0.02, 0.92, 0], turn: [4, -190, -4], spine: [4, -22, 0], head: [-4, 30, 0],
    armL: [82, 74, -10, 8, 0], armR: [80, 84, -10, 8, 0],
    bladeL: [-0.5, 0, -0.85], bladeR: [0.2, 0, -1],
    legL: [16, 12, 0, 54, 30], legR: [10, 10, 0, 30, 20],
  },
  {
    t: 2.15,
    pelvis: [0, 0.8, 0], turn: [10, -318, -4], spine: [8, -20, 0], head: [-10, -10, 0],
    armL: [78, 60, -10, 14, 0], armR: [70, 84, -10, 10, 0],
    footL: [0.1, 0.24, 14, 0], footR: [-0.16, -0.22, -30, 20],
    bladeL: [0.75, 0, -0.6], bladeR: [-0.4, 0, 0.9],
    legL: [30, 8, 0, 48, 0], legR: [4, 10, 10, 40, 14],
  },
  {
    t: 2.45,
    pelvis: [0, 0.77, 0.02], turn: [12, -398, -6], spine: [12, -26, -4], head: [-14, 58, 0],
    armL: [60, 20, -20, 30, 0], armR: [50, 78, -10, 16, 0], bladeL: [0.1, 0.1, 1], bladeR: [-0.9, 0, 0.2],
  },
  { t: 3, ...READY, turn: [6, -384, 0] },
];

/** Both daggers from high outside to low inside, with everything the charge has gathered. */
const CROSSED_SLASH: Key[] = [
  { t: 0, pelvis: [-0.02, 0.76, -0.06], turn: [16, -40, 0], spine: [12, -12, 0], head: [-18, 50, 0], armL: [40, 60, -10, 60, 0], armR: [-20, 56, 0, 50, 0], bladeL: [0.7, 0.35, 0.6], bladeR: [-0.75, 0.3, -0.6], footL: [0.14, 0.3, 8, 0], footR: [-0.2, -0.28, -48, 6] },
  {
    t: 0.6,
    pelvis: [0, 0.94, 0], turn: [-6, -8, 0], spine: [-14, 0, 0], head: [6, 8, 0],
    armL: [138, 44, 0, 52, 0], armR: [138, 44, 0, 52, 0],
    footL: [0.13, 0.3, 6, 10], footR: [-0.18, -0.2, -34, 26],
    bladeL: [0.65, 0.7, -0.2], bladeR: [-0.65, 0.7, -0.2],
    legL: [44, 6, 4, 62, 10], legR: [6, 8, 14, 56, 24],
  },
  {
    t: 1.15,
    pelvis: [0, 0.8, 0.18], turn: [24, 0, 0], spine: [20, 0, 0], head: [-32, 0, 0],
    armL: [84, 4, -14, 14, 0], armR: [84, 4, -14, 14, 0],
    footL: [0.14, 0.46, 6, 0], footR: [-0.18, -0.26, -26, 34],
    bladeL: [0.05, 0.1, 1], bladeR: [-0.05, 0.1, 1],
  },
  {
    t: 1.7,
    pelvis: [0, 0.68, 0.22], turn: [34, 0, 0], spine: [32, 0, 0], head: [-46, 0, 0],
    armL: [44, -34, -24, 22, 0], armR: [44, -34, -24, 22, 0],
    bladeL: [-0.9, -0.35, 0.25], bladeR: [0.9, -0.35, 0.25],
  },
  {
    t: 2.35,
    pelvis: [0, 0.7, 0.2], turn: [32, 0, 0], spine: [30, 0, 0], head: [-44, 0, 0],
    armL: [36, -34, -26, 34, 0], armR: [36, -34, -26, 34, 0], bladeL: [-0.95, -0.15, 0], bladeR: [0.95, -0.15, 0],
    footL: [0.14, 0.46, 6, 0], footR: [-0.18, -0.24, -26, 38],
  },
  { t: 3, ...READY },
];

// Bare hands

const CROSS: Key[] = [
  { t: 0, ...READY_HANDS },
  {
    t: 0.6,
    pelvis: [-0.03, 0.86, -0.06], turn: [2, -48, 0], spine: [2, -22, 0], head: [-4, 64, 0],
    armL: [74, 6, -26, 72, 20], armR: [-26, 26, 0, 124, 0],
    footL: [0.1, 0.24, 6, 0], footR: [-0.16, -0.22, -44, 0],
  },
  {
    t: 1.1,
    pelvis: [0.03, 0.82, 0.13], turn: [12, 26, 0], spine: [6, 26, 0], head: [-12, -44, 0],
    armL: [34, 16, -20, 116, 10], armR: [100, -12, -10, 8, -60],
    footL: [0.1, 0.36, 4, 0], footR: [-0.16, -0.18, -26, 38],
    bladeR: [0, 0.9, 0.35],
  },
  {
    t: 1.9,
    pelvis: [0.04, 0.81, 0.15], turn: [13, 34, 0], spine: [8, 30, 0], head: [-14, -56, 0],
    armL: [30, 16, -20, 118, 10], armR: [104, -14, -10, 0, -60],
    footL: [0.1, 0.36, 4, 0], footR: [-0.16, -0.16, -22, 42],
    bladeR: [0, 0.9, 0.35],
  },
  { t: 3, ...READY_HANDS },
];

/** Left hook out of the turned hips the cross leaves behind. */
const HOOK: Key[] = [
  { t: 0, ...READY_HANDS },
  {
    t: 0.6,
    pelvis: [0.04, 0.84, -0.02], turn: [6, 30, 6], spine: [4, 26, 6], head: [-8, -48, 0],
    armL: [46, 60, -30, 84, 0], armR: [48, 10, -24, 118, 20],
    footL: [0.12, 0.26, 16, 0], footR: [-0.16, -0.2, -28, 12],
  },
  {
    t: 1.15,
    pelvis: [-0.02, 0.81, 0.08], turn: [12, -20, -4], spine: [8, -18, -2], head: [-12, 34, 0],
    armL: [88, 28, -74, 70, 0], armR: [40, 10, -24, 122, 20],
    footL: [0.1, 0.34, -20, 20], footR: [-0.16, -0.18, -36, 0],
  },
  {
    t: 1.9,
    pelvis: [-0.05, 0.8, 0.08], turn: [14, -44, -6], spine: [10, -32, -4], head: [-14, 66, 0],
    armL: [84, -20, -80, 74, 0], armR: [34, 12, -24, 120, 20],
    footL: [0.1, 0.34, -36, 34], footR: [-0.16, -0.18, -40, 0],
  },
  { t: 3, ...READY_HANDS },
];

/** Roundhouse with the right leg, once the hips have come around. */
const KICK: Key[] = [
  { t: 0, ...READY_HANDS },
  {
    t: 0.35,
    pelvis: [0.02, 0.86, 0.02], turn: [6, -34, 4], spine: [4, -16, 2], head: [-6, 46, 0],
    armL: [56, 20, -20, 70, 10], armR: [30, 30, -10, 90, 10],
    footL: [0.08, 0.2, 24, 0], footR: [-0.16, -0.24, -40, 20],
    legL: [10, 4, 10, 20, 0], legR: [-6, 8, 10, 40, 30],
  },
  {
    t: 0.85,
    pelvis: [0.08, 0.93, 0.08], turn: [-6, 30, 16], spine: [2, 12, 6], head: [-2, -36, -14],
    armL: [40, 40, -20, 74, 10], armR: [-6, 40, -10, 60, 0],
    footL: [0.06, 0.18, 70, 0], legL: [4, 2, 10, 14, 0], legR: [82, 30, 0, 108, 24],
  },
  {
    t: 1.3,
    pelvis: [0.1, 0.95, 0.1], turn: [-10, 66, 26], spine: [0, 14, 8], head: [0, -68, -24],
    armL: [24, 46, -20, 70, 10], armR: [-34, 44, -10, 40, 0],
    footL: [0.06, 0.18, 100, 0], legL: [2, 0, 10, 10, 0], legR: [88, 66, -10, 10, 34],
  },
  {
    t: 1.9,
    pelvis: [0.1, 0.94, 0.1], turn: [-8, 104, 24], spine: [2, 10, 8], head: [0, -84, -22],
    armL: [20, 44, -20, 74, 10], armR: [-30, 46, -10, 46, 0],
    footL: [0.06, 0.18, 110, 0], legL: [2, 0, 10, 12, 0], legR: [84, 62, -10, 24, 34],
  },
  {
    t: 2.4,
    pelvis: [0.06, 0.9, 0.06], turn: [2, 56, 8], spine: [6, 8, 2], head: [-6, -50, -6],
    armL: [44, 26, -20, 78, 10], armR: [16, 28, -10, 90, 10],
    footL: [0.08, 0.2, 50, 0], footR: [-0.16, -0.1, -20, 20], legL: [16, 4, 10, 26, 0], legR: [40, 20, 0, 90, 20],
  },
  { t: 3, ...READY_HANDS },
];

const pose = (keys: Key[], rest: Omit<StrikePose, 'move'>): StrikePose => ({ move: new Move(keys), ...rest });
const STEP = { l: [0.25, 1.05], r: [2.15, 2.8] } as const;
const SIDE_STEP = { r: [0.2, 1], l: [2.05, 2.75] } as const;

/** Every strike by series and step. `left` uses the poses of `right`, mirrored. */
export const STRIKES: Record<'thrust' | 'chop' | 'right' | 'light', readonly [StrikePose, StrikePose, StrikePose]> = {
  thrust: [
    pose(THRUST, { steps: STEP, clip: 'Cast_Bolt_Quick', at: 0.1, hand: 'r' }),
    pose(otherHand(THRUST), { steps: STEP, clip: 'Cast_Bolt_Quick', at: 0.1, swap: true, hand: 'l' }),
    pose(DOUBLE_THRUST, { steps: { l: [0.35, 1.05], r: [2.3, 2.9] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both' }),
  ],
  chop: [
    pose(CHOP, { steps: STEP, clip: 'Cast_Ray', at: 0.1, hand: 'r' }),
    pose(otherHand(CHOP), { steps: STEP, clip: 'Cast_Ray', at: 0.1, swap: true, hand: 'l' }),
    pose(DOUBLE_CHOP, { steps: { l: [0.3, 1.15], r: [0.35, 1.2] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both', hop: 0.12 }),
  ],
  right: [
    pose(SWEEP_OUT, { steps: SIDE_STEP, clip: 'Cast_Ember', at: 0.1, hand: 'r' }),
    pose(SWEEP_IN, { steps: SIDE_STEP, clip: 'Cast_Ember', at: 0.1, swap: true, hand: 'l' }),
    pose(SPIN, { steps: { r: [0.35, 1.95], l: [0.6, 2.1] }, free: { r: [0.5, 2], l: [0.7, 2.1] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both', hop: 0.1 }),
  ],
  light: [
    pose(CROSS, { steps: STEP, clip: 'Cast_Bolt_Quick', at: 0.1, hand: 'r' }),
    pose(HOOK, { steps: STEP, clip: 'Cast_Bolt_Quick', at: 0.1, swap: true, hand: 'l' }),
    pose(KICK, { steps: { r: [0.2, 2.7], l: [0.6, 0.62] }, free: { r: [0.25, 2.5] }, clip: 'Cast_Ember', at: 0.1, hand: 'foot' }),
  ],
};
export const HEAVY = pose(CROSSED_SLASH, { steps: { l: [0.3, 1.1], r: [2.4, 2.9] }, clip: 'Cast_Bolt_Gold', at: 1.5, hand: 'both' });

/** The dive. 0 to 1 gathers above the target, then holds. */
export const DIVE_AIR = new Move([
  {
    t: 0,
    pelvis: [0, 0.94, 0], turn: [-6, 0, 0], spine: [-10, 0, 0], head: [6, 0, 0],
    armL: [150, 24, 0, 84, 0], armR: [150, 24, 0, 84, 0], legL: [78, 6, 0, 104, 25], legR: [48, 6, 0, 108, 30],
    bladeL: [-0.2, 0.8, -0.5], bladeR: [0.2, 0.8, -0.5],
  },
  {
    t: 1,
    pelvis: [0, 0.94, 0], turn: [46, 0, 0], spine: [10, 0, 0], head: [-34, 0, 0],
    armL: [116, -4, -10, 12, 0], armR: [116, -4, -10, 12, 0], legL: [44, 6, 0, 88, 35], legR: [12, 6, 0, 82, 40],
    bladeL: [-0.08, -0.75, 0.65], bladeR: [0.08, -0.75, 0.65],
  },
]);
/** 0 is the touchdown, 1 back in her stance. */
export const DIVE_LAND = new Move([
  {
    t: 0,
    pelvis: [0, 0.5, 0.02], turn: [44, 0, 0], spine: [28, 0, 0], head: [-46, 0, 0],
    armL: [62, 0, -10, 18, 0], armR: [62, 0, -10, 18, 0], footL: [0.15, 0.26, 10, 0], footR: [-0.17, -0.2, -20, 40],
    bladeL: [-0.1, -0.85, 0.5], bladeR: [0.1, -0.85, 0.5], legL: [86, 8, 0, 112, 0], legR: [60, 8, 0, 120, 30],
  },
  {
    t: 0.45,
    pelvis: [0, 0.52, 0], turn: [38, 0, 0], spine: [26, 0, 0], head: [-44, 0, 0],
    armL: [56, 4, -10, 24, 0], armR: [56, 4, -10, 24, 0], bladeL: [-0.15, -0.8, 0.6], bladeR: [0.15, -0.8, 0.6],
    footL: [0.15, 0.26, 10, 0], footR: [-0.17, -0.2, -24, 36],
  },
  { t: 1, ...READY },
]);

/** Side hop to her left, low and leaning into it. */
export const HOP_SIDE = new Move([
  {
    t: 0,
    pelvis: [0.02, 0.76, 0], turn: [14, -14, 12], spine: [12, 4, 4], head: [-16, 10, -8],
    armL: [44, 30, -10, 70, 0], armR: [20, 36, -10, 80, 0], legL: [44, 22, 0, 70, 10], legR: [26, 26, 0, 58, 30],
    bladeL: [0.2, 0.55, 0.8], bladeR: [-0.2, 0.5, 0.85],
  },
  {
    t: 0.45,
    pelvis: [0, 0.86, 0], turn: [10, -18, 20], spine: [10, 6, 2], head: [-14, 12, -18],
    armL: [38, 52, -10, 60, 0], armR: [30, 54, -10, 60, 0], legL: [58, 20, 0, 88, 20], legR: [40, 14, 0, 82, 30],
    bladeL: [0.3, 0.6, 0.75], bladeR: [-0.3, 0.6, 0.75],
  },
  {
    t: 1,
    pelvis: [-0.02, 0.76, 0], turn: [14, -22, -6], spine: [14, 8, -4], head: [-16, 14, 6],
    armL: [50, 34, -10, 74, 0], armR: [18, 36, -10, 88, 0], legL: [44, 24, 0, 62, 5], legR: [22, 8, 0, 66, 20],
    bladeL: [-0.2, 0.6, 0.75], bladeR: [0.1, 0.45, 0.9],
  },
]);

/** Backwards over her own shoulders. */
export const BACKFLIP = new Move([
  {
    t: 0,
    pelvis: [0, 0.78, -0.02], turn: [-4, -8, 0], spine: [-6, 0, 0], head: [-10, 6, 0],
    armL: [70, 16, 0, 40, 0], armR: [70, 16, 0, 40, 0], legL: [36, 4, 0, 66, 10], legR: [22, 4, 0, 62, 20],
    bladeL: [0, 0.6, 0.8], bladeR: [0, 0.6, 0.8],
  },
  {
    t: 0.22,
    pelvis: [0, 0.92, 0], turn: [-56, 0, 0], spine: [-22, 0, 0], head: [-26, 0, 0],
    armL: [150, 16, 0, 24, 0], armR: [150, 16, 0, 24, 0], legL: [22, 4, 0, 40, 25], legR: [10, 4, 0, 34, 30], bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 0.5,
    pelvis: [0, 0.96, 0], turn: [-186, 0, 0], spine: [4, 0, 0], head: [-10, 0, 0],
    armL: [120, 24, 0, 50, 0], armR: [120, 24, 0, 50, 0], legL: [92, 4, 0, 96, 30], legR: [84, 4, 0, 100, 30],
  },
  {
    t: 0.76,
    pelvis: [0, 0.9, 0], turn: [-300, 0, 0], spine: [22, 0, 0], head: [-6, 0, 0],
    armL: [80, 30, 0, 50, 0], armR: [80, 30, 0, 50, 0], legL: [84, 6, 0, 72, 10], legR: [70, 6, 0, 76, 10], bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 1,
    pelvis: [0, 0.76, 0], turn: [-342, -12, 0], spine: [18, 4, 0], head: [-24, 8, 0],
    armL: [56, 26, -10, 70, 0], armR: [28, 34, -10, 84, 0], legL: [52, 8, 0, 74, 0], legR: [24, 8, 0, 72, 14], bladeL: [-0.2, 0.6, 0.75], bladeR: [0.1, 0.45, 0.9],
  },
]);

/** Thrown off balance. 0 is the blow, 1 the way back into the stance. */
export const FLINCH = new Move([
  {
    t: 0,
    ...READY,
    pelvis: [0, 0.86, -0.1], turn: [-10, -12, 0], spine: [16, -4, 0], head: [10, 4, 0],
    armL: [36, 34, -10, 62, 0], armR: [14, 40, -6, 66, 0], bladeL: [0.2, 0.3, 0.9], bladeR: [-0.3, 0.2, 0.9],
    footL: [0.12, 0.14, 10, 10], footR: [-0.18, -0.34, -36, 0],
  },
  { t: 1, ...READY },
]);

/** After the ward has broken: reeling, arms dragged down, head hanging. Time runs once from 0 to 1. */
export const STAGGER = new Move([
  {
    t: 0,
    ...READY,
    pelvis: [0, 0.86, -0.16], turn: [-20, -10, 4], spine: [-14, 0, 0], head: [-18, 0, 0],
    armL: [60, 70, 0, 40, 0], armR: [56, 74, 0, 40, 0], bladeL: [0.7, 0.4, 0.5], bladeR: [-0.7, 0.4, 0.5],
    footL: [0.14, 0.1, 10, 14], footR: [-0.18, -0.4, -34, 0],
  },
  {
    t: 0.35,
    pelvis: [0.05, 0.8, -0.06], turn: [14, 8, 8], spine: [30, 6, 6], head: [26, 8, 6],
    armL: [6, 16, 0, 30, 0], armR: [12, 14, 0, 26, 0], bladeL: [0, 0, 0], bladeR: [0, 0, 0],
    footL: [0.18, 0.14, 12, 0], footR: [-0.2, -0.24, -30, 10],
  },
  {
    t: 0.72,
    pelvis: [-0.05, 0.78, -0.02], turn: [18, -14, -8], spine: [32, -4, -6], head: [22, -6, -8],
    armL: [14, 12, 0, 30, 0], armR: [4, 18, 0, 26, 0], bladeL: [0, 0, 0], bladeR: [0, 0, 0],
    footL: [0.18, 0.14, 12, 6], footR: [-0.2, -0.24, -30, 0],
  },
  { t: 1, ...READY },
]);

/** What the muscles of a limp body still pull towards, on her back and on her front. */
export const LIE_BACK = new Move([
  {
    t: 0,
    pelvis: [0, 0.13, 0], turn: [-88, 4, 0], spine: [2, 4, 2], head: [6, 14, 0],
    armL: [18, 52, 0, 34, 0], armR: [30, 66, -20, 52, 0], legL: [22, 12, 14, 34, 20], legR: [6, 10, 18, 12, 24],
  },
]);
export const LIE_FRONT = new Move([
  {
    t: 0,
    pelvis: [0, 0.14, 0], turn: [86, 0, 0], spine: [-4, 0, 0], head: [-14, 30, 0],
    armL: [96, 50, 0, 70, 0], armR: [36, 40, 0, 40, 0], legL: [4, 10, 10, 14, 40], legR: [30, 22, 20, 46, 40],
  },
]);

/** From her back: rocks up over one hip, plants a hand, stands. */
export const RISE_BACK = new Move([
  { t: 0, pelvis: [0, 0.14, 0], turn: [-80, 4, 0], spine: [8, 4, 2], head: [14, 8, 0], armL: [14, 48, 0, 30, 0], armR: [16, 52, 0, 40, 0], legL: [34, 10, 8, 60, 10], legR: [12, 8, 10, 24, 20] },
  { t: 0.3, pelvis: [0, 0.17, -0.02], turn: [-40, 14, -10], spine: [34, 10, -6], head: [12, 0, 6], armL: [54, 20, 0, 30, 0], armR: [-44, 26, 0, 14, 0], legL: [78, 10, 6, 108, 0], legR: [52, 18, 10, 104, 10] },
  { t: 0.62, pelvis: [0, 0.44, 0.02], turn: [30, 8, -6], spine: [30, 6, -4], head: [-20, 0, 4], armL: [50, 14, 0, 50, 0], armR: [-6, 24, 0, 18, 0], legL: [96, 8, 6, 100, 0], legR: [58, 14, 10, 128, 30] },
  { t: 1, pelvis: [0, 0.86, 0], turn: [12, -14, 0], spine: [12, 6, 0], head: [-12, 10, 0], armL: [44, 12, -14, 66, 0], armR: [16, 24, -6, 74, 0], legL: [32, 7, 4, 44, 0], legR: [0, 10, 20, 34, 12] },
]);
/** From her front: presses up and brings a knee under. */
export const RISE_FRONT = new Move([
  { t: 0, pelvis: [0, 0.15, 0], turn: [84, 0, 0], spine: [-6, 0, 0], head: [-14, 12, 0], armL: [70, 40, 0, 100, 0], armR: [66, 40, 0, 100, 0], legL: [6, 8, 6, 20, 40], legR: [18, 14, 10, 34, 40] },
  { t: 0.32, pelvis: [0, 0.3, -0.04], turn: [64, 0, 0], spine: [-4, 0, 0], head: [-34, 0, 0], armL: [70, 14, 0, 26, 0], armR: [70, 14, 0, 26, 0], legL: [60, 8, 0, 112, 40], legR: [4, 8, 6, 50, 40] },
  { t: 0.64, pelvis: [0, 0.48, 0], turn: [40, 4, 0], spine: [22, 0, 0], head: [-34, 0, 0], armL: [44, 14, 0, 40, 0], armR: [30, 16, 0, 40, 0], legL: [100, 8, 4, 108, 0], legR: [34, 10, 6, 116, 36] },
  { t: 1, pelvis: [0, 0.86, 0], turn: [14, -14, 0], spine: [12, 6, 0], head: [-12, 10, 0], armL: [44, 12, -14, 66, 0], armR: [16, 24, -6, 74, 0], legL: [32, 7, 4, 44, 0], legR: [0, 10, 20, 34, 12] },
]);
