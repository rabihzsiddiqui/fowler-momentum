import { type Key, otherHand } from '../poser';
import { READY, STEP, type StrikeSet, pose } from './stance';

const THRUST: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.6,
    pelvis: [-0.03, 0.85, -0.07], turn: [2, -48, 0], spine: [2, -24, 0], head: [-4, 66, 0],
    armL: [70, 8, -26, 70, 10], armR: [-38, 20, 0, 122, 0],
    footL: [0.1, 0.24, 6, 0], footR: [-0.16, -0.22, -44, 0],
    bladeL: [-0.45, 0.6, 0.65], bladeR: [0.05, 0.05, 1],
  },
  {
    t: 1.1,
    pelvis: [0.02, 0.8, 0.13], turn: [14, 16, 0], spine: [8, 22, 0], head: [-14, -30, 0],
    armL: [18, 26, -10, 104, 0], armR: [98, -10, -10, 8, 0],
    footL: [0.1, 0.36, 4, 0], footR: [-0.16, -0.2, -34, 34],
    bladeL: [-0.2, 0.55, 0.8], bladeR: [0.04, 0.02, 1],
  },
  {
    t: 1.9,
    pelvis: [0.03, 0.79, 0.16], turn: [16, 26, 0], spine: [10, 28, 0], head: [-16, -44, 0],
    armL: [6, 28, -10, 108, 0], armR: [102, -14, -12, 0, 0],
    footL: [0.1, 0.36, 4, 0], footR: [-0.16, -0.18, -30, 38],
    bladeL: [-0.2, 0.55, 0.8], bladeR: [0.06, 0, 1],
  },
  { t: 3, ...READY },
];

const DOUBLE_THRUST: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.62,
    pelvis: [0, 0.78, -0.12], turn: [16, -6, 0], spine: [14, 0, 0], head: [-26, 6, 0],
    armL: [-34, 22, 0, 124, 0], armR: [-34, 22, 0, 124, 0],
    footL: [0.12, 0.24, 6, 0], footR: [-0.16, -0.24, -36, 0],
    bladeL: [-0.05, 0.05, 1], bladeR: [0.05, 0.05, 1],
  },
  {
    t: 1.1,
    pelvis: [0, 0.76, 0.2], turn: [24, 0, 0], spine: [6, 0, 0], head: [-24, 0, 0],
    armL: [98, -6, -10, 8, 0], armR: [98, -6, -10, 8, 0],
    footL: [0.12, 0.44, 4, 0], footR: [-0.16, -0.26, -24, 42],
    bladeL: [-0.12, 0, 1], bladeR: [0.12, 0, 1],
  },
  {
    t: 2.15,
    pelvis: [0, 0.75, 0.23], turn: [26, 0, 0], spine: [8, 0, 0], head: [-26, 0, 0],
    armL: [100, -8, -10, 2, 0], armR: [100, -8, -10, 2, 0],
    footL: [0.12, 0.44, 4, 0], footR: [-0.16, -0.24, -22, 44],
    bladeL: [-0.16, 0, 1], bladeR: [0.16, 0, 1],
  },
  { t: 3, ...READY },
];

