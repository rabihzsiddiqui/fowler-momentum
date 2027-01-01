import type { Rush } from '../../sim/combat/strikes';
import { type Key, Move } from '../poser';
import { type StrikePose, pose } from './stance';

/**
 * Attacks out of a movement. Her feet are off the ground in all of them, or she would skate at this speed:
 * the ones on her feet are low, flat leaps out of the run that land in the next stride.
 *
 * The wind-up can be longer than usual while she closes in, and in the air the blow is held until it lands,
 * so both have to look good standing still.
 */

/** The run she comes out of and goes back into: right leg swinging through, then left. */
const STRIDE_IN: Omit<Key, 't'> = {
  pelvis: [0, 0.92, 0], turn: [16, 6, 0], spine: [6, -6, 0], head: [-16, 0, 0],
  armL: [34, 14, 0, 84, 0], armR: [-34, 16, 0, 70, 0],
  legL: [-18, 3, 0, 30, 34], legR: [36, 3, 0, 84, 10],
};
const STRIDE_OUT: Omit<Key, 't'> = {
  pelvis: [0, 0.92, 0], turn: [16, -6, 0], spine: [6, 6, 0], head: [-16, 0, 0],
  armL: [-34, 16, 0, 70, 0], armR: [34, 14, 0, 84, 0],
  legL: [36, 3, 0, 84, 10], legR: [-18, 3, 0, 30, 34],
};

/**
 * On into the run: right leg pushed off, left knee high, then the left foot reaches for the ground, where the run
 * picks her up. Her hips are ahead of the clock, so they still need somewhere to go when it stops at 3.
 */
const RUN_ON: Key[] = [
  { t: 3, ...STRIDE_OUT, legL: [60, 3, 0, 66, 0], legR: [-15, 3, 0, 44, 36] },
  { t: 3.35, ...STRIDE_OUT, legL: [38, 3, 0, 24, -8], legR: [-6, 3, 0, 88, 30] },
];

/**
 * Running knee. She reaches for him with both hands and tears them down past her hips while the right knee comes up:
 * chest behind the hips, back leg long.
 */
const KNEE: Key[] = [
  { t: 0, ...STRIDE_IN },
  { t: 0.42, pelvis: [0.02, 0.86, 0], turn: [13, 1, -2], spine: [16, 4, 2], head: [-26, 8, 2], armL: [82, 22, -10, 80, 0], armR: [20, 42, 5, 100, 0], legL: [42, -1, 0, 66, -18], legR: [-12, 10, 2, 86, 30] },
  { t: 0.63, pelvis: [0.05, 0.93, 0.05], legL: [16, 3, -1, 34, 10] },
  { t: 0.82, pelvis: [0.08, 0.91, 0.1], turn: [28, 6, 3], spine: [12, -9, -6], head: [-34, 8, 1], armL: [122, 8, -13, 26, 0], armR: [118, 10, -16, 32, 0], legL: [-5, 7, -2, 7, 31], legR: [48, 10, 0, 120, 28] },
  { t: 1, pelvis: [0.17, 0.88, 0.28], turn: [6, 21, 13], spine: [-14, -44, 1], head: [12, -8, -9], armL: [44, 30, -18, 58, 0], armR: [62, 12, -36, 60, 0], legL: [-43, 20, -6, 1, 51], legR: [90, 52, -18, 104, 28] },
  { t: 1.24, pelvis: [0.18, 0.92, 0.32], turn: [4, 22, 19], spine: [-30, -43, 0], head: [18, -10, -11], armL: [-26, 46, -22, 48, 0], armR: [10, 6, -56, 60, 0], legL: [-45, 26, -10, 8, 52], legR: [89, 58, -22, 108, 29] },
  { t: 1.68, pelvis: [0.13, 0.86, 0.2], turn: [4, 16, 8], spine: [-8, -24, 2], head: [4, -4, -4], armL: [-58, 40, -10, 44, 0], armR: [-24, 20, -30, 50, 0], legL: [-42, 16, -7, 20, 45], legR: [64, 29, 9, 72, -5] },
  { t: 2.1, pelvis: [0.07, 0.86, 0.09], turn: [14, 8, 4], spine: [8, -14, 0], head: [-14, 2, 0], armL: [-50, 34, 0, 50, 0], armR: [-10, 34, 0, 60, 0], legL: [-15, 8, -5, 56, 32], legR: [46, 10, 8, 48, -8] },
  { t: 2.42, pelvis: [0.03, 0.8, 0.05], turn: [23, 2, 1], spine: [18, -6, 0], head: [-32, 2, 0], armL: [-30, 26, 0, 66, 0], armR: [14, 28, 0, 70, 0], legL: [24, 1, -3, 84, 22], legR: [61, 7, 1, 77, -24] },
  { t: 2.76, pelvis: [0.01, 0.9, 0.03], turn: [17, -3, 0], spine: [8, 2, 0], head: [-20, 0, 0], armL: [-28, 18, 0, 70, 0], armR: [24, 18, 0, 80, 0], legL: [42, 3, 2, 80, -4], legR: [22, 4, 1, 44, -14] },
  { t: 3, pelvis: [0, 0.93, 0], turn: [16, -6, 0], spine: [6, 6, 0], head: [-16, 0, 0], armL: [-34, 16, 0, 70, 0], armR: [34, 14, 0, 84, 0], legL: [50, 5, 3, 50, -8], legR: [2, 5, -2, 26, 8] },
  { t: 3.35, legL: [36, 5, 2, 10, -4], legR: [-8, 6, -2, 32, 28] },
];

