import { type Key, Move } from './poser';

/**
 * Key poses for the tricks. The left hand leads, the poser mirrors them for the right.
 * Tricks run from 0 to 1 over their own duration. Contacts come from the simulation
 * and override hands and feet, so these only have to describe the body around them.
 */

/** Speed vault: one hand down, both legs swing past on the other side. */
export const VAULT = new Move([
  {
    t: 0,
    pelvis: [0, 0.9, 0], turn: [18, 0, 0], spine: [10, -8, 0], head: [-14, 0, 0],
    armL: [62, 8, 0, 35, 0], armR: [-30, 14, 0, 70, 0], legL: [-22, 2, 0, 20, 25], legR: [58, 6, 0, 70, 10],
  },
  {
    t: 0.32,
    pelvis: [-0.06, 0.52, 0], turn: [34, 6, 28], spine: [16, -10, 10], head: [-36, 4, -20],
    armL: [56, 20, 0, 20, 0], armR: [-10, 44, 0, 60, 0], legL: [40, -20, 0, 74, 25], legR: [82, 24, 0, 48, 20],
  },
  {
    t: 0.54,
    pelvis: [-0.1, 0.38, 0], turn: [22, 8, 42], spine: [18, -12, 8], head: [-24, 6, -30],
    armL: [14, 26, 0, 10, 0], armR: [16, 44, 0, 45, 0], legL: [92, -24, 0, 80, 28], legR: [94, 14, 0, 26, 22],
  },
  {
    t: 0.8,
    pelvis: [-0.02, 0.7, 0], turn: [8, 4, 12], spine: [14, 10, 2], head: [-12, 0, -8],
    armL: [-28, 24, 0, 40, 0], armR: [42, 26, 0, 60, 0], legL: [66, -6, 0, 92, 20], legR: [54, 6, 0, 26, 0],
  },
  {
    t: 1,
    pelvis: [0, 0.9, 0], turn: [12, 0, 0], spine: [8, 8, 0], head: [-8, 0, 0],
    armL: [-26, 14, 0, 70, 0], armR: [38, 10, 0, 80, 0], legL: [26, 2, 0, 88, 20], legR: [28, 2, 0, 20, 0],
  },
]);

/** Kong vault: dives onto both hands, knees tuck through between the arms. */
export const KONG = new Move([
  {
    t: 0,
    pelvis: [0, 0.92, 0], turn: [28, 0, 0], spine: [10, 0, 0], head: [-24, 0, 0],
    armL: [92, 8, 0, 35, 0], armR: [92, 8, 0, 35, 0], legL: [-24, 2, 0, 15, 30], legR: [20, 2, 0, 60, 20],
  },
  {
    t: 0.3,
    pelvis: [0, 0.5, 0], turn: [76, 0, 0], spine: [4, 0, 0], head: [-52, 0, 0],
    armL: [112, 6, 0, 14, 0], armR: [112, 6, 0, 14, 0], legL: [-4, 6, 0, 30, 35], legR: [8, 6, 0, 45, 35],
  },
  {
    t: 0.52,
    pelvis: [0, 0.46, 0], turn: [56, 0, 0], spine: [22, 0, 0], head: [-46, 0, 0],
    armL: [44, 12, 0, 8, 0], armR: [44, 12, 0, 8, 0], legL: [122, 4, 0, 134, 20], legR: [122, 4, 0, 134, 20],
  },
  {
    t: 0.76,
    pelvis: [0, 0.68, 0], turn: [10, 0, 0], spine: [22, 0, 0], head: [-12, 0, 0],
    armL: [-40, 22, 0, 24, 0], armR: [-40, 22, 0, 24, 0], legL: [66, 4, 0, 62, 5], legR: [84, 4, 0, 52, 0],
  },
  {
    t: 1,
    pelvis: [0, 0.88, 0], turn: [14, 0, 0], spine: [12, 0, 0], head: [-10, 0, 0],
    armL: [-24, 18, 0, 50, 0], armR: [10, 18, 0, 60, 0], legL: [0, 2, 0, 64, 20], legR: [34, 2, 0, 24, 0],
  },
]);

