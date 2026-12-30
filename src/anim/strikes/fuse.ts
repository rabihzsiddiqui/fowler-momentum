import { type Key, Move } from '../poser';
import { READY, SWORD_READY } from './stance';

/** Standing, two daggers into one sword. She coils, leaps into a full turn with her arms open like wings, the blades meet over her head, and she lands in a cut with the sword. */
const WHIRL: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.2,
    pelvis: [-0.05, 0.74, -0.06], turn: [12, -62, 0], spine: [12, -18, 0], head: [-14, 60, 0],
    armL: [66, -13, -60, 77, 19], armR: [-33, 56, -6, 14, 1],
    footL: [0.1, 0.24, 6, 14], footR: [-0.16, -0.22, -44, 0],
    bladeL: [-0.57, -0.1, -0.7], bladeR: [0.5, -0.3, -0.82],
  },
  {
    t: 0.36,
    pelvis: [0, 1.02, 0], turn: [2, 40, 0], spine: [-2, 14, 0], head: [-6, 10, 0],
    armL: [145, 79, -53, 4, 19], armR: [128, 93, 15, 15, 1],
    bladeL: [0.56, 0.3, -0.77], bladeR: [-0.64, 0.28, 0.71],
    legL: [38, 8, 0, 78, 30], legR: [-4, 8, 0, 30, 45],
  },
  {
    t: 0.44,
    pelvis: [0, 1.12, 0], turn: [-4, 120, 0], spine: [-8, 8, 0], head: [-14, 0, 0],
    armL: [131, 60, -60, 41, 19], armR: [115, 66, -41, 54, 1],
    bladeL: [-0.31, 0.86, -0.39], bladeR: [0.31, 0.86, 0.39],
    legL: [38, 8, 0, 78, 30], legR: [-4, 8, 0, 30, 45],
  },
  {
    t: 0.52,
    pelvis: [0, 1.16, 0], turn: [-4, 190, 0], spine: [-12, 4, 0], head: [-22, 0, 0],
    armL: [135, -12, -58, 0, 19], armR: [135, -8, -41, 0, 1],
    bladeL: [-0.06, 1, -0.04], bladeR: [0.04, 1, -0.06],
    legL: [38, 8, 0, 78, 30], legR: [-4, 8, 0, 30, 45],
  },
  {
    t: 0.68,
    pelvis: [0, 1.1, 0.02], turn: [-4, 290, 0], spine: [-16, -10, 0], head: [-4, 10, 0],
    armL: [135, -1, -60, 54, 19], armR: [133, 23, -60, 56, 1],
    bladeL: [0, 0, 0], bladeR: [0.61, 0.75, -0.31],
    legL: [30, 6, 0, 40, 20], legR: [-8, 10, 0, 40, 40],
  },
  {
    t: 0.84,
    pelvis: [0.02, 0.9, 0.08], turn: [8, 334, 0], spine: [10, -4, 0], head: [-10, 30, 0],
    armL: [83, 39, -43, 91, 19], armR: [92, 52, -60, 75, -3],
    footL: [0.12, 0.3, 6, 0], footR: [-0.18, -0.26, -44, 20],
    bladeL: [0, 0, 0], bladeR: [-0.53, 0.45, 0.71],
    legL: [30, 6, 0, 30, 10], legR: [-4, 10, 0, 34, 30],
  },
  {
    t: 0.98,
    pelvis: [0.04, 0.7, 0.1], turn: [16, 318, 0], spine: [18, -24, 0], head: [-20, 50, 0],
    armL: [-72, 51, -60, -2, 35], armR: [58, 54, -57, 62, -19],
    footL: [0.12, 0.3, 6, 0], footR: [-0.18, -0.26, -44, 26],
    bladeL: [0, 0, 0], bladeR: [-0.9, -0.42, 0.11],
  },
  {
    t: 1.12,
    pelvis: [0.03, 0.68, 0.06], turn: [12, 308, 0], spine: [12, -30, 0], head: [-14, 62, 0],
    armL: [-88, 43, -34, -12, 70], armR: [14, 76, -60, 0, -9],
    footL: [0.12, 0.3, 6, 0], footR: [-0.18, -0.26, -44, 20],
    bladeL: [0, 0, 0], bladeR: [-0.14, -0.05, -0.99],
  },
  {
    t: 1.3,
    pelvis: [0, 0.8, 0.02], turn: [6, 318, 0], spine: [6, -10, 0], head: [-6, 44, 0],
    armL: [-38, 44, 37, 84, 70], armR: [-24, 41, 76, 106, 34],
    footL: [0.1, 0.24, 6, 0], footR: [-0.16, -0.24, -44, 8],
    bladeL: [0, 0, 0], bladeR: [-0.31, 0.8, -0.48],
  },
  { t: 1.5, ...SWORD_READY, turn: [4, 328, 0] },
];
export const JOIN = new Move(WHIRL);
/** Between these two moments of it she is in the air. */
export const AIR = [0.26, 0.86] as const;