/** Shoulder first: she drops low, throws the left shoulder forward with the whole right leg behind it, and runs on through him. */
const RAM: Key[] = [
  { t: 0, ...STRIDE_IN },
  { t: 0.48, pelvis: [0, 0.79, 0], turn: [24, 6, -5], spine: [18, 30, 12], head: [-38, -32, 0], armL: [-14, 48, -14, 88, 0], armR: [78, 41, -8, 78, 0], legL: [10, -2, 0, 92, 17], legR: [57, 8, -3, 80, -26] },
  { t: 0.7, legR: [24, 3, -5, 64, 2] },
  { t: 0.88, pelvis: [-0.08, 0.74, 0.11], turn: [31, 0, 2], spine: [22, 26, 18], head: [-52, -12, -6], armL: [9, 62, -30, 110, 0], armR: [46, 51, -9, 74, 0], legL: [98, 7, -9, 116, -24], legR: [-12, -2, -7, 8, 14] },
  { t: 1, pelvis: [-0.13, 0.75, 0.24], turn: [34, -42, 37], spine: [-9, -38, -18], head: [-56, 64, -24], armL: [34, 68, -68, 140, 0], armR: [2, 38, 0, 14, 0], legL: [130, 26, -44, 81, -27], legR: [-6, -1, -5, 0, 45] },
  { t: 1.14, pelvis: [-0.14, 0.75, 0.28], turn: [34, -46, 38], spine: [-10, -50, -20], head: [-56, 72, -24], armL: [34, 68, -68, 140, 0], armR: [-28, 52, 0, 8, 0], legL: [129, 40, -31, 81, -14], legR: [-16, -1, -3, 0, 46] },
  { t: 1.34, pelvis: [-0.13, 0.78, 0.27], turn: [38, -36, 30], spine: [-10, -50, -15], head: [-52, 66, -20], armL: [40, 64, -66, 138, 0], armR: [-38, 52, -2, 16, 0], legL: [96, 22, -8, 88, -18], legR: [-4, -4, -10, 60, 40] },
  { t: 1.62, pelvis: [-0.09, 0.83, 0.2], turn: [34, -22, 21], spine: [2, -46, -14], head: [-46, 54, -10], armL: [48, 50, -50, 126, 0], armR: [-36, 46, -2, 40, 0], legL: [-10, 8, 8, 0, 29], legR: [101, -15, 11, 94, -17] },
  { t: 2.1, pelvis: [-0.05, 0.89, 0.08], turn: [24, -16, 6], spine: [4, -24, 0], head: [-28, 30, 0], armL: [50, 24, -20, 108, 0], armR: [-34, 34, -4, 66, 0], legL: [-9, -5, 10, 60, 27], legR: [56, -10, -3, 15, -7] },
  { t: 2.3, legL: [34, 0, 6, 100, 14], legR: [22, -4, -3, 46, 4] },
  { t: 2.5, pelvis: [-0.02, 0.9, 0.03], turn: [20, -6, 1], spine: [8, -6, 2], head: [-24, 8, 0], armL: [8, 18, -6, 92, 0], armR: [4, 22, -4, 84, 0], legL: [74, 7, 2, 105, -5], legR: [-7, 3, -3, 17, 20] },
  ...RUN_ON,
];

