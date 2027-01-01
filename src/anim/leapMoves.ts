import type { AirKey } from './back';

/**
 * A jump off the ground, in seconds of a full one onto level ground. 0 is the moment she takes off, before that she
 * winds up. The left leg pushes and the right knee leads, mirrored when the other foot is the one on the ground.
 *
 * Drawn from how people jump. Out of a run a jump is one of her own steps with more room in it: the arms, the turn of
 * her shoulders and the bend of her elbows are the ones of her run, and she touches down in the pose in which a step of
 * her run would. What her speed adds to her lean comes on top of the keys (`Body`).
 */
export const WOUND = -0.08;
export const PEAK = 0.44;
export const TOUCH = 0.79;
/** She stands again. */
export const STOOD = 1.42;

/** From standing, off both feet: down with her arms behind her, long on the way up while the arms swing to the front, knees loose at the top, and her legs reach for the ground before it comes. */
export const FROM_STAND: readonly AirKey[] = [
  {
    t: WOUND,
    pelvis: [0, 0.88, 0], turn: [6, 0, 0], low: [3, 0, 0], high: [2, 0, 0], look: [5, 0, 0],
    armL: [30, 14, 0, 50, 0], armR: [8, 28, 0, 37, 0], legL: [18, 4, 6, 32, 0], legR: [18, 4, 6, 32, 0],
  },
  {
    t: 0,
    pelvis: [0, 0.69, -0.04], turn: [19, 0, 0], low: [4, 0, 0], high: [6, 0, 0], look: [6, 0, 0],
    armL: [-4, 18, 0, 38, 0], armR: [-19, 20, 0, 32, 0], legL: [66, 4, 6, 90, -4], legR: [66, 4, 6, 90, -4],
  },
  {
    t: 0.07,
    pelvis: [0, 0.9, 0.02], turn: [6, 0, 0], low: [1, 0, 0], high: [3, 0, 0], look: [0, 0, 0],
    armL: [1, 21, 0, 37, 0], armR: [-10, 22, 0, 35, 0], legL: [2, 4, 6, 6, 56], legR: [5, 4, 6, 9, 55],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [-1, -3, 0], low: [-3, 2, 1], high: [0, 2, 0], look: [-4, 0, 0],
    armL: [19, 30, 0, 40, 0], armR: [11, 31, 0, 38, 0], legL: [-6, 4, 6, 9, 62], legR: [18, 4, 6, 46, 61],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [2, -4, -1], low: [-2, 3, 2], high: [1, 4, 0], look: [6, 0, 0],
    armL: [9, 44, 0, 31, 0], armR: [-8, 41, 0, 28, 0], legL: [7, 4, 6, 33, 61], legR: [43, 4, 6, 74, 57],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [6, -2, -1], low: [2, 2, 1], high: [3, 2, 0], look: [13, 0, 0],
    armL: [-2, 51, 0, 25, 0], armR: [-15, 46, 0, 24, 0], legL: [8, 4, 6, 33, 50], legR: [28, 4, 6, 37, 46],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.92, 0], turn: [9, 0, 0], low: [3, 0, 0], high: [4, 0, 0], look: [15, 0, 0],
    armL: [-5, 42, 0, 26, 0], armR: [-10, 42, 0, 26, 0], legL: [16, 4, 6, 17, 20], legR: [20, 4, 6, 21, 21],
  },
  {
    t: 0.9,
    pelvis: [0, 0.75, -0.03], turn: [19, 0, 0], low: [4, 0, 0], high: [7, 0, 0], look: [13, 0, 0],
    armL: [4, 28, 0, 36, 0], armR: [1, 28, 0, 36, 0], legL: [59, 4, 6, 80, -4], legR: [62, 4, 6, 81, -4],
  },
  {
    t: 1.12,
    pelvis: [0, 0.84, -0.01], turn: [13, 0, 0], low: [4, 0, 0], high: [5, 0, 0], look: [6, 0, 0],
    armL: [8, 22, 0, 38, 0], armR: [7, 22, 0, 38, 0], legL: [38, 4, 6, 52, 0], legR: [38, 4, 6, 52, 0],
  },
  {
    t: STOOD,
    pelvis: [0, 0.92, 0], turn: [4, 0, 0], low: [2, 0, 0], high: [2, 0, 0], look: [3, 0, 0],
    armL: [4, 20, 0, 33, 0], armR: [4, 20, 0, 33, 0], legL: [14, 4, 6, 24, 0], legR: [14, 4, 6, 24, 0],
  },
];

