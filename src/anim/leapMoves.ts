import type { AirKey } from './back';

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
export const FROM_STAND: readonly AirKey[] = [
  {
    t: WOUND,
    pelvis: [0, 0.88, 0], turn: [6, 0, 0], low: [3, 0, 0], high: [2, 0, 0], look: [6, 0, 0],
    armL: [2, 24, 0, 34, 0], armR: [2, 24, 0, 34, 0], legL: [18, 4, 8, 32, 0], legR: [18, 4, 8, 32, 0],
  },
  {
    t: 0,
    pelvis: [0, 0.65, -0.05], turn: [23, -5, 0], low: [8, -4, 0], high: [14, -5, 0], look: [3, 0, 0],
    armL: [-44, 22, 0, 26, 0], armR: [-38, 25, 0, 28, 0], legL: [76, 6, 8, 100, -6], legR: [76, 6, 8, 100, -6],
  },
  {
    t: 0.07,
    pelvis: [0, 0.9, 0.02], turn: [5, 0, 0], low: [-6, 0, 0], high: [8, 0, 0], look: [-7, 0, 0],
    armL: [8, 27, 0, 40, 0], armR: [2, 29, 0, 40, 0], legL: [0, 2, 4, 5, 58], legR: [4, 2, 4, 8, 56],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [-6, 4, -1], low: [-16, 3, 3], high: [-5, 3, 1], look: [-7, -2, -2],
    armL: [36, 43, 0, 46, 0], armR: [20, 46, 0, 45, 0], legL: [-13, 1, 3, 8, 62], legR: [24, 3, 4, 56, 60],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [-1, 10, -4], low: [-8, 4, 8], high: [-9, 5, 2], look: [12, -4, -6],
    armL: [28, 64, 0, 38, 0], armR: [4, 63, 0, 35, 0], legL: [-16, 2, 3, 22, 62], legR: [60, 7, 6, 95, 58],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [8, 4, -2], low: [6, 1, 3], high: [6, 1, 3], look: [23, -2, -3],
    armL: [12, 59, 0, 33, 0], armR: [-5, 57, 0, 32, 0], legL: [-1, 3, 4, 27, 52], legR: [50, 6, 6, 63, 48],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.91, 0], turn: [13, 0, 0], low: [9, 0, 0], high: [10, 0, 1], look: [20, 0, 0],
    armL: [6, 46, 0, 31, 0], armR: [-3, 46, 0, 31, 0], legL: [27, 5, 6, 30, 20], legR: [32, 5, 6, 36, 22],
  },
  {
    t: 0.9,
    pelvis: [0, 0.68, -0.04], turn: [24, 0, 0], low: [12, 0, 0], high: [17, 0, 0], look: [15, 0, 0],
    armL: [-14, 38, 0, 29, 0], armR: [-18, 38, 0, 29, 0], legL: [70, 6, 8, 95, -4], legR: [73, 6, 8, 95, -4],
  },
  {
    t: 1.12,
    pelvis: [0, 0.82, -0.01], turn: [14, 0, 0], low: [6, 0, 0], high: [11, 0, 0], look: [3, 0, 0],
    armL: [-6, 28, 0, 30, 0], armR: [-8, 28, 0, 30, 0], legL: [42, 5, 8, 58, 0], legR: [42, 5, 8, 58, 0],
  },
  {
    t: STOOD,
    pelvis: [0, 0.92, 0], turn: [4, 0, 0], low: [2, 0, 0], high: [2, 0, 0], look: [3, 0, 0],
    armL: [4, 20, 0, 32, 0], armR: [4, 20, 0, 32, 0], legL: [14, 4, 8, 24, 0], legR: [14, 4, 8, 24, 0],
  },
];

