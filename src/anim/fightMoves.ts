import { type Key, Move } from './poser';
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

/** Gathering light: she sinks and spreads both daggers behind her like wings. Time is the charge, 1 is where the crossed slash begins. */
export const CHARGE = new Move([
  {
    t: 0,
    pelvis: [0, 0.83, -0.03], turn: [12, -22, 0], spine: [8, -4, 0], head: [-14, 30, 0],
    armL: [-43, 52, -17, 14, 12], armR: [-34, 51, 35, 60, 0],
    footL: [0.14, 0.3, 8, 0], footR: [-0.2, -0.26, -46, 8],
    bladeL: [0.66, 0.5, 0.5], bladeR: [-0.8, 0.4, 0.3],
    legL: [30, 6, 4, 42, 0], legR: [4, 10, 24, 34, 8],
  },
  {
    t: 1,
    pelvis: [0, 0.68, -0.06], turn: [22, -16, 0], spine: [12, -4, 0], head: [-36, 27, 0],
    armL: [-39, 29, 11, 1, -2], armR: [-22, 52, 37, 2, 0],
    footL: [0.2, 0.38, 10, 0], footR: [-0.26, -0.34, -48, 16],
    bladeL: [0.86, 0.24, -0.45], bladeR: [-0.86, 0.24, -0.45],
    legL: [30, 6, 4, 42, 0], legR: [4, 10, 24, 34, 8],
  },
]);

