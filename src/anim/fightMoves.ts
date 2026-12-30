import { Move } from './poser';
import { READY, READY_HANDS } from './strikes/stance';

/** Key poses of the fight outside of her strikes: stances, charge, dive, dodges, hits, getting up. */
export const STANCE = new Move([{ t: 0, ...READY }]);
export const STANCE_HANDS = new Move([{ t: 0, ...READY_HANDS }]);

/** Daggers crossed in front of her, behind the ward. */
export const GUARD = new Move([
  {
    t: 0,
    ...READY,
    pelvis: [0, 0.83, -0.02], turn: [10, -10, 0], spine: [12, 4, 0], head: [-14, 6, 0],
    armL: [72, -4, -44, 84, 0], armR: [66, -6, -44, 90, 0],
    bladeL: [-0.62, 0.74, 0.3], bladeR: [0.62, 0.74, 0.34],
    footL: [0.14, 0.26, 10, 0], footR: [-0.18, -0.2, -34, 4],
  },
]);

/** Gathering light: coiled low, both daggers drawn back. Time is the charge. */
export const CHARGE = new Move([
  {
    t: 0,
    ...READY,
    pelvis: [0, 0.84, -0.03], turn: [8, -34, 0], spine: [8, -8, 0], head: [-10, 40, 0],
    armL: [40, 34, -20, 84, 0], armR: [-18, 38, 0, 70, 0], bladeL: [0.25, 0.5, 0.8], bladeR: [-0.35, 0.2, 0.9],
  },
  {
    t: 1,
    ...READY,
    pelvis: [-0.02, 0.76, -0.06], turn: [16, -46, 0], spine: [12, -14, 0], head: [-18, 58, 0],
    armL: [26, 52, -10, 66, 0], armR: [-38, 50, 0, 48, 0], bladeL: [0.7, 0.25, 0.65], bladeR: [-0.75, 0.1, -0.65],
    footL: [0.14, 0.3, 8, 0], footR: [-0.2, -0.28, -48, 6],
  },
]);

/** The dive. 0 to 1 gathers above the target, then holds. */
export const DIVE_AIR = new Move([
  {
    t: 0,
    pelvis: [0, 0.94, 0], turn: [-6, 0, 0], spine: [-10, 0, 0], head: [6, 0, 0],
    armL: [150, 24, 0, 84, 0], armR: [150, 24, 0, 84, 0], legL: [78, 6, 0, 104, 25], legR: [48, 6, 0, 108, 30],
    bladeL: [-0.2, 0.8, -0.5], bladeR: [0.2, 0.8, -0.5],
  },
  {
    t: 1,
    pelvis: [0, 0.94, 0], turn: [46, 0, 0], spine: [10, 0, 0], head: [-34, 0, 0],
    armL: [116, -4, -10, 12, 0], armR: [116, -4, -10, 12, 0], legL: [44, 6, 0, 88, 35], legR: [12, 6, 0, 82, 40],
    bladeL: [-0.08, -0.75, 0.65], bladeR: [0.08, -0.75, 0.65],
  },
]);
/** 0 is the touchdown, 1 back in her stance. */
export const DIVE_LAND = new Move([
  {
    t: 0,
    pelvis: [0, 0.5, 0.02], turn: [44, 0, 0], spine: [28, 0, 0], head: [-46, 0, 0],
    armL: [62, 0, -10, 18, 0], armR: [62, 0, -10, 18, 0], footL: [0.15, 0.26, 10, 0], footR: [-0.17, -0.2, -20, 40],
    bladeL: [-0.1, -0.85, 0.5], bladeR: [0.1, -0.85, 0.5], legL: [86, 8, 0, 112, 0], legR: [60, 8, 0, 120, 30],
  },
  {
    t: 0.45,
    pelvis: [0, 0.52, 0], turn: [38, 0, 0], spine: [26, 0, 0], head: [-44, 0, 0],
    armL: [56, 4, -10, 24, 0], armR: [56, 4, -10, 24, 0], bladeL: [-0.15, -0.8, 0.6], bladeR: [0.15, -0.8, 0.6],
    footL: [0.15, 0.26, 10, 0], footR: [-0.17, -0.2, -24, 36],
  },
  { t: 1, ...READY },
]);

