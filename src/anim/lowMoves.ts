import type { Key } from './poser';

/**
 * Slides and rolls, two of each. The left side leads, the animator mirrors them for the right.
 * Her height is not drawn here: `Low` works it out, so that she always lies on the ground.
 */

const HIPS = [0, 0.6, 0] as const;

/** Down on her hip in one long line: a leg out in front, the other one folded, fingertips on the stone. In seconds. */
export const HIP_SLIDE: readonly Key[] = [
  {
    t: 0, pelvis: HIPS, turn: [16, -4, 0], spine: [14, 4, 0], head: [-8, 0, 0],
    armL: [24, 14, 0, 62, 0], armR: [-10, 16, 0, 60, 0], legL: [2, 3, 0, 54, 30], legR: [56, 3, 0, 62, 0],
  },
  {
    t: 0.15, pelvis: HIPS, turn: [-10, -14, 4], spine: [16, 6, 1], head: [2, 6, -2],
    armL: [-14, 26, 0, 34, 0], armR: [16, 18, 0, 46, 0], legL: [46, 24, 24, 106, 26], legR: [60, 4, 0, 26, 10],
    bladeL: [0.9, 0.35, 0.25],
  },
  {
    t: 0.34, pelvis: HIPS, turn: [-36, -22, 7], spine: [16, 10, 2], head: [16, 10, -5],
    armL: [-54, 30, 0, 36, 0], armR: [26, 14, 0, 26, 0], legL: [68, 56, 56, 128, 14], legR: [48, 5, 0, 12, 22],
    bladeL: [0.9, 0.35, 0.25],
  },
  {
    t: 0.9, pelvis: HIPS, turn: [-40, -24, 7], spine: [14, 12, 2], head: [20, 10, -5],
    armL: [-57, 32, 0, 36, 0], armR: [28, 16, 0, 22, 0], legL: [66, 58, 58, 128, 14], legR: [47, 5, 0, 8, 26],
    bladeL: [0.9, 0.35, 0.25],
  },
];

/** Side on: she glides over one bent leg, the other one reaches along her way. In seconds. */
export const SIDE_SLIDE: readonly Key[] = [
  {
    t: 0, pelvis: HIPS, turn: [16, 6, 0], spine: [14, -4, 0], head: [-8, 0, 0],
    armL: [10, 16, 0, 60, 0], armR: [20, 16, 0, 60, 0], legL: [2, 3, 0, 54, 30], legR: [56, 3, 0, 62, 0],
  },
  {
    t: 0.16, pelvis: HIPS, turn: [14, 34, 4], spine: [14, -12, 2], head: [-4, -18, 0],
    armL: [0, 30, 0, 40, 0], armR: [22, 26, 0, 40, 0], legL: [62, 18, 20, 108, 16], legR: [40, 34, 0, 26, 4],
    bladeL: [0.45, 0.1, -0.88],
  },
  {
    t: 0.36, pelvis: HIPS, turn: [18, 60, 12], spine: [16, -18, 4], head: [-8, -38, -8],
    armL: [-16, 34, 0, 46, 0], armR: [22, 40, 0, 24, 0], legL: [92, 28, 46, 139, 6], legR: [16, 60, 0, 4, 14],
    bladeL: [0.45, 0.1, -0.88],
  },
  {
    t: 0.9, pelvis: HIPS, turn: [16, 64, 13], spine: [16, -18, 5], head: [-6, -42, -10],
    armL: [-20, 34, 0, 46, 0], armR: [24, 42, 0, 20, 0], legL: [92, 28, 46, 140, 6], legR: [15, 61, 0, 3, 14],
    bladeL: [0.45, 0.1, -0.88],
  },
];