/** A quick step up: one hand on top, the other side's foot follows. */
export const HOP = new Move([
  {
    t: 0,
    pelvis: [0, 0.9, 0], turn: [20, 0, 0], spine: [10, -6, 0], head: [-16, 0, 0],
    armL: [60, 8, 0, 35, 0], armR: [-28, 14, 0, 70, 0], legL: [-18, 2, 0, 20, 25], legR: [56, 4, 0, 80, 5],
  },
  {
    t: 0.4,
    pelvis: [0, 0.72, 0], turn: [36, 0, 8], spine: [16, -6, 4], head: [-32, 0, -8],
    armL: [42, 16, 0, 16, 0], armR: [-12, 34, 0, 60, 0], legL: [-14, 4, 0, 50, 30], legR: [98, 8, 0, 104, 0],
  },
  {
    t: 0.72,
    pelvis: [0, 0.72, 0], turn: [30, 0, 0], spine: [14, 6, 0], head: [-26, 0, 0],
    armL: [-20, 20, 0, 40, 0], armR: [40, 16, 0, 70, 0], legL: [20, 4, 0, 92, 25], legR: [84, 4, 0, 84, 0],
  },
  {
    t: 1,
    pelvis: [0, 0.9, 0], turn: [16, 0, 0], spine: [8, 8, 0], head: [-12, 0, 0],
    armL: [-30, 14, 0, 70, 0], armR: [40, 10, 0, 80, 0], legL: [40, 2, 0, 80, 10], legR: [2, 2, 0, 12, 8],
  },
]);

/** Pull up, press down, step on top. */
export const MANTLE = new Move([
  {
    t: 0,
    pelvis: [0, 0.96, 0], turn: [-4, 0, 0], spine: [-6, 0, 0], head: [-26, 0, 0],
    armL: [168, 8, 0, 14, 0], armR: [168, 8, 0, 14, 0], legL: [34, 4, 0, 52, 5], legR: [8, 4, 0, 30, 25],
  },
  {
    t: 0.24,
    pelvis: [0, 0.96, -0.02], turn: [2, 0, 0], spine: [4, 0, 0], head: [-26, 0, 0],
    armL: [142, 22, 0, 78, 0], armR: [142, 22, 0, 78, 0], legL: [64, 6, 0, 84, 0], legR: [-4, 4, 0, 30, 30],
  },
  {
    t: 0.46,
    pelvis: [0, 0.94, -0.04], turn: [26, 0, 0], spine: [22, 0, 0], head: [-34, 0, 0],
    armL: [40, 34, 0, 100, 0], armR: [40, 34, 0, 100, 0], legL: [12, 6, 0, 26, 30], legR: [34, 8, 0, 66, 20],
  },
  {
    t: 0.66,
    pelvis: [0, 0.86, -0.02], turn: [46, 0, 6], spine: [26, 0, 0], head: [-44, 0, 0],
    armL: [16, 16, 0, 14, 0], armR: [16, 16, 0, 14, 0], legL: [-6, 4, 0, 36, 35], legR: [112, 18, 0, 126, 0],
  },
  {
    t: 0.86,
    pelvis: [0, 0.68, 0], turn: [40, 0, 0], spine: [18, 6, 0], head: [-32, 0, 0],
    armL: [2, 18, 0, 26, 0], armR: [46, 14, 0, 60, 0], legL: [50, 6, 0, 110, 20], legR: [98, 6, 0, 104, 0],
  },
  {
    t: 1,
    pelvis: [0, 0.88, 0], turn: [18, 0, 0], spine: [10, 6, 0], head: [-14, 0, 0],
    armL: [-22, 14, 0, 60, 0], armR: [34, 10, 0, 70, 0], legL: [46, 2, 0, 70, 0], legR: [6, 2, 0, 26, 0],
  },
]);