/** Out of a walk: a light step up. One knee rises while the other leg hangs long under her. */
export const FROM_WALK: readonly AirKey[] = [
  {
    t: WOUND,
    pelvis: [0, 0.88, 0], turn: [7, 6, 0], low: [3, -4, 0], high: [3, -4, 0], look: [4, 0, 0],
    armL: [-14, 20, 0, 34, 0], armR: [16, 22, 0, 32, 0], legL: [24, 3, 4, 30, 0], legR: [-2, 3, 4, 34, 24],
  },
  {
    t: 0,
    pelvis: [0, 0.75, -0.02], turn: [17, 7, 0], low: [6, -6, 1], high: [12, -7, 1], look: [3, 1, 0],
    armL: [-22, 22, 0, 32, 0], armR: [-22, 26, 0, 32, 0], legL: [50, 4, 4, 78, 0], legR: [36, 4, 4, 92, 30],
  },
  {
    t: 0.07,
    pelvis: [0, 0.92, 0], turn: [4, 3, 0], low: [-6, -2, 0], high: [8, -4, 0], look: [-5, 1, 0],
    armL: [24, 24, 0, 42, 0], armR: [-8, 29, 0, 34, 0], legL: [-12, 2, 3, 5, 58], legR: [66, 5, 5, 90, 50],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [-4, -2, -1], low: [-14, 2, 3], high: [-3, 1, 1], look: [-5, 0, -2],
    armL: [36, 38, 0, 44, 0], armR: [-12, 44, 0, 36, 0], legL: [-22, 2, 3, 6, 62], legR: [84, 7, 7, 98, 58],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [0, -9, -3], low: [-9, 6, 7], high: [-8, 6, 2], look: [11, -3, -5],
    armL: [28, 56, 0, 38, 0], armR: [-20, 57, 0, 32, 0], legL: [-37, 2, 3, 28, 62], legR: [72, 7, 7, 60, 56],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [9, -3, -2], low: [3, 3, 3], high: [6, 3, 2], look: [18, -1, -3],
    armL: [16, 54, 0, 35, 0], armR: [-13, 53, 0, 34, 0], legL: [-16, 3, 3, 42, 54], legR: [50, 5, 5, 32, 42],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.92, 0], turn: [12, 0, 0], low: [7, 0, 0], high: [10, 0, 1], look: [15, 0, 0],
    armL: [4, 44, 0, 32, 0], armR: [-6, 44, 0, 32, 0], legL: [8, 3, 4, 38, 38], legR: [32, 4, 5, 22, 12],
  },
  {
    t: 0.9,
    pelvis: [0, 0.74, -0.03], turn: [21, 2, 0], low: [9, -1, 0], high: [15, -1, 0], look: [10, 0, 0],
    armL: [-8, 35, 0, 31, 0], armR: [-10, 35, 0, 31, 0], legL: [42, 4, 5, 84, 10], legR: [66, 5, 6, 80, -4],
  },
  {
    t: 1.12,
    pelvis: [0, 0.84, -0.01], turn: [12, 1, 0], low: [5, 0, 0], high: [9, 0, 0], look: [3, 0, 0],
    armL: [-2, 26, 0, 30, 0], armR: [-4, 26, 0, 30, 0], legL: [32, 5, 7, 52, 2], legR: [42, 5, 7, 54, 0],
  },
  {
    t: STOOD,
    pelvis: [0, 0.92, 0], turn: [4, 0, 0], low: [2, 0, 0], high: [2, 0, 0], look: [3, 0, 0],
    armL: [4, 20, 0, 32, 0], armR: [4, 20, 0, 32, 0], legL: [14, 4, 8, 24, 0], legR: [14, 4, 8, 24, 0],
  },
];

/** Out of a run: the step that is under way becomes the push, and her stride opens in the air and closes for the next one. */
export const FROM_RUN: readonly AirKey[] = [
  {
    t: WOUND,
    pelvis: [0, 0.87, 0], turn: [10, 8, 0], low: [3, -6, 0], high: [4, -6, 0], look: [3, 0, 0],
    armL: [-24, 23, 0, 64, 0], armR: [24, 23, 0, 68, 0], legL: [34, 3, 3, 26, -4], legR: [2, 3, 2, 78, 40],
  },
  {
    t: 0,
    pelvis: [0, 0.82, 0], turn: [13, 11, 0], low: [4, -8, 1], high: [10, -9, 1], look: [2, 1, 0],
    armL: [10, 23, 0, 66, 0], armR: [-8, 26, 0, 62, 0], legL: [6, 3, 3, 32, 20], legR: [58, 4, 3, 100, 30],
  },
  {
    t: 0.07,
    pelvis: [0, 0.92, 0], turn: [6, 5, 0], low: [-7, -3, 1], high: [8, -5, 1], look: [-4, 1, 0],
    armL: [24, 27, 0, 58, 0], armR: [-26, 31, 0, 52, 0], legL: [-26, 2, 2, 5, 56], legR: [86, 4, 3, 92, 36],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [2, -3, -1], low: [-14, 2, 3], high: [0, 1, 1], look: [-4, 0, -1],
    armL: [26, 40, 0, 47, 0], armR: [-36, 43, 0, 40, 0], legL: [-33, 2, 2, 6, 62], legR: [98, 5, 3, 78, 46],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [6, -11, -3], low: [-11, 8, 6], high: [-4, 7, 2], look: [9, -3, -5],
    armL: [15, 55, 0, 38, 0], armR: [-36, 55, 0, 32, 0], legL: [-54, 3, 2, 30, 64], legR: [84, 5, 3, 28, 58],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [13, -5, -1], low: [-2, 4, 2], high: [7, 3, 2], look: [15, -2, -3],
    armL: [2, 50, 0, 42, 0], armR: [-25, 50, 0, 36, 0], legL: [-33, 3, 2, 62, 58], legR: [60, 4, 3, 13, 44],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.91, 0], turn: [15, 4, 0], low: [4, -2, 0], high: [10, -2, 1], look: [12, 0, 0],
    armL: [-9, 40, 0, 48, 0], armR: [-5, 41, 0, 47, 0], legL: [0, 3, 2, 76, 42], legR: [36, 4, 3, 14, 4],
  },
  {
    t: 0.9,
    pelvis: [0, 0.84, 0], turn: [16, 8, 0], low: [5, -5, 0], high: [11, -6, 0], look: [6, 0, 0],
    armL: [-18, 31, 0, 58, 0], armR: [18, 32, 0, 57, 0], legL: [30, 3, 2, 90, 34], legR: [18, 4, 3, 34, 0],
  },
];