/** All the way around over one leg: a hard turn put into a kick at the height of a head. She leans away from the leg that swings, and it folds on the way into the next stride. */
const WHEEL: Key[] = [
  { t: 0, ...STRIDE_IN },
  { t: 0.34, pelvis: [0.02, 0.75, -0.02], turn: [22, -46, -6], spine: [16, -26, 0], head: [-24, 60, 0], armL: [80, -12, -30, 66, 0], armR: [-22, 66, 0, 40, 0], legL: [54, 6, 0, 82, 4], legR: [-18, 8, 0, 52, 34] },
  { t: 0.69, pelvis: [-0.12, 0.86, 0.04], turn: [2, 24, 15], spine: [4, 2, 2], head: [-8, -16, 0], armL: [40, 56, 0, 70, 0], armR: [-34, 58, 0, 40, 0], legL: [14, 6, 0, 30, 14], legR: [48, 50, -14, 74, 34] },
  { t: 1, pelvis: [-0.27, 0.94, 0.2], turn: [-23, 84, 27], spine: [2, -31, -9], head: [28, -45, 15], armL: [-21, 82, 0, 58, 0], armR: [-45, 34, 0, 22, 0], legL: [-22, 26, -39, 10, 34], legR: [58, 54, -80, 4, 38] },
  { t: 1.34, pelvis: [-0.12, 0.95, 0.06], turn: [-21, 158, 29], spine: [2, 4, -9], head: [10, -78, 8], armL: [4, 88, 0, 34, 0], armR: [10, 58, 0, 46, 0], legL: [-24, 22, -5, 14, 34], legR: [40, 60, -66, 12, 38] },
  { t: 1.72, pelvis: [-0.02, 0.95, 0], turn: [-12, 246, 22], spine: [4, 14, -4], head: [-4, -6, -4], armL: [-18, 70, 0, 46, 0], armR: [34, 56, 0, 60, 0], legL: [4, 5, 0, 24, 30], legR: [56, 42, -20, 34, 34] },
  { t: 1.98, pelvis: [0, 0.92, 0], turn: [2, 296, 10], spine: [8, 14, 0], head: [-10, 26, 0], armL: [10, 44, 0, 72, 0], armR: [14, 44, 0, 70, 0], legL: [2, 9, 64, 40, 26], legR: [61, -16, -41, 48, 14] },
  { t: 2.18, pelvis: [0, 0.86, 0], turn: [14, 324, 2], spine: [10, 10, 0], head: [-18, 20, 0], armL: [36, 20, 0, 78, 0], armR: [-22, 26, 0, 72, 0], legL: [9, -1, 35, 58, 24], legR: [46, -18, -25, 21, -6] },
  { t: 2.42, pelvis: [0, 0.82, 0], turn: [20, 342, 0], spine: [10, 4, 0], head: [-24, 12, 0], armL: [28, 16, 0, 82, 0], armR: [-26, 20, 0, 74, 0], legL: [41, 8, 17, 101, 18], legR: [44, -6, -17, 53, 6] },
  { t: 2.68, pelvis: [0, 0.88, 0], turn: [18, 351, 0], spine: [8, 2, 0], head: [-20, 4, 0], armL: [-10, 14, 0, 76, 0], armR: [8, 16, 0, 78, 0], legL: [59, 7, 7, 93, 10], legR: [1, 4, -9, 19, 30] },
  { t: 3, ...STRIDE_OUT, turn: [16, 354, 0] },
];

