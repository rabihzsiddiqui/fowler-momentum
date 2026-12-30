import { type Key, otherHand } from '../poser';
import { READY, STEP, type StrikeSet, pose } from './stance';

const CHOP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.4,
    pelvis: [-0.03, 0.94, -0.06], turn: [-6, -36, 0], spine: [-12, -20, -2], head: [22, 56, 0],
    armL: [11, 47, 17, 66, 10], armR: [120, -11, 7, 33, 0],
    footL: [0.1, 0.24, 6, 12], footR: [-0.16, -0.22, -42, 18],
    bladeL: [-0.4, 0.6, 0.7], bladeR: [0.1, 0.5, -0.86],
  },
  {
    t: 0.68,
    pelvis: [-0.01, 0.92, 0.04], turn: [0, -18, 0], spine: [-6, -10, -2], head: [15, 31, 0],
    armL: [31, 31, 0, 89, 10], armR: [157, -6, 7, 0, 0],
    footL: [0.11, 0.42, 6, 8], footR: [-0.16, -0.22, -40, 20],
    bladeL: [-0.3, 0.6, 0.75], bladeR: [0.06, 0.95, -0.3],
  },
  {
    t: 1,
    pelvis: [0.02, 0.84, 0.18], turn: [14, 10, 0], spine: [10, 14, 0], head: [-27, -33, 0],
    armL: [3, 41, 1, 110, 10], armR: [141, 23, 8, -1, 0],
    footL: [0.11, 0.5, 4, 0], footR: [-0.16, -0.24, -34, 28],
    bladeL: [0.1, 0.6, 0.8], bladeR: [0.04, 0.3, 0.95],
  },
  {
    t: 1.5,
    pelvis: [0.03, 0.78, 0.18], turn: [20, 16, 0], spine: [18, 16, 0], head: [-46, -55, 1],
    armL: [-15, 29, 50, 94, 14], armR: [37, 64, -3, 75, 6],
    footL: [0.11, 0.48, 4, 0], footR: [-0.16, -0.24, -32, 34],
    bladeL: [0.3, 0.7, 0.5], bladeR: [0.1, -0.55, 0.83],
  },
  {
    t: 2.1,
    pelvis: [0.03, 0.76, 0.18], turn: [22, 18, 0], spine: [20, 16, 0], head: [-48, -63, 2],
    armL: [-21, 34, 61, 77, 18], armR: [12, 49, -18, 96, 6],
    footL: [0.11, 0.48, 4, 0], footR: [-0.16, -0.24, -32, 36],
    bladeL: [0.35, 0.7, 0.4], bladeR: [0.7, -0.6, 0.45],
  },
  { t: 3, ...READY },
];

const DOUBLE_CHOP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.66,
    pelvis: [0, 0.96, -0.05], turn: [-10, -4, 0], spine: [-18, 0, 0], head: [10, 4, 0],
    armL: [164, 8, 0, 74, 0], armR: [164, 8, 0, 74, 0],
    footL: [0.12, 0.24, 6, 20], footR: [-0.16, -0.18, -30, 24],
    bladeL: [-0.5, 0.45, -0.75], bladeR: [0.5, 0.45, -0.75],
    legL: [46, 6, 4, 70, 10], legR: [18, 8, 14, 74, 24],
  },
  {
    t: 1.2,
    pelvis: [0, 0.8, 0.12], turn: [26, 0, 0], spine: [22, 0, 0], head: [-34, 0, 0],
    armL: [92, -8, -10, 14, 0], armR: [92, -8, -10, 14, 0],
    footL: [0.13, 0.4, 6, 0], footR: [-0.17, -0.2, -26, 26],
    bladeL: [-0.45, 0.35, 0.85], bladeR: [0.45, 0.35, 0.85],
  },
  {
    t: 1.8,
    pelvis: [0, 0.66, 0.14], turn: [38, 0, 0], spine: [34, 0, 0], head: [-48, 0, 0],
    armL: [36, -30, -14, 16, 0], armR: [36, -30, -14, 16, 0],
    footL: [0.13, 0.4, 6, 0], footR: [-0.17, -0.2, -26, 40],
    bladeL: [-0.72, -0.6, 0.4], bladeR: [0.72, -0.6, 0.4],
  },
  {
    t: 2.3,
    pelvis: [0, 0.68, 0.13], turn: [36, 0, 0], spine: [32, 0, 0], head: [-46, 0, 0],
    armL: [28, -30, -14, 22, 0], armR: [28, -30, -14, 22, 0], bladeL: [-0.85, -0.45, 0.2], bladeR: [0.85, -0.45, 0.2],
  },
  { t: 3, ...READY },
];

