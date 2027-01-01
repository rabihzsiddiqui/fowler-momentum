import type { SpellKind } from '../sim/combat/shots';
import type { ClipName } from './clips';
import { type Key, Move } from './poser';
import { READY } from './strikes/stance';

/**
 * What the body does under a baked cast. The clip keeps chest, arms, hands, head and face. The clips cast with the right hand and she
 * with her left, so they play with left and right swapped, and her other hand keeps what it holds.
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
  /** Share of the arms that follows the keys, the one that casts and the other one, at the peak of the wind-up. */
  draw: readonly [number, number];
  /** Share of the casting arm the keys keep while the spell leaves. It straightens a clip that throws with a bent elbow. */
  hold: number;
  /** How exactly the casting arm points at the target once the spell is out. */
  point: number;
  /** The throw rises: only the direction of the arm is corrected, its height stays. */
  arc?: boolean;
}

const FEET = { footL: READY.footL, legL: READY.legL, legR: READY.legR };

/** Palm thrown straight ahead: her hips turn away under it, and the shoulder of the casting arm goes out in front. */
const BOLT: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.5, ...FEET,
    pelvis: [0.03, 0.84, -0.06], turn: [4, -4, 3], spine: [4, 30, 4],
    armL: [-6, 40, 0, 124, -20], armR: [10, 34, -10, 60, 0], footR: [-0.16, -0.22, -44, 4], bladeR: [-0.45, -0.15, 0.8],
  },
  {
    t: 1.05, ...FEET,
    pelvis: [-0.02, 0.81, 0.11], turn: [12, -44, -2], spine: [14, 4, -2],
    armL: [96, 20, -10, 6, -60], armR: [-24, 40, -10, 38, 0], footR: [-0.16, -0.22, -48, 16], bladeR: [-0.5, -0.65, -0.05],
  },
  {
    t: 1.5, ...FEET,
    pelvis: [-0.01, 0.83, 0.07], turn: [7, -38, 0], spine: [4, 14, 0],
    armL: [96, 20, -10, 6, -60], armR: [-18, 38, -10, 42, 0], footR: [-0.16, -0.22, -46, 12], bladeR: [-0.5, -0.6, 0.15],
  },
  { t: 2.1, ...FEET, pelvis: [0, 0.86, 0.03], turn: [7, -30, 0], spine: [8, 10, 0], armL: [60, 30, -10, 40, -30], armR: [2, 32, -8, 68, 0], footR: [-0.16, -0.22, -42, 9], bladeR: [-0.2, 0.05, 0.85] },
  { t: 3, ...READY },
];

/** Swung up from below. She sinks, then rises onto her toes with the throw. */
const EMBER: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.55, ...FEET,
    pelvis: [0.03, 0.77, -0.07], turn: [18, 0, 5], spine: [20, 28, 6],
    armL: [-46, 18, 0, 16, 0], armR: [16, 34, -10, 60, 0], footR: [-0.16, -0.22, -44, 4], bladeR: [-0.45, -0.15, 0.8],
  },
  {
    t: 1.1, ...FEET,
    pelvis: [-0.02, 0.9, 0.11], turn: [-2, -42, -4], spine: [-2, 6, -4],
    armL: [92, 12, 0, 8, 0], armR: [-26, 40, -10, 36, 0], footR: [-0.16, -0.21, -46, 26], bladeR: [-0.5, -0.65, -0.05],
  },
  {
    t: 1.6, ...FEET,
    pelvis: [-0.02, 0.9, 0.09], turn: [-3, -44, -4], spine: [-4, 8, -4],
    armL: [138, 12, 0, 6, 0], armR: [-24, 40, -10, 38, 0], footR: [-0.16, -0.21, -46, 26], bladeR: [-0.5, -0.65, 0.05],
  },
  { t: 2.15, ...FEET, pelvis: [0, 0.87, 0.04], turn: [6, -32, 0], spine: [8, 10, 0], armL: [40, 34, -10, 40, 0], armR: [2, 32, -8, 68, 0], footR: [-0.16, -0.22, -42, 12], bladeR: [-0.2, 0.05, 0.85] },
  { t: 3, ...READY },
];

/** Side-on and still behind the pointing arm, then the shot kicks her back. */
const RAY: Key[] = [
  { t: 0, ...READY },
  {
    t: 0.5, ...FEET,
    pelvis: [0.02, 0.84, -0.05], turn: [4, -10, 0], spine: [4, 26, 0],
    armL: [40, 24, -10, 120, -20], armR: [6, 34, -10, 58, 0], footR: [-0.16, -0.22, -44, 4], bladeR: [-0.45, -0.2, 0.75],
  },
  {
    t: 1, ...FEET,
    pelvis: [-0.02, 0.82, 0.09], turn: [9, -46, 0], spine: [12, 8, 0],
    armL: [94, 14, -10, 0, 0], armR: [-20, 42, -10, 38, 0], footR: [-0.16, -0.22, -48, 14], bladeR: [-0.5, -0.65, 0],
  },
  {
    t: 1.45, ...FEET,
    pelvis: [0.01, 0.84, -0.05], turn: [-3, -34, 3], spine: [0, 18, 3],
    armL: [94, 14, -10, 0, 0], armR: [-12, 44, -10, 46, 0], footR: [-0.16, -0.22, -44, 4], bladeR: [-0.5, -0.55, 0.2],
  },
  { t: 2.1, ...FEET, pelvis: [0, 0.855, -0.01], turn: [5, -28, 0], spine: [8, 10, 0], armL: [60, 30, -10, 60, 0], armR: [4, 32, -8, 68, 0], footR: [-0.16, -0.22, -41, 7], bladeR: [-0.2, 0.05, 0.85] },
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
