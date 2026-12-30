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
  pose(DOUBLE_THRUST, { steps: { l: [0.35, 1.05], r: [2.3, 2.9] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both' }),
];