/** The dive: arched back with spread arms, folded over both points, then stretched out behind them. 0 to 1 gathers above the target, 1 to 2 falls. */
export const DIVE_AIR = new Move([
  {
    t: 0,
    pelvis: [0, 0.94, 0], turn: [-10, -8, 0], spine: [-14, -4, 0], head: [40, 8, 0],
    armL: [140, 34, -20, 24, 10], armR: [128, 40, -6, 30, 0],
    bladeL: [0.5, 0.7, -0.45], bladeR: [-0.5, 0.6, -0.55],
    legL: [70, 8, 0, 100, 30], legR: [4, 8, 0, 84, 40],
  },
  {
    t: 0.3,
    pelvis: [0, 0.96, -0.03], turn: [-20, 0, 0], spine: [-24, 0, 0], head: [58, 0, 0],
    armL: [166, 24, -20, 20, 10], armR: [164, 24, -6, 20, 0],
    bladeL: [0.3, 0.5, -0.8], bladeR: [-0.3, 0.5, -0.8],
    legL: [48, 8, 0, 116, 34], legR: [-10, 8, 0, 118, 44],
  },
  {
    t: 1,
    pelvis: [0, 0.74, 0.02], turn: [38, 0, 0], spine: [18, 0, 0], head: [-26, 0, 0],
    armL: [116, 52, -20, 0, 10], armR: [116, 52, -6, 0, 0],
    bladeL: [0.45, -0.62, 0.64], bladeR: [-0.45, -0.62, 0.64],
    legL: [92, 12, 0, 104, -10], legR: [26, 14, 10, 84, 30],
  },
  {
    t: 2,
    pelvis: [0, 0.8, 0], turn: [46, 0, 0], spine: [6, 0, 0], head: [-34, 0, 0],
    armL: [122, 34, -20, 0, 10], armR: [122, 34, -6, 0, 0],
    bladeL: [0.3, -0.84, 0.46], bladeR: [-0.3, -0.84, 0.46],
    legL: [70, 12, 0, 46, -24], legR: [-14, 14, 10, 40, 34],
  },
]);
/** Both daggers down in front of her, one knee low, torn out to the sides as she comes up, then the points roll over to the front. 0 is the touchdown, 1 back in her stance. */
export const DIVE_LAND = new Move([
  {
    t: 0,
    pelvis: [0, 0.74, 0.06], turn: [36, 0, 0], spine: [14, 0, 0], head: [-50, 0, 0],
    armL: [92, 44, -20, 0, 10], armR: [91, 44, -6, 0, 0],
    footL: [0.18, 0.38, 12, 0], footR: [-0.26, -0.34, -40, 44],
    bladeL: [0.5, -0.72, 0.48], bladeR: [-0.5, -0.72, 0.48],
    legL: [86, 8, 0, 112, 0], legR: [60, 8, 0, 120, 30],
  },
  {
    t: 0.14,
    pelvis: [0, 0.58, 0.08], turn: [34, 2, 0], spine: [18, 0, 0], head: [-50, 0, 0],
    armL: [72, 58, -20, 6, 10], armR: [72, 58, -6, 6, 0],
    bladeL: [0.72, -0.56, 0.4], bladeR: [-0.72, -0.56, 0.4],
  },
  {
    t: 0.34,
    pelvis: [0, 0.6, 0.09], turn: [22, 4, 0], spine: [6, 0, 0], head: [-30, 0, 0],
    armL: [22, 80, -20, -1, 10], armR: [18, 80, -6, 0, 0],
    footL: [0.18, 0.38, 12, 0], footR: [-0.26, -0.34, -40, 42],
    bladeL: [0.96, 0.1, -0.16], bladeR: [-0.96, 0.1, -0.16],
  },
  {
    t: 0.52,
    pelvis: [0, 0.74, 0.05], turn: [10, -4, 0], spine: [-4, 2, 0], head: [-8, 4, 0],
    armL: [-24, 62, 6, 8, 10], armR: [-34, 58, 16, 8, 0],
    bladeL: [0.8, 0.12, -0.58], bladeR: [-0.8, 0.06, -0.6],
  },
  {
    t: 0.72,
    pelvis: [0, 0.88, 0.02], turn: [4, -18, 0], spine: [4, 6, 0], head: [-6, 12, 0],
    armL: [2, 36, 18, 34, 10], armR: [-26, 40, 26, 40, 0],
    footL: [0.13, 0.28, 8, 0], footR: [-0.18, -0.26, -40, 16],
    bladeL: [0.75, -0.5, 0.42], bladeR: [-0.62, -0.5, 0.6],
  },
  {
    t: 0.86,
    pelvis: [0, 0.905, 0],
    armL: [38, 14, -8, 64, 10], armR: [2, 30, 2, 82, 0],
    bladeL: [-0.1, 0.2, 0.97], bladeR: [-0.05, 0.05, 1],
  },
  { t: 1, ...READY },
]);