/** Neutral: right, left, both. */
export const THRUSTS: StrikeSet = [
  pose(THRUST, { steps: STEP, clip: 'Cast_Bolt_Quick', at: 0.1, hand: 'r' }),
  pose(otherHand(THRUST), { steps: STEP, clip: 'Cast_Bolt_Quick', at: 0.1, swap: true, hand: 'l' }),
  pose(DOUBLE_THRUST, { steps: { l: [[0.35, 1.05]], r: [[2.3, 2.9]] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both' }),
];

// The second set stabs from below, from above, and with her whole body behind it.

/** Right dagger, from her hip up under the ribs. */
const RISING_STAB: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.5,
    pelvis: [-0.04, 0.74, -0.06], turn: [20, -50, 0], spine: [16, -22, -4], head: [-32, 66, 0],
    armL: [66, 14, -30, 78, 10], armR: [-52, 16, 0, 62, 0],
    footL: [0.1, 0.24, 6, 0], footR: [-0.17, -0.24, -46, 0],
    bladeL: [-0.5, 0.55, 0.65], bladeR: [0, -0.1, 1],
  },
  {
    t: 1.05,
    pelvis: [0.03, 0.88, 0.16], turn: [2, 18, 0], spine: [-4, 22, 4], head: [2, -34, 0],
    armL: [6, 34, -10, 96, 0], armR: [100, -10, -8, 12, 0],
    footL: [0.1, 0.4, 4, 0], footR: [-0.16, -0.16, -30, 42],
    bladeL: [-0.1, 0.45, 0.85], bladeR: [0.05, 0.36, 0.93],
  },
  {
    t: 1.7,
    pelvis: [0.04, 0.91, 0.19], turn: [-2, 28, 0], spine: [-10, 28, 6], head: [8, -48, 0],
    armL: [-10, 38, -10, 92, 0], armR: [116, -12, -8, 4, 0],
    footL: [0.1, 0.4, 4, 0], footR: [-0.16, -0.14, -26, 50],
    bladeL: [0, 0.4, 0.9], bladeR: [0.05, 0.52, 0.85],
  },
  { t: 3, ...READY },
];

/** Left dagger, down from beside her head. */
const FALLING_STAB: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.52,
    pelvis: [0.03, 0.93, -0.03], turn: [-8, 26, 0], spine: [-10, 24, 0], head: [10, -44, 0],
    armL: [148, 22, 0, 112, 0], armR: [48, 14, -26, 84, 0],
    footL: [0.12, 0.26, 10, 8], footR: [-0.16, -0.2, -30, 16],
    bladeL: [-0.1, -0.12, 1], bladeR: [0.4, 0.55, 0.7],
  },
  {
    t: 1.05,
    pelvis: [0, 0.8, 0.15], turn: [16, -26, 0], spine: [10, -20, 0], head: [-24, 42, 0],
    armL: [92, -8, -10, 10, 0], armR: [6, 34, -10, 92, 0],
    footL: [0.12, 0.4, 0, 0], footR: [-0.17, -0.18, -38, 34],
    bladeL: [-0.05, -0.42, 0.9], bladeR: [0.1, 0.45, 0.88],
  },
  {
    t: 1.7,
    pelvis: [-0.02, 0.76, 0.18], turn: [20, -36, 0], spine: [14, -26, 0], head: [-32, 56, 0],
    armL: [78, -12, -12, 4, 0], armR: [-10, 38, -10, 90, 0],
    footL: [0.12, 0.4, 0, 0], footR: [-0.17, -0.16, -40, 40],
    bladeL: [-0.05, -0.58, 0.8], bladeR: [0, 0.4, 0.9],
  },
  { t: 3, ...READY },
];

/** The finisher: takes aim with the left, then throws everything behind the right. */
const LUNGE: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.55,
    pelvis: [-0.05, 0.78, -0.17], turn: [-2, -66, -4], spine: [0, -26, 0], head: [-2, 86, 0],
    armL: [88, 24, -10, 10, 0], armR: [-34, 34, 0, 128, 0],
    footL: [0.08, 0.22, 4, 0], footR: [-0.18, -0.34, -62, 0],
    bladeL: [0.05, 0.12, 1], bladeR: [0, 0.05, 1],
  },
  {
    t: 1.05,
    pelvis: [0.02, 0.75, 0.3], turn: [16, 26, 0], spine: [2, 26, 0], head: [-18, -46, 0],
    armL: [-46, 34, 0, 14, 0], armR: [96, -12, -8, 2, 0],
    footL: [0.1, 0.74, 2, 0], footR: [-0.17, -0.2, -30, 44],
    bladeL: [0.3, -0.35, -0.9], bladeR: [0.03, 0.03, 1],
  },
  {
    t: 2.1,
    pelvis: [0.03, 0.73, 0.33], turn: [18, 34, 0], spine: [4, 30, 0], head: [-22, -58, 0],
    armL: [-58, 36, 0, 8, 0], armR: [100, -14, -8, 0, 0],
    footL: [0.1, 0.74, 2, 0], footR: [-0.17, -0.18, -28, 48],
    bladeL: [0.35, -0.2, -0.9], bladeR: [0.05, 0, 1],
  },
  { t: 3, ...READY },
];

/** Neutral, second set: from below, from above, and a lunge. */
export const STABS: StrikeSet = [
  pose(RISING_STAB, { steps: STEP, clip: 'Cast_Ember', at: 0.1, hand: 'r' }),
  pose(FALLING_STAB, { steps: STEP, clip: 'Cast_Ray', at: 0.1, swap: true, hand: 'l' }),
  pose(LUNGE, { steps: { l: [[0.4, 1]], r: [[2.35, 2.95]] }, clip: 'Cast_Ray', at: 0.1, hand: 'r' }),
];
