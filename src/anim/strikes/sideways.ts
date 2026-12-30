import type { Key } from '../poser';
import { READY, SIDE_STEP, type StrikeSet, pose } from './stance';

// Written for cuts that travel to her right, mirrored for the left.

/** Right dagger, backhand. */
const SWEEP_OUT: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.6,
    pelvis: [0.05, 0.83, 0], turn: [8, 34, 4], spine: [6, 26, 4], head: [-8, -46, 0],
    armL: [30, 34, -10, 84, 0], armR: [78, -38, -50, 104, 0],
    footL: [0.12, 0.22, 6, 0], footR: [-0.2, -0.16, -20, 10],
    bladeL: [0.1, 0.6, 0.8], bladeR: [0.85, 0.2, -0.45],
  },
  {
    t: 1.15,
    pelvis: [-0.02, 0.8, 0.04], turn: [12, -8, -4], spine: [8, -4, -2], head: [-10, 6, 0],
    armL: [6, 46, -10, 70, 0], armR: [82, -4, -24, 20, 0],
    footL: [0.14, 0.18, 0, 12], footR: [-0.26, -0.02, -28, 0],
    bladeL: [0.4, 0.45, 0.8], bladeR: [0.2, 0.05, 1],
  },
  {
    t: 1.8,
    pelvis: [-0.07, 0.8, 0.03], turn: [12, -44, -8], spine: [8, -26, -6], head: [-8, 58, 4],
    armL: [-8, 50, -10, 60, 0], armR: [80, 74, -10, 6, 0],
    footL: [0.14, 0.18, -8, 24], footR: [-0.26, -0.02, -36, 0],
    bladeL: [0.5, 0.4, 0.75], bladeR: [-0.95, 0, 0.25],
  },
  {
    t: 2.2,
    turn: [12, -50, -8], spine: [8, -30, -6], head: [-8, 66, 4], armR: [74, 88, -10, 12, 0], bladeR: [-0.95, 0.05, -0.2],
  },
  { t: 3, ...READY },
];

/** Left dagger, forehand across. */
const SWEEP_IN: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.6,
    pelvis: [0.05, 0.84, -0.02], turn: [6, 18, 4], spine: [4, 26, 4], head: [-6, -36, 0],
    armL: [74, 82, 0, 46, 0], armR: [28, 30, -10, 96, 0],
    footL: [0.14, 0.22, 10, 0], footR: [-0.2, -0.16, -24, 8],
    bladeL: [0.85, 0.35, -0.35], bladeR: [0.2, 0.55, 0.8],
  },
  {
    t: 1.15,
    pelvis: [-0.02, 0.8, 0.05], turn: [12, -20, -4], spine: [8, -10, -2], head: [-12, 26, 0],
    armL: [84, 8, -20, 16, 0], armR: [6, 40, -10, 84, 0],
    footL: [0.14, 0.2, 0, 14], footR: [-0.26, -0.04, -30, 0],
    bladeL: [-0.1, 0.05, 1], bladeR: [-0.2, 0.5, 0.8],
  },
  {
    t: 1.8,
    pelvis: [-0.07, 0.79, 0.05], turn: [14, -52, -8], spine: [10, -32, -6], head: [-12, 72, 4],
    armL: [80, -40, -40, 26, 0], armR: [-14, 44, -10, 76, 0],
    footL: [0.14, 0.2, -16, 32], footR: [-0.26, -0.04, -40, 0],
    bladeL: [-0.95, 0, 0.25], bladeR: [-0.4, 0.45, 0.8],
  },
  {
    t: 2.2,
    turn: [14, -56, -8], spine: [10, -36, -6], head: [-12, 78, 4], armL: [74, -46, -46, 40, 0], bladeL: [-0.95, 0.1, -0.25],
  },
  { t: 3, ...READY },
];