/** The same on the run or in a jump, where her legs have other things to do. All of it is in her chest and arms. */
const SWOOP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.2,
    pelvis: [0, 0.9, 0], turn: [0, 0, 0], spine: [16, -34, -6], head: [-10, 28, 4],
    armL: [60, -18, -60, 45, 10], armR: [-28, 35, -7, 0, 1],
    bladeL: [-0.87, -0.2, -0.23], bladeR: [0, -0.4, -0.9],
  },
  {
    t: 0.36,
    pelvis: [0, 0.92, 0], turn: [0, 0, 0], spine: [-4, 18, 2], head: [-4, -10, 0],
    armL: [176, 82, -39, 7, 10], armR: [1, 93, -10, -5, 1],
    bladeL: [0.86, 0.2, -0.44], bladeR: [-0.97, 0.1, 0.1],
  },
  {
    t: 0.44,
    pelvis: [0, 0.93, 0], turn: [0, 0, 0], spine: [-14, 12, 0], head: [-6, -6, 0],
    armL: [158, 44, -38, 0, 10], armR: [157, 49, -10, 0, 1],
    bladeL: [0.58, 0.8, -0.17], bladeR: [-0.6, 0.8, 0.08],
  },
  {
    t: 0.52,
    pelvis: [0, 0.94, 0], turn: [0, 0, 0], spine: [-18, 4, 0], head: [-10, 0, 0],
    armL: [142, -10, -33, -1, 11], armR: [141, -9, -8, -1, 1],
    bladeL: [0.05, 1, 0.05], bladeR: [-0.05, 1, 0.05],
  },
  {
    t: 0.68,
    pelvis: [0, 0.93, 0], turn: [0, 0, 0], spine: [-18, 10, 4], head: [4, -6, 0],
    armL: [146, -5, -60, 56, 11], armR: [135, 30, -45, 68, 1],
    bladeL: [0, 0, 0], bladeR: [-0.32, 0.72, -0.63],
  },
  {
    t: 0.84,
    pelvis: [0, 0.9, 0], turn: [0, 0, 0], spine: [14, -8, -2], head: [-10, 8, 0],
    armL: [69, 44, -40, 75, 11], armR: [86, 36, -60, 53, 1],
    bladeL: [0, 0, 0], bladeR: [-0.2, 0.4, 0.88],
  },
  {
    t: 0.98,
    pelvis: [0, 0.88, 0], turn: [0, 0, 0], spine: [26, -34, -6], head: [-18, 28, 4],
    armL: [-68, 42, 56, 53, 11], armR: [39, 44, -60, -1, 1],
    bladeL: [0, 0, 0], bladeR: [-0.83, -0.45, 0.23],
  },
  {
    t: 1.14,
    pelvis: [0, 0.9, 0], turn: [0, 0, 0], spine: [14, -40, -4], head: [-8, 34, 4],
    armL: [-67, 62, 46, 10, 7], armR: [-34, 57, -60, -1, 7],
    bladeL: [0, 0, 0], bladeR: [-0.53, 0.05, -0.84],
  },
  {
    t: 1.32,
    pelvis: [0, 0.9, 0], turn: [0, 0, 0], spine: [6, -16, 0], head: [-4, 14, 0],
    armL: [-21, 37, 26, 53, 7], armR: [-36, 32, 59, 90, 23],
    bladeL: [0, 0, 0], bladeR: [-0.51, 0.8, 0.01],
  },
  { t: 1.5, ...SWORD_READY },
];
export const JOIN_MOVING = new Move(SWOOP);

