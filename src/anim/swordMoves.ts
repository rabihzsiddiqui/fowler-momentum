import { Move } from './poser';
import { SWORD_READY } from './strikes/stance';

/** Key poses for the sword outside of its strikes. */
export const SWORD_STANCE = new Move([{ t: 0, ...SWORD_READY }]);

/** The blade across in front of her, flat to the enemy, the left hand behind the ward. */
export const SWORD_GUARD = new Move([
  {
    t: 0,
    ...SWORD_READY,
    pelvis: [0, 0.83, -0.02], turn: [10, -20, 0], spine: [10, 4, 0], head: [-14, 16, 0],
    armL: [84, 6, -30, 52, 40], armR: [74, 26, -40, 88, 0], bladeR: [0.86, 0.5, 0.1],
    footL: [0.14, 0.26, 10, 0], footR: [-0.18, -0.2, -34, 4],
  },
]);

/** The sword drawn far back, for a full turn. Time is the charge. */
export const SWORD_CHARGE = new Move([
  {
    t: 0,
    ...SWORD_READY,
    pelvis: [0, 0.84, -0.03], turn: [8, -44, 0], spine: [8, -12, 0], head: [-10, 54, 0],
    armL: [62, 30, -20, 60, 20], armR: [-10, 44, 0, 48, 0], bladeR: [-0.55, 0.2, -0.8],
  },
  {
    t: 1,
    ...SWORD_READY,
    pelvis: [-0.03, 0.74, -0.06], turn: [14, -62, 0], spine: [10, -22, 0], head: [-14, 82, 0],
    armL: [70, 36, -20, 46, 20], armR: [-26, 56, 0, 26, 0], bladeR: [-0.3, 0.02, -0.95],
    footL: [0.14, 0.3, 8, 0], footR: [-0.2, -0.28, -48, 6],
  },
]);

export const SWORD_DIVE_AIR = new Move([
  {
    t: 0,
    pelvis: [0, 0.94, 0], turn: [-10, -8, 0], spine: [-14, -8, 0], head: [10, 12, 0],
    armL: [70, 40, 0, 40, 0], armR: [168, 8, 0, 70, 0], legL: [78, 6, 0, 104, 25], legR: [48, 6, 0, 108, 30],
    bladeR: [0.05, 0.3, -0.95],
  },
  {
    t: 1,
    pelvis: [0, 0.94, 0], turn: [34, 0, 0], spine: [12, 6, 0], head: [-26, -4, 0],
    armL: [20, 60, 0, 40, 0], armR: [122, -6, -10, 12, 0], legL: [44, 6, 0, 88, 35], legR: [12, 6, 0, 82, 40],
    bladeR: [0.04, -0.35, 0.93],
  },
]);
export const SWORD_DIVE_LAND = new Move([
  {
    t: 0,
    pelvis: [0, 0.5, 0.02], turn: [36, 4, 0], spine: [26, 6, 0], head: [-42, -8, 0],
    armL: [-20, 60, 0, 40, 0], armR: [66, -6, -10, 14, 0], footL: [0.15, 0.26, 10, 0], footR: [-0.17, -0.2, -20, 40],
    bladeR: [0.03, -0.5, 0.86], legL: [86, 8, 0, 112, 0], legR: [60, 8, 0, 120, 30],
  },
  {
    t: 0.45,
    pelvis: [0, 0.52, 0], turn: [32, 4, 0], spine: [24, 6, 0], head: [-40, -8, 0],
    armL: [-16, 60, 0, 44, 0], armR: [60, -4, -10, 18, 0], bladeR: [0.05, -0.55, 0.83],
    footL: [0.15, 0.26, 10, 0], footR: [-0.17, -0.2, -24, 36],
  },
  { t: 1, ...SWORD_READY },
]);
