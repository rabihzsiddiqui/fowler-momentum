import { type Key, Move } from './poser';
import { SWORD_READY } from './strikes/stance';

/** Key poses for the sword outside of its strikes. */

export const SWORD_STANCE = new Move([{ t: 0, ...SWORD_READY }]);

/** The blade across in front of her, flat to the enemy, the left palm behind it. */
const GUARD: Key[] = [
  {
    t: 0,
    pelvis: [0, 0.77, -0.05], turn: [7, -26, 0], spine: [5, 8, 0], head: [-11, 20, 0],
    armL: [75, 53, -10, 89, 21], armR: [72, 35, -55, 64, 0],
    footL: [0.15, 0.32, 10, 0], footR: [-0.21, -0.28, -42, 4],
    bladeL: [-0.85, 0.5, 0.1], bladeR: [0.84, 0.5, 0.12],
  },
];
export const SWORD_GUARD = new Move(GUARD);

/** Coils low for a full turn, the sword drawn far back beside her hip. Time is the charge. */
const CHARGE: Key[] = [
  {
    t: 0,
    pelvis: [0, 0.84, -0.03], turn: [6, -46, 0], spine: [4, -12, 0], head: [-4, 70, 1],
    armL: [29, 61, 24, 68, 20], armR: [53, 57, -54, 40, 0],
    footL: [0.12, 0.28, 8, 0], footR: [-0.18, -0.26, -46, 6],
    bladeL: [0, 0, 0], bladeR: [-0.88, 0.11, -0.22],
  },
  {
    t: 1,
    pelvis: [-0.02, 0.72, -0.08], turn: [12, -64, 0], spine: [6, -14, 0], head: [-17, 74, 4],
    armL: [78, 93, 38, 22, 20], armR: [73, 38, -54, 1, 0],
    footL: [0.14, 0.34, 8, 0], footR: [-0.22, -0.34, -52, 6],
    bladeL: [0, 0, 0], bladeR: [-0.91, -0.11, -0.39],
  },
];
export const SWORD_CHARGE = new Move(CHARGE);

/**
 * Up to 0.5 she throws the sword back over her head and bends like a bow. In a long fall she drifts on to 0.62.
 * From there it all comes down in the last moment, 1 is the hit (fighter.ts, plunge).
 */
const DIVE_AIR: Key[] = [
  {
    t: 0,
    pelvis: [0, 0.94, 0], turn: [2, -30, 0], spine: [4, -14, 0], head: [24, 42, 0],
    armL: [10, 52, 36, 121, 44], armR: [69, 21, -36, 95, 0],
    bladeL: [0, 0, 0], bladeR: [-0.25, 0.85, 0.3],
    legL: [56, 6, 0, 92, 25], legR: [6, 6, 0, 60, 40],
  },
  {
    t: 0.24,
    pelvis: [0, 0.94, 0], turn: [-8, -20, 0], spine: [-14, -12, 0], head: [45, 32, 0],
    armL: [99, 24, -40, 83, 53], armR: [112, -2, -23, 52, 0],
    bladeL: [0.04, 0.53, -0.85], bladeR: [0.04, 0.53, -0.85],
    legL: [66, 6, 0, 104, 30], legR: [-6, 6, 0, 92, 45],
  },
  {
    t: 0.5,
    pelvis: [0, 0.93, 0], turn: [-16, -8, 0], spine: [-24, -4, 0], head: [53, 15, 3],
    armL: [101, 5, -28, 62, 60], armR: [106, -5, -10, 53, 0],
    bladeL: [0.09, -0.5, -0.86], bladeR: [0.09, -0.5, -0.86],
    legL: [32, 6, 0, 106, 40], legR: [-22, 6, 0, 106, 50],
  },
  {
    t: 0.62,
    pelvis: [0, 0.93, 0], turn: [-20, -6, 0], spine: [-28, -2, 0], head: [56, 12, 4],
    armL: [100, 4, -27, 58, 62], armR: [102, -2, -15, 54, 0],
    bladeL: [0.09, -0.67, -0.74], bladeR: [0.09, -0.67, -0.74],
    legL: [18, 6, 0, 112, 45], legR: [-28, 6, 0, 114, 50],
  },
  {
    t: 0.82,
    pelvis: [0, 0.92, 0.04], turn: [0, 0, 0], spine: [-10, 0, 0], head: [37, 0, 0],
    armL: [107, 14, -53, 59, 48], armR: [133, -10, -15, 0, 0],
    bladeL: [-0.02, 0.93, -0.38], bladeR: [-0.02, 0.93, -0.38],
    legL: [80, 6, 0, 76, 10], legR: [-10, 6, 0, 56, 40],
  },
  {
    t: 1,
    pelvis: [0.01, 0.86, 0.08], turn: [18, 2, 0], spine: [8, 2, 0], head: [2, -4, 0],
    armL: [81, -3, -59, 40, 33], armR: [105, -3, -15, 0, 0],
    bladeL: [-0.09, 0.24, 0.97], bladeR: [-0.09, 0.24, 0.97],
    legL: [74, 6, 0, 66, 0], legR: [-14, 6, 0, 30, 45],
  },
];
export const SWORD_DIVE_AIR = new Move(DIVE_AIR);

