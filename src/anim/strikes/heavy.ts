import type { Key } from '../poser';
import { READY, pose } from './stance';

/** Both daggers from high outside to low inside, with everything the charge has gathered. */
const CROSSED_SLASH: Key[] = [
  { t: 0, pelvis: [-0.02, 0.76, -0.06], turn: [16, -40, 0], spine: [12, -12, 0], head: [-18, 50, 0], armL: [40, 60, -10, 60, 0], armR: [-20, 56, 0, 50, 0], bladeL: [0.7, 0.35, 0.6], bladeR: [-0.75, 0.3, -0.6], footL: [0.14, 0.3, 8, 0], footR: [-0.2, -0.28, -48, 6] },
  {
    t: 0.6,
    pelvis: [0, 0.94, 0], turn: [-6, -8, 0], spine: [-14, 0, 0], head: [6, 8, 0],
    armL: [138, 44, 0, 52, 0], armR: [138, 44, 0, 52, 0],
    footL: [0.13, 0.3, 6, 10], footR: [-0.18, -0.2, -34, 26],
    bladeL: [0.65, 0.7, -0.2], bladeR: [-0.65, 0.7, -0.2],
    legL: [44, 6, 4, 62, 10], legR: [6, 8, 14, 56, 24],
  },
  {
    t: 1.15,
    pelvis: [0, 0.8, 0.18], turn: [24, 0, 0], spine: [20, 0, 0], head: [-32, 0, 0],
    armL: [84, 4, -14, 14, 0], armR: [84, 4, -14, 14, 0],
    footL: [0.14, 0.46, 6, 0], footR: [-0.18, -0.26, -26, 34],
    bladeL: [0.05, 0.1, 1], bladeR: [-0.05, 0.1, 1],
  },
  {
    t: 1.7,
    pelvis: [0, 0.68, 0.22], turn: [34, 0, 0], spine: [32, 0, 0], head: [-46, 0, 0],
    armL: [44, -34, -24, 22, 0], armR: [44, -34, -24, 22, 0],
    bladeL: [-0.9, -0.35, 0.25], bladeR: [0.9, -0.35, 0.25],
  },
  {
    t: 2.35,
    pelvis: [0, 0.7, 0.2], turn: [32, 0, 0], spine: [30, 0, 0], head: [-44, 0, 0],
    armL: [36, -34, -26, 34, 0], armR: [36, -34, -26, 34, 0], bladeL: [-0.95, -0.15, 0], bladeR: [0.95, -0.15, 0],
    footL: [0.14, 0.46, 6, 0], footR: [-0.18, -0.24, -26, 38],
  },
  { t: 3, ...READY },
];

export const HEAVY = pose(CROSSED_SLASH, { steps: { l: [[0.3, 1.1]], r: [[2.4, 2.9]] }, clip: 'Cast_Bolt_Gold', at: 1.5, hand: 'both' });