/** The heel drop. At 1 the right leg is up past her head, she stretches towards 1.45 for as long as she falls, and pulls it back once more before it comes down. */
const RAISE: Key[] = [
  { t: 0, pelvis: [0, 0.93, 0], turn: [2, 10, 0], spine: [16, 0, 0], head: [-10, -6, 0], armL: [70, 40, 0, 50, 0], armR: [-10, 44, 0, 60, 0], legL: [6, 6, 0, 40, 24], legR: [96, 8, 0, 86, 10] },
  { t: 1, pelvis: [0, 0.97, 0.02], turn: [-14, 28, 6], spine: [14, -18, 3], head: [2, -9, -6], armL: [79, 41, 0, 26, 0], armR: [-53, 27, 0, 24, 0], legL: [-4, 5, 4, 16, 38], legR: [160, 41, -22, 4, -14] },
  { t: 1.45, pelvis: [0, 0.98, 0], turn: [-20, 32, 8], spine: [15, -21, 6], head: [9, -8, -7], armL: [64, 57, 0, 16, 0], armR: [-54, 43, 0, 18, 0], legL: [-20, 8, 8, 62, 42], legR: [165, 36, -31, 4, -20] },
  { t: 1.56, pelvis: [0, 1, -0.02], turn: [-26, 30, 8], spine: [12, -19, 8], head: [16, -6, -6], armL: [69, 66, 0, 20, 0], armR: [-78, 59, 0, 22, 0], legL: [-30, 8, 8, 78, 44], legR: [166, 29, -30, 14, -22] },
];
/** At 2 the heel is on the ground. */
export const DROP_AIR = new Move([
  ...RAISE,
  { t: 1.78, pelvis: [0, 0.92, 0.02], turn: [2, 14, 3], spine: [7, -8, -3], head: [-9, -6, -1], armL: [82, 38, 0, 26, 0], armR: [-92, 59, 0, 30, 0], legL: [14, 8, 4, 64, 34], legR: [95, 21, 2, 2, -22] },
  { t: 2, pelvis: [0, 0.72, -0.02], turn: [22, 6, 0], spine: [8, -3, -3], head: [-30, -3, 0], armL: [-24, 50, 0, 30, 0], armR: [-46, 44, 0, 20, 0], legL: [52, 10, 4, 112, 30], legR: [68, 6, 4, 6, -16] },
]);
/** The same onto somebody: at 2 she is down on her left leg, and the heel lies on their shoulder. */
export const DROP_ONTO = new Move([
  ...RAISE,
  { t: 1.78, pelvis: [0, 0.94, 0], turn: [-12, 26, 5], spine: [17, -18, 0], head: [-4, -7, -3], armL: [103, 33, 0, 26, 0], armR: [-81, 59, 0, 24, 0], legL: [4, 8, 6, 60, 34], legR: [145, 30, -14, 4, -22] },
  { t: 2, pelvis: [0, 0.83, 0], turn: [-6, 20, 2], spine: [24, -11, -3], head: [-18, -9, -2], armL: [59, 45, 0, 36, 0], armR: [-77, 51, 0, 20, 0], legL: [44, 10, 6, 84, 24], legR: [130, 21, -13, 4, -18] },
]);
/** Folded over that leg, the other knee low, and up out of it. */
const FOLD: Key[] = [
  { t: 0.22, pelvis: [0, 0.55, 0.06], turn: [30, 10, 2], spine: [14, -3, -7], head: [-44, -5, 0], armL: [10, 52, 0, 40, 0], armR: [-62, 38, 0, 14, 0], legL: [60, 10, 4, 120, 30], legR: [70, 4, 0, 70, 0], footL: [0.15, -0.3, 12, 52], footR: [-0.1, 0.54, -4, 0] },
  { t: 0.52, pelvis: [0, 0.66, 0.06], turn: [24, -4, 0], spine: [14, 2, 0], head: [-26, 2, 0], armL: [44, 38, -10, 56, 8], armR: [-10, 40, -8, 60, 6], footL: [0.14, -0.2, 10, 34], footR: [-0.12, 0.42, -10, 0] },
  { t: 1, ...READY_HANDS },
];
/** 0 is the touchdown, 1 back in her stance. */
export const DROP_LAND = new Move([
  { t: 0, pelvis: [0, 0.7, -0.02], turn: [22, 6, 0], spine: [8, -3, -3], head: [-30, -3, 0], armL: [-24, 50, 0, 30, 0], armR: [-46, 44, 0, 20, 0], legL: [52, 10, 4, 112, 30], legR: [60, 4, 0, 30, 0], footL: [0.15, -0.3, 12, 46], footR: [-0.1, 0.54, -4, 0] },
  ...FOLD,
]);
/** From the shoulder all the way through to the ground. */
export const DROP_ONTO_LAND = new Move([
  { t: 0, pelvis: [0, 0.83, 0], turn: [-6, 20, 2], spine: [24, -11, -3], head: [-18, -9, -2], armL: [59, 45, 0, 36, 0], armR: [-77, 51, 0, 20, 0], legL: [44, 10, 6, 84, 24], legR: [130, 21, -13, 4, -18], footL: [0.15, -0.3, 12, 30], footR: [-0.1, 0.54, -4, 0] },
  ...FOLD,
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
