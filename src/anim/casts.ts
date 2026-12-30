import type { SpellKind } from '../sim/combat/shots';
import type { ClipName } from './clips';
import { type Key, Move } from './poser';
import { READY } from './strikes/stance';

/**
 * What the body does under a baked cast. The clip keeps chest, arms, hands, head and face.
 * The keys hold hips, legs and feet, tip the chest a little further, and draw the arms back
 * before the clip takes them over.
 *
 *   0 to 1  until the spell leaves her hand        1 to 2  recoil        2 to 3  back into the stance
 */
export interface CastPose {
  clip: ClipName;
  /** Seconds since the button, and the moment of the clip that belongs to them. */
  clock: readonly (readonly [number, number])[];
  /** `spine` is added to the chest of the clip, measured from the spine of the stance. */
  body: Move;
  /** Share of the arms that follows the keys, right and left, at the peak of the wind-up. */
  draw: readonly [number, number];
  /** Share of the right arm the keys keep while the spell leaves. It straightens a clip that throws with a bent elbow. */
  hold: number;
  /** How exactly the right arm points at the target once the spell is out. */
  point: number;
  /** The throw rises: only the direction of the arm is corrected, its height stays. */
  arc?: boolean;
}

const FEET = { footL: READY.footL, legL: READY.legL, legR: READY.legR };

/** Palm thrown straight ahead out of the hips. */
const BOLT: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.5, ...FEET,
    pelvis: [-0.04, 0.84, -0.07], turn: [4, -46, -4], spine: [4, -14, -4],
    armL: [84, 14, -20, 40, 10], armR: [-6, 40, 0, 124, -20], footR: [-0.16, -0.22, -44, 0], bladeL: [0.1, 0.7, 0.7],
  },
  {
    t: 1.05, ...FEET,
    pelvis: [0.02, 0.82, 0.12], turn: [12, 4, 2], spine: [14, 12, 2],
    armL: [-20, 36, -10, 60, 0], armR: [96, 20, -10, 6, -60], footR: [-0.16, -0.2, -26, 30], bladeL: [0.55, 0.1, -0.5],
  },
  {
    t: 1.5, ...FEET,
    pelvis: [0.01, 0.84, 0.08], turn: [7, -4, 0], spine: [4, 2, 0],
    armL: [-14, 36, -10, 60, 0], armR: [96, 20, -10, 6, -60], footR: [-0.16, -0.21, -30, 24], bladeL: [0.5, 0.2, -0.2],
  },
  { t: 2.1, ...FEET, pelvis: [0, 0.86, 0.04], turn: [7, -14, 0], spine: [8, 6, 0], armL: [30, 38, -12, 60, 0], armR: [60, 30, -10, 40, -30], footR: [-0.16, -0.22, -36, 14], bladeL: [0.35, 0.6, 0.5] },
  { t: 3, ...READY },
];

/** Swung up from below. She sinks, then rises onto her toes with the throw. */
const EMBER: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.55, ...FEET,
    pelvis: [-0.04, 0.77, -0.08], turn: [18, -44, -6], spine: [20, -12, -6],
    armL: [80, 20, -20, 40, 10], armR: [-46, 18, 0, 16, 0], footR: [-0.16, -0.22, -44, 0], bladeL: [0.1, 0.7, 0.7],
  },
  {
    t: 1.1, ...FEET,
    pelvis: [0.02, 0.9, 0.12], turn: [-2, -2, 4], spine: [-2, 10, 4],
    armL: [-24, 34, -10, 40, 0], armR: [92, 12, 0, 8, 0], footR: [-0.16, -0.2, -24, 40], bladeL: [0.5, 0, -0.6],
  },
  {
    t: 1.6, ...FEET,
    pelvis: [0.02, 0.9, 0.1], turn: [-3, 2, 4], spine: [-4, 8, 4],
    armL: [-24, 34, -10, 40, 0], armR: [138, 12, 0, 6, 0], footR: [-0.16, -0.2, -24, 40], bladeL: [0.5, 0, -0.6],
  },
  { t: 2.15, ...FEET, pelvis: [0, 0.87, 0.05], turn: [6, -14, 0], spine: [8, 6, 0], armL: [30, 38, -12, 60, 0], armR: [40, 34, -10, 40, 0], footR: [-0.16, -0.22, -36, 16], bladeL: [0.35, 0.6, 0.5] },
  { t: 3, ...READY },
];

/** Side-on and still behind the pointing arm, then the shot kicks her back. */
const RAY: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.5, ...FEET,
    pelvis: [-0.02, 0.84, -0.05], turn: [4, -40, 0], spine: [4, -10, 0],
    armL: [60, 40, -10, 60, 0], armR: [40, 24, -10, 120, -20], footR: [-0.16, -0.22, -44, 0], bladeL: [0.3, 0.75, 0.6],
  },
  {
    t: 1, ...FEET,
    pelvis: [0.02, 0.83, 0.1], turn: [9, 6, 0], spine: [12, 8, 0],
    armL: [-10, 44, -10, 50, 0], armR: [94, 14, -10, 0, 0], footR: [-0.16, -0.2, -28, 24], bladeL: [0.6, 0.1, -0.4],
  },
  {
    t: 1.45, ...FEET,
    pelvis: [-0.01, 0.84, -0.06], turn: [-3, -8, -3], spine: [0, -2, -3],
    armL: [-10, 44, -10, 50, 0], armR: [94, 14, -10, 0, 0], footR: [-0.16, -0.22, -34, 4], bladeL: [0.6, 0.1, -0.4],
  },
  { t: 2.1, ...FEET, pelvis: [0, 0.855, -0.01], turn: [5, -16, 0], spine: [8, 6, 0], armL: [30, 40, -12, 58, 0], armR: [60, 30, -10, 60, 0], footR: [-0.16, -0.22, -38, 6], bladeL: [0.35, 0.6, 0.5] },
  { t: 3, ...READY },
];

/**
 * The hand has to be all the way out when the spell leaves. The clips get there 0.05 s after their
 * own mark, so their quiet first frames are cut and the throw itself starts sooner.
 */
export const CASTS: Record<SpellKind, CastPose> = {
  bolt: { clip: 'Cast_Bolt_Quick', clock: [[0, 0.07], [0.05, 0.08], [0.1, 0.155], [0.16, 0.19], [0.26, 0.225], [0.42, 0.42], [0.68, 0.6]], body: new Move(BOLT), draw: [0.95, 0.6], hold: 0, point: 0.9 },
  ember: { clip: 'Cast_Ember', clock: [[0, 0.07], [0.05, 0.08], [0.1, 0.115], [0.135, 0.135], [0.19, 0.2], [0.27, 0.225], [0.42, 0.4], [0.68, 0.6]], body: new Move(EMBER), draw: [0.95, 0.5], hold: 0.7, point: 0.85, arc: true },
  ray: { clip: 'Cast_Ray', clock: [[0, 0.07], [0.06, 0.075], [0.1, 0.1], [0.15, 0.105], [0.21, 0.17], [0.3, 0.24], [0.42, 0.42], [0.68, 0.6]], body: new Move(RAY), draw: [0.9, 0.5], hold: 0, point: 0.95 },
};