/** Forward: chop right, chop left, both crossed. */
export const CHOPS: StrikeSet = [
  pose(CHOP, { steps: STEP, clip: 'Cast_Ray', at: 0.1, hand: 'r' }),
  pose(otherHand(CHOP), { steps: STEP, clip: 'Cast_Ray', at: 0.1, swap: true, hand: 'l' }),
  pose(DOUBLE_CHOP, { steps: { l: [[0.3, 1.15]], r: [[0.35, 1.2]] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both', hop: 0.12 }),
];

// The second set cuts upwards, and the last one comes down out of a leap.

/** Right dagger, from behind her hip to over her head. */
const RISING_CUT: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.5,
    pelvis: [-0.03, 0.72, -0.04], turn: [26, -44, 0], spine: [22, -18, 0], head: [-40, 56, 0],
    armL: [70, 16, -30, 76, 0], armR: [-58, 22, 0, 24, 0],
    footL: [0.11, 0.26, 6, 0], footR: [-0.18, -0.22, -44, 0],
    bladeL: [-0.45, 0.6, 0.65], bladeR: [0.05, -0.55, -0.83],
  },
  {
    t: 1.05,
    pelvis: [0.02, 0.84, 0.12], turn: [8, 8, 0], spine: [2, 14, 0], head: [-8, -18, 0],
    armL: [20, 34, -10, 88, 0], armR: [84, -4, -6, 10, 0],
    footL: [0.11, 0.38, 4, 0], footR: [-0.16, -0.18, -32, 30],
    bladeL: [-0.1, 0.4, 0.9], bladeR: [0.04, 0.12, 1],
  },
  {
    t: 1.65,
    pelvis: [0.04, 0.96, 0.13], turn: [-10, 26, 4], spine: [-16, 22, 6], head: [16, -42, 0],
    armL: [-14, 40, -10, 80, 0], armR: [166, 2, 0, 14, 0],
    footL: [0.11, 0.38, 4, 8], footR: [-0.16, -0.14, -26, 48],
    bladeL: [0.1, 0.3, 0.95], bladeR: [0.1, 0.95, -0.3],
  },
  {
    t: 2.2,
    pelvis: [0.04, 0.94, 0.12], turn: [-8, 26, 2], spine: [-12, 22, 4], head: [12, -42, 0],
    armL: [-10, 38, -10, 84, 0], armR: [170, 8, 0, 36, 0], bladeR: [0.15, 0.6, -0.8],
  },
  { t: 3, ...READY },
];

/** Both daggers behind her head in the air, then down to the stone. */
const LEAP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.42,
    pelvis: [0, 0.72, -0.05], turn: [24, -4, 0], spine: [20, 0, 0], head: [-34, 4, 0],
    armL: [-40, 24, 0, 30, 0], armR: [-40, 24, 0, 30, 0],
    footL: [0.12, 0.2, 6, 6], footR: [-0.15, -0.16, -20, 14],
    bladeL: [0.1, -0.5, -0.85], bladeR: [-0.1, -0.5, -0.85],
    legL: [50, 6, 4, 78, 0], legR: [36, 8, 10, 80, 10],
  },
  {
    t: 0.78,
    pelvis: [0, 1.02, 0.02], turn: [-14, 0, 0], spine: [-22, 0, 0], head: [16, 0, 0],
    armL: [172, 10, 0, 70, 0], armR: [172, 10, 0, 70, 0],
    footL: [0.12, 0.3, 6, 30], footR: [-0.16, -0.1, -14, 34],
    bladeL: [-0.12, 0.2, -0.95], bladeR: [0.12, 0.2, -0.95],
    legL: [74, 8, 4, 100, 26], legR: [20, 8, 8, 96, 34],
  },
  {
    t: 1.12,
    pelvis: [0, 0.82, 0.12], turn: [18, 0, 0], spine: [20, 0, 0], head: [-28, 0, 0],
    armL: [96, -2, -10, 10, 0], armR: [96, -2, -10, 10, 0],
    footL: [0.14, 0.42, 8, 0], footR: [-0.17, -0.22, -22, 34],
    bladeL: [-0.04, 0.2, 1], bladeR: [0.04, 0.2, 1],
    legL: [70, 8, 4, 84, 0], legR: [16, 8, 10, 70, 30],
  },
  {
    t: 1.6,
    pelvis: [0, 0.52, 0.14], turn: [34, 0, 0], spine: [32, 0, 0], head: [-48, 0, 0],
    armL: [40, 2, -10, 12, 0], armR: [40, 2, -10, 12, 0],
    footL: [0.15, 0.42, 8, 0], footR: [-0.18, -0.26, -22, 58],
    bladeL: [-0.02, -0.7, 0.7], bladeR: [0.02, -0.7, 0.7],
  },
  {
    t: 2.3,
    pelvis: [0, 0.54, 0.14], turn: [32, 0, 0], spine: [30, 0, 0], head: [-46, 0, 0],
    armL: [36, 4, -10, 16, 0], armR: [36, 4, -10, 16, 0], bladeL: [-0.05, -0.75, 0.62], bladeR: [0.05, -0.75, 0.62],
  },
  { t: 3, ...READY },
];

/** Forward, second set: up with the right, up with the left, then the leap. */
export const RISES: StrikeSet = [
  pose(RISING_CUT, { steps: STEP, clip: 'Cast_Ember', at: 0.1, hand: 'r' }),
  pose(otherHand(RISING_CUT), { steps: STEP, clip: 'Cast_Ember', at: 0.1, swap: true, hand: 'l' }),
  pose(LEAP, { steps: { l: [[0.4, 1.15]], r: [[0.4, 1.2]] }, free: { l: [0.3, 1.25], r: [0.3, 1.25] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both', hop: 0.42, air: [0.36, 1.18] }),
];