/** Out of the roll onto both hands, over them in an arch, and both heels into the target. */
const SPRING: Key[] = [
  { t: 0, pelvis: [0, 0.18, 0.05], turn: [222, 0, 0], spine: [56, 0, 0], head: [44, 0, 0], armL: [110, 14, 0, 120, 0], armR: [110, 12, 0, 120, 0], legL: [121, 4, 0, 133, 14], legR: [108, 4, 0, 127, 14] },
  { t: 0.2, pelvis: [0, 0.35, -0.1], turn: [196, 0, 0], spine: [64, 0, 0], head: [34, 0, 0], armL: [116, 34, 26, 138, 0], armR: [117, 32, 26, 138, 0], legL: [122, 5, 0, 128, 14], legR: [110, 5, 0, 122, 14] },
  { t: 0.38, pelvis: [0, 0.8, -0.13], armL: [128, 28, 18, 118, 0], armR: [129, 27, 18, 118, 0] },
  { t: 0.54, pelvis: [0, 0.96, -0.12], turn: [173, 0, 0], spine: [-15, 0, 0], head: [-20, 0, 0], armL: [158, 10, 0, 10, 0], armR: [159, 9, 0, 9, 0], legL: [-9, 4, 0, 36, 40], legR: [47, 5, 2, 79, 34] },
  { t: 0.82, pelvis: [0, 0.865, -0.03], turn: [214, 0, 0], spine: [-14, 0, 0], head: [-26, 0, 0], armL: [180, 10, -35, 8, 0], armR: [183, 7, 0, 6, 0], legL: [-10, 2, 0, 2, 40], legR: [20, 4, 2, 47, 40] },
  { t: 1.06, pelvis: [0, 0.83, -0.03], turn: [241, 0, 0], spine: [-34, 0, 0], head: [-26, 0, 0], armL: [188, 14, -35, 10, 0], armR: [190, 8, 0, 6, 0], legL: [-16, 3, 9, 0, 6], legR: [-18, 4, 9, 8, -4] },
  { t: 1.5, pelvis: [0, 1, 0], turn: [288, 0, 0], spine: [-40, 0, 0], head: [-18, 0, 0], armL: [160, 30, -35, 18, 0], armR: [168, 24, 0, 14, 0], legL: [-10, 7, 0, 26, 24], legR: [2, 7, 0, 10, 16] },
  { t: 2, pelvis: [0, 0.92, -0.06], turn: [326, 0, 0], spine: [-20, 0, 0], head: [6, 0, 0], armL: [136, 38, -25, 30, 0], armR: [150, 34, 0, 26, 0], legL: [21, 2, -3, 91, 0], legR: [12, 3, 1, 30, 8] },
  { t: 2.4, pelvis: [0, 0.91, 0.04], turn: [361, 0, 0], spine: [16, 0, 0], head: [-18, 0, 0], armL: [30, 34, 0, 50, 0], armR: [64, 34, 0, 44, 0], legL: [48, 5, 0, 104, 6], legR: [24, 5, 0, 54, -10] },
  ...RUN_ON.map((k) => ({ ...k, turn: [376, -6, 0] as const })),
];

/** On her left hip, the left hand out over the ground for balance, the right leg shot out ahead at shin height, the left one folded under. */
const SLIDE_KICK: Key[] = [
  { t: 0, pelvis: [0.04, 0.16, -0.14], turn: [-46, -4, 8], spine: [30, 8, 4], head: [22, 2, -6], armL: [-36, 56, -20, 34, 0], armR: [44, 50, 0, 40, 0], legL: [52, 40, 40, 132, 36], legR: [62, 8, 0, 50, 0] },
  { t: 0.6, pelvis: [0.15, 0.12, 0], turn: [-50, 14, 9], spine: [50, 12, 3], head: [14, -10, -6], armL: [-40, 88, -30, 50, 10], armR: [96, 44, -4, 34, 0], legL: [40, 34, 66, 140, 44], legR: [94, 15, -6, 100, -30] },
  { t: 1, pelvis: [0.21, 0.12, 0.11], turn: [-36, 6, 9], spine: [10, 8, 13], head: [32, -18, -20], armL: [-58, 92, -30, 34, 10], armR: [142, 76, -24, 28, 8], legL: [59, 43, 65, 140, 54], legR: [88, 16, -2, 66, -30] },
  { t: 1.35, pelvis: [0.22, 0.12, 0.14], turn: [-43, 5, 10], spine: [-6, -4, 12], head: [40, -18, -24], armL: [-56, 100, -30, 34, 10], armR: [174, 66, 0, 14, 8], legL: [52, 43, 65, 140, 56], legR: [63, 14, -2, 18, -30] },
  { t: 1.75, pelvis: [0.22, 0.12, 0.15], turn: [-51, 7, 12], spine: [-12, -3, 12], head: [42, -14, -22], armL: [-56, 104, -30, 32, 10], armR: [186, 52, 12, 10, 8], legL: [43, 43, 65, 140, 56], legR: [50, 14, -4, 6, -22] },
  { t: 2, pelvis: [0.21, 0.12, 0.14], turn: [-53, 8, 12], spine: [-10, -2, 11], head: [42, -10, -20], armL: [-54, 102, -30, 34, 10], armR: [190, 46, 14, 20, 6], legL: [42, 43, 64, 140, 54], legR: [47, 14, -4, 10, -14] },
  { t: 2.5, pelvis: [0.06, 0.28, 0.02], turn: [-22, 4, 8], spine: [24, 4, 0], head: [10, -6, 0], armL: [-40, 56, -20, 30, 0], armR: [60, 70, 0, 40, 0], legL: [62, 24, 14, 124, 20], legR: [62, 6, 0, 44, 0] },
  { t: 3, pelvis: [0, 0.5, 0], turn: [10, 4, 0], spine: [20, 0, 0], head: [-16, 0, 0], armL: [-20, 30, 0, 50, 0], armR: [46, 30, 0, 60, 0], legL: [44, 8, 0, 124, 30], legR: [84, 6, 0, 90, 0] },
];