/** Side hop to her left, low and leaning into it. */
export const HOP_SIDE = new Move([
  {
    t: 0,
    pelvis: [0.02, 0.76, 0], turn: [14, -14, 12], spine: [12, 4, 4], head: [-16, 10, -8],
    armL: [44, 30, -10, 70, 0], armR: [20, 36, -10, 80, 0], legL: [44, 22, 0, 70, 10], legR: [26, 26, 0, 58, 30],
    bladeL: [0.2, 0.55, 0.8], bladeR: [-0.2, 0.5, 0.85],
  },
  {
    t: 0.45,
    pelvis: [0, 0.86, 0], turn: [10, -18, 20], spine: [10, 6, 2], head: [-14, 12, -18],
    armL: [38, 52, -10, 60, 0], armR: [30, 54, -10, 60, 0], legL: [58, 20, 0, 88, 20], legR: [40, 14, 0, 82, 30],
    bladeL: [0.3, 0.6, 0.75], bladeR: [-0.3, 0.6, 0.75],
  },
  {
    t: 1,
    pelvis: [-0.02, 0.76, 0], turn: [14, -22, -6], spine: [14, 8, -4], head: [-16, 14, 6],
    armL: [50, 34, -10, 74, 0], armR: [18, 36, -10, 88, 0], legL: [44, 24, 0, 62, 5], legR: [22, 8, 0, 66, 20],
    bladeL: [-0.2, 0.6, 0.75], bladeR: [0.1, 0.45, 0.9],
  },
]);

/** Backwards over her own shoulders. */
export const BACKFLIP = new Move([
  {
    t: 0,
    pelvis: [0, 0.78, -0.02], turn: [-4, -8, 0], spine: [-6, 0, 0], head: [-10, 6, 0],
    armL: [70, 16, 0, 40, 0], armR: [70, 16, 0, 40, 0], legL: [36, 4, 0, 66, 10], legR: [22, 4, 0, 62, 20],
    bladeL: [0, 0.6, 0.8], bladeR: [0, 0.6, 0.8],
  },
  {
    t: 0.22,
    pelvis: [0, 0.92, 0], turn: [-56, 0, 0], spine: [-22, 0, 0], head: [-26, 0, 0],
    armL: [150, 16, 0, 24, 0], armR: [150, 16, 0, 24, 0], legL: [22, 4, 0, 40, 25], legR: [10, 4, 0, 34, 30], bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 0.5,
    pelvis: [0, 0.96, 0], turn: [-186, 0, 0], spine: [4, 0, 0], head: [-10, 0, 0],
    armL: [120, 24, 0, 50, 0], armR: [120, 24, 0, 50, 0], legL: [92, 4, 0, 96, 30], legR: [84, 4, 0, 100, 30],
  },
  {
    t: 0.76,
    pelvis: [0, 0.9, 0], turn: [-300, 0, 0], spine: [22, 0, 0], head: [-6, 0, 0],
    armL: [80, 30, 0, 50, 0], armR: [80, 30, 0, 50, 0], legL: [84, 6, 0, 72, 10], legR: [70, 6, 0, 76, 10], bladeL: [0, 0, 0], bladeR: [0, 0, 0],
  },
  {
    t: 1,
    pelvis: [0, 0.76, 0], turn: [-342, -12, 0], spine: [18, 4, 0], head: [-24, 8, 0],
    armL: [56, 26, -10, 70, 0], armR: [28, 34, -10, 84, 0], legL: [52, 8, 0, 74, 0], legR: [24, 8, 0, 72, 14], bladeL: [-0.2, 0.6, 0.75], bladeR: [0.1, 0.45, 0.9],
  },
]);

/** Thrown off balance. 0 is the blow, 1 the way back into the stance. */
export const FLINCH = new Move([
  {
    t: 0,
    ...READY,
    pelvis: [0, 0.86, -0.1], turn: [-10, -12, 0], spine: [16, -4, 0], head: [10, 4, 0],
    armL: [36, 34, -10, 62, 0], armR: [14, 40, -6, 66, 0], bladeL: [0.2, 0.3, 0.9], bladeR: [-0.3, 0.2, 0.9],
    footL: [0.12, 0.14, 10, 10], footR: [-0.18, -0.34, -36, 0],
  },
  { t: 1, ...READY },
]);

