import { type Key, otherHand } from '../poser';
import { READY, STEP, type StrikeSet, pose } from './stance';

const CHOP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.66,
    pelvis: [-0.02, 0.93, -0.06], turn: [-8, -36, 0], spine: [-14, -14, 0], head: [6, 46, 0],
    armL: [70, 12, -20, 60, 0], armR: [160, 18, 0, 78, 0],
    footL: [0.1, 0.26, 6, 0], footR: [-0.16, -0.2, -40, 14],
    bladeL: [-0.4, 0.6, 0.7], bladeR: [0.1, 0.55, -0.85],
  },
  {
    t: 1.15,
    pelvis: [0.02, 0.83, 0.1], turn: [18, 6, 0], spine: [18, 14, 0], head: [-24, -16, 0],
    armL: [16, 28, -10, 96, 0], armR: [96, 0, -6, 14, 0],
    footL: [0.1, 0.38, 4, 0], footR: [-0.16, -0.18, -34, 30],
    bladeL: [-0.2, 0.5, 0.8], bladeR: [0.08, 0.45, 0.9],
  },
  {
    t: 1.75,
    pelvis: [0.04, 0.76, 0.15], turn: [28, 22, 0], spine: [30, 20, 0], head: [-34, -34, 0],
    armL: [-4, 32, -10, 100, 0], armR: [34, -26, -10, 14, 0],
    footL: [0.1, 0.38, 4, 0], footR: [-0.16, -0.16, -30, 36],
    bladeL: [-0.2, 0.5, 0.8], bladeR: [0.45, -0.72, 0.55],
  },
  {
    t: 2.2,
    pelvis: [0.04, 0.76, 0.15], turn: [28, 26, 0], spine: [32, 22, 0], head: [-36, -40, 0],
    armL: [-6, 32, -10, 100, 0], armR: [22, -30, -10, 20, 0], bladeR: [0.75, -0.6, 0.2],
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
  pose(DOUBLE_CHOP, { steps: { l: [0.3, 1.15], r: [0.35, 1.2] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both', hop: 0.12 }),
];