/** Flying side kick. Knee to the chest, then the right leg out ahead with the other one tucked under it, arms and body trailing. From 1.16 on she reaches further and further until it lands. */
const FLY: Key[] = [
  { t: 0, pelvis: [0, 0.94, 0], turn: [12, 12, 0], spine: [12, 4, 0], head: [-14, -12, 0], armL: [50, 24, 0, 70, 0], armR: [-20, 24, 0, 70, 0], legL: [-14, 6, 0, 56, 30], legR: [80, 6, 0, 96, 10] },
  { t: 0.55, pelvis: [-0.06, 0.98, -0.04], turn: [6, 58, 8], spine: [7, -4, -24], head: [-20, -51, 3], armL: [1, 16, -2, 114, 0], armR: [45, 34, 2, 92, 0], legL: [42, 32, -21, 72, 26], legR: [115, 41, -19, 120, -10] },
  { t: 1, pelvis: [-0.2, 0.93, 0.1], turn: [-15, 86, 24], spine: [-3, -21, -9], head: [24, -60, 12], armL: [-65, 46, 0, 34, 0], armR: [11, 40, 17, 42, 0], legL: [32, 27, -51, 84, 26], legR: [34, 61, 40, 25, -14] },
  { t: 1.16, pelvis: [-0.3, 0.87, 0.23], turn: [-17, 89, 31], spine: [-5, -19, -5], head: [36, -59, 10], armL: [-109, 40, 0, 22, 0], armR: [35, 50, -12, 12, 0], legL: [25, 23, -61, 95, 28], legR: [36, 53, -34, 0, -14] },
  { t: 1.7, pelvis: [-0.32, 0.86, 0.3], turn: [-20, 97, 48], spine: [-9, -20, -6], head: [54, -63, 12], armL: [-165, 12, 0, 14, 0], armR: [-21, 22, 52, 15, 0], legL: [28, 32, -83, 116, 34], legR: [20, 44, -21, 0, -20] },
  { t: 2, pelvis: [-0.24, 0.9, 0.16], turn: [-18, 89, 32], spine: [-4, -19, -6], head: [35, -63, 12], armL: [-141, 32, 0, 30, 0], armR: [-3, 30, 40, 31, 0], legL: [25, 23, -59, 88, 30], legR: [23, 51, 37, 18, -6] },
  { t: 3, pelvis: [0, 0.94, 0], turn: [8, 16, 0], spine: [10, 0, 0], head: [-10, -12, 0], armL: [40, 44, 0, 50, 0], armR: [24, 46, 0, 50, 0], legL: [30, 8, 0, 70, 20], legR: [56, 8, 0, 64, 16] },
];

