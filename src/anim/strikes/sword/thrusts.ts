import type { Key } from '../../poser';
import { SWORD_READY, type StrikeSet, pose } from '../stance';

const LONG_THRUST: Key[] = [
  { t: 0, ...SWORD_READY },
  {
    t: 0.6,
    pelvis: [-0.05, 0.82, -0.12], turn: [2, -62, 0], spine: [2, -22, 0], head: [-4, 78, 0],
    armL: [86, 24, -10, 14, 0], armR: [-30, 24, 0, 118, 0],
    footL: [0.1, 0.24, 4, 0], footR: [-0.17, -0.3, -58, 0],
    bladeR: [0.02, 0.08, 1],
  },
  {
    t: 1,
    pelvis: [0.02, 0.78, 0.2], turn: [14, 18, 0], spine: [4, 22, 0], head: [-16, -34, 0],
    armL: [-30, 40, 0, 20, 0], armR: [94, -10, -8, 6, 0],
    footL: [0.1, 0.56, 2, 0], footR: [-0.17, -0.22, -34, 38],
    bladeR: [0.02, 0.03, 1],
  },
  {
    t: 1.8,
    pelvis: [0.03, 0.76, 0.24], turn: [16, 28, 0], spine: [6, 28, 0], head: [-20, -48, 0],
    armL: [-44, 40, 0, 14, 0], armR: [98, -14, -8, 0, 0],
    footL: [0.1, 0.56, 2, 0], footR: [-0.17, -0.2, -30, 42],
    bladeR: [0.04, 0, 1],
  },
  { t: 3, ...SWORD_READY },
];
const stab = pose(LONG_THRUST, { steps: { l: [[0.35, 1]], r: [[2.2, 2.9]] }, clip: 'Cast_Bolt_Quick', at: 0.1, hand: 'r' });
export const SWORD_THRUSTS: StrikeSet = [stab, stab, stab];
export const SWORD_STABS: StrikeSet = [stab, stab, stab];
