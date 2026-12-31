import type { Key } from './poser';

/**
 * A jump off the ground, in seconds of a full one onto level ground. 0 is the moment she takes off, before that she
 * winds up. The left leg pushes and the right knee leads, mirrored when the other foot is the one on the ground.
 *
 * Every part makes one long movement out and one back, and none of them turns around at the same time as the others.
 */
export const WOUND = -0.08;
export const PEAK = 0.44;
export const TOUCH = 0.79;
/** She stands again. */
export const STOOD = 1.42;

/** From standing: both legs push, her arms swing up from behind her, and one knee floats up when she is long already. */
export const FROM_STAND: readonly Key[] = [
  {
    t: WOUND,
    pelvis: [0, 0.88, 0], turn: [6, 0, 0], spine: [6, 0, 0], head: [-4, 0, 0],
    armL: [2, 24, 0, 34, 0], armR: [2, 24, 0, 34, 0], legL: [18, 4, 8, 32, 0], legR: [18, 4, 8, 32, 0],
  },
  {
    t: 0,
    pelvis: [0, 0.65, -0.05], turn: [27, -5, 0], spine: [22, -9, 0], head: [-26, 7, 0],
    armL: [-54, 24, 0, 20, 0], armR: [-48, 27, 0, 22, 0], legL: [76, 6, 8, 100, -6], legR: [76, 6, 8, 100, -6],
  },
  {
    t: 0.07,
    pelvis: [0, 0.9, 0.02], turn: [5, 0, 0], spine: [0, 0, 0], head: [-15, 2, 0],
    armL: [30, 26, 0, 20, 0], armR: [24, 29, 0, 22, 0], legL: [0, 2, 4, 5, 58], legR: [4, 2, 4, 8, 56],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [-7, 4, -1], spine: [-13, 6, 3], head: [-10, -3, -2],
    armL: [112, 30, 0, 12, 0], armR: [90, 42, 0, 14, 0], legL: [-9, 1, 3, 6, 62], legR: [22, 3, 4, 44, 60],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [-5, 10, -4], spine: [-13, 6, 11], head: [4, -7, -6],
    armL: [104, 50, 0, 24, 0], armR: [42, 56, 0, 20, 0], legL: [-18, 2, 3, 24, 62], legR: [64, 7, 6, 98, 58],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [6, 4, -2], spine: [3, 1, 5], head: [9, -2, -2],
    armL: [60, 62, 0, 26, 0], armR: [18, 54, 0, 26, 0], legL: [-2, 3, 4, 24, 52], legR: [47, 6, 6, 66, 48],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.91, 0], turn: [14, 0, 0], spine: [12, 0, 0], head: [2, 0, 0],
    armL: [16, 52, 0, 26, 0], armR: [8, 52, 0, 26, 0], legL: [27, 5, 6, 30, 20], legR: [32, 5, 6, 36, 22],
  },
  {
    t: 0.9,
    pelvis: [0, 0.68, -0.04], turn: [29, 0, 0], spine: [24, 0, 0], head: [-16, 0, 0],
    armL: [-14, 40, 0, 28, 0], armR: [-18, 40, 0, 28, 0], legL: [70, 6, 8, 95, -4], legR: [73, 6, 8, 95, -4],
  },
  {
    t: 1.12,
    pelvis: [0, 0.82, -0.01], turn: [15, 0, 0], spine: [12, 0, 0], head: [-10, 0, 0],
    armL: [-6, 28, 0, 30, 0], armR: [-8, 28, 0, 30, 0], legL: [42, 5, 8, 58, 0], legR: [42, 5, 8, 58, 0],
  },
  {
    t: STOOD,
    pelvis: [0, 0.92, 0], turn: [4, 0, 0], spine: [4, 0, 0], head: [-2, 0, 0],
    armL: [4, 20, 0, 32, 0], armR: [4, 20, 0, 32, 0], legL: [14, 4, 8, 24, 0], legR: [14, 4, 8, 24, 0],
  },
];