/** 0 is the touchdown. She sinks in with the blade, comes up again and lets it roll over her right side. 1 is her stance. */
const DIVE_LAND: Key[] = [
  {
    t: 0,
    pelvis: [0.02, 0.8, 0.1], turn: [20, 2, 0], spine: [10, 2, 0], head: [-33, -6, 0],
    armL: [87, 10, -60, 71, -2], armR: [106, 2, -60, 11, -2],
    footL: [0.13, 0.46, 8, 0], footR: [-0.18, -0.36, -30, 36],
    bladeL: [-0.09, 0.24, 0.97], bladeR: [-0.09, 0.24, 0.97],
    legL: [60, 8, 0, 70, 0], legR: [0, 8, 0, 50, 30],
  },
  {
    t: 0.16,
    pelvis: [0.02, 0.72, 0.14], turn: [18, 0, 0], spine: [9, 0, 0], head: [-34, -1, 0],
    armL: [79, 22, -60, 73, -1], armR: [95, 8, -60, 39, -2],
    footL: [0.13, 0.46, 8, 0], footR: [-0.18, -0.36, -30, 44],
    bladeL: [-0.09, 0.37, 0.92], bladeR: [-0.09, 0.37, 0.92],
  },
  {
    t: 0.34,
    pelvis: [0.01, 0.7, 0.12], turn: [16, -4, 0], spine: [8, -4, 0], head: [-31, 9, 0],
    armL: [51, 28, -42, 94, -2], armR: [80, 9, -60, 55, -7],
    footL: [0.13, 0.46, 8, 0], footR: [-0.18, -0.36, -30, 46],
    bladeL: [-0.08, 0.07, 0.99], bladeR: [-0.08, 0.07, 0.99],
  },
  {
    t: 0.52,
    pelvis: [-0.01, 0.72, 0.06], turn: [12, -18, 0], spine: [8, -10, 0], head: [-24, 32, 0],
    armL: [-54, 42, 46, 72, 4], armR: [58, 27, -60, 66, -13],
    bladeL: [0, 0, 0], bladeR: [-0.52, -0.24, 0.8],
  },
  { t: 0.62, footR: [-0.16, -0.26, -42, 14] },
  {
    t: 0.7,
    pelvis: [-0.02, 0.86, 0.02], turn: [4, -36, 0], spine: [2, -4, 0], head: [-3, 42, 0],
    armL: [-24, 40, 36, 59, 8], armR: [52, 37, -60, 47, -6],
    footL: [0.12, 0.42, 7, 6],
    bladeL: [0, 0, 0], bladeR: [-0.6, 0.14, 0.72],
  },
  {
    t: 0.86,
    pelvis: [0, 0.82, 0.02], turn: [6, -34, 0], spine: [5, 2, 0], head: [-9, 34, 0],
    armL: [24, 40, 2, 31, 14], armR: [49, 45, -46, 83, -3],
    footL: [0.1, 0.25, 6, 2],
    bladeL: [0, 0, 0], bladeR: [0, 0.55, 0.84],
  },
  { t: 1, ...SWORD_READY },
];
export const SWORD_DIVE_LAND = new Move(DIVE_LAND);
/** She pulls her feet in again, one after the other. */
export const SWORD_DIVE_STEPS = { r: [[0.36, 0.62]], l: [[0.64, 0.88]] } as const;
