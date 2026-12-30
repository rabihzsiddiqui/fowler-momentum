import type { Key } from '../../poser';
import { SWORD_READY, pose } from '../stance';

/** Once around with the sword at arm's length. */
const FULL_TURN: Key[] = [
  { t: 0, pelvis: [-0.03, 0.74, -0.06], turn: [14, -62, 0], spine: [10, -22, 0], head: [-14, 82, 0], armL: [70, 36, -20, 46, 20], armR: [-26, 56, 0, 26, 0], bladeR: [-0.3, 0.02, -0.95], footL: [0.14, 0.3, 8, 0], footR: [-0.2, -0.28, -48, 6] },
  {
    t: 0.6,
    pelvis: [-0.02, 0.8, -0.02], turn: [10, -66, -4], spine: [6, -30, 0], head: [-10, 86, 0],
    armL: [60, 50, -20, 40, 0], armR: [70, 90, 0, 14, 0], bladeR: [-0.75, 0.05, -0.65],
    legL: [30, 8, 0, 46, 0], legR: [10, 10, 10, 40, 14],
  },
  {
    t: 1,
    pelvis: [0, 0.86, 0], turn: [8, 0, 0], spine: [6, 0, 0], head: [-10, 0, 0],
    armL: [40, 70, -10, 30, 0], armR: [84, 20, -10, 6, 0], bladeR: [0, 0.02, 1],
    legL: [22, 10, 0, 40, 10], legR: [14, 10, 0, 56, 30],
  },
  {
    t: 1.5,
    pelvis: [0, 0.88, 0], turn: [6, 150, 0], spine: [4, 14, 0], head: [-8, -20, 0],
    armL: [50, 74, -10, 24, 0], armR: [84, 40, -10, 4, 0], bladeR: [-0.35, 0, -0.95],
    legL: [10, 12, 0, 34, 20], legR: [24, 10, 0, 60, 30],
  },
  {
    t: 2,
    pelvis: [0, 0.78, 0.02], turn: [12, 330, 0], spine: [8, 26, 0], head: [-14, -10, 0],
    armL: [30, 70, -10, 34, 0], armR: [80, 10, -20, 10, 0], bladeR: [0.55, 0, 0.85],
    legL: [30, 8, 0, 48, 0], legR: [4, 10, 10, 40, 14],
  },
  {
    t: 2.4,
    pelvis: [0.02, 0.76, 0.04], turn: [14, 366, 4], spine: [10, 34, 4], head: [-16, -34, 0],
    armL: [10, 60, -10, 44, 0], armR: [76, -40, -40, 26, 0], bladeR: [0.95, 0.05, -0.1],
  },
  { t: 3, ...SWORD_READY, turn: [6, 330, 0] },
];
export const SWORD_HEAVY = pose(FULL_TURN, { steps: { l: [[0.8, 2]], r: [[0.7, 1.9]] }, free: { l: [0.8, 2.1], r: [0.7, 2] }, clip: 'Cast_Bolt_Gold', at: 1.5, hand: 'r', spins: true, hop: 0.08 });