/** Out of a walk: a light step up. One knee rises while the other leg hangs long under her. */
export const FROM_WALK: readonly Key[] = [
  {
    t: WOUND,
    pelvis: [0, 0.88, 0], turn: [7, 6, 0], spine: [6, -8, 0], head: [-4, 2, 0],
    armL: [-14, 20, 0, 34, 0], armR: [16, 22, 0, 32, 0], legL: [24, 3, 4, 30, 0], legR: [-2, 3, 4, 34, 24],
  },
  {
    t: 0,
    pelvis: [0, 0.75, -0.02], turn: [18, 7, 0], spine: [16, -13, 2], head: [-20, 6, 0],
    armL: [-26, 22, 0, 26, 0], armR: [-28, 26, 0, 28, 0], legL: [50, 4, 4, 78, 0], legR: [36, 4, 4, 92, 30],
  },
  {
    t: 0.07,
    pelvis: [0, 0.92, 0], turn: [3, 3, 0], spine: [0, -5, 0], head: [-11, 3, 0],
    armL: [34, 24, 0, 22, 0], armR: [-6, 31, 0, 26, 0], legL: [-12, 2, 3, 5, 58], legR: [66, 5, 5, 90, 50],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [-6, -2, -1], spine: [-11, 3, 3], head: [-6, -1, -2],
    armL: [88, 36, 0, 16, 0], armR: [14, 50, 0, 20, 0], legL: [-22, 2, 3, 6, 62], legR: [84, 7, 7, 98, 58],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [-3, -9, -3], spine: [-13, 11, 9], head: [5, -4, -5],
    armL: [84, 56, 0, 24, 0], armR: [-6, 56, 0, 22, 0], legL: [-37, 2, 3, 28, 62], legR: [72, 7, 7, 60, 56],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [7, -3, -2], spine: [2, 5, 4], head: [8, -1, -2],
    armL: [48, 60, 0, 27, 0], armR: [-2, 54, 0, 28, 0], legL: [-16, 3, 3, 42, 54], legR: [50, 5, 5, 32, 42],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.92, 0], turn: [12, 0, 0], spine: [10, 0, 0], head: [2, 0, 0],
    armL: [12, 46, 0, 28, 0], armR: [0, 48, 0, 28, 0], legL: [8, 3, 4, 38, 38], legR: [32, 4, 5, 22, 12],
  },
  {
    t: 0.9,
    pelvis: [0, 0.74, -0.03], turn: [24, 2, 0], spine: [20, -2, 0], head: [-12, 0, 0],
    armL: [-8, 36, 0, 30, 0], armR: [-12, 36, 0, 30, 0], legL: [42, 4, 5, 84, 10], legR: [66, 5, 6, 80, -4],
  },
  {
    t: 1.12,
    pelvis: [0, 0.84, -0.01], turn: [13, 1, 0], spine: [10, 0, 0], head: [-8, 0, 0],
    armL: [-2, 26, 0, 30, 0], armR: [-4, 26, 0, 30, 0], legL: [32, 5, 7, 52, 2], legR: [42, 5, 7, 54, 0],
  },
  {
    t: STOOD,
    pelvis: [0, 0.92, 0], turn: [4, 0, 0], spine: [4, 0, 0], head: [-2, 0, 0],
    armL: [4, 20, 0, 32, 0], armR: [4, 20, 0, 32, 0], legL: [14, 4, 8, 24, 0], legR: [14, 4, 8, 24, 0],
  },
];

/** Out of a run: the step that is under way becomes the push, and her stride opens in the air and closes for the next one. */
export const FROM_RUN: readonly Key[] = [
  {
    t: WOUND,
    pelvis: [0, 0.87, 0], turn: [10, 8, 0], spine: [6, -12, 0], head: [-7, 4, 0],
    armL: [-26, 24, 0, 62, 0], armR: [26, 24, 0, 66, 0], legL: [34, 3, 3, 26, -4], legR: [2, 3, 2, 78, 40],
  },
  {
    t: 0,
    pelvis: [0, 0.82, 0], turn: [12, 11, 0], spine: [10, -17, 2], head: [-14, 6, 0],
    armL: [10, 25, 0, 52, 0], armR: [-14, 29, 0, 52, 0], legL: [6, 3, 3, 32, 20], legR: [58, 4, 3, 100, 30],
  },
  {
    t: 0.07,
    pelvis: [0, 0.92, 0], turn: [4, 5, 0], spine: [-2, -7, 0], head: [-7, 2, 0],
    armL: [54, 29, 0, 40, 0], armR: [-40, 35, 0, 40, 0], legL: [-26, 2, 2, 5, 56], legR: [86, 4, 3, 92, 36],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [0, -3, -1], spine: [-9, 3, 2], head: [-3, 0, -1],
    armL: [76, 38, 0, 28, 0], armR: [-44, 46, 0, 32, 0], legL: [-33, 2, 2, 6, 62], legR: [98, 5, 3, 78, 46],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [2, -11, -3], spine: [-15, 14, 8], head: [6, -4, -5],
    armL: [82, 56, 0, 20, 0], armR: [-42, 60, 0, 20, 0], legL: [-54, 3, 2, 30, 64], legR: [84, 5, 3, 28, 58],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [12, -5, -1], spine: [0, 7, 4], head: [2, -2, -2],
    armL: [48, 58, 0, 28, 0], armR: [-16, 56, 0, 30, 0], legL: [-33, 3, 2, 62, 58], legR: [60, 4, 3, 13, 44],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.91, 0], turn: [15, 4, 0], spine: [7, -4, 0], head: [-6, 1, 0],
    armL: [12, 42, 0, 42, 0], armR: [6, 44, 0, 42, 0], legL: [0, 3, 2, 76, 42], legR: [36, 4, 3, 14, 4],
  },
  {
    t: 0.9,
    pelvis: [0, 0.84, 0], turn: [16, 8, 0], spine: [9, -11, 0], head: [-8, 3, 0],
    armL: [-14, 32, 0, 54, 0], armR: [22, 34, 0, 54, 0], legL: [30, 3, 2, 90, 34], legR: [18, 4, 3, 34, 0],
  },
];

