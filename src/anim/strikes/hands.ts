import type { Key } from '../poser';
import { READY_HANDS, type StrikeSet, pose } from './stance';

/** Straight right to the head. The arm points at the target while the chest turns past it, so shoulder, elbow and fist make one line. */
const CROSS: Key[] = [
  { t: 0, ...READY_HANDS },
  {
    t: 0.34,
    pelvis: [-0.04, 0.86, -0.08], turn: [4, -44, -4], spine: [2, -16, -3],
    armL: [13, 60, 42, 75, 20], armR: [17, 44, -41, 130, 20],
    bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 0.64,
    pelvis: [-0.08, 0.83, -0.12], turn: [6, -62, -6], spine: [-1, -32, -5], head: [11, 80, 1],
    armL: [18, 85, 51, 21, 16], armR: [30, 78, -48, 129, 20],
    bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 0.85,
    pelvis: [-0.02, 0.78, 0.06], turn: [8, -28, 0], spine: [3, -20, -1],
    armR: [70, 8, -57, 98, 20],
    bladeR: [0, 0, 0],
  },
  {
    t: 1,
    pelvis: [0.05, 0.76, 0.24], turn: [11, 12, 7], spine: [6, 18, 6], head: [-24, -65, 0],
    armL: [16, 43, -23, 123, 14], armR: [118, 38, -10, 6, -60],
    footL: [0.12, 0.5, 4, 0], footR: [-0.16, -0.28, -22, 42],
    bladeL: [0, 0, 0],
  },
  { t: 1.18, armR: [120, 42, -10, 2, -60] },
  {
    t: 1.45,
    pelvis: [0.09, 0.71, 0.32], turn: [13, 26, 8], spine: [7, 27, 7],
    armL: [21, 61, -39, 107, 14], armR: [27, 48, 46, 93, -59],
    bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 1.85,
    pelvis: [0.11, 0.68, 0.32], turn: [12, 32, 8], spine: [8, 24, 5], head: [-26, -75, -8],
    armL: [41, 70, -41, 100, 14], armR: [4, 27, 46, 120, -58],
    footL: [0.12, 0.5, 10, 0], footR: [-0.16, -0.12, -24, 38],
    bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 2.3,
    pelvis: [0.1, 0.7, 0.24], turn: [10, 26, 6], spine: [8, 12, 3], head: [-23, -69, -1],
    armL: [79, 47, -35, 111, 14], armR: [26, 32, 36, 128, -58],
    bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 2.64,
    pelvis: [0.03, 0.83, 0.09], turn: [6, -6, 2], spine: [8, 4, 0],
    footL: [0.1, 0.26, 6, 0], footR: [-0.16, -0.2, -36, 16],
  },
  { t: 2.86, pelvis: [0, 0.91, 0.02], turn: [5, -24, 0], spine: [7, 7, 0] },
  { t: 3, ...READY_HANDS },
];

/** Left hook out of the turned hips the cross leaves behind. The elbow is as high as the fist. */
const HOOK: Key[] = [
  { t: 0, ...READY_HANDS },
  {
    t: 0.32,
    pelvis: [0.1, 0.7, 0.07], turn: [9, 34, 8], spine: [5, 24, 5],
    armL: [56, 33, -28, 80, 20], armR: [15, 27, 35, 124, 20],
    bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 0.62,
    pelvis: [0.12, 0.71, 0], turn: [10, 47, 10], spine: [5, 38, 8], head: [4, -79, -3],
    armL: [88, 28, -49, 53, 20], armR: [6, 27, 51, 131, 26],
    footL: [0.13, 0.4, 24, 0], footR: [-0.16, -0.12, -26, 18],
    bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 0.85,
    pelvis: [0.07, 0.77, 0.12], turn: [10, 24, 4], spine: [6, 32, 5],
    armL: [114, 14, -53, 11, 20],
    bladeL: [0, 0, 0],
  },
  {
    t: 1,
    pelvis: [0, 0.87, 0.22], turn: [12, -8, -2], spine: [8, -10, -2], head: [-26, 36, 0],
    armL: [112, 40, -84, 44, 0], armR: [21, 9, -32, 141, 21],
    footL: [0.12, 0.46, -10, 16], footR: [-0.16, -0.14, -34, 0],
    bladeR: [0, 0, 0],
  },
  {
    t: 1.4,
    pelvis: [-0.05, 0.89, 0.26], turn: [11, -34, -6], spine: [8, -24, -5],
    armL: [27, 75, 42, 83, 22],
    bladeL: [0, 0, 0],
  },
  {
    t: 1.8,
    pelvis: [-0.08, 0.84, 0.21], turn: [11, -52, -8], spine: [8, -34, -6], head: [6, 81, 7],
    armL: [-4, 69, 46, 111, 23], armR: [10, 30, -61, 143, 11],
    footL: [0.12, 0.46, -36, 40], footR: [-0.2, -0.2, -48, 0],
    bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 2.3,
    pelvis: [-0.08, 0.74, 0.13], turn: [10, -58, -7], spine: [8, -28, -5], head: [2, 82, 6],
    armL: [-37, 40, 60, 120, 40],
    bladeL: [0, 0, 0],
  },
  {
    t: 2.64,
    pelvis: [-0.03, 0.81, 0.05], turn: [7, -42, -2], spine: [9, -4, -2],
    footL: [0.1, 0.26, 4, 6], footR: [-0.16, -0.22, -42, 6],
  },
  { t: 2.86, pelvis: [0, 0.91, 0], turn: [5, -28, 0], spine: [8, 6, 0] },
  { t: 3, ...READY_HANDS },
];