/** Out of a walk: a step up. One knee rises, the arms swing like in her walk. */
export const FROM_WALK: readonly AirKey[] = [
  {
    t: WOUND,
    pelvis: [0, 0.9, 0], turn: [6, -1, 0], low: [3, -2, 0], high: [4, -2, 0], look: [3, 0, 0],
    armL: [2, 32, 0, 76, 0], armR: [14, 29, 0, 76, 0], legL: [22, 3, 3, 48, -4], legR: [48, 3, 3, 96, 34],
  },
  {
    t: 0,
    pelvis: [0, 0.87, 0], turn: [10, 4, 0], low: [3, -4, 0], high: [6, -4, 0], look: [3, 0, 0],
    armL: [16, 30, 0, 80, 0], armR: [1, 32, 0, 77, 0], legL: [9, 3, 3, 32, 16], legR: [61, 3, 3, 90, 30],
  },
  {
    t: 0.07,
    pelvis: [0, 0.92, 0], turn: [4, 6, 0], low: [1, -7, 0], high: [4, -7, 0], look: [-1, 0, 0],
    armL: [32, 28, 0, 79, 0], armR: [-12, 35, 0, 77, 0], legL: [-13, 3, 3, 7, 52], legR: [74, 3, 3, 86, 36],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [2, 7, 0], low: [0, -10, 0], high: [3, -10, 0], look: [-3, 0, 0],
    armL: [46, 30, 0, 72, 0], armR: [-24, 39, 0, 74, 0], legL: [-17, 3, 3, 14, 60], legR: [77, 3, 3, 82, 46],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [4, 5, 0], low: [0, -8, 0], high: [4, -7, 0], look: [5, 0, 0],
    armL: [35, 35, 0, 64, 0], armR: [-16, 40, 0, 66, 0], legL: [-8, 3, 3, 38, 58], legR: [63, 3, 3, 55, 50],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [7, 3, 0], low: [2, -5, 0], high: [4, -5, 0], look: [12, 0, 0],
    armL: [20, 36, 0, 58, 0], armR: [-7, 38, 0, 61, 0], legL: [5, 3, 3, 50, 48], legR: [45, 3, 3, 27, 38],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.92, 0], turn: [9, 2, 0], low: [3, -3, 0], high: [5, -3, 0], look: [13, 0, 0],
    armL: [9, 32, 0, 56, 0], armR: [-1, 34, 0, 60, 0], legL: [17, 3, 3, 46, 26], legR: [34, 3, 3, 20, 8],
  },
  {
    t: 0.9,
    pelvis: [0, 0.77, -0.03], turn: [17, 0, 0], low: [4, 0, 0], high: [8, 0, 0], look: [11, 0, 0],
    armL: [4, 28, 0, 52, 0], armR: [4, 28, 0, 56, 0], legL: [52, 3, 3, 84, 8], legR: [48, 3, 3, 72, -2],
  },
  {
    t: 1.12,
    pelvis: [0, 0.86, 0], turn: [11, 0, 0], low: [4, 0, 0], high: [5, 0, 0], look: [5, 0, 0],
    armL: [6, 24, 0, 46, 0], armR: [6, 24, 0, 48, 0], legL: [34, 3, 3, 50, 0], legR: [34, 3, 3, 48, 0],
  },
  {
    t: STOOD,
    pelvis: [0, 0.92, 0], turn: [4, 0, 0], low: [2, 0, 0], high: [2, 0, 0], look: [3, 0, 0],
    armL: [4, 20, 0, 33, 0], armR: [4, 20, 0, 33, 0], legL: [14, 4, 6, 24, 0], legR: [14, 4, 6, 24, 0],
  },
];

/** Out of a run: a bound. The knee drives up and stays bent, the other leg folds behind her and comes through for the next step. */
export const FROM_RUN: readonly AirKey[] = [
  {
    t: WOUND,
    pelvis: [0, 0.88, 0], turn: [10, -1, 0], low: [3, -1, 0], high: [5, -1, 0], look: [2, 0, 0],
    armL: [-4, 33, 0, 86, 0], armR: [14, 33, 0, 76, 0], legL: [30, 3, 3, 48, -4], legR: [46, 3, 3, 118, 36],
  },
  {
    t: 0,
    pelvis: [0, 0.85, 0], turn: [10, 3, 0], low: [3, -5, 0], high: [5, -6, 0], look: [1, 0, 0],
    armL: [20, 29, 0, 94, 0], armR: [-13, 36, 0, 76, 0], legL: [-6, 3, 3, 24, 24], legR: [72, 3, 3, 106, 34],
  },
  {
    t: 0.07,
    pelvis: [0, 0.92, 0], turn: [6, 8, 0], low: [1, -11, 0], high: [4, -12, 0], look: [-1, 0, 0],
    armL: [39, 31, 0, 91, 0], armR: [-34, 41, 0, 83, 0], legL: [-26, 3, 3, 7, 54], legR: [92, 3, 3, 98, 38],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [5, 12, 0], low: [1, -16, 0], high: [4, -17, 0], look: [0, 0, 0],
    armL: [52, 35, 0, 81, 0], armR: [-51, 46, 0, 88, 0], legL: [-31, 3, 3, 19, 62], legR: [99, 3, 3, 86, 46],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [8, 10, 0], low: [2, -13, 0], high: [5, -13, 0], look: [5, 0, 0],
    armL: [42, 38, 0, 77, 0], armR: [-38, 46, 0, 86, 0], legL: [-25, 3, 3, 58, 60], legR: [87, 3, 3, 60, 48],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [10, 7, 0], low: [3, -10, 0], high: [6, -10, 0], look: [9, 0, 0],
    armL: [27, 36, 0, 78, 0], armR: [-20, 42, 0, 88, 0], legL: [-5, 3, 3, 92, 50], legR: [67, 3, 3, 33, 32],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.92, 0], turn: [11, 4, 0], low: [4, -7, 0], high: [6, -6, 0], look: [8, 0, 0],
    armL: [9, 33, 0, 73, 0], armR: [-1, 37, 0, 92, 0], legL: [20, 3, 3, 112, 40], legR: [48, 3, 3, 24, 4],
  },
  {
    t: 0.9,
    pelvis: [0, 0.88, 0], turn: [11, -2, 0], low: [4, 3, 0], high: [6, 3, 0], look: [4, 0, 0],
    armL: [-12, 35, 0, 68, 0], armR: [20, 31, 0, 96, 0], legL: [46, 3, 3, 118, 34], legR: [34, 3, 3, 46, 0],
  },
];

