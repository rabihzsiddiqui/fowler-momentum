import { Move } from './poser';

/**
 * Slides and rolls, two of each. The left side leads, the animator mirrors them for the right.
 * How far she is tipped forward in a roll stands in the `*_TURN` tables, so that the springs only move the rest of her.
 */

/**
 * Onto the hip: her right leg shoots forward, her hips drop behind it, one hand finds the ground and the other
 * keeps the balance. In seconds.
 */
export const HIP_SLIDE = new Move([
  {
    t: 0,
    pelvis: [0, 0.8, 0], turn: [14, -4, 0], spine: [16, 4, 0], head: [-8, 0, 0],
    armL: [40, 16, 0, 70, 0], armR: [-30, 18, 0, 60, 0], legL: [-6, 3, 0, 52, 30], legR: [62, 3, 0, 70, 0],
  },
  {
    t: 0.09,
    pelvis: [0, 0.56, -0.06], turn: [-8, -14, 6], spine: [10, 2, 2], head: [2, 8, 0],
    armL: [10, 44, 0, 44, 0], armR: [34, 42, 0, 40, 0], legL: [40, 16, 8, 104, 30], legR: [66, 3, 0, 22, 4],
  },
  {
    t: 0.2,
    pelvis: [0, 0.27, -0.2], turn: [-50, -30, 14], spine: [-6, 6, 6], head: [26, 18, -10],
    armL: [-44, 44, 0, 24, 0], armR: [118, 40, 0, 16, 0], legL: [58, 40, 24, 124, 30], legR: [40, 6, 0, 3, 18],
  },
  {
    t: 0.36,
    pelvis: [0, 0.24, -0.2], turn: [-40, -12, 6], spine: [10, 14, 4], head: [24, 0, -8],
    armL: [-34, 44, 0, 10, 0], armR: [84, 82, 0, 12, 0], legL: [62, 42, 24, 126, 30], legR: [48, 6, 0, 22, 10],
  },
  {
    t: 0.56,
    pelvis: [0, 0.24, -0.2], turn: [-26, 6, 2], spine: [24, 14, 2], head: [16, -10, -4],
    armL: [-40, 34, 0, 16, 0], armR: [22, 84, 0, 18, 0], legL: [64, 40, 24, 126, 30], legR: [42, 6, 0, 26, 6],
  },
  {
    t: 1,
    pelvis: [0, 0.23, -0.2], turn: [-38, -20, 8], spine: [14, 8, 6], head: [24, 8, -8],
    armL: [-40, 42, 0, 12, 0], armR: [52, 76, 0, 20, 0], legL: [58, 42, 24, 124, 30], legR: [42, 6, 0, 9, 14],
  },
]);
/** Up again over the leg in front, while the other one drives through. */
export const HIP_RISE = new Move([
  {
    t: 0,
    pelvis: [0, 0.42, -0.1], turn: [4, -16, 6], spine: [30, 8, 2], head: [-8, 6, 0],
    armL: [-46, 30, 0, 24, 0], armR: [66, 34, 0, 50, 0], legL: [30, 18, 6, 108, 34], legR: [82, 4, 0, 66, 0],
  },
  {
    t: 0.12,
    pelvis: [0, 0.68, 0], turn: [30, -6, 2], spine: [20, -4, 0], head: [-26, 4, 0],
    armL: [6, 22, 0, 62, 0], armR: [16, 20, 0, 70, 0], legL: [40, 6, 0, 112, 30], legR: [52, 3, 0, 50, 0],
  },
  {
    t: 0.24,
    pelvis: [0, 0.88, 0], turn: [24, 6, -2], spine: [12, -10, 0], head: [-20, 2, 0],
    armL: [44, 14, 0, 82, 0], armR: [-34, 16, 0, 66, 0], legL: [70, 3, 0, 92, 10], legR: [-4, 2, 0, 14, 34],
  },
]);

