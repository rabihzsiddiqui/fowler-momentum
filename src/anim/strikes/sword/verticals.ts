import type { Key } from '../../poser';
import { STEP, SWORD_READY, type StrikeSet, pose } from '../stance';

/** From over her right shoulder down to her left knee. */
const DOWN_CUT: Key[] = [
  { t: 0, ...SWORD_READY },
  {
    t: 0.6,
    pelvis: [-0.03, 0.92, -0.08], turn: [-6, -48, 0], spine: [-10, -18, 0], head: [4, 62, 0],
    armL: [74, 24, -20, 40, 20], armR: [158, 24, 0, 74, 0],
    footL: [0.1, 0.26, 6, 0], footR: [-0.16, -0.22, -46, 10],
    bladeR: [0.02, 0.45, -0.9],
  },
  {
    t: 1,
    pelvis: [0.02, 0.84, 0.1], turn: [12, 2, 0], spine: [10, 8, 0], head: [-16, -8, 0],
    armL: [20, 50, -10, 50, 0], armR: [100, 0, -6, 12, 0],
    footL: [0.1, 0.42, 4, 0], footR: [-0.16, -0.2, -36, 28],
    bladeR: [0.02, 0.18, 1],
  },
  {
    t: 1.6,
    pelvis: [0.05, 0.78, 0.15], turn: [20, 22, 0], spine: [20, 20, 0], head: [-26, -36, 0],
    armL: [-14, 56, -10, 40, 0], armR: [50, -26, -10, 12, 0],
    footL: [0.1, 0.42, 4, 0], footR: [-0.16, -0.18, -30, 36],
    bladeR: [0.35, -0.65, 0.7],
  },
  {
    t: 2.2,
    turn: [20, 26, 0], spine: [20, 24, 0], head: [-26, -42, 0],
    armR: [36, -32, -10, 22, 0], bladeR: [0.75, -0.55, 0.35],
  },
  { t: 3, ...SWORD_READY },
];
const cut = pose(DOWN_CUT, { steps: STEP, clip: 'Cast_Ray', at: 0.1, hand: 'r' });
export const SWORD_CHOPS: StrikeSet = [cut, cut, cut];
export const SWORD_RISES: StrikeSet = [cut, cut, cut];