/** Out of a sprint: a long flat leap. Both legs stretch into one line and she lies on the air for a moment. */
export const FROM_SPRINT: readonly Key[] = [
  {
    t: WOUND,
    pelvis: [0, 0.84, 0], turn: [14, 10, 0], spine: [8, -14, 0], head: [-12, 4, 0],
    armL: [-36, 24, 0, 68, 0], armR: [36, 24, 0, 72, 0], legL: [40, 3, 3, 26, -4], legR: [6, 3, 2, 88, 40],
  },
  {
    t: 0,
    pelvis: [0, 0.8, 0], turn: [14, 13, 0], spine: [10, -19, 2], head: [-15, 6, 0],
    armL: [10, 25, 0, 54, 0], armR: [-20, 29, 0, 54, 0], legL: [2, 3, 3, 26, 26], legR: [64, 4, 3, 104, 30],
  },
  {
    t: 0.07,
    pelvis: [0, 0.91, 0], turn: [7, 6, 0], spine: [-4, -8, 0], head: [-9, 2, 0],
    armL: [62, 28, 0, 36, 0], armR: [-54, 36, 0, 32, 0], legL: [-34, 2, 2, 5, 58], legR: [96, 4, 3, 86, 38],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [3, -3, -1], spine: [-13, 3, 2], head: [-3, 0, -1],
    armL: [84, 40, 0, 24, 0], armR: [-54, 50, 0, 24, 0], legL: [-40, 2, 2, 5, 64], legR: [106, 5, 3, 60, 52],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [7, -10, -3], spine: [-19, 15, 8], head: [5, -5, -5],
    armL: [88, 58, 0, 14, 0], armR: [-48, 64, 0, 14, 0], legL: [-66, 3, 2, 16, 66], legR: [94, 5, 3, 8, 60],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [16, -4, -1], spine: [-3, 7, 4], head: [0, -2, -2],
    armL: [54, 60, 0, 26, 0], armR: [-20, 60, 0, 28, 0], legL: [-44, 3, 2, 52, 62], legR: [68, 4, 3, 5, 48],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.9, 0], turn: [18, 5, 0], spine: [6, -6, 0], head: [-10, 1, 0],
    armL: [16, 40, 0, 44, 0], armR: [8, 44, 0, 44, 0], legL: [-6, 3, 2, 78, 44], legR: [42, 4, 3, 10, 2],
  },
  {
    t: 0.9,
    pelvis: [0, 0.82, 0], turn: [18, 9, 0], spine: [9, -14, 0], head: [-12, 3, 0],
    armL: [-16, 32, 0, 58, 0], armR: [26, 34, 0, 58, 0], legL: [30, 3, 2, 96, 34], legR: [20, 4, 3, 34, 0],
  },
];

/** Where her parts are when nothing happens in the air. A small hop stays closer to this. */
export const QUIET: Key = {
  t: 0,
  pelvis: [0, 0.94, 0], turn: [7, 0, 0], spine: [4, 0, 0], head: [0, 0, 0],
  armL: [6, 30, 0, 30, 0], armR: [2, 32, 0, 30, 0], legL: [4, 3, 3, 26, 44], legR: [24, 4, 3, 34, 38],
};