/** Hanging by the hands, balls of the feet on the wall. Time is the swing: 0 out, 1 against the wall. */
export const HANG = new Move([
  {
    t: 0,
    pelvis: [0, 0.96, 0.06], turn: [-24, 0, 0], spine: [-6, 0, 0], head: [-6, 0, 0],
    armL: [172, 6, 0, 8, 0], armR: [172, 6, 0, 8, 0], legL: [44, 4, 0, 30, 10], legR: [30, 4, 0, 36, 20],
  },
  {
    t: 1,
    pelvis: [0, 0.96, 0], turn: [-2, 0, 0], spine: [-4, 0, 0], head: [-24, 0, 0],
    armL: [168, 8, 0, 18, 0], armR: [168, 8, 0, 18, 0], legL: [52, 6, 0, 76, 8], legR: [28, 6, 0, 56, 14],
  },
]);

/** Caught a wall head on: hands and feet against it. 0 is the catch, 1 is coiled for the jump. */
export const CLING = new Move([
  {
    t: 0,
    pelvis: [0, 0.84, -0.14], turn: [6, 0, 0], spine: [6, 0, 0], head: [-22, 0, 0],
    armL: [92, 16, 0, 40, 0], armR: [92, 16, 0, 40, 0], legL: [62, 10, 0, 84, 0], legR: [38, 8, 0, 62, 8],
  },
  {
    t: 1,
    pelvis: [0, 0.66, -0.1], turn: [16, 0, 0], spine: [12, 0, 0], head: [-30, 0, 0],
    armL: [96, 26, 0, 78, 0], armR: [96, 26, 0, 78, 0], legL: [92, 16, 0, 124, 0], legR: [70, 14, 0, 108, 8],
  },
]);

/** Off a wall out of a run with the left leg, in seconds: it stretches while the other knee and the arms open. The lean comes on top. */
export const LEAP = new Move([
  {
    t: 0,
    pelvis: [0, 0.92, 0], turn: [18, 0, 0], spine: [12, -10, 2], head: [-14, 6, 0],
    armL: [24, 40, 0, 60, 0], armR: [-36, 44, 0, 56, 0], legL: [-14, 4, 0, 20, 36], legR: [70, 6, 0, 96, 12],
  },
  {
    t: 0.13,
    pelvis: [0, 0.95, 0], turn: [6, -6, 0], spine: [4, 10, 4], head: [-8, -4, 0],
    armL: [54, 66, 0, 32, 0], armR: [-44, 70, 0, 28, 0], legL: [-26, 2, 0, 10, 44], legR: [90, 10, 0, 98, 14],
  },
  {
    t: 0.42,
    pelvis: [0, 0.95, 0], turn: [2, 0, 0], spine: [2, 6, 0], head: [-4, -4, 0],
    armL: [40, 60, 0, 40, 0], armR: [-22, 60, 0, 40, 0], legL: [-22, 2, 0, 34, 36], legR: [70, 8, 0, 72, 12],
  },
]);

/** Off a wall she clung to, turning to her right: the left leg stays stretched towards the stone while she comes round. */
export const SPRING = new Move([
  {
    t: 0,
    pelvis: [0, 0.8, -0.1], turn: [10, 0, 0], spine: [8, 0, 0], head: [-14, -10, 0],
    armL: [70, 26, 0, 60, 0], armR: [60, 30, 0, 66, 0], legL: [30, 4, 0, 60, 20], legR: [64, 10, 0, 96, 10],
  },
  {
    t: 0.12,
    pelvis: [0, 0.93, 0], turn: [4, -14, 0], spine: [0, -22, 0], head: [-6, -22, 0],
    armL: [44, 52, 0, 44, 0], armR: [-20, 78, 0, 34, 0], legL: [-2, 2, 0, 10, 42], legR: [78, 10, 0, 100, 14],
  },
  {
    t: 0.42,
    pelvis: [0, 0.95, 0], turn: [6, 0, 0], spine: [4, 4, 0], head: [-6, -4, 0],
    armL: [44, 56, 0, 40, 0], armR: [-26, 60, 0, 40, 0], legL: [-14, 2, 0, 30, 36], legR: [72, 8, 0, 74, 12],
  },
]);