/** Down on both knees, thrown back from the hips, arms trailing like wings. In seconds. */
export const KNEE_SLIDE = new Move([
  {
    t: 0,
    pelvis: [0, 0.8, 0], turn: [12, 4, 0], spine: [18, -4, 0], head: [-10, 0, 0],
    armL: [34, 20, 0, 60, 0], armR: [-20, 20, 0, 60, 0], legL: [56, 4, 0, 84, 10], legR: [-8, 4, 0, 60, 34],
  },
  {
    t: 0.1,
    pelvis: [0, 0.5, 0.04], turn: [-6, 10, -2], spine: [6, 2, 0], head: [2, -4, 0],
    armL: [30, 52, 0, 34, 0], armR: [44, 58, 0, 40, 0], legL: [50, 8, 0, 112, 34], legR: [34, 8, 0, 116, 44],
  },
  {
    t: 0.22,
    pelvis: [0, 0.28, 0.02], turn: [-52, 18, -6], spine: [-26, 8, -2], head: [30, -12, 0],
    armL: [30, 88, 0, 10, 0], armR: [84, 60, 0, 18, 0], legL: [20, 13, 0, 146, 54], legR: [14, 15, 0, 142, 54],
  },
  {
    t: 0.39,
    pelvis: [0, 0.27, 0], turn: [-34, 4, -2], spine: [-14, 0, 0], head: [22, -4, 0],
    armL: [-16, 82, 0, 8, 0], armR: [34, 92, 0, 10, 0], legL: [36, 13, 0, 148, 54], legR: [30, 15, 0, 144, 54],
  },
  {
    t: 0.58,
    pelvis: [0, 0.29, 0], turn: [-16, -8, 2], spine: [-4, -6, 2], head: [10, 4, 0],
    armL: [-46, 58, 0, 16, 0], armR: [-22, 74, 0, 14, 0], legL: [52, 13, 0, 146, 54], legR: [46, 15, 0, 144, 54],
  },
  {
    t: 1,
    pelvis: [0, 0.27, 0], turn: [-34, 6, 2], spine: [-16, 4, 2], head: [24, -6, 0],
    armL: [-26, 74, 0, 12, 0], armR: [-20, 72, 0, 14, 0], legL: [34, 13, 0, 148, 54], legR: [28, 15, 0, 146, 54],
  },
]);
/** Her chest whips forward and pulls her onto one foot. */
export const KNEE_RISE = new Move([
  {
    t: 0,
    pelvis: [0, 0.42, 0], turn: [2, 6, 0], spine: [20, 0, 0], head: [-6, 0, 0],
    armL: [-50, 40, 0, 20, 0], armR: [-20, 46, 0, 40, 0], legL: [12, 8, 0, 120, 44], legR: [88, 6, 0, 96, 0],
  },
  {
    t: 0.12,
    pelvis: [0, 0.66, 0], turn: [32, 0, 0], spine: [26, -4, 0], head: [-34, 0, 0],
    armL: [-6, 22, 0, 56, 0], armR: [34, 24, 0, 72, 0], legL: [30, 4, 0, 112, 34], legR: [58, 3, 0, 60, 0],
  },
  {
    t: 0.24,
    pelvis: [0, 0.88, 0], turn: [24, 6, -2], spine: [12, -10, 0], head: [-20, 2, 0],
    armL: [44, 14, 0, 82, 0], armR: [-34, 16, 0, 66, 0], legL: [70, 3, 0, 92, 10], legR: [-4, 2, 0, 14, 34],
  },
]);

/**
 * Over the left shoulder: that arm reaches under her, she goes diagonally across her back, and the long right leg
 * swings over and pulls her up onto its foot. From 0 to 1.
 */
export const SHOULDER_ROLL = new Move([
  {
    t: 0,
    pelvis: [0, 0.8, 0], turn: [0, 4, 0], spine: [16, 8, 0], head: [-6, -4, 0],
    armL: [64, 10, 0, 50, 0], armR: [20, 24, 0, 60, 0], legL: [70, 4, 0, 86, 4], legR: [10, 4, 0, 40, 26],
  },
  {
    t: 0.16,
    pelvis: [0, 0.6, 0.06], turn: [0, 26, -8], spine: [34, 22, -10], head: [30, -22, -16],
    armL: [92, -16, 0, 56, 0], armR: [96, 32, 0, 34, 0], legL: [66, 6, 0, 92, 24], legR: [4, 6, 0, 24, 50],
  },
  {
    t: 0.34,
    pelvis: [0, 0.4, 0.06], turn: [0, 36, -14], spine: [52, 20, -10], head: [44, -20, -18],
    armL: [62, -10, 0, 96, 0], armR: [74, 26, 0, 58, 0], legL: [92, 6, 0, 116, 26], legR: [30, 10, 0, 18, 52],
  },
  {
    t: 0.52,
    pelvis: [0, 0.3, 0], turn: [0, 22, -8], spine: [50, 6, -4], head: [42, -12, -10],
    armL: [50, 16, 0, 92, 0], armR: [62, 34, 0, 62, 0], legL: [112, 14, 6, 132, 26], legR: [84, 10, 0, 34, 40],
  },
  {
    t: 0.7,
    pelvis: [0, 0.3, -0.04], turn: [0, 6, -2], spine: [42, 0, 0], head: [14, -4, 0],
    armL: [22, 40, 0, 56, 0], armR: [84, 24, 0, 44, 0], legL: [96, 22, 10, 134, 24], legR: [98, 6, 0, 74, 6],
  },
  {
    t: 0.86,
    pelvis: [0, 0.56, 0], turn: [0, 0, 0], spine: [28, -2, 0], head: [-16, 2, 0],
    armL: [6, 26, 0, 62, 0], armR: [56, 18, 0, 66, 0], legL: [62, 6, 2, 112, 30], legR: [66, 4, 0, 82, 0],
  },
  {
    t: 1,
    pelvis: [0, 0.8, 0], turn: [0, -2, 0], spine: [16, -4, 0], head: [-14, 3, 0],
    armL: [-8, 12, 0, 84, 0], armR: [46, 14, 0, 82, 0], legL: [80, 3, 0, 72, 0], legR: [8, 2, 0, 34, 34],
  },
]);
/** How far around, against the time. */
export const SHOULDER_TURN = [[0, 22], [0.16, 74], [0.34, 142], [0.52, 222], [0.7, 300], [0.86, 358], [1, 380]] as const;

