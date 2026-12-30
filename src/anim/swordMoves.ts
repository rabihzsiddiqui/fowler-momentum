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
 * High in the air with the sword over her head in both hands, then down blade first. 1 is the hit.
 * The fall throws her arms up and together (body.ts), so the last keys hold them lower and further apart.
 */
const DIVE_AIR: Key[] = [
  {
    t: 0,
    pelvis: [0, 0.94, 0], turn: [-8, -16, 0], spine: [-12, -10, 0], head: [35, 26, 0],
    armL: [94, 38, -60, 100, 20], armR: [89, 0, -1, 94, 0],
    bladeL: [0, 0, 0], bladeR: [-0.1, 0.06, -1],
    legL: [56, 6, 0, 96, 25], legR: [6, 6, 0, 84, 40],
  },
  {
    t: 0.26,
    pelvis: [0, 0.94, 0], turn: [-16, -12, 0], spine: [-20, -8, 0], head: [50, 23, 3],
    armL: [101, 10, -61, 48, 18], armR: [102, -9, -4, 35, 0],
    bladeL: [-0.28, 0.51, -0.81], bladeR: [-0.28, 0.5, -0.8],
    legL: [40, 6, 0, 92, 30], legR: [-20, 6, 0, 78, 45],
  },
  {
    t: 0.5,
    pelvis: [0, 0.93, 0.01], turn: [-8, -8, 0], spine: [-13, -4, 0], head: [45, 12, 0],
    armL: [100, 8, -61, 65, 13], armR: [110, 7, -50, 40, 0],
    bladeL: [-0.36, 0.93, -0.06], bladeR: [-0.36, 0.93, -0.06],
    legL: [48, 6, 0, 86, 22], legR: [-22, 6, 0, 68, 45],
  },
  {
    t: 0.72,
    pelvis: [0, 0.9, 0.03], turn: [3, -3, 0], spine: [-4, 0, 0], head: [26, 3, 0],
    armL: [106, 13, -60, 89, -15], armR: [108, 31, -59, 72, -22],
    bladeL: [0.16, 0.54, 0.74], bladeR: [-0.46, 0.48, 0.69],
    legL: [60, 6, 0, 80, 12], legR: [-21, 6, 0, 52, 45],
  },
  {
    t: 0.9,
    pelvis: [0, 0.84, 0.06], turn: [15, 2, 0], spine: [4, 5, 0], head: [7, -7, 0],
    armL: [112, -2, -60, 80, -36], armR: [96, 54, -55, 84, -50],
    bladeL: [0.1, 0, 0.96], bladeR: [-0.31, -0.27, 0.91],
    legL: [71, 6, 0, 74, 4], legR: [-17, 6, 0, 34, 45],
  },
  {
    t: 1,
    pelvis: [0, 0.8, 0.08], turn: [22, 4, 0], spine: [8, 8, 0], head: [-5, -13, 0],
    armL: [109, -23, -60, 62, -40], armR: [82, 64, -44, 81, -70],
    bladeL: [0.12, -0.45, 0.86], bladeR: [-0.11, -0.71, 0.69],
    legL: [76, 6, 0, 70, 0], legR: [-14, 6, 0, 24, 45],
  },
];
export const SWORD_DIVE_AIR = new Move(DIVE_AIR);

/** 0 is the touchdown: deep, the point just above the floor. 1 is back in her stance. */
const DIVE_LAND: Key[] = [
  {
    t: 0,
    pelvis: [0.02, 0.8, 0.08], turn: [10, 8, 0], spine: [4, 8, 0], head: [-39, -17, 0],
    armL: [73, -37, -31, 14, 20], armR: [95, 14, -35, 11, 0],
    footL: [0.13, 0.42, 8, 0], footR: [-0.17, -0.34, -30, 36],
    bladeL: [0.06, 0.02, 0.98], bladeR: [0.06, 0.02, 0.98],
    legL: [60, 8, 0, 70, 0], legR: [0, 8, 0, 50, 30],
  },
  {
    t: 0.32,
    pelvis: [0.02, 0.7, 0.1], turn: [15, 10, 0], spine: [7, 8, 0], head: [-37, -21, 0],
    armL: [67, -40, -28, 14, 20], armR: [79, 35, -54, 51, 18],
    footL: [0.13, 0.42, 8, 0], footR: [-0.17, -0.34, -30, 36],
    bladeL: [0.05, -0.36, 0.92], bladeR: [-0.59, -0.33, 0.72],
  },
  {
    t: 0.62,
    pelvis: [0.02, 0.72, 0.08], turn: [13, 0, 0], spine: [7, 6, 0], head: [-23, -7, 0],
    armL: [-50, 49, 49, 93, 20], armR: [68, 37, -59, 59, 27],
    footL: [0.12, 0.38, 8, 0], footR: [-0.17, -0.31, -34, 28],
    bladeL: [0, 0, 0], bladeR: [-0.49, -0.27, 0.83],
  },
  { t: 1, ...SWORD_READY },
];
export const SWORD_DIVE_LAND = new Move(DIVE_LAND);
