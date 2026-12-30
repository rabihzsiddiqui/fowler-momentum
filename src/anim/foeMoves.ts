import { type Key, Move } from './poser';

/** Key poses of the opponents. Attacks count in stages like Kestrel's: 0 to 1 wind-up, 1 to 2 strike, 2 to 3 recovery. */

/** Straight and patient, arms a little away from the body. */
const DUMMY_KEY: Omit<Key, 't'> = {
  pelvis: [0, 0.965, 0], turn: [0, 0, 0], spine: [-2, 0, 0], head: [2, 0, 0],
  armL: [10, 34, 0, 26, 0], armR: [10, 34, 0, 26, 0],
  legL: [4, 4, 4, 8, 0], legR: [4, 4, 4, 8, 0],
  footL: [0.1, 0, 10, 0], footR: [-0.1, 0, -10, 0],
};
export const DUMMY = new Move([{ t: 0, ...DUMMY_KEY }]);

/** Pulled back upright in one swing, a little too far, and back. Starts on its back. */
export const DUMMY_RISE = new Move([
  { t: 0, ...DUMMY_KEY, pelvis: [0, 0.14, 0], turn: [-86, 0, 0], legL: [8, 4, 4, 12, 20], legR: [6, 4, 4, 8, 20] },
  { t: 0.45, ...DUMMY_KEY, pelvis: [0, 0.6, 0.02], turn: [-42, 0, 0], spine: [16, 0, 0], legL: [26, 5, 4, 24, 0], legR: [22, 5, 4, 20, 0] },
  { t: 0.72, ...DUMMY_KEY, turn: [9, 0, 0], spine: [6, 0, 0], armL: [-4, 44, 0, 22, 0], armR: [-4, 44, 0, 22, 0] },
  { t: 1, ...DUMMY_KEY },
]);
/** The same from its front. */
export const DUMMY_RISE_FRONT = new Move([
  { t: 0, ...DUMMY_KEY, pelvis: [0, 0.14, 0], turn: [86, 0, 0], legL: [0, 4, 4, 10, 30], legR: [2, 4, 4, 14, 30] },
  { t: 0.45, ...DUMMY_KEY, pelvis: [0, 0.62, -0.02], turn: [40, 0, 0], spine: [-12, 0, 0], legL: [2, 5, 4, 18, 10], legR: [4, 5, 4, 22, 10] },
  { t: 0.72, ...DUMMY_KEY, turn: [-8, 0, 0], spine: [-6, 0, 0], armL: [24, 44, 0, 22, 0], armR: [24, 44, 0, 22, 0] },
  { t: 1, ...DUMMY_KEY },
]);

/** Hunched, fists low and wide. */
const BRUTE_KEY: Omit<Key, 't'> = {
  pelvis: [0, 0.83, -0.02], turn: [14, -8, 0], spine: [24, 4, 0], head: [-32, 4, 0],
  armL: [26, 30, -14, 40, 0], armR: [16, 32, -14, 38, 0],
  footL: [0.23, 0.13, 16, 0], footR: [-0.25, -0.15, -26, 0],
};
export const BRUTE = new Move([{ t: 0, ...BRUTE_KEY }]);

