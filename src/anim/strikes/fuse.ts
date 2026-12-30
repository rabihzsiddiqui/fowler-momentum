import { type Key, Move } from '../poser';
import { READY, SWORD_READY } from './stance';

/** Two daggers at 0, one sword at 1. Her arms open like wings, the blades meet, and her left hand draws the long blade out of them. */
const TO_SWORD: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.18,
    pelvis: [0, 0.9, 0], turn: [2, -20, 0], spine: [-8, 2, 0], head: [3, 17, 0],
    armL: [77, 92, 4, 26, 10], armR: [101, 62, -5, 2, 0],
    bladeL: [0.55, 0.82, 0.1], bladeR: [-0.55, 0.82, 0.1],
  },
  {
    t: 0.4,
    pelvis: [0, 0.87, 0], turn: [4, -22, 0], spine: [0, -14, 0], head: [-19, 30, 0],
    armL: [56, 19, -31, 89, 10], armR: [68, 5, -49, 65, 0],
    bladeL: [0, 0.97, 0.2], bladeR: [0.03, 0.97, 0.2],
  },
  {
    t: 0.62,
    pelvis: [0, 0.89, 0], turn: [2, -24, 0], spine: [-6, -16, 0], head: [-29, 24, 0],
    armL: [136, -11, -24, -1, 11], armR: [77, -1, -28, 27, 0],
    bladeL: [0, 0, 0], bladeR: [-0.06, 0.97, 0.18],
  },
  {
    t: 0.8,
    pelvis: [0, 0.9, 0], turn: [0, -26, 0], spine: [-8, -8, 0], head: [-9, 22, 0],
    armL: [168, 55, -15, 12, 11], armR: [95, 12, -27, 0, 0],
    bladeL: [0, 0, 0], bladeR: [-0.2, 0.95, 0.2],
  },
  { t: 1, ...SWORD_READY },
];
export const FUSE = new Move(TO_SWORD);