/** After the ward has broken: reeling, arms dragged down, head hanging. Time runs once from 0 to 1. */
export const STAGGER = new Move([
  {
    t: 0,
    ...READY,
    pelvis: [0, 0.86, -0.16], turn: [-20, -10, 4], spine: [-14, 0, 0], head: [-18, 0, 0],
    armL: [60, 70, 0, 40, 0], armR: [56, 74, 0, 40, 0], bladeL: [0.7, 0.4, 0.5], bladeR: [-0.7, 0.4, 0.5],
    footL: [0.14, 0.1, 10, 14], footR: [-0.18, -0.4, -34, 0],
  },
  {
    t: 0.35,
    pelvis: [0.05, 0.8, -0.06], turn: [14, 8, 8], spine: [30, 6, 6], head: [26, 8, 6],
    armL: [6, 16, 0, 30, 0], armR: [12, 14, 0, 26, 0], bladeL: [0, 0, 0], bladeR: [0, 0, 0],
    footL: [0.18, 0.14, 12, 0], footR: [-0.2, -0.24, -30, 10],
  },
  {
    t: 0.72,
    pelvis: [-0.05, 0.78, -0.02], turn: [18, -14, -8], spine: [32, -4, -6], head: [22, -6, -8],
    armL: [14, 12, 0, 30, 0], armR: [4, 18, 0, 26, 0], bladeL: [0, 0, 0], bladeR: [0, 0, 0],
    footL: [0.18, 0.14, 12, 6], footR: [-0.2, -0.24, -30, 0],
  },
  { t: 1, ...READY },
]);

/** What the muscles of a limp body still pull towards, on her back and on her front. */
export const LIE_BACK = new Move([
  {
    t: 0,
    pelvis: [0, 0.13, 0], turn: [-88, 4, 0], spine: [2, 4, 2], head: [6, 14, 0],
    armL: [18, 52, 0, 34, 0], armR: [30, 66, -20, 52, 0], legL: [22, 12, 14, 34, 20], legR: [6, 10, 18, 12, 24],
  },
]);
export const LIE_FRONT = new Move([
  {
    t: 0,
    pelvis: [0, 0.14, 0], turn: [86, 0, 0], spine: [-4, 0, 0], head: [-14, 30, 0],
    armL: [96, 50, 0, 70, 0], armR: [36, 40, 0, 40, 0], legL: [4, 10, 10, 14, 40], legR: [30, 22, 20, 46, 40],
  },
]);

/** From her back: rocks up over one hip, plants a hand, stands. */
export const RISE_BACK = new Move([
  { t: 0, pelvis: [0, 0.14, 0], turn: [-80, 4, 0], spine: [8, 4, 2], head: [14, 8, 0], armL: [14, 48, 0, 30, 0], armR: [16, 52, 0, 40, 0], legL: [34, 10, 8, 60, 10], legR: [12, 8, 10, 24, 20] },
  { t: 0.3, pelvis: [0, 0.17, -0.02], turn: [-40, 14, -10], spine: [34, 10, -6], head: [12, 0, 6], armL: [54, 20, 0, 30, 0], armR: [-44, 26, 0, 14, 0], legL: [78, 10, 6, 108, 0], legR: [52, 18, 10, 104, 10] },
  { t: 0.62, pelvis: [0, 0.44, 0.02], turn: [30, 8, -6], spine: [30, 6, -4], head: [-20, 0, 4], armL: [50, 14, 0, 50, 0], armR: [-6, 24, 0, 18, 0], legL: [96, 8, 6, 100, 0], legR: [58, 14, 10, 128, 30] },
  { t: 1, pelvis: [0, 0.86, 0], turn: [12, -14, 0], spine: [12, 6, 0], head: [-12, 10, 0], armL: [44, 12, -14, 66, 0], armR: [16, 24, -6, 74, 0], legL: [32, 7, 4, 44, 0], legR: [0, 10, 20, 34, 12] },
]);
/** From her front: presses up and brings a knee under. */
export const RISE_FRONT = new Move([
  { t: 0, pelvis: [0, 0.15, 0], turn: [84, 0, 0], spine: [-6, 0, 0], head: [-14, 12, 0], armL: [70, 40, 0, 100, 0], armR: [66, 40, 0, 100, 0], legL: [6, 8, 6, 20, 40], legR: [18, 14, 10, 34, 40] },
  { t: 0.32, pelvis: [0, 0.3, -0.04], turn: [64, 0, 0], spine: [-4, 0, 0], head: [-34, 0, 0], armL: [70, 14, 0, 26, 0], armR: [70, 14, 0, 26, 0], legL: [60, 8, 0, 112, 40], legR: [4, 8, 6, 50, 40] },
  { t: 0.64, pelvis: [0, 0.48, 0], turn: [40, 4, 0], spine: [22, 0, 0], head: [-34, 0, 0], armL: [44, 14, 0, 40, 0], armR: [30, 16, 0, 40, 0], legL: [100, 8, 4, 108, 0], legR: [34, 10, 6, 116, 36] },
  { t: 1, pelvis: [0, 0.86, 0], turn: [14, -14, 0], spine: [12, 6, 0], head: [-12, 10, 0], armL: [44, 12, -14, 66, 0], armR: [16, 24, -6, 74, 0], legL: [32, 7, 4, 44, 0], legR: [0, 10, 20, 34, 12] },
]);