/** Out of a sprint: a long leap. The front leg opens and reaches ahead, the other one stays long behind her until late, and her arms swing as wide as her legs. */
export const FROM_SPRINT: readonly AirKey[] = [
  {
    t: WOUND,
    pelvis: [0, 0.86, 0], turn: [10, -1, 0], low: [3, -1, 0], high: [5, -1, 0], look: [4, 0, 0],
    armL: [-4, 33, 0, 86, 0], armR: [14, 33, 0, 76, 0], legL: [34, 3, 3, 46, -4], legR: [46, 3, 3, 124, 36],
  },
  {
    t: 0,
    pelvis: [0, 0.84, 0], turn: [10, 3, 0], low: [3, -6, 0], high: [5, -7, 0], look: [3, 0, 0],
    armL: [22, 29, 0, 94, 0], armR: [-15, 36, 0, 75, 0], legL: [-12, 3, 3, 20, 28], legR: [80, 3, 3, 108, 34],
  },
  {
    t: 0.07,
    pelvis: [0, 0.92, 0], turn: [6, 10, 0], low: [1, -14, 0], high: [4, -15, 0], look: [1, 0, 0],
    armL: [44, 32, 0, 86, 0], armR: [-41, 41, 0, 76, 0], legL: [-40, 3, 3, 5, 58], legR: [106, 3, 3, 86, 40],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [5, 16, 0], low: [0, -20, 0], high: [4, -20, 0], look: [1, 0, 0],
    armL: [63, 36, 0, 71, 0], armR: [-63, 47, 0, 64, 0], legL: [-52, 3, 3, 8, 64], legR: [112, 3, 3, 48, 52],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [8, 13, 0], low: [1, -16, 0], high: [5, -17, 0], look: [5, 0, 0],
    armL: [53, 41, 0, 63, 0], armR: [-52, 49, 0, 60, 0], legL: [-50, 3, 3, 30, 64], legR: [95, 3, 3, 15, 56],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [10, 8, 0], low: [3, -11, 0], high: [6, -12, 0], look: [9, 0, 0],
    armL: [32, 38, 0, 70, 0], armR: [-28, 45, 0, 76, 0], legL: [-27, 3, 3, 76, 54], legR: [71, 3, 3, 10, 34],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.92, 0], turn: [11, 5, 0], low: [4, -8, 0], high: [6, -8, 0], look: [8, 0, 0],
    armL: [9, 33, 0, 70, 0], armR: [-3, 37, 0, 92, 0], legL: [15, 3, 3, 113, 42], legR: [47, 3, 3, 17, 4],
  },
  {
    t: 0.9,
    pelvis: [0, 0.87, 0], turn: [11, -2, 0], low: [4, 3, 0], high: [6, 3, 0], look: [5, 0, 0],
    armL: [-16, 36, 0, 68, 0], armR: [25, 29, 0, 98, 0], legL: [50, 3, 3, 122, 34], legR: [29, 3, 3, 46, 0],
  },
];

/** What is left of a jump in a small hop: on the spot, and as a step of a run. */
export const QUIET: AirKey =
  {
    t: 0,
    pelvis: [0, 0.95, 0], turn: [5, 0, 0], low: [1, 0, 0], high: [3, 0, 0], look: [8, 0, 0],
    armL: [10, 28, 0, 38, 0], armR: [8, 28, 0, 38, 0], legL: [14, 4, 6, 26, 44], legR: [20, 4, 6, 32, 44],
  };

export const QUIET_STEP: AirKey =
  {
    t: 0,
    pelvis: [0, 0.95, 0], turn: [9, 8, 0], low: [3, -11, 0], high: [5, -11, 0], look: [6, 0, 0],
    armL: [38, 31, 0, 88, 0], armR: [-30, 41, 0, 88, 0], legL: [-8, 3, 3, 62, 54], legR: [62, 3, 3, 52, 40],
  };