/** Up again over the leg in front, while the other one drives through. In seconds. */
export const SLIDE_RISE: readonly Key[] = [
  {
    t: 0, pelvis: HIPS, turn: [0, -12, 3], spine: [26, 8, 1], head: [-6, 4, 0],
    armL: [-14, 20, 0, 44, 0], armR: [34, 16, 0, 50, 0], legL: [34, 14, 6, 106, 34], legR: [76, 4, 0, 66, 0],
  },
  {
    t: 0.17, pelvis: HIPS, turn: [24, -4, 0], spine: [20, 0, 0], head: [-20, 2, 0],
    armL: [6, 14, 0, 64, 0], armR: [14, 14, 0, 66, 0], legL: [44, 5, 0, 108, 30], legR: [48, 3, 0, 46, 0],
  },
  {
    t: 0.4, pelvis: HIPS, turn: [20, 4, 0], spine: [12, -6, 0], head: [-16, 2, 0],
    armL: [36, 13, 0, 82, 0], armR: [-20, 15, 0, 70, 0], legL: [70, 3, 0, 92, 10], legR: [0, 2, 0, 16, 34],
  },
];

/** Back in her stride. */
const UP: Key = {
  t: 1.42, pelvis: HIPS, turn: [380, 2, 0], spine: [14, 2, 0], head: [-16, 0, 0],
  armL: [16, 13, 0, 84, 0], armR: [6, 14, 0, 78, 0], legL: [40, 3, 0, 34, 0], legR: [14, 2, 0, 70, 38],
};
/** That foot pushes her up, and the other one takes the first step. */
const PUSH: Key = {
  t: 0.95, pelvis: HIPS, turn: [382, 0, 0], spine: [38, 0, 0], head: [-20, 0, 0],
  armL: [10, 18, 0, 66, 0], armR: [46, 16, 0, 62, 0], legL: [84, 5, 0, 104, 6], legR: [30, 4, 0, 78, 24],
};
const STEP: Key = {
  t: 1.15, pelvis: HIPS, turn: [386, 0, 0], spine: [24, 0, 0], head: [-18, 0, 0],
  armL: [-6, 14, 0, 76, 0], armR: [34, 14, 0, 78, 0], legL: [62, 4, 0, 56, 0], legR: [-2, 3, 0, 58, 38],
};

/**
 * Over the left shoulder, as people do it on stone: a deep step, both hands down, chin to the chest and the head out
 * of the way, so that the weight goes from the arm to the back of the shoulder and diagonally across a round back to
 * the other hip. A foot is under her before she sits, and she stands up over it. From 0 to 1, and what comes
 * after flows into her run.
 */
export const SHOULDER_ROLL: readonly Key[] = [
  {
    t: 0, pelvis: HIPS, turn: [28, 6, 0], spine: [24, 8, 0], head: [-4, -4, 0],
    armL: [54, 10, 0, 52, 0], armR: [24, 22, 0, 60, 0], legL: [80, 4, 0, 64, -6], legR: [4, 4, 0, 44, 30],
  },
  {
    t: 0.1, pelvis: HIPS, turn: [46, 12, -3], spine: [48, 14, -5], head: [6, -10, -5],
    armL: [92, 2, 0, 42, 0], armR: [92, 20, 0, 34, 0], legL: [98, 6, 0, 96, 8], legR: [4, 5, 0, 50, 40],
    bladeL: [0.5, 0.1, 0.5], bladeR: [-0.5, 0.1, 0.5],
  },
  {
    t: 0.2, pelvis: HIPS, turn: [70, 19, -7], spine: [66, 20, -9], head: [34, -18, -10],
    armL: [98, -3, 0, 58, 0], armR: [118, 22, 0, 30, 0], legL: [92, 7, 0, 92, 26], legR: [10, 7, 0, 38, 48],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.32, pelvis: HIPS, turn: [118, 27, -12], spine: [76, 20, -10], head: [56, -22, -13],
    armL: [92, -6, 0, 88, 0], armR: [130, 28, 0, 72, 0], legL: [56, 8, 0, 46, 44], legR: [22, 9, 0, 40, 50],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.45, pelvis: HIPS, turn: [182, 28, -11], spine: [82, 15, -8], head: [56, -16, -10],
    armL: [66, 2, 0, 98, 0], armR: [104, 28, 0, 90, 0], legL: [84, 10, 3, 102, 32], legR: [70, 9, 0, 76, 46],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.57, pelvis: HIPS, turn: [244, 20, -7], spine: [80, 8, -4], head: [44, -8, -5],
    armL: [50, 14, 0, 80, 0], armR: [60, 22, 0, 66, 0], legL: [108, 18, 14, 138, 24], legR: [96, 8, 0, 116, 20],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.69, pelvis: HIPS, turn: [308, 9, -3], spine: [70, 3, -1], head: [14, -2, -1],
    armL: [38, 20, 0, 60, 0], armR: [52, 20, 0, 52, 0], legL: [84, 18, 16, 140, 22], legR: [82, 6, 0, 128, -6],
  },
  {
    t: 0.81, pelvis: HIPS, turn: [354, 3, 0], spine: [54, 0, 0], head: [-8, 0, 0],
    armL: [32, 21, 0, 62, 0], armR: [62, 18, 0, 48, 0], legL: [72, 9, 5, 132, 24], legR: [80, 5, 0, 138, -8],
  },
  PUSH, STEP, UP,
];