/**
 * A dive over both hands: she stretches out long, folds over her shoulders with her legs apart, and comes up from
 * a tight ball. From 0 to 1.
 */
export const DIVE_ROLL = new Move([
  {
    t: 0,
    pelvis: [0, 0.82, 0], turn: [0, 0, 0], spine: [18, 0, 0], head: [-14, 0, 0],
    armL: [40, 18, 0, 50, 0], armR: [28, 18, 0, 50, 0], legL: [64, 4, 0, 92, 10], legR: [40, 4, 0, 80, 20],
  },
  {
    t: 0.15,
    pelvis: [0, 0.74, 0.08], turn: [0, 0, 0], spine: [2, 0, 0], head: [-22, 0, 0],
    armL: [148, 14, 0, 14, 0], armR: [140, 16, 0, 18, 0], legL: [-4, 6, 0, 16, 56], legR: [6, 6, 0, 30, 56],
  },
  {
    t: 0.3,
    pelvis: [0, 0.62, 0.08], turn: [0, 0, 0], spine: [24, 0, 0], head: [28, 0, 0],
    armL: [156, 18, 0, 44, 0], armR: [152, 18, 0, 48, 0], legL: [4, 12, 0, 10, 56], legR: [28, 10, 0, 14, 56],
  },
  {
    t: 0.45,
    pelvis: [0, 0.44, 0.04], turn: [0, 0, 0], spine: [54, 0, 0], head: [50, 0, 0],
    armL: [106, 34, 0, 86, 0], armR: [102, 34, 0, 88, 0], legL: [58, 20, 0, 16, 54], legR: [84, 16, 0, 22, 54],
  },
  {
    t: 0.62,
    pelvis: [0, 0.3, 0], turn: [0, 0, 0], spine: [56, 0, 0], head: [38, 0, 0],
    armL: [66, 14, 0, 74, 0], armR: [66, 14, 0, 74, 0], legL: [124, 8, 0, 128, 26], legR: [118, 8, 0, 122, 26],
  },
  {
    t: 0.78,
    pelvis: [0, 0.36, -0.03], turn: [0, 0, 0], spine: [44, 0, 0], head: [6, 0, 0],
    armL: [86, 16, 0, 34, 0], armR: [84, 16, 0, 36, 0], legL: [122, 6, 0, 134, 6], legR: [104, 6, 0, 130, 14],
  },
  {
    t: 0.9,
    pelvis: [0, 0.6, 0], turn: [0, 0, 0], spine: [28, 0, 0], head: [-18, 0, 0],
    armL: [40, 24, 0, 52, 0], armR: [56, 20, 0, 60, 0], legL: [76, 4, 0, 108, 20], legR: [62, 4, 0, 88, 6],
  },
  {
    t: 1,
    pelvis: [0, 0.8, 0], turn: [0, -4, 0], spine: [16, -4, 0], head: [-14, 4, 0],
    armL: [0, 14, 0, 80, 0], armR: [44, 14, 0, 80, 0], legL: [80, 3, 0, 74, 0], legR: [8, 2, 0, 36, 34],
  },
]);
export const DIVE_TURN = [[0, 20], [0.15, 66], [0.3, 116], [0.45, 172], [0.62, 250], [0.78, 322], [0.9, 364], [1, 380]] as const;

/** Out of a roll into her stride: the speed of the turn carries her chest forward, then her arms find the run. */
export const ROLL_RISE = new Move([
  {
    t: 0,
    pelvis: [0, 0.8, 0], turn: [20, -6, 0], spine: [16, -6, 0], head: [-14, 6, 0],
    armL: [-8, 12, 0, 84, 0], armR: [46, 14, 0, 82, 0], legL: [80, 3, 0, 72, 0], legR: [8, 2, 0, 34, 34],
  },
  {
    t: 0.08,
    pelvis: [0, 0.8, 0], turn: [24, -4, 0], spine: [18, -2, 0], head: [-20, 4, 0],
    armL: [6, 12, 0, 88, 0], armR: [20, 14, 0, 84, 0], legL: [62, 3, 0, 52, 0], legR: [18, 2, 0, 88, 40],
  },
  {
    t: 0.2,
    pelvis: [0, 0.9, 0], turn: [20, 4, 0], spine: [12, 6, 0], head: [-18, -4, 0],
    armL: [36, 14, 0, 84, 0], armR: [-14, 14, 0, 74, 0], legL: [4, 2, 0, 16, 30], legR: [68, 2, 0, 92, 8],
  },
]);