/** Where the beat, the top and the ground come in the second jump (s). */
export const GATHERED = 0.07;
export const TOP = 0.45;
export const LANDED = 0.8;
/**
 * How the second jump begins, in seconds of one that ends where it began. She gathers while the wings go up, knees at
 * her chest and arms behind her. The beat tears her straight, from her fingers to her toes, and her chest opens.
 */
const RISE: readonly Key[] = [
  {
    t: 0,
    pelvis: [0, 0.92, 0], turn: [12, 0, 0], spine: [16, 0, 0], head: [-6, 0, 0],
    armL: [10, 34, 0, 50, 0], armR: [10, 34, 0, 50, 0], legL: [44, 3, 0, 66, 24], legR: [36, 3, 0, 62, 24],
  },
  {
    t: GATHERED,
    pelvis: [0, 0.94, 0], turn: [18, 0, 0], spine: [30, 0, 0], head: [-34, 0, 0],
    armL: [-46, 34, 0, 52, 0], armR: [-46, 34, 0, 52, 0], legL: [92, 5, 0, 118, 30], legR: [74, 5, 0, 108, 30],
  },
  {
    t: 0.12,
    pelvis: [0, 0.96, 0], turn: [-6, 0, 0], spine: [-14, 0, 0], head: [-24, 0, 0],
    armL: [160, 14, 0, 10, 0], armR: [150, 18, 0, 14, 0], legL: [-4, 1, 0, 6, 58], legR: [-10, 1, 0, 8, 58],
  },
  {
    t: 0.2,
    pelvis: [0, 0.96, 0], turn: [-16, 6, 0], spine: [-20, 4, 0], head: [-12, -3, 0],
    armL: [124, 48, 0, 14, 0], armR: [114, 54, 0, 16, 0], legL: [-24, 3, 0, 22, 58], legR: [-12, 2, 0, 16, 58],
  },
];
/**
 * A second jump without room for more. Her arms open in one wide circle, from over her head out to the sides and down,
 * and stay there. One knee comes up and goes down again. Nothing swings back and forth.
 */
export const GLIDE = new Move([
  ...RISE,
  {
    t: 0.31,
    pelvis: [0, 0.96, 0], turn: [-6, 8, -2], spine: [-10, 6, -2], head: [-6, -6, 0],
    armL: [72, 80, 0, 16, 0], armR: [60, 82, 0, 18, 0], legL: [-22, 3, 0, 24, 58], legR: [34, 4, 0, 62, 54],
  },
  {
    t: TOP,
    pelvis: [0, 0.96, 0], turn: [6, 6, -2], spine: [2, 4, -1], head: [2, -4, 0],
    armL: [26, 74, 0, 18, 0], armR: [16, 72, 0, 20, 0], legL: [-12, 3, 0, 20, 56], legR: [58, 5, 0, 92, 50],
  },
  {
    t: 0.58,
    pelvis: [0, 0.95, 0], turn: [10, 2, 0], spine: [6, 2, 0], head: [8, 0, 0],
    armL: [8, 62, 0, 20, 0], armR: [-2, 60, 0, 22, 0], legL: [2, 3, 0, 16, 48], legR: [52, 5, 0, 80, 44],
  },
  {
    t: 0.69,
    pelvis: [0, 0.94, 0], turn: [10, 0, 0], spine: [6, 0, 0], head: [14, 0, 0],
    armL: [2, 54, 0, 22, 0], armR: [-6, 52, 0, 24, 0], legL: [18, 4, 0, 20, 30], legR: [34, 4, 0, 58, 34],
  },
  {
    t: LANDED,
    pelvis: [0, 0.92, 0], turn: [12, 0, 0], spine: [12, 0, 0], head: [6, 0, 0],
    armL: [2, 46, 0, 26, 0], armR: [-4, 44, 0, 28, 0], legL: [34, 4, 0, 40, 8], legR: [16, 4, 0, 36, 16],
  },
]);
/**
 * The small hop of a quick tap. She stays upright and close together: her arms swing past her hips and float a little,
 * one knee comes up, the other heel flicks up behind her, and she is down again.
 */
