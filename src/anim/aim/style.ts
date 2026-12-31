import type { SpellKind } from '../../sim/combat/shots';
import type { HandPose } from './limbs';
import type { Limb, Stance } from './stance';
import type { Gait } from './steps';
import type { Arc, Swing } from './swing';
import type { Windup } from './windup';

// How Kestrel stands, moves and casts while she aims. Her hands, legs and casts are taken over from Peak Fowler as they are there. The
// line of her body is after Stellar Blade: side on behind the casting hand, with the other arm low and behind her.
// "Right" is the hand that casts, as it is there. In this game that is her left one, see `Frame`.

/** The moves of one spell: aiming it, drawing back for it, and the moment it leaves the hand. */
export interface Cast {
  ready: Stance;
  /** Drawn back to charge, or gathering light for as long as the charge lasts. */
  charge: Stance | Windup;
  strike: Stance;
  /** The strike of an overcharged Bolt, where it differs. */
  push?: Stance;
  /** How quickly the arm comes back from the strike. Bolt follows a movement of its own instead. */
  recover?: number;
}

export type Way = 'run' | 'strafe' | 'back';

export interface Style {
  /** Standing: half the distance between the feet, how far the left foot leads, or the right one below zero, how far toes point out, and how far the heel behind is off the ground (rad). */
  feet: { wide: number; lead: number; out: number; heel: number };
  /** How the legs move running ahead, sideways and backwards. */
  gaits: Record<Way, Gait>;
  /** Running: half the distance between the feet, how far they lean into it, how much the body moves, and how the arms swing. */
  run: { narrow: number; lean: number; bounce: number; roll: number; arms: Swing };
  /** Breathing and shifting weight while standing. */
  restless: { pace: number; sway: number; bob: number };
  /** How the body is held on the run. The numbers mean the same as in a stance. */
  sprint: Stance['body'];
  /** A second jump in the air: where the arms are thrown up to, and where they beat down to. */
  beat: { up: Stance['right']; down: Stance['right'] };
  /** Where she comes from when she raises her hand: it goes up close to her and only then out. */
  enter: Stance;
  /** The other arm while it holds a weapon, and where the weapon points: to her left, up, forward, as this game has it. */
  carry: { enter: Limb; ready: Limb; charge: Limb; strike: Limb; run: Arc; blade: Record<'ready' | 'charge' | 'strike' | 'run', readonly [number, number, number]> };
  /** How far the shoulder goes out behind a hand that points, and behind one that strikes, and how far up (rad). */
  reaches: { ahead: number; struck: number; up: number };
  /** How far she leans her head over to the arm that points (rad). */
  sights: number;
  casts: Record<SpellKind, Cast>;
}

export const HAND_POSES: Record<SpellKind | 'charged' | 'guard' | 'run' | 'loose', HandPose> = {
  bolt: { roll: 1.4, wrist: 0.6, thumb: 0.1, index: 0.1, middle: 0.38, ring: 0.55, pinky: 0.68, palm: 1 },
  charged: { roll: 1.5, wrist: 1.15, thumb: -0.1, index: -0.05, middle: -0.05, ring: -0.02, pinky: 0, palm: 1 },
  ember: { roll: -1.8, wrist: 0.2, thumb: 0.1, index: 0.3, middle: 0.32, ring: 0.36, pinky: 0.42, palm: 1 },
  ray: { roll: 0.75, wrist: 0.14, thumb: 0.5, index: 0.08, middle: 1.32, ring: 1.42, pinky: 1.45, palm: 0 },
  // The free hand between casts: fingers hooked and ready.
  guard: { roll: 1, wrist: 0.35, thumb: 0.1, index: 0.16, middle: 0.34, ring: 0.44, pinky: 0.5, palm: 1 },
  // Running: palms to her sides, fingers loose. The free hand has no light to hold and closes further.
  run: { roll: 0, wrist: 0, thumb: 0.4, index: 0.3, middle: 0.42, ring: 0.5, pinky: 0.56, palm: 1 },
  loose: { roll: 0, wrist: 0, thumb: 0.55, index: 0.7, middle: 0.86, ring: 0.96, pinky: 1.02, palm: 1 },
};

/** Her hands are open to call the light in. */
const CALL: HandPose = { roll: -0.7, wrist: -0.3, thumb: -0.1, index: 0.04, middle: 0.1, ring: 0.16, pinky: 0.2, palm: 1 };
/** Charging Bolt, she sweeps the light together and holds it before her chest, with one hand under it and the other over it. */
export const CHARGE: Windup = {
  call: { right: [0.45, 0.75, -0.2, 0.6], left: [0.35, 0.8, -0.4, 0.6], body: [0.3, 0.72, -0.04, 0.06] },
  hold: { right: [0.59, 0.31, 0.76, 1.06], left: [0.84, 0.31, 0.95, 1.42], body: [0.24, 0.72, 0.12, 0.14] },
  full: { right: [0.58, 0.31, 0.83, 0.89], left: [0.88, 0.34, 0.85, 1.5], body: [0.2, 0.64, 0.1, 0.18] },
  knead: { right: [-0.06, 0.02, -0.16, 0.08], left: [-0.02, 0.06, 0.12, -0.01] },
  hands: {
    right: { call: CALL, hold: { roll: -1.62, wrist: -0.42, thumb: -0.05, index: 0.3, middle: 0.26, ring: 0.28, pinky: 0.34, palm: 1 }, knead: [0.3, 0.1] },
    left: { call: CALL, hold: { roll: 0.58, wrist: 0.25, thumb: -0.05, index: 0.26, middle: 0.24, ring: 0.28, pinky: 0.36, palm: 1 }, knead: [-0.25, 0.4] },
  },
  effort: { shake: 0.012, heave: 0.35, brace: 0.13 },
};

