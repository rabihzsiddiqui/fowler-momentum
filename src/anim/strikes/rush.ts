import type { Rush } from '../../sim/combat/strikes';
import type { Key } from '../poser';
import { type StrikePose, pose } from './stance';

/**
 * Attacks out of a movement. Her feet are off the ground in all of them, or she would skate at this speed:
 * the ones on her feet are low, flat leaps out of the run that land in the next stride.
 *
 * The wind-up can be longer than usual while she closes in, and in the air the blow is held until it lands,
 * so both have to look good standing still.
 */

/** The run she comes out of and goes back into: right leg swinging through, then left. */
const STRIDE_IN: Omit<Key, 't'> = {
  pelvis: [0, 0.92, 0], turn: [16, 6, 0], spine: [6, -6, 0], head: [-16, 0, 0],
  armL: [34, 14, 0, 84, 0], armR: [-34, 16, 0, 70, 0],
  legL: [-18, 3, 0, 30, 34], legR: [36, 3, 0, 84, 10],
};
const STRIDE_OUT: Omit<Key, 't'> = {
  pelvis: [0, 0.92, 0], turn: [16, -6, 0], spine: [6, 6, 0], head: [-16, 0, 0],
  armL: [-34, 16, 0, 70, 0], armR: [34, 14, 0, 84, 0],
  legL: [36, 3, 0, 84, 10], legR: [-18, 3, 0, 30, 34],
};

/** Running knee: the right one, driven up through the middle by the hips. */
const KNEE: Key[] = [
  { t: 0, ...STRIDE_IN },
  { t: 0.55, pelvis: [0, 0.9, -0.03], turn: [22, -18, 0], spine: [14, -10, 0], head: [-26, 24, 0], armL: [70, 30, 0, 60, 0], armR: [40, 34, 0, 70, 0], legL: [6, 4, 0, 40, 10], legR: [-26, 6, 0, 70, 30] },
  { t: 1, pelvis: [0, 0.98, 0.1], turn: [-12, 24, 0], spine: [6, 8, 0], head: [-6, -28, 0], armL: [30, 26, 0, 96, 0], armR: [-46, 30, 0, 50, 0], legL: [-26, 4, 0, 18, 44], legR: [118, 2, 0, 128, 36] },
  { t: 2, pelvis: [0, 0.98, 0.1], turn: [-8, 28, 0], spine: [8, 8, 0], head: [-8, -30, 0], armL: [24, 26, 0, 96, 0], armR: [-50, 30, 0, 46, 0], legL: [-30, 4, 0, 26, 44], legR: [112, 2, 0, 122, 36] },
  { t: 3, ...STRIDE_OUT },
];

/** Shoulder first: left shoulder, hip behind it, right leg pushing. */
const RAM: Key[] = [
  { t: 0, ...STRIDE_IN },
  { t: 0.5, pelvis: [0, 0.8, -0.02], turn: [28, 26, 0], spine: [16, 10, 0], head: [-34, -34, 0], armL: [20, 20, 0, 80, 0], armR: [10, 20, 0, 90, 0], legL: [54, 6, 0, 92, 0], legR: [-10, 8, 0, 40, 30] },
  { t: 1, pelvis: [0, 0.74, 0.1], turn: [36, -58, 0], spine: [10, -16, 0], head: [-28, 70, -10], armL: [40, 26, -40, 112, 0], armR: [-10, 24, 0, 100, 0], legL: [62, 8, 0, 74, 0], legR: [-34, 10, 10, 12, 44] },
  { t: 2, pelvis: [0, 0.76, 0.08], turn: [34, -62, 0], spine: [10, -18, 0], head: [-26, 74, -10], armL: [44, 26, -40, 112, 0], armR: [-14, 24, 0, 100, 0], legL: [48, 8, 0, 70, 6], legR: [-30, 10, 10, 26, 44] },
  { t: 3, ...STRIDE_OUT },
];

