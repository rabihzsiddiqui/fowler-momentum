import type { Key } from '../../poser';
import { SWORD_READY, type StrikeSet, pose } from '../stance';

/** Forehand, from far behind her right side across to her left. */
const FOREHAND: Key[] = [
  { t: 0, ...SWORD_READY },
  {
    t: 0.6,
    pelvis: [-0.06, 0.82, -0.03], turn: [6, -62, -4], spine: [4, -30, -4], head: [-6, 84, 0],
    armL: [70, 24, -20, 40, 0], armR: [82, 84, 0, 30, 0],
    footL: [0.1, 0.22, -6, 6], footR: [-0.16, -0.22, -56, 0],
    bladeR: [-0.75, 0.2, -0.62],
  },
  {
    t: 1,
    pelvis: [0.03, 0.8, 0.06], turn: [10, -8, 2], spine: [6, 0, 0], head: [-14, 6, 0],
    armL: [30, 50, -10, 60, 0], armR: [88, 6, -16, 12, 0],
    footL: [0.24, 0.26, 10, 0], footR: [-0.16, -0.2, -36, 18],
    bladeR: [-0.05, 0.04, 1],
  },
  {
    t: 1.7,
    pelvis: [0.1, 0.78, 0.06], turn: [12, 46, 8], spine: [8, 30, 6], head: [-14, -66, -4],
    armL: [-10, 64, -10, 44, 0], armR: [82, -44, -40, 22, 0],
    footL: [0.24, 0.26, 16, 0], footR: [-0.16, -0.18, -18, 38],
    bladeR: [0.96, 0, 0.1],
  },
  {
    t: 2.2,
    turn: [12, 52, 8], spine: [8, 34, 6], head: [-14, -74, -4], armR: [76, -50, -46, 36, 0], bladeR: [0.85, 0.08, -0.5],
  },
  { t: 3, ...SWORD_READY },
];
const cut = pose(FOREHAND, { steps: { l: [[0.2, 1]], r: [[2.05, 2.75]] }, clip: 'Cast_Ember', at: 0.1, hand: 'r' });
export const SWORD_LEFTS: StrikeSet = [cut, cut, cut];
export const SWORD_LEFTS_2: StrikeSet = [cut, cut, cut];