/** Both fists high over its head, a long hold, then down with everything it weighs. */
export const SLAM = new Move([
  { t: 0, ...BRUTE_KEY },
  {
    t: 0.3,
    pelvis: [0, 0.74, 0], turn: [20, -4, 0], spine: [30, 0, 0], head: [-36, 0, 0],
    armL: [34, 22, -10, 62, 0], armR: [34, 22, -10, 62, 0],
    footL: [0.23, 0.13, 16, 0], footR: [-0.25, -0.15, -26, 0],
  },
  {
    t: 0.7,
    pelvis: [0, 0.92, -0.07], turn: [-10, 0, 0], spine: [-18, 0, 0], head: [2, 0, 0],
    armL: [164, 6, -6, 44, 0], armR: [164, 6, -6, 44, 0],
    footL: [0.23, 0.13, 16, 0], footR: [-0.25, -0.15, -26, 8],
  },
  {
    t: 1,
    pelvis: [0, 0.94, -0.1], turn: [-14, 0, 0], spine: [-26, 0, 0], head: [8, 0, 0],
    armL: [174, 4, -6, 62, 0], armR: [174, 4, -6, 62, 0],
    footL: [0.23, 0.13, 16, 6], footR: [-0.25, -0.15, -26, 4],
  },
  {
    t: 1.5,
    pelvis: [0, 0.82, 0.06], turn: [22, 0, 0], spine: [16, 0, 0], head: [-18, 0, 0],
    armL: [140, 0, 0, 14, 0], armR: [140, 0, 0, 14, 0],
    footL: [0.23, 0.13, 16, 0], footR: [-0.25, -0.15, -26, 16],
  },
  {
    t: 2,
    pelvis: [0, 0.6, 0.08], turn: [44, 0, 0], spine: [36, 0, 0], head: [-46, 0, 0],
    armL: [104, -2, 0, 4, 0], armR: [104, -2, 0, 4, 0],
    footL: [0.23, 0.13, 16, 0], footR: [-0.25, -0.15, -26, 26],
  },
  {
    t: 2.4,
    pelvis: [0, 0.58, 0.07], turn: [46, 0, 0], spine: [38, 0, 0], head: [-40, 6, 0],
    armL: [102, 2, 0, 10, 0], armR: [102, 2, 0, 10, 0],
    footL: [0.23, 0.13, 16, 0], footR: [-0.25, -0.15, -26, 24],
  },
  { t: 3, ...BRUTE_KEY },
]);

/** Upright, one hand out towards her, the other gathering at its chest. */
const CASTER_KEY: Omit<Key, 't'> = {
  pelvis: [0, 0.92, 0], turn: [4, -18, 0], spine: [8, 4, 0], head: [-6, 14, 0],
  armL: [48, 14, -20, 46, 0], armR: [30, 14, -34, 92, -30],
  footL: [0.1, 0.14, 8, 0], footR: [-0.12, -0.14, -28, 0],
};
export const CASTER = new Move([{ t: 0, ...CASTER_KEY }]);

/** Draws an orb back over its shoulder and hurls it. */
export const HURL = new Move([
  { t: 0, ...CASTER_KEY },
  {
    t: 0.45,
    pelvis: [-0.02, 0.88, -0.05], turn: [0, -34, 0], spine: [-2, -12, 0], head: [-4, 42, 0],
    armL: [72, 8, -16, 18, 0], armR: [64, 58, -20, 88, 0],
    footL: [0.1, 0.14, 8, 0], footR: [-0.12, -0.14, -34, 0],
  },
  {
    t: 1,
    pelvis: [-0.03, 0.89, -0.09], turn: [-8, -46, 0], spine: [-10, -18, 0], head: [2, 58, 0],
    armL: [92, 6, -12, 10, 0], armR: [138, 44, -10, 74, 0],
    footL: [0.1, 0.14, 8, 6], footR: [-0.12, -0.14, -40, 0],
  },
  {
    t: 1.35,
    pelvis: [0.02, 0.86, 0.07], turn: [14, 8, 0], spine: [16, 14, 0], head: [-18, -16, 0],
    armL: [18, 20, 0, 50, 0], armR: [112, 0, 0, 10, 0],
    footL: [0.1, 0.14, 8, 0], footR: [-0.12, -0.14, -20, 26],
  },
  {
    t: 2,
    pelvis: [0.03, 0.84, 0.09], turn: [20, 18, 0], spine: [20, 18, 0], head: [-26, -26, 0],
    armL: [-6, 28, 0, 44, 0], armR: [58, -10, 0, 22, 0],
    footL: [0.1, 0.14, 8, 0], footR: [-0.12, -0.14, -20, 34],
  },
  { t: 3, ...CASTER_KEY },
]);