export const FLICK = new Move([
  RISE[0],
  {
    t: GATHERED,
    pelvis: [0, 0.94, 0], turn: [12, 0, 0], spine: [20, 0, 0], head: [-20, 0, 0],
    armL: [-30, 24, 0, 36, 0], armR: [-30, 24, 0, 36, 0], legL: [70, 4, 0, 94, 28], legR: [54, 4, 0, 82, 28],
  },
  {
    t: 0.13,
    pelvis: [0, 0.95, 0], turn: [2, 2, 2], spine: [-6, 2, 2], head: [-8, 0, 0],
    armL: [20, 30, 0, 24, 0], armR: [8, 32, 0, 26, 0], legL: [8, 3, 0, 28, 54], legR: [18, 3, 0, 36, 52],
  },
  {
    t: 0.24,
    pelvis: [0, 0.95, 0], turn: [-4, 8, 4], spine: [-9, 6, 4], head: [0, -8, -3],
    armL: [36, 46, 0, 22, 0], armR: [8, 52, 0, 24, 0], legL: [-14, 4, 0, 64, 58], legR: [42, 6, 0, 70, 50],
  },
  {
    t: 0.38,
    pelvis: [0, 0.95, 0], turn: [4, 9, 2], spine: [2, 6, 2], head: [6, -9, -2],
    armL: [30, 50, 0, 26, 0], armR: [-4, 56, 0, 24, 0], legL: [-16, 4, 0, 88, 56], legR: [58, 7, 0, 88, 46],
  },
  {
    t: 0.52,
    pelvis: [0, 0.95, 0], turn: [9, 5, -1], spine: [8, 3, -1], head: [10, -5, 0],
    armL: [16, 40, 0, 32, 0], armR: [-6, 46, 0, 28, 0], legL: [-4, 3, 0, 66, 50], legR: [50, 5, 0, 74, 40],
  },
  {
    t: 0.67,
    pelvis: [0, 0.94, 0], turn: [9, 1, 0], spine: [7, 1, 0], head: [10, -1, 0],
    armL: [6, 32, 0, 32, 0], armR: [-6, 36, 0, 30, 0], legL: [18, 3, 0, 32, 28], legR: [32, 4, 0, 48, 26],
  },
  {
    t: LANDED,
    pelvis: [0, 0.92, 0], turn: [12, 0, 0], spine: [12, 0, 0], head: [6, 0, 0],
    armL: [2, 32, 0, 30, 0], armR: [-4, 32, 0, 32, 0], legL: [34, 4, 0, 40, 8], legR: [16, 4, 0, 36, 16],
  },
]);
/** Where the somersault of a full one is over. It begins as soon as the button was held long enough. */
export const FLIPPED = 0.78;
/**
 * Her shape in it. The turn itself is added to this. It runs through her: her chest dives first and her legs trail long
 * behind her, one knee folds in after the other, and one after the other they reach out again. Her chest comes up last.
 */
export const SOMERSAULT = new Move([
  ...RISE,
  {
    t: 0.3,
    pelvis: [0, 0.96, 0], turn: [-2, 5, 0], spine: [30, 4, 0], head: [20, 0, 0],
    armL: [84, 46, 0, 18, 0], armR: [70, 50, 0, 22, 0], legL: [-16, 3, 0, 20, 58], legR: [28, 4, 0, 62, 56],
  },
  {
    t: 0.4,
    pelvis: [0, 0.96, 0], turn: [6, 6, 0], spine: [50, 5, 0], head: [34, 0, 0],
    armL: [52, 40, 0, 44, 0], armR: [42, 44, 0, 48, 0], legL: [54, 4, 0, 78, 50], legR: [104, 5, 0, 118, 44],
  },
  {
    t: 0.5,
    pelvis: [0, 0.96, 0], turn: [8, 4, 0], spine: [50, 3, 0], head: [30, 0, 0],
    armL: [38, 54, 0, 44, 0], armR: [30, 58, 0, 42, 0], legL: [108, 5, 0, 112, 42], legR: [96, 5, 0, 88, 48],
  },
  {
    t: 0.6,
    pelvis: [0, 0.95, 0], turn: [4, 1, 0], spine: [32, 1, 0], head: [14, 0, 0],
    armL: [32, 78, 0, 24, 0], armR: [24, 80, 0, 22, 0], legL: [88, 5, 0, 92, 48], legR: [40, 4, 0, 30, 56],
  },
  {
    t: 0.7,
    pelvis: [0, 0.94, 0], turn: [2, 0, 0], spine: [8, 0, 0], head: [2, 0, 0],
    armL: [18, 78, 0, 14, 0], armR: [8, 76, 0, 16, 0], legL: [46, 4, 0, 52, 44], legR: [18, 3, 0, 14, 44],
  },
  {
    t: LANDED,
    pelvis: [0, 0.92, 0], turn: [12, 0, 0], spine: [12, 0, 0], head: [6, 0, 0],
    armL: [4, 56, 0, 24, 0], armR: [-4, 54, 0, 26, 0], legL: [34, 4, 0, 40, 8], legR: [16, 4, 0, 36, 16],
  },
]);