/** All the way around on one leg, the other one stretched out: a hard turn put into a kick. */
const WHEEL: Key[] = [
  { t: 0, ...STRIDE_IN },
  { t: 0.5, pelvis: [0, 0.8, 0], turn: [18, -60, 0], spine: [10, -20, 0], head: [-14, 60, 0], armL: [60, 40, 0, 60, 0], armR: [10, 40, 0, 80, 0], legL: [30, 6, 0, 60, 0], legR: [20, 20, 0, 80, 10] },
  { t: 1, pelvis: [0, 0.94, 0], turn: [-14, 80, 20], spine: [-4, 10, 6], head: [0, -80, -16], armL: [40, 70, 0, 40, 0], armR: [-30, 60, 0, 30, 0], legL: [4, 4, 0, 20, 10], legR: [80, 66, 0, 6, 36] },
  { t: 2, pelvis: [0, 0.94, 0], turn: [-10, 250, 18], spine: [0, 10, 6], head: [0, -40, -10], armL: [30, 70, 0, 50, 0], armR: [-20, 60, 0, 40, 0], legL: [6, 4, 0, 30, 10], legR: [74, 60, 0, 14, 36] },
  { t: 3, ...STRIDE_OUT, turn: [16, 354, 0] },
];

/** Out of a roll over both hands: both heels come down on the target. */
const SPRING: Key[] = [
  { t: 0, pelvis: [0, 0.5, 0], turn: [40, 0, 0], spine: [30, 0, 0], head: [-10, 0, 0], armL: [120, 14, 0, 20, 0], armR: [120, 14, 0, 20, 0], legL: [90, 6, 0, 120, 10], legR: [70, 6, 0, 110, 20] },
  { t: 0.5, pelvis: [0, 0.98, 0], turn: [170, 0, 0], spine: [-10, 0, 0], head: [20, 0, 0], armL: [176, 12, 0, 4, 0], armR: [176, 12, 0, 4, 0], legL: [30, 6, 0, 30, 30], legR: [10, 6, 0, 20, 34] },
  { t: 1, pelvis: [0, 0.98, 0.1], turn: [290, 0, 0], spine: [-14, 0, 0], head: [10, 0, 0], armL: [150, 24, 0, 10, 0], armR: [150, 24, 0, 10, 0], legL: [30, 8, 0, 6, 10], legR: [30, 8, 0, 6, 10] },
  { t: 2, pelvis: [0, 0.8, 0.1], turn: [350, 0, 0], spine: [10, 0, 0], head: [-10, 0, 0], armL: [80, 34, 0, 20, 0], armR: [80, 34, 0, 20, 0], legL: [60, 10, 0, 60, 0], legR: [50, 10, 0, 60, 0] },
  { t: 3, ...STRIDE_OUT, turn: [376, -6, 0] },
];

/** On her left hip, right leg stretched ahead at shin height. */
const SLIDE_KICK: Key[] = [
  { t: 0, pelvis: [0, 0.3, 0], turn: [-34, 0, 0], spine: [20, 0, 0], head: [10, 0, 0], armL: [-40, 40, 0, 20, 0], armR: [30, 40, 0, 50, 0], legL: [60, 10, 0, 90, 0], legR: [70, 6, 0, 60, 0] },
  { t: 1, pelvis: [0, 0.26, 0], turn: [-40, 40, -20], spine: [14, -10, 10], head: [14, -30, 0], armL: [-50, 40, 0, 10, 0], armR: [60, 60, 0, 20, 0], legL: [70, 30, 0, 110, 0], legR: [50, 0, 0, 0, 0] },
  { t: 2, pelvis: [0, 0.26, 0], turn: [-38, 44, -20], spine: [14, -10, 10], head: [14, -32, 0], armL: [-50, 40, 0, 10, 0], armR: [50, 64, 0, 24, 0], legL: [70, 30, 0, 114, 0], legR: [48, 0, 0, 4, 0] },
  { t: 3, pelvis: [0, 0.4, 0], turn: [-6, 10, 0], spine: [24, 0, 0], head: [-6, 0, 0], armL: [-20, 30, 0, 40, 0], armR: [40, 30, 0, 50, 0], legL: [70, 10, 0, 120, 0], legR: [60, 6, 0, 70, 0] },
];