/** Out of a sprint: a long flat leap. Both legs stretch into one line and she lies on the air for a moment. */
export const FROM_SPRINT: readonly AirKey[] = [
  {
    t: WOUND,
    pelvis: [0, 0.84, 0], turn: [14, 10, 0], low: [4, -7, 0], high: [6, -7, 0], look: [4, 0, 0],
    armL: [-34, 24, 0, 70, 0], armR: [34, 24, 0, 74, 0], legL: [40, 3, 3, 26, -4], legR: [6, 3, 2, 88, 40],
  },
  {
    t: 0,
    pelvis: [0, 0.8, 0], turn: [16, 13, 0], low: [4, -9, 1], high: [12, -10, 1], look: [3, 1, 0],
    armL: [8, 23, 0, 68, 0], armR: [-14, 27, 0, 62, 0], legL: [2, 3, 3, 26, 26], legR: [64, 4, 3, 104, 30],
  },
  {
    t: 0.07,
    pelvis: [0, 0.91, 0], turn: [9, 6, 0], low: [-9, -3, 1], high: [10, -6, 1], look: [-3, 1, 0],
    armL: [24, 28, 0, 58, 0], armR: [-36, 33, 0, 48, 0], legL: [-34, 2, 2, 5, 58], legR: [96, 4, 3, 86, 38],
  },
  {
    t: 0.2,
    pelvis: [0, 0.95, 0], turn: [5, -3, -1], low: [-18, 2, 3], high: [1, 1, 1], look: [-3, 0, -1],
    armL: [22, 43, 0, 46, 0], armR: [-48, 45, 0, 34, 0], legL: [-40, 2, 2, 5, 64], legR: [106, 5, 3, 60, 52],
  },
  {
    t: PEAK,
    pelvis: [0, 0.95, 0], turn: [11, -10, -3], low: [-16, 8, 6], high: [-4, 7, 2], look: [8, -3, -5],
    armL: [0, 56, 0, 38, 0], armR: [-50, 56, 0, 26, 0], legL: [-66, 3, 2, 16, 66], legR: [94, 5, 3, 8, 60],
  },
  {
    t: 0.62,
    pelvis: [0, 0.94, 0], turn: [18, -4, -1], low: [-5, 4, 2], high: [7, 3, 2], look: [14, -2, -3],
    armL: [-17, 51, 0, 34, 0], armR: [-38, 50, 0, 29, 0], legL: [-44, 3, 2, 52, 62], legR: [68, 4, 3, 5, 48],
  },
  {
    t: TOUCH,
    pelvis: [0, 0.9, 0], turn: [19, 5, 0], low: [3, -3, 0], high: [11, -3, 1], look: [12, 0, 0],
    armL: [-20, 40, 0, 46, 0], armR: [-12, 41, 0, 45, 0], legL: [-6, 3, 2, 78, 44], legR: [42, 4, 3, 10, 2],
  },
  {
    t: 0.9,
    pelvis: [0, 0.82, 0], turn: [19, 9, 0], low: [4, -7, 0], high: [12, -7, 0], look: [6, 0, 0],
    armL: [-22, 32, 0, 60, 0], armR: [22, 33, 0, 60, 0], legL: [30, 3, 2, 96, 34], legR: [20, 4, 3, 34, 0],
  },
];

/** Where her parts are when nothing happens in the air. A small hop stays closer to this. */
export const QUIET: AirKey = {
  t: 0,
  pelvis: [0, 0.94, 0], turn: [7, 0, 0], low: [1, 0, 0], high: [4, 0, 0], look: [12, 0, 0],
  armL: [6, 30, 0, 30, 0], armR: [2, 32, 0, 30, 0], legL: [4, 3, 3, 26, 44], legR: [24, 4, 3, 34, 38],
};