/** Roundhouse with the right leg: knee first, then a wide sweep that carries her once around and back into her stance. */
const KICK: Key[] = [
  { t: 0, ...READY_HANDS },
  {
    t: 0.26,
    pelvis: [-0.02, 0.7, 0], turn: [10, -54, -2], spine: [9, -30, -2], head: [-19, 77, 9],
    armL: [84, 30, -20, 60, 10], armR: [40, 40, -10, 84, 10],
    footL: [0.08, 0.32, 26, 0], footR: [-0.2, -0.26, -44, 14],
    legL: [16, 4, 10, 30, 0], legR: [-10, 14, 10, 50, 34],
  },
  {
    t: 0.5,
    pelvis: [0.04, 0.78, 0.07], turn: [4, -14, 4], spine: [6, -16, 0], head: [-16, 25, 0],
    armL: [80, 46, -20, 50, 10], armR: [34, 60, -10, 60, 0],
    footL: [0.06, 0.33, 60, 0],
    legR: [34, 44, 6, 104, 34],
  },
  {
    t: 0.7,
    pelvis: [0.08, 0.91, 0.12], turn: [-6, 24, 12], spine: [0, 6, 3], head: [19, -52, 0],
    armL: [68, 44, -24, 66, 10], armR: [8, 60, -10, 40, 0],
    legR: [78, 70, -4, 96, 32],
  },
  {
    t: 0.86,
    pelvis: [0.1, 0.94, 0.15], turn: [-15, 50, 19], spine: [-4, 14, 6], head: [46, -74, 1],
    armR: [-20, 60, -10, 28, 0],
    footL: [0.06, 0.33, 88, 0],
    legR: [90, 72, -10, 40, 36],
  },
  {
    t: 1,
    pelvis: [0.12, 0.95, 0.17], turn: [-22, 74, 24], spine: [-6, 16, 8], head: [50, -79, 1],
    armL: [58, 34, -30, 96, 10], armR: [-44, 56, -10, 18, 0],
    footL: [0.06, 0.33, 104, 6],
    legL: [2, 0, 10, 8, 0], legR: [94, 60, -10, 4, 40],
  },
  {
    t: 1.5,
    pelvis: [0.12, 0.95, 0.19], turn: [-19, 100, 21], spine: [-3, 8, 6], head: [48, -83, 2],
    armL: [52, 40, -30, 92, 10], armR: [-46, 58, -10, 18, 0],
    footL: [0.06, 0.33, 122, 20],
    legL: [4, 2, 10, 14, 16], legR: [92, 56, -10, 8, 40],
  },
  {
    t: 2,
    pelvis: [0.1, 0.94, 0.17], turn: [-9, 142, 13], spine: [2, -2, 3], head: [0, -70, -8],
    armL: [58, 34, -30, 104, 10], armR: [-10, 52, -10, 44, 0],
    legL: [12, 6, 10, 34, 26], legR: [78, 48, -8, 46, 36],
  },
  {
    t: 2.14,
    pelvis: [0.07, 0.93, 0.13], turn: [-1, 192, 7], spine: [5, -6, 1], head: [0, 50, 0],
    armL: [62, 24, -30, 112, 14], armR: [36, 36, -16, 90, 10],
    legL: [20, 8, 8, 50, 26], legR: [54, 36, 0, 82, 34],
  },
  {
    t: 2.28,
    pelvis: [0.05, 0.9, 0.09], turn: [5, 248, 3], spine: [8, -8, 0], head: [-6, 74, 0],
    armL: [66, 26, -30, 104, 16], armR: [44, 30, -20, 108, 16],
    legL: [26, 8, 6, 52, 14], legR: [22, 22, 8, 78, 28],
  },
  {
    t: 2.42,
    pelvis: [0.03, 0.83, 0.06], turn: [9, 300, 1], spine: [11, -8, 0], head: [-10, 62, 0],
    footL: [0.12, 0.28, 6, 0], footR: [-0.2, -0.3, -44, 20],
    legL: [28, 7, 5, 42, 0], legR: [0, 14, 16, 50, 16],
  },
  {
    t: 2.58,
    pelvis: [0.01, 0.72, 0.05], turn: [13, 336, -1], spine: [13, -4, 0], head: [-32, 37, 0],
    armL: [58, 52, -26, 56, 16], armR: [14, 54, -14, 74, 10],
  },
  {
    t: 2.72,
    pelvis: [0, 0.71, 0.04], turn: [13, 344, -1], spine: [12, 0, 0], head: [-32, 21, 0],
    armL: [60, 50, -28, 54, 18], armR: [16, 48, -16, 86, 14],
    footL: [0.12, 0.28, 6, 0], footR: [-0.2, -0.3, -44, 10],
  },
  { t: 2.87, pelvis: [0, 0.83, 0.01], turn: [9, 340, 0], spine: [9, 6, 0] },
  { t: 3, ...READY_HANDS, turn: [6, 336, 0] },
];

/** The bare-handed style: cross, hook, kick. */
export const HANDS: StrikeSet = [
  pose(CROSS, { steps: { l: [[0.15, 0.92], [2.3, 2.7]], r: [[0.6, 1.3], [2.5, 2.86]] }, clip: 'Cast_Bolt_Quick', at: 0.1, hand: 'r' }),
  pose(HOOK, { steps: { l: [[0.1, 0.55], [2.3, 2.7]], r: [[0.3, 0.8], [1.4, 1.8]] }, clip: 'Cast_Bolt_Quick', at: 0.1, swap: true, hand: 'l' }),
  pose(KICK, {
    steps: { l: [[0, 0.22], [1.3, 2.42]], r: [[0.24, 2.48]] },
    free: { l: [1.25, 2.42], r: [0.24, 2.48] }, clip: 'Cast_Ember', at: 0.1, hand: 'foot', spins: true, hop: 0.09, air: [1.3, 2.46],
  }),
];