/** Off a wall that is on her right: curled up once around herself, then laid out in the air with the right leg whipped over the top. */
const WALL_KICK: Key[] = [
  { t: 0, pelvis: [0, 0.92, 0], turn: [8, 14, 12], spine: [10, 16, 0], head: [-10, -10, 0], armL: [-20, 40, 0, 60, 0], armR: [50, 30, 0, 60, 0], legL: [70, 10, 0, 96, 16], legR: [-14, 18, 0, 24, 34] },
  { t: 0.3, pelvis: [0, 0.95, 0], turn: [18, 100, 16], spine: [20, 20, 4], head: [-6, 50, 0], armL: [50, 14, 0, 128, 0], armR: [74, -8, -20, 140, 0], legL: [98, 12, 0, 126, 24], legR: [62, 14, 0, 128, 34] },
  { t: 0.56, pelvis: [-0.03, 0.98, 0], turn: [14, 204, 26], spine: [18, 22, 8], head: [-6, 62, -4], armL: [48, 16, 0, 126, 0], armR: [66, -6, -20, 136, 0], legL: [88, 16, 0, 124, 28], legR: [74, 20, 0, 130, 36] },
  { t: 0.79, pelvis: [-0.1, 0.98, 0.05], turn: [-3, 297, 36], spine: [8, 20, 8], head: [6, 44, -12], armL: [52, 34, 0, 104, 0], armR: [34, 56, 0, 96, 0], legL: [34, 20, 8, 92, 30], legR: [76, 24, -6, 86, 36] },
  { t: 1, pelvis: [-0.17, 0.97, 0.2], turn: [-22, 357, 37], spine: [-6, 7, 0], head: [16, 7, -4], armL: [33, 71, -65, 86, 0], armR: [97, 94, -76, 63, 0], legL: [-32, 3, 18, 51, 36], legR: [67, -9, -39, 13, 36] },
  { t: 1.25, pelvis: [-0.18, 0.97, 0.3], turn: [-11, 374, 52], spine: [-12, -7, 4], head: [18, 6, -10], armL: [-15, 97, -19, 71, 0], armR: [82, 138, -44, 21, 0], legL: [-53, 7, 15, 30, 42], legR: [81, -7, -33, 3, 40] },
  { t: 1.8, pelvis: [-0.18, 0.96, 0.34], turn: [-8, 379, 62], spine: [-13, -11, 4], head: [20, 7, -12], armL: [35, 118, -82, 55, 0], armR: [77, 153, -36, 5, 0], legL: [-65, 6, 27, 15, 46], legR: [82, -3, -23, 2, 42] },
  { t: 3, pelvis: [0, 0.94, 0], turn: [8, 368, 0], spine: [10, 0, 0], head: [-10, -6, 0], armL: [40, 40, 0, 50, 0], armR: [30, 46, 0, 50, 0], legL: [30, 8, 0, 70, 20], legR: [50, 8, 0, 60, 20] },
];

/** Off somebody she kicked in the air, in seconds after the foot landed: the knee gives way, then the same leg throws her up. */
export const PUSH_OFF = new Move([
  { t: 0.05, pelvis: [-0.2, 0.9, 0.32], turn: [-23, 56, 10], spine: [11, -19, -9], head: [10, -34, 12], armL: [-62, 23, 0, 36, 0], armR: [-14, 35, 0, 70, 0], legL: [9, 11, -38, 86, 26], legR: [90, 42, -13, 41, -12] },
  { t: 0.14, pelvis: [-0.05, 1, 0.06], turn: [-6, 14, 1], spine: [-1, -8, 0], head: [7, -6, 0], armL: [145, 33, 0, 30, 0], armR: [64, 69, 0, 46, 0], legL: [85, -6, -5, 96, 24], legR: [45, 12, 10, 5, 34] },
  { t: 0.34, pelvis: [0, 0.98, 0], turn: [6, 4, 0], spine: [8, 0, 0], head: [-12, -4, 0], armL: [130, 69, 0, 26, 0], armR: [158, 86, 0, 26, 0], legL: [72, 3, -4, 87, 26], legR: [0, 3, 5, 24, 36] },
]);

/** Feet that never stand, and legs that follow their angles all the way through. */
const LOOSE: Pick<StrikePose, 'steps' | 'free' | 'clip' | 'at'> = {
  steps: { l: [[-1, 4]], r: [[-1, 4]] },
  free: { l: [-2, 6], r: [-2, 6] },
  clip: 'Cast_Bolt_Quick',
  at: 0.1,
};

export const RUSHES: Record<Rush, StrikePose> = {
  knee: pose(KNEE, { ...LOOSE, hand: 'knee', hop: 0.16, leaves: { foot: 0, at: 0.9 }, lands: { foot: 1, at: 2.1 } }),
  ram: pose(RAM, { ...LOOSE, hand: 'shoulder', hop: 0.04, leaves: { foot: 1, at: 0.68 }, lands: { foot: 0, at: 1.25, out: 1.8 } }),
  wheel: pose(WHEEL, { ...LOOSE, hand: 'foot', spins: true, hop: 0.16, leaves: { foot: 0, at: 0.62 }, lands: { foot: 1, at: 2.2, out: 2.55 } }),
  spring: pose(SPRING, { ...LOOSE, hand: 'foot', spins: true, lands: { foot: 1, at: 2.15, out: 2.4 }, palms: [0.6, 0.95] }),
  slide: pose(SLIDE_KICK, { ...LOOSE, hand: 'foot' }),
  fly: pose(FLY, { ...LOOSE, hand: 'foot' }),
  wall: pose(WALL_KICK, { ...LOOSE, hand: 'foot', spins: true }),
};
