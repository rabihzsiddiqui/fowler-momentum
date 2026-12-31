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

const UP: Key = {
  t: 1.5, pelvis: HIPS, turn: [380, 2, 0], spine: [14, 2, 0], head: [-16, 0, 0],
  armL: [16, 13, 0, 84, 0], armR: [6, 14, 0, 78, 0], legL: [40, 3, 0, 34, 0], legR: [14, 2, 0, 70, 38],
};

/**
 * Over the left shoulder: that arm reaches under her, she goes diagonally across her back, and the long right leg
 * swings over and pulls her up onto its foot. From 0 to 1, and what comes after flows into her run.
 */
export const SHOULDER_ROLL: readonly Key[] = [
  {
    t: 0, pelvis: HIPS, turn: [24, 6, 0], spine: [18, 8, 0], head: [-4, -4, 0],
    armL: [54, 10, 0, 52, 0], armR: [20, 22, 0, 60, 0], legL: [62, 4, 0, 74, 4], legR: [6, 4, 0, 36, 26],
  },
  {
    t: 0.2, pelvis: HIPS, turn: [66, 22, -8], spine: [36, 18, -8], head: [24, -16, -12],
    armL: [90, -8, 0, 52, 0], armR: [84, 28, 0, 40, 0], legL: [74, 6, 0, 84, 16], legR: [6, 6, 0, 26, 46],
    bladeL: [0.5, 0.1, 0.5], bladeR: [-0.5, 0.1, 0.5],
  },
  {
    t: 0.4, pelvis: HIPS, turn: [126, 32, -13], spine: [52, 18, -9], head: [42, -18, -14],
    armL: [74, -4, 0, 84, 0], armR: [80, 28, 0, 54, 0], legL: [92, 6, 0, 106, 26], legR: [34, 9, 0, 24, 50],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.62, pelvis: HIPS, turn: [204, 26, -9], spine: [54, 9, -5], head: [42, -9, -7],
    armL: [56, 14, 0, 92, 0], armR: [68, 30, 0, 64, 0], legL: [112, 11, 4, 126, 26], legR: [86, 9, 0, 46, 40],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.84, pelvis: HIPS, turn: [280, 12, -3], spine: [46, 2, -1], head: [20, -2, 0],
    armL: [36, 26, 0, 74, 0], armR: [68, 24, 0, 60, 0], legL: [106, 12, 6, 130, 22], legR: [98, 6, 0, 84, 12],
  },
  {
    t: 1.04, pelvis: HIPS, turn: [336, 3, 0], spine: [34, -2, 0], head: [0, 1, 0],
    armL: [16, 22, 0, 70, 0], armR: [52, 18, 0, 68, 0], legL: [88, 8, 2, 118, 22], legR: [82, 4, 0, 98, 4],
  },
  {
    t: 1.25, pelvis: HIPS, turn: [372, -2, 0], spine: [21, -2, 0], head: [-11, 1, 0],
    armL: [6, 14, 0, 80, 0], armR: [32, 14, 0, 78, 0], legL: [70, 4, 0, 76, 6], legR: [30, 3, 0, 62, 26],
  },
  UP,
];

/**
 * A dive over both hands: she stretches out long, folds over her shoulders with her legs apart, and comes up from
 * a tight ball. From 0 to 1, and what comes after flows into her run.
 */
export const DIVE_ROLL: readonly Key[] = [
  {
    t: 0, pelvis: HIPS, turn: [22, 0, 0], spine: [16, 0, 0], head: [-10, 0, 0],
    armL: [44, 16, 0, 50, 0], armR: [32, 16, 0, 50, 0], legL: [54, 4, 0, 76, 10], legR: [26, 4, 0, 60, 22],
  },
  {
    t: 0.2, pelvis: HIPS, turn: [64, 0, 0], spine: [8, 0, 0], head: [-10, 0, 0],
    armL: [130, 14, 0, 24, 0], armR: [124, 16, 0, 28, 0], legL: [8, 6, 0, 24, 52], legR: [14, 6, 0, 34, 52],
    bladeL: [0.5, 0.1, 0.5], bladeR: [-0.5, 0.1, 0.5],
  },
  {
    t: 0.4, pelvis: HIPS, turn: [120, 0, 0], spine: [34, 0, 0], head: [42, 0, 0],
    armL: [122, 24, 0, 92, 0], armR: [118, 24, 0, 96, 0], legL: [14, 11, 0, 12, 56], legR: [32, 10, 0, 18, 56],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.6, pelvis: HIPS, turn: [188, 0, 0], spine: [52, 0, 0], head: [44, 0, 0],
    armL: [108, 28, 0, 80, 0], armR: [104, 28, 0, 82, 0], legL: [66, 15, 0, 28, 52], legR: [84, 12, 0, 34, 52],
    bladeL: [0.95, 0.15, 0.1], bladeR: [-0.95, 0.15, 0.1],
  },
  {
    t: 0.8, pelvis: HIPS, turn: [260, 0, 0], spine: [54, 0, 0], head: [32, 0, 0],
    armL: [72, 18, 0, 78, 0], armR: [72, 18, 0, 78, 0], legL: [112, 9, 0, 106, 32], legR: [110, 8, 0, 104, 32],
  },
  {
    t: 1.02, pelvis: HIPS, turn: [330, 0, 0], spine: [38, 0, 0], head: [4, 0, 0],
    armL: [40, 18, 0, 66, 0], armR: [54, 18, 0, 64, 0], legL: [98, 6, 0, 122, 16], legR: [86, 5, 0, 110, 12],
  },
  {
    t: 1.25, pelvis: HIPS, turn: [371, -1, 0], spine: [22, -1, 0], head: [-11, 1, 0],
    armL: [10, 15, 0, 78, 0], armR: [32, 14, 0, 76, 0], legL: [70, 4, 0, 76, 6], legR: [32, 3, 0, 66, 26],
  },
  UP,
];