/** Side on, the foot under the casting hand in front, her weight a little forward, the other arm low and behind her. */
export const STYLE: Style = {
  feet: { wide: 0.12, lead: -0.27, out: 0.38, heel: 0.3 },
  gaits: {
    run: { cycle: 4.1, ahead: 0.27, behind: 0.56, push: 0.15, swing: [[0.14, -0.38, 1], [0.34, 0.12, 2.05], [0.54, 0.86, 1.95], [0.7, 1.12, 1.4], [0.87, 0.86, 0.66]] },
    // Long, low strides that reach out to the side and cross in front of each other, with the chest still towards the opponent.
    strafe: { cycle: 5, ahead: 0.46, behind: 0.6, low: 0.1, push: 0.13, swing: [[0.16, -0.42, 1.15], [0.38, 0.12, 1.75], [0.6, 0.84, 1.75], [0.82, 1.16, 1.3]] },
    back: { cycle: 4.6, ahead: 0.5, behind: 0.36, low: 0.07, push: 0.13, swing: [[0.14, 1.09, 0.98], [0.3, 1.3, 1.53], [0.5, 1.04, 1.87], [0.7, 0.23, 1.47], [0.87, -0.41, 0.7]] },
  },
  run: {
    narrow: 0.055, lean: 0.3, bounce: 0.035, roll: 0.06,
    arms: { ahead: [0.95, 0.42, 0.2, 1.8], past: [0.04, 0.55, 0.15, 1.4], behind: [-0.86, 0.72, 0.1, 1.6], bends: 0.22, trails: 0.15, shoulder: { ahead: 0.28, up: 0.12 } },
  },
  restless: { pace: 2.3, sway: 0.022, bob: 0.008 },
  sprint: [0, 0, 0.1, 0.05],
  enter: { right: [0.62, 0.28, 0.35, 1.95], left: [0.3, 0.4, 0, 0.9], body: [0, 0.15, 0.13, 0.08] },
  carry: {
    enter: [0.45, 0.35, 0, 0.8], ready: [0.12, 0.4, -0.2, 0.42], charge: [-0.05, 0.52, -0.2, 0.5], strike: [-0.4, 0.74, -0.2, 0.4],
    run: { ahead: [0.1, 0.3, -0.1, 0.6], past: [-0.2, 0.36, -0.15, 0.45], behind: [-0.55, 0.42, -0.2, 0.45], bends: 0.08 },
    blade: { ready: [-0.6, -0.6, 0.42], charge: [-0.68, -0.58, 0.12], strike: [-0.68, -0.55, -0.15], run: [-0.56, -0.48, -0.42] },
  },
  reaches: { ahead: 0.16, struck: 0.34, up: 0.05 },
  sights: 0.07,
  // Mostly her legs: her arms are drawn in over her knees and swing down past her hips, close to her body.
  beat: { up: [0.95, 0.16, 0.15, 1.25], down: [-0.4, 0.2, 0, 0.4] },
  casts: {
    // A quick flick of the palm.
    bolt: {
      ready: { right: [1.4, 0.04, 0.12, 0.42], left: [-0.2, 0.5, 0.1, 0.95], body: [0.42, 1.0, 0.09, 0.1] },
      charge: CHARGE,
      strike: { right: [1.58, 0.02, 0, 0.04], left: [-0.5, 0.6, 0.1, 0.8], body: [0.52, 1.24, 0.15, 0.115] },
      // Both palms, held out against the light.
      push: { right: [1.52, 0.02, 0.1, 0.12], left: [1.72, 0.1, 0.1, 0.14], body: [0.05, 0.1, 0.24, 0.12] },
    },
    // An underarm throw: down and back, then up and through.
    ember: {
      ready: { right: [1.1, -0.12, 0.1, 0.85], left: [-0.15, 0.55, 0.1, 0.9], body: [0.38, 0.92, 0.09, 0.1] },
      charge: { right: [-0.5, 0.35, 0, 0.7], left: [0.5, 0.45, 0.2, 0.7], body: [0.05, 0.25, 0.17, 0.14] },
      strike: { right: [2, 0.12, 0.1, 0.25], left: [-0.5, 0.7, 0.1, 0.6], body: [0.55, 1.25, 0.09, 0.06] },
      recover: 5,
    },
    // Side on like a fencer, arm straight out and pointing. The shot throws the arm and the shoulder back.
    ray: {
      ready: { right: [1.54, 0.02, 0, 0.06], left: [-0.3, 0.6, 0.1, 0.9], body: [0.46, 1.14, 0.05, 0.1] },
      charge: { right: [1.54, 0.02, 0, 0.06], left: [-0.3, 0.6, 0.1, 0.9], body: [0.46, 1.14, 0.05, 0.1] },
      strike: { right: [1.35, 0.3, 0.1, 1.15], left: [-0.1, 0.8, 0.1, 1.1], body: [0.24, 0.62, -0.11, 0.13] },
    },
  },
};