/** One sword into two daggers. She gathers it in front of her and tears it open with a step forward. */
const RIP: Key[] = [
  { t: 0, ...SWORD_READY },
  {
    t: 0.18,
    pelvis: [-0.05, 0.74, -0.14], turn: [12, -52, 0], spine: [14, -12, 0], head: [-16, 40, 0],
    armL: [94, 16, -44, 121, 20], armR: [80, 26, -41, 127, 0],
    footL: [0.1, 0.24, 6, 14], footR: [-0.16, -0.24, -44, 0],
    bladeL: [0, 0, 0], bladeR: [0.05, 0.96, 0.22],
  },
  {
    t: 0.36,
    pelvis: [-0.05, 0.62, -0.14], turn: [18, -48, 0], spine: [24, -8, 0], head: [-24, 40, 0],
    armL: [150, 23, -34, 142, 0], armR: [132, -7, -48, 130, 0],
    bladeL: [-0.01, 1, 0.11], bladeR: [-0.07, 1, 0.07],
  },
  {
    t: 0.5,
    pelvis: [0, 0.84, 0.16], turn: [2, -4, 0], spine: [-8, 4, 0], head: [-6, 4, 0],
    armL: [119, 54, -34, 5, 0], armR: [113, 61, -45, 14, 0],
    footL: [0.14, 0.66, 8, 0], footR: [-0.16, -0.24, -40, 26],
    bladeL: [0.85, 0.45, 0.35], bladeR: [-0.85, 0.45, 0.35],
  },
  {
    t: 0.66,
    pelvis: [0.03, 0.86, 0.34], turn: [4, 8, 0], spine: [-24, 4, 0], head: [-8, -6, 0],
    armL: [160, 67, -34, 0, 0], armR: [187, 59, -5, 34, 0],
    footL: [0.14, 0.66, 8, 0], footR: [-0.16, -0.24, -36, 34],
    bladeL: [0.66, 0.55, -0.6], bladeR: [-0.66, 0.55, -0.6],
  },
  {
    t: 0.88,
    pelvis: [0.04, 0.62, 0.32], turn: [12, 2, 0], spine: [6, 2, 0], head: [-10, 2, 0],
    armL: [-32, 87, -50, -1, 2], armR: [177, 89, 22, 34, 16],
    footL: [0.14, 0.66, 8, 0], footR: [-0.16, -0.24, -38, 26],
    bladeL: [0.7, -0.6, -0.4], bladeR: [-0.7, -0.6, -0.4],
  },
  {
    t: 0.98,
    pelvis: [0.03, 0.63, 0.27], turn: [12, -5, 0], spine: [12, 2, 0], head: [-13, 6, 0],
    armL: [-27, 67, 33, 57, 2], armR: [-66, 54, 59, 64, 19],
    footL: [0.14, 0.66, 8, 0], footR: [-0.16, -0.24, -38, 20],
    bladeL: [0.32, -0.62, 0.62], bladeR: [-0.38, -0.62, 0.58],
  },
  {
    t: 1.08,
    pelvis: [0.02, 0.66, 0.2], turn: [12, -14, 0], spine: [16, 2, 0], head: [-14, 12, 0],
    armL: [2, 73, 17, 112, 2], armR: [-16, 43, 64, 108, 40],
    footL: [0.14, 0.66, 8, 0], footR: [-0.16, -0.24, -40, 14],
    bladeL: [-0.27, 0, 0.97], bladeR: [-0.17, -0.05, 0.98],
  },
  {
    t: 1.28,
    pelvis: [0, 0.83, 0.03], turn: [6, -24, 0], spine: [10, 6, 0], head: [-10, 16, 0],
    armL: [72, 23, -29, 101, 1], armR: [-10, 50, 16, 102, 39],
    footL: [0.1, 0.3, 6, 0], footR: [-0.16, -0.22, -40, 8],
    bladeL: [-0.48, 0.8, 0.3], bladeR: [-0.03, 0.7, 0.68],
  },
  { t: 1.5, ...READY },
];
export const PART = new Move(RIP);
export const PART_STEPS = { l: [[0.32, 0.6], [1.06, 1.42]] } as const;