/** Side on, right leg out ahead, left leg tucked: she holds it until it lands. */
const FLY: Key[] = [
  { t: 0, pelvis: [0, 0.94, 0], turn: [10, 0, 0], spine: [10, 0, 0], head: [-10, 0, 0], armL: [60, 30, 0, 60, 0], armR: [60, 30, 0, 60, 0], legL: [40, 6, 0, 80, 10], legR: [70, 6, 0, 110, 10] },
  { t: 0.5, pelvis: [0, 0.96, 0], turn: [-10, 40, 10], spine: [20, 10, 0], head: [0, -46, 0], armL: [50, 40, 0, 80, 0], armR: [20, 50, 0, 60, 0], legL: [60, 10, 0, 116, 20], legR: [100, 10, 0, 120, 0] },
  { t: 1, pelvis: [0, 0.96, 0.1], turn: [-34, 74, 16], spine: [-4, 10, 6], head: [10, -76, -10], armL: [30, 50, 0, 70, 0], armR: [-20, 70, 0, 10, 0], legL: [50, 16, 0, 120, 20], legR: [84, 58, 0, 0, -10] },
  { t: 2, pelvis: [0, 0.96, 0.1], turn: [-36, 78, 18], spine: [-6, 10, 6], head: [10, -78, -10], armL: [26, 50, 0, 76, 0], armR: [-26, 74, 0, 8, 0], legL: [54, 16, 0, 124, 20], legR: [84, 60, 0, 0, -10] },
  { t: 3, pelvis: [0, 0.94, 0], turn: [6, 10, 0], spine: [10, 0, 0], head: [-10, -6, 0], armL: [40, 40, 0, 50, 0], armR: [30, 46, 0, 50, 0], legL: [40, 8, 0, 70, 20], legR: [50, 8, 0, 60, 20] },
];

/** Off a wall: once around herself, then the heel. */
const WALL_KICK: Key[] = [
  { t: 0, pelvis: [0, 0.9, 0], turn: [20, -40, 0], spine: [14, -10, 0], head: [-10, 30, 0], armL: [40, 30, 0, 80, 0], armR: [20, 30, 0, 80, 0], legL: [80, 8, 0, 120, 10], legR: [60, 8, 0, 110, 20] },
  { t: 1, pelvis: [0, 0.96, 0.1], turn: [-24, -290, 20], spine: [-4, 10, 6], head: [6, -70, -10], armL: [30, 60, 0, 50, 0], armR: [-30, 70, 0, 14, 0], legL: [60, 14, 0, 120, 20], legR: [84, 62, 0, 0, 0] },
  { t: 2, pelvis: [0, 0.96, 0.1], turn: [-26, -284, 20], spine: [-4, 10, 6], head: [6, -74, -10], armL: [30, 60, 0, 56, 0], armR: [-34, 72, 0, 12, 0], legL: [60, 14, 0, 124, 20], legR: [84, 64, 0, 0, 0] },
  { t: 3, pelvis: [0, 0.94, 0], turn: [6, -350, 0], spine: [10, 0, 0], head: [-10, -6, 0], armL: [40, 40, 0, 50, 0], armR: [30, 46, 0, 50, 0], legL: [40, 8, 0, 70, 20], legR: [50, 8, 0, 60, 20] },
];

/** Feet that never stand, and legs that follow their angles all the way through. */
const LOOSE: Pick<StrikePose, 'steps' | 'free' | 'clip' | 'at'> = {
  steps: { l: [[-1, 4]], r: [[-1, 4]] },
  free: { l: [-2, 6], r: [-2, 6] },
  clip: 'Cast_Bolt_Quick',
  at: 0.1,
};

export const RUSHES: Record<Rush, StrikePose> = {
  knee: pose(KNEE, { ...LOOSE, hand: 'knee', hop: 0.24, air: [0.4, 2.7] }),
  ram: pose(RAM, { ...LOOSE, hand: 'shoulder', hop: 0.1, air: [0.4, 2.7] }),
  wheel: pose(WHEEL, { ...LOOSE, hand: 'foot', spins: true, hop: 0.16, air: [0.4, 2.7] }),
  spring: pose(SPRING, { ...LOOSE, hand: 'foot', spins: true, hop: 0.1, air: [0.2, 1.6] }),
  slide: pose(SLIDE_KICK, { ...LOOSE, hand: 'foot' }),
  fly: pose(FLY, { ...LOOSE, hand: 'foot' }),
  wall: pose(WALL_KICK, { ...LOOSE, hand: 'foot', spins: true }),
};
