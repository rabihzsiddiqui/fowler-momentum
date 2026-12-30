import type { Key } from '../poser';
import { READY_HANDS, STEP, type StrikeSet, pose } from './stance';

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

/** The bare-handed style: cross, hook, kick. */
export const HANDS: StrikeSet = [
  pose(CROSS, { steps: STEP, clip: 'Cast_Bolt_Quick', at: 0.1, hand: 'r' }),
  pose(HOOK, { steps: STEP, clip: 'Cast_Bolt_Quick', at: 0.1, swap: true, hand: 'l' }),
  pose(KICK, { steps: { r: [[0.2, 2.7]], l: [[0.6, 0.62]] }, free: { r: [0.25, 2.5] }, clip: 'Cast_Ember', at: 0.1, hand: 'foot' }),
];