/**
 * A dive over both hands: off one foot, a short flight in a shallow arc, the arms take her weight and give way, and
 * she rolls from the back of her shoulders down a round back into a low crouch. From 0 to 1, and what comes after
 * flows into her run.
 */
export const DIVE_ROLL: readonly Key[] = [
  {
    t: 0, pelvis: HIPS, turn: [22, 0, 0], spine: [18, 0, 0], head: [-10, 0, 0],
    armL: [44, 16, 0, 50, 0], armR: [32, 16, 0, 50, 0], legL: [36, 4, 0, 70, 20], legR: [62, 4, 0, 64, -6],
  },
  {
    t: 0.11, pelvis: HIPS, turn: [46, 0, 0], spine: [32, 0, 0], head: [-14, 0, 0],
    armL: [104, 12, 0, 34, 0], armR: [98, 14, 0, 38, 0], legL: [36, 5, 0, 70, 44], legR: [46, 5, 0, 44, 16],
    bladeL: [0.5, 0.1, 0.5], bladeR: [-0.5, 0.1, 0.5],
  },
  {
    t: 0.22, pelvis: HIPS, turn: [76, 0, 0], spine: [48, 0, 0], head: [8, 0, 0],
    armL: [132, 14, 0, 28, 0], armR: [128, 16, 0, 30, 0], legL: [32, 7, 0, 54, 52], legR: [18, 7, 0, 18, 50],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.33, pelvis: HIPS, turn: [114, 0, 0], spine: [66, 0, 0], head: [46, 0, 0],
    armL: [128, 26, 0, 88, 0], armR: [124, 26, 0, 92, 0], legL: [42, 10, 0, 52, 52], legR: [26, 9, 0, 34, 52],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.45, pelvis: HIPS, turn: [172, 0, 0], spine: [80, 0, 0], head: [58, 0, 0],
    armL: [108, 32, 0, 128, 0], armR: [104, 32, 0, 130, 0], legL: [86, 11, 0, 98, 46], legR: [74, 9, 0, 84, 48],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.57, pelvis: HIPS, turn: [232, 0, 0], spine: [82, 0, 0], head: [50, 0, 0],
    armL: [66, 24, 0, 92, 0], armR: [62, 24, 0, 92, 0], legL: [106, 10, 0, 128, 34], legR: [98, 8, 0, 118, 34],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.69, pelvis: HIPS, turn: [300, 0, 0], spine: [74, 0, 0], head: [20, 0, 0],
    armL: [44, 19, 0, 62, 0], armR: [48, 19, 0, 58, 0], legL: [90, 9, 2, 140, 20], legR: [84, 7, 0, 130, 0],
  },
  {
    t: 0.81, pelvis: HIPS, turn: [352, 0, 0], spine: [56, 0, 0], head: [-6, 0, 0],
    armL: [30, 19, 0, 60, 0], armR: [56, 18, 0, 50, 0], legL: [74, 8, 3, 134, 22], legR: [81, 5, 0, 138, -8],
  },
  PUSH, STEP, UP,
];