/** Both daggers out, once around. */
const SPIN: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.55,
    pelvis: [0.04, 0.8, 0], turn: [8, 26, 4], spine: [8, 30, 4], head: [-10, -40, 0],
    armL: [50, 40, -30, 90, 0], armR: [70, -40, -50, 100, 0],
    footL: [0.13, 0.2, 10, 0], footR: [-0.18, -0.18, -24, 8],
    bladeL: [0.6, 0.3, 0.7], bladeR: [0.8, 0.25, -0.5],
    legL: [34, 8, 0, 48, 0], legR: [2, 12, 10, 44, 20],
  },
  {
    t: 1.1,
    pelvis: [-0.02, 0.9, 0], turn: [6, -80, -4], spine: [4, -26, 0], head: [-6, 70, 0],
    armL: [70, 34, -20, 30, 0], armR: [80, 66, -10, 10, 0],
    footL: [0.13, 0.1, -30, 30], footR: [-0.18, 0, -60, 20],
    bladeL: [0.2, 0, 1], bladeR: [-0.7, 0, 0.7],
    legL: [14, 12, 0, 30, 20], legR: [20, 10, 0, 62, 30],
  },
  {
    t: 1.6,
    pelvis: [-0.02, 0.92, 0], turn: [4, -190, -4], spine: [4, -22, 0], head: [-4, 30, 0],
    armL: [82, 74, -10, 8, 0], armR: [80, 84, -10, 8, 0],
    bladeL: [-0.5, 0, -0.85], bladeR: [0.2, 0, -1],
    legL: [16, 12, 0, 54, 30], legR: [10, 10, 0, 30, 20],
  },
  {
    t: 2.15,
    pelvis: [0, 0.8, 0], turn: [10, -318, -4], spine: [8, -20, 0], head: [-10, -10, 0],
    armL: [78, 60, -10, 14, 0], armR: [70, 84, -10, 10, 0],
    footL: [0.1, 0.24, 14, 0], footR: [-0.16, -0.22, -30, 20],
    bladeL: [0.75, 0, -0.6], bladeR: [-0.4, 0, 0.9],
    legL: [30, 8, 0, 48, 0], legR: [4, 10, 10, 40, 14],
  },
  {
    t: 2.45,
    pelvis: [0, 0.77, 0.02], turn: [12, -398, -6], spine: [12, -26, -4], head: [-14, 58, 0],
    armL: [60, 20, -20, 30, 0], armR: [50, 78, -10, 16, 0], bladeL: [0.1, 0.1, 1], bladeR: [-0.9, 0, 0.2],
  },
  { t: 3, ...READY, turn: [6, -384, 0] },
];

/** Sideways: right dagger out, left dagger across, then a spin with both. */
export const SWEEPS: StrikeSet = [
  pose(SWEEP_OUT, { steps: SIDE_STEP, clip: 'Cast_Ember', at: 0.1, hand: 'r' }),
  pose(SWEEP_IN, { steps: SIDE_STEP, clip: 'Cast_Ember', at: 0.1, swap: true, hand: 'l' }),
  pose(SPIN, { steps: { r: [[0.35, 1.95]], l: [[0.6, 2.1]] }, free: { r: [0.5, 2], l: [0.7, 2.1] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both', hop: 0.1, spins: true }),
];

// The second set starts at the knees, rises through the target and ends with both blades side by side.

/** Left dagger, deep in the knees, across to her right. */
const LOW_SWEEP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.5,
    pelvis: [0.07, 0.74, -0.02], turn: [16, 28, 6], spine: [16, 26, 6], head: [-26, -46, 0],
    armL: [44, 74, 0, 34, 0], armR: [40, 24, -10, 96, 0],
    footL: [0.18, 0.22, 14, 0], footR: [-0.24, -0.16, -24, 10],
    bladeL: [0.9, -0.1, -0.4], bladeR: [0.2, 0.6, 0.77],
  },
  {
    t: 1.05,
    pelvis: [-0.01, 0.64, 0.04], turn: [22, -12, -2], spine: [18, -10, 0], head: [-36, 20, 0],
    armL: [58, 6, -14, 10, 0], armR: [4, 48, -10, 84, 0],
    footL: [0.18, 0.2, 4, 12], footR: [-0.36, 0, -30, 0],
    bladeL: [0, -0.3, 0.95], bladeR: [-0.2, 0.5, 0.8],
  },
  {
    t: 1.65,
    pelvis: [-0.1, 0.62, 0.04], turn: [20, -50, -8], spine: [14, -32, -6], head: [-28, 72, 4],
    armL: [62, -40, -40, 16, 0], armR: [-22, 52, -10, 70, 0],
    footL: [0.18, 0.2, -14, 32], footR: [-0.36, 0, -40, 0],
    bladeL: [-0.95, -0.22, 0.2], bladeR: [-0.4, 0.4, 0.8],
  },
  {
    t: 2.2,
    turn: [18, -52, -8], spine: [12, -34, -6], head: [-26, 76, 4], armL: [60, -44, -44, 28, 0], bladeL: [-0.95, -0.1, -0.2],
  },
  { t: 3, ...READY },
];

/** Right dagger, from her left hip up and out over her right shoulder. */
const RISING_SWEEP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.5,
    pelvis: [0.06, 0.74, 0], turn: [22, 36, 6], spine: [22, 28, 6], head: [-34, -54, 0],
    armL: [30, 40, -10, 78, 0], armR: [46, -42, -40, 66, 0],
    footL: [0.14, 0.22, 10, 0], footR: [-0.22, -0.14, -16, 14],
    bladeL: [0.2, 0.55, 0.8], bladeR: [0.75, -0.6, 0.1],
  },
  {
    t: 1.05,
    pelvis: [-0.02, 0.84, 0.05], turn: [8, -6, -2], spine: [4, -4, 0], head: [-10, 8, 0],
    armL: [4, 48, -10, 66, 0], armR: [88, 2, -20, 12, 0],
    footL: [0.14, 0.2, 2, 14], footR: [-0.28, 0.02, -28, 0],
    bladeL: [0.45, 0.4, 0.8], bladeR: [0.05, 0.15, 1],
  },
  {
    t: 1.65,
    pelvis: [-0.09, 0.94, 0.03], turn: [-6, -46, -10], spine: [-12, -30, -8], head: [12, 66, 8],
    armL: [-14, 54, -10, 54, 0], armR: [128, 52, -6, 6, 0],
    footL: [0.14, 0.2, -10, 34], footR: [-0.28, 0.02, -40, 0],
    bladeL: [0.6, 0.3, 0.75], bladeR: [-0.68, 0.72, 0.1],
  },
  {
    t: 2.2,
    turn: [-4, -50, -10], spine: [-10, -34, -8], head: [10, 72, 8], armR: [130, 62, -6, 16, 0], bladeR: [-0.75, 0.6, -0.3],
  },
  { t: 3, ...READY },
];

