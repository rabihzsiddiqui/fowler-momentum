import type { Key } from '../../poser';
import { SIDE_STEP, SWORD_READY, type StrikeSet, pose } from '../stance';

/** Backhand, from her left hip across to her right. */
const BACKHAND: Key[] = [
  { t: 0, ...SWORD_READY },
  {
    t: 0.6,
    pelvis: [0.05, 0.83, 0], turn: [6, 42, 4], spine: [4, 30, 4], head: [-6, -58, 0],
    armL: [40, 44, -10, 70, 0], armR: [84, -44, -40, 84, 0],
    footL: [0.12, 0.22, 10, 0], footR: [-0.2, -0.16, -16, 12],
    bladeR: [0.75, 0.15, -0.65],
  },
  {
    t: 1,
    pelvis: [-0.01, 0.8, 0.05], turn: [10, 0, -2], spine: [6, 0, 0], head: [-14, 0, 0],
    armL: [10, 56, -10, 56, 0], armR: [88, 0, -20, 12, 0],
    footL: [0.14, 0.18, 0, 10], footR: [-0.3, 0, -28, 0],
    bladeR: [0.06, 0.04, 1],
  },
  {
    t: 1.7,
    pelvis: [-0.09, 0.79, 0.03], turn: [10, -48, -8], spine: [6, -28, -6], head: [-10, 66, 4],
    armL: [-20, 62, -10, 40, 0], armR: [84, 74, -10, 6, 0],
    footL: [0.14, 0.18, -12, 30], footR: [-0.3, 0, -40, 0],
    bladeR: [-0.96, 0.02, -0.05],
  },
  {
    t: 2.2,
    turn: [10, -54, -8], spine: [6, -32, -6], head: [-10, 74, 4], armR: [78, 88, -10, 14, 0], bladeR: [-0.8, 0.08, -0.6],
  },
  { t: 3, ...SWORD_READY },
];
const cut = pose(BACKHAND, { steps: SIDE_STEP, clip: 'Cast_Ember', at: 0.1, hand: 'r' });
export const SWORD_RIGHTS: StrikeSet = [cut, cut, cut];
export const SWORD_RIGHTS_2: StrikeSet = [cut, cut, cut];