/** Down on the hip, front leg out, back leg folded under. */
export const SLIDE = new Move([
  {
    t: 0,
    pelvis: [0, 0.23, -0.2], turn: [-36, -16, 8], spine: [14, 14, 4], head: [22, 6, -8],
    armL: [-34, 38, 0, 12, 0], armR: [34, 48, 0, 30, 0], legL: [58, 40, 24, 124, 30], legR: [42, 6, 0, 12, 14],
  },
]);
/** Lower and stretched out, blended in with speed. */
export const SLIDE_LOW = new Move([
  {
    t: 0,
    pelvis: [0, 0.2, -0.26], turn: [-50, -18, 10], spine: [16, 16, 4], head: [34, 6, -8],
    armL: [-38, 46, 0, 8, 0], armR: [26, 62, 0, 22, 0], legL: [66, 44, 26, 128, 30], legR: [36, 8, 0, 4, 16],
  },
]);

/** Over one shoulder, once around. The turn runs through 360 degrees. */
export const ROLL = new Move([
  {
    t: 0,
    pelvis: [0, 0.78, 0], turn: [30, 0, 0], spine: [26, -6, 4], head: [14, 0, 0],
    armL: [84, 14, 0, 40, 0], armR: [66, 14, 0, 50, 0], legL: [70, 4, 0, 96, 10], legR: [46, 4, 0, 84, 15],
  },
  {
    t: 0.2,
    pelvis: [0, 0.68, 0.1], turn: [96, 12, 8], spine: [50, -10, 8], head: [44, 0, 6],
    armL: [100, 18, 0, 70, 0], armR: [70, 14, 0, 84, 0], legL: [76, 4, 0, 84, 25], legR: [58, 4, 0, 74, 25],
  },
  {
    t: 0.42,
    pelvis: [0, 0.5, 0.08], turn: [186, 14, 6], spine: [58, -8, 6], head: [50, 0, 6],
    armL: [74, 14, 0, 104, 0], armR: [66, 12, 0, 104, 0], legL: [122, 4, 0, 136, 20], legR: [112, 4, 0, 130, 20],
  },
  {
    t: 0.64,
    pelvis: [0, 0.27, 0], turn: [282, 6, 2], spine: [48, 0, 0], head: [34, 0, 0],
    armL: [62, 16, 0, 88, 0], armR: [62, 16, 0, 88, 0], legL: [118, 6, 0, 128, 10], legR: [102, 6, 0, 122, 10],
  },
  {
    t: 0.82,
    pelvis: [0, 0.5, -0.04], turn: [370, 0, 0], spine: [32, 0, 0], head: [-6, 0, 0],
    armL: [48, 18, 0, 60, 0], armR: [30, 18, 0, 60, 0], legL: [114, 6, 0, 118, 0], legR: [70, 6, 0, 112, 20],
  },
  {
    t: 1,
    pelvis: [0, 0.86, 0], turn: [380, 0, 0], spine: [12, 8, 0], head: [-14, 0, 0],
    armL: [-20, 14, 0, 70, 0], armR: [40, 12, 0, 80, 0], legL: [44, 2, 0, 60, 0], legR: [0, 2, 0, 56, 20],
  },
]);