/** Both daggers side by side, pulled across by a long step to her right. */
const TWIN_SWEEP: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.55,
    pelvis: [0.12, 0.8, -0.02], turn: [4, 58, 8], spine: [2, 40, 8], head: [-4, -84, -6],
    armL: [78, 62, 0, 26, 0], armR: [84, -44, -46, 58, 0],
    footL: [0.2, 0.2, 30, 0], footR: [-0.2, -0.14, -4, 26],
    bladeL: [0.8, 0.25, -0.55], bladeR: [0.85, 0.3, -0.4],
  },
  {
    t: 1.05,
    pelvis: [-0.06, 0.76, 0.06], turn: [12, 0, -2], spine: [8, -2, 0], head: [-18, 2, 0],
    armL: [84, 8, -16, 12, 0], armR: [84, 4, -20, 12, 0],
    footL: [0.2, 0.18, 6, 20], footR: [-0.46, 0.04, -40, 0],
    bladeL: [0.1, 0.03, 1], bladeR: [0, -0.02, 1],
  },
  {
    t: 1.6,
    pelvis: [-0.26, 0.7, 0.06], turn: [10, -60, -12], spine: [6, -40, -10], head: [-12, 88, 8],
    armL: [82, -42, -40, 20, 0], armR: [80, 70, -10, 4, 0],
    footL: [0.2, 0.18, -20, 46], footR: [-0.46, 0.04, -62, 0],
    bladeL: [-0.96, 0.02, 0.2], bladeR: [-0.96, -0.02, 0.05],
  },
  {
    t: 2.25,
    turn: [10, -66, -12], spine: [6, -44, -10], head: [-12, 96, 8],
    armL: [78, -46, -44, 30, 0], armR: [74, 84, -10, 8, 0], bladeL: [-0.96, 0.08, -0.1], bladeR: [-0.9, 0.02, -0.4],
  },
  { t: 3, ...READY },
];

/** Sideways, second set: low, rising, and both blades together. */
export const CUTS: StrikeSet = [
  pose(LOW_SWEEP, { steps: SIDE_STEP, clip: 'Cast_Ember', at: 0.1, swap: true, hand: 'l' }),
  pose(RISING_SWEEP, { steps: SIDE_STEP, clip: 'Cast_Ember', at: 0.1, hand: 'r' }),
  pose(TWIN_SWEEP, { steps: { r: [[0.3, 1.05]], l: [[2.2, 2.9]] }, clip: 'Cast_Bolt_Charged', at: 1, hand: 'both' }),
];
