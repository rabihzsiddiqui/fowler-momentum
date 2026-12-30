import type { Key } from '../poser';
import { READY_HANDS, type StrikeSet, pose } from './stance';

/** Straight right to the head. The arm points at the target while the chest turns past it, so shoulder, elbow and fist make one line. */
const CROSS: Key[] = [
  { t: 0, ...READY_HANDS },
  {
    t: 0.45,
    pelvis: [-0.05, 0.83, -0.08], turn: [2, -54, -6], spine: [0, -28, -4], head: [-2, 64, 0],
    armL: [88, 18, -24, 40, 20], armR: [-8, 48, 0, 126, 0],
    footL: [0.1, 0.27, 6, 0], footR: [-0.16, -0.22, -46, 0],
  },
  {
    t: 1,
    pelvis: [0.04, 0.81, 0.19], turn: [11, 10, 8], spine: [6, 18, 6], head: [-10, -26, -8],
    armL: [54, 16, -34, 130, 10], armR: [118, 38, -10, 6, -60],
    footL: [0.1, 0.42, 4, 0], footR: [-0.16, -0.17, -22, 42],
  },
  {
    t: 1.7,
    pelvis: [0.05, 0.8, 0.21], turn: [13, 15, 8], spine: [8, 22, 6], head: [-12, -34, -8],
    armL: [50, 16, -34, 132, 10], armR: [121, 43, -10, 0, -60],
    footL: [0.1, 0.42, 4, 0], footR: [-0.16, -0.15, -18, 46],
  },
  {
    t: 2.25,
    pelvis: [0.05, 0.81, 0.19], turn: [11, 14, 7], spine: [6, 20, 5], head: [-10, -32, -6],
    armL: [54, 16, -34, 128, 10], armR: [116, 40, -10, 10, -50],
  },
  { t: 3, ...READY_HANDS },
];

/** Left hook out of the turned hips the cross leaves behind. The elbow is as high as the fist. */
const HOOK: Key[] = [
  { t: 0, ...READY_HANDS },
  {
    t: 0.5,
    pelvis: [0.06, 0.83, 0.02], turn: [6, 36, 8], spine: [4, 32, 6], head: [-6, -58, 0],
    armL: [70, 82, -30, 50, 0], armR: [58, 12, -34, 126, 20],
    footL: [0.12, 0.32, 24, 0], footR: [-0.16, -0.18, -26, 18],
  },
  {
    t: 1,
    pelvis: [0, 0.79, 0.19], turn: [13, -6, -2], spine: [8, -12, -2], head: [-10, 20, 0],
    armL: [112, 40, -84, 44, 0], armR: [50, 14, -34, 130, 20],
    footL: [0.1, 0.42, -10, 16], footR: [-0.16, -0.18, -34, 0],
  },
  {
    t: 1.85,
    pelvis: [-0.04, 0.79, 0.18], turn: [15, -34, -8], spine: [10, -28, -6], head: [-12, 60, 0],
    armL: [110, 6, -88, 54, 0], armR: [44, 18, -34, 128, 20],
    footL: [0.1, 0.42, -34, 36], footR: [-0.16, -0.18, -42, 0],
  },
  {
    t: 2.25,
    pelvis: [-0.04, 0.8, 0.15], turn: [13, -40, -7], spine: [8, -30, -5], head: [-12, 62, 0],
    armL: [100, 0, -84, 64, 0], armR: [46, 16, -34, 126, 20],
  },
  { t: 3, ...READY_HANDS },
];

/** Roundhouse with the right leg: knee first, then a wide sweep that leaves her on one leg, body leaning away. */
const KICK: Key[] = [
  { t: 0, ...READY_HANDS },
  {
    t: 0.3,
    pelvis: [0.03, 0.82, 0.02], turn: [8, -38, 2], spine: [8, -26, 2], head: [-6, 58, 0],
    armL: [84, 30, -20, 60, 10], armR: [40, 40, -10, 84, 10],
    footL: [0.08, 0.26, 26, 0], footR: [-0.18, -0.22, -34, 26],
    legL: [16, 4, 10, 30, 0], legR: [-14, 14, 10, 50, 34],
  },
  {
    t: 0.62,
    pelvis: [0.06, 0.91, 0.05], turn: [-4, 14, 8], spine: [2, 6, 2], head: [-2, -20, -6],
    armL: [70, 44, -20, 60, 10], armR: [20, 56, -10, 50, 0],
    footL: [0.06, 0.23, 64, 0], legL: [4, 2, 10, 14, 0], legR: [74, 66, 0, 104, 30],
  },
  {
    t: 0.84,
    pelvis: [0.09, 0.94, 0.08], turn: [-14, 44, 18], spine: [-4, 14, 6], head: [0, -54, -18],
    armL: [62, 40, -26, 78, 10], armR: [-14, 60, -10, 30, 0],
    footL: [0.06, 0.23, 84, 0], legL: [2, 0, 10, 8, 0], legR: [90, 74, -10, 34, 36],
  },
  {
    t: 1,
    pelvis: [0.11, 0.95, 0.1], turn: [-22, 74, 24], spine: [-6, 16, 8], head: [0, -78, -22],
    armL: [58, 34, -30, 96, 10], armR: [-44, 56, -10, 18, 0],
    footL: [0.06, 0.23, 104, 0], legL: [2, 0, 10, 8, 0], legR: [94, 60, -10, 4, 40],
  },
  {
    t: 2.05,
    pelvis: [0.11, 0.94, 0.1], turn: [-20, 98, 24], spine: [-4, 14, 8], head: [0, -88, -22],
    armL: [56, 34, -30, 100, 10], armR: [-50, 52, -10, 22, 0],
    footL: [0.06, 0.23, 116, 0], legL: [2, 0, 10, 10, 0], legR: [92, 54, -10, 10, 40],
  },
  {
    t: 2.3,
    pelvis: [0.08, 0.92, 0.08], turn: [-8, 76, 14], spine: [2, 6, 4], head: [-4, -66, -10],
    armL: [60, 30, -28, 92, 10], armR: [-14, 48, -10, 60, 0],
    footL: [0.07, 0.23, 86, 0], legL: [8, 2, 10, 18, 0], legR: [80, 46, 0, 100, 30],
  },
  {
    t: 2.62,
    pelvis: [0.03, 0.86, 0.05], turn: [8, 8, 2], spine: [8, 4, 0], head: [-10, -8, -2],
    armL: [68, 26, -28, 80, 16], armR: [26, 36, -16, 100, 16],
    footL: [0.09, 0.24, 28, 0], footR: [-0.16, -0.16, -28, 18], legL: [22, 5, 6, 34, 0], legR: [22, 14, 8, 72, 16],
  },
  { t: 3, ...READY_HANDS },
];

const PUNCH_STEP = { l: [[0.2, 0.95]], r: [[2.3, 2.85]] } as const;
/** The bare-handed style: cross, hook, kick. */
export const HANDS: StrikeSet = [
  pose(CROSS, { steps: PUNCH_STEP, clip: 'Cast_Bolt_Quick', at: 0.1, hand: 'r' }),
  pose(HOOK, { steps: PUNCH_STEP, clip: 'Cast_Bolt_Quick', at: 0.1, swap: true, hand: 'l' }),
  pose(KICK, { steps: { r: [[0.15, 2.75]], l: [[0.6, 0.62]] }, free: { r: [0.15, 2.7] }, clip: 'Cast_Ember', at: 0.1, hand: 'foot' }),
];
