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
    pelvis: [-0.02, 0.72, -0.08], turn: [12, -64, 0], spine: [6, -14, 0], head: [-14, 69, 2],
    armL: [15, 65, 38, 52, 20], armR: [50, 52, -35, 47, 0],
    footL: [0.14, 0.34, 8, 0], footR: [-0.22, -0.34, -52, 6],
    bladeL: [0, 0, 0], bladeR: [-0.92, -0.1, -0.37],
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
    pelvis: [0, 0.94, 0], turn: [2, -30, 0], spine: [4, -14, 0], head: [25, 47, 0],
    armL: [70, 103, -61, 117, 23], armR: [70, 21, -37, 95, 0],
    bladeL: [0, 0, 0], bladeR: [-0.25, 0.85, 0.3],
    legL: [56, 6, 0, 92, 25], legR: [6, 6, 0, 60, 40],
  },
  {
    t: 0.24,
    pelvis: [0, 0.94, 0], turn: [-8, -20, 0], spine: [-14, -12, 0], head: [46, 22, 0],
    armL: [111, 34, -60, 79, 27], armR: [112, -2, -24, 52, 0],
    bladeL: [0.04, 0.53, -0.85], bladeR: [0.04, 0.53, -0.85],
    legL: [66, 6, 0, 104, 30], legR: [-6, 6, 0, 92, 45],
  },
  {
    t: 0.5,
    pelvis: [0, 0.93, 0], turn: [-12, -8, 0], spine: [-16, -4, 0], head: [47, 27, 2],
    armL: [97, -8, -12, 52, 27], armR: [110, 1, -23, 41, 0],
    bladeL: [0.34, -0.2, -0.92], bladeR: [0.34, -0.2, -0.92],
    legL: [36, 6, 0, 108, 40], legR: [-18, 6, 0, 108, 50],
  },
  {
    t: 0.62,
    pelvis: [0, 0.93, 0], turn: [-15, -6, 0], spine: [-19, -2, 0], head: [47, 47, 2],
    armL: [98, -13, -8, 48, 24], armR: [109, 6, -28, 44, 0],
    bladeL: [0.36, -0.4, -0.84], bladeR: [0.36, -0.4, -0.84],
    legL: [16, 6, 0, 122, 45], legR: [-30, 6, 0, 126, 50],
  },
  {
    t: 0.82,
    pelvis: [0, 0.92, 0.04], turn: [0, 0, 0], spine: [-10, 0, 0], head: [37, 0, 0],
    armL: [108, 12, -51, 46, 13], armR: [132, -9, -44, 3, -10],
    bladeL: [-0.02, 0.93, -0.38], bladeR: [-0.02, 0.93, -0.38],
    legL: [80, 6, 0, 76, 10], legR: [-10, 6, 0, 56, 40],
  },
  {
    t: 1,
    pelvis: [0.01, 0.86, 0.08], turn: [18, 2, 0], spine: [8, 2, 0], head: [3, -8, 0],
    armL: [124, -13, -60, 25, 5], armR: [126, 13, -53, 43, -19],
    bladeL: [-0.06, 0.5, 0.86], bladeR: [-0.06, 0.5, 0.86],
    legL: [74, 6, 0, 66, 0], legR: [-14, 6, 0, 30, 45],
  },
];
export const SWORD_DIVE_AIR = new Move(DIVE_AIR);

/** 0 is the touchdown. She sinks in with the blade, comes up again and lets it roll over her right side. 1 is her stance. */
const DIVE_LAND: Key[] = [
  {
    t: 0,
    pelvis: [0.02, 0.82, 0.1], turn: [18, 2, 0], spine: [8, 2, 0], head: [-27, -15, 0],
    armL: [112, 16, -60, 72, -28], armR: [126, 13, -60, 37, -25],
    footL: [0.13, 0.46, 8, 0], footR: [-0.18, -0.36, -30, 36],
    bladeL: [-0.06, 0.42, 0.91], bladeR: [-0.06, 0.42, 0.91],
    legL: [60, 8, 0, 70, 0], legR: [0, 8, 0, 50, 30],
  },
  {
    t: 0.12,
    pelvis: [0.02, 0.72, 0.13], turn: [8, 0, 0], spine: [0, 0, 0], head: [-32, -6, 0],
    armL: [66, 16, -60, 61, -16], armR: [88, -6, -60, 3, -22],
    footL: [0.13, 0.46, 8, 0], footR: [-0.18, -0.36, -30, 44],
    bladeL: [-0.06, 0.36, 0.93], bladeR: [-0.06, 0.36, 0.93],
  },
  {
    t: 0.32,
    pelvis: [0.01, 0.7, 0.12], turn: [9, -4, 0], spine: [3, -4, 0], head: [-37, 6, 0],
    armL: [46, 21, -44, 73, -7], armR: [79, -11, -60, 3, -20],
    footL: [0.13, 0.46, 8, 0], footR: [-0.18, -0.36, -30, 46],
    bladeL: [-0.12, 0.06, 0.99], bladeR: [-0.12, 0.06, 0.99],
  },
  {
    t: 0.52,
    pelvis: [-0.01, 0.72, 0.06], turn: [12, -18, 0], spine: [8, -10, 0], head: [-21, 49, 0],
    armL: [-54, 41, 46, 72, -1], armR: [58, 27, -60, 66, -13],
    bladeL: [0, 0, 0], bladeR: [-0.52, -0.24, 0.8],
  },
  { t: 0.62, footR: [-0.16, -0.26, -42, 14] },
  {
    t: 0.7,
    pelvis: [-0.02, 0.86, 0.02], turn: [4, -36, 0], spine: [2, -4, 0], head: [-2, 51, 0],
    armL: [-24, 40, 36, 59, 2], armR: [52, 37, -60, 47, -6],
    footL: [0.12, 0.42, 7, 6],
    bladeL: [0, 0, 0], bladeR: [-0.6, 0.14, 0.72],
  },
  {
    t: 0.86,
    pelvis: [0, 0.82, 0.02], turn: [6, -34, 0], spine: [5, 2, 0], head: [-8, 44, 0],
    armL: [24, 40, 2, 31, 12], armR: [49, 45, -46, 83, -3],
    footL: [0.1, 0.25, 6, 2],
    bladeL: [0, 0, 0], bladeR: [0, 0.55, 0.84],
  },
  { t: 1, ...SWORD_READY },
];
export const SWORD_DIVE_LAND = new Move(DIVE_LAND);
/** She pulls her feet in again, one after the other. */
export const SWORD_DIVE_STEPS = { r: [[0.36, 0.62]], l: [[0.64, 0.88]] } as const;
