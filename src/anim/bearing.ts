import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { Spring, Spring3, clamp } from '../core/math';
import type { AimBody } from './aim/aimBody';
import { LimbBlend } from './inertialize';
import { isBelow } from './plants';
import { type ModelSpace, Pose, type Skeleton } from './skeleton';

/** The hand never floats further than this from where her shoulder has it (m). */
const FAR = 0.12;
const _chest = new Quaternion();
const _at = new Vector3();
const _still = new Vector3();

/** What the arm with the Bolt is told for a picture. */
export interface Borne {
  /** The arm belongs to the Bolt. */
  on: boolean;
  /** It is being thrown right now. */
  throws: boolean;
  /** Where it goes, seen from the way she faces: to her left, and up (rad). */
  aside: number;
  rise: number;
  /** How much she runs, from 0 to 1. */
  run: number;
  /** Whatever takes the arm away needs it at once. */
  hurry: boolean;
}

/**
 * The arm that holds a Bolt while the rest of her runs or jumps. Her run plays as it was baked, and this comes after everything else that
 * moves her body: the hand has a place of its own, and the arm bends to reach it.
 *
 * - The place follows her shoulder slowly, so the light floats while her chest turns and bobs behind it with every step.
 * - On the run it is a little lower and further out than when she aims. For the throw the hand goes onto the line to whoever it is for.
 * - The arm leaves the run and goes back to it by inertialization, so it never stops and never jumps.
 */
export class Bearing {
  private readonly bones: readonly number[];
  private readonly blend: LimbBlend;
  private readonly arm: Pose;
  private readonly place = new Spring3();
  private readonly ease = new Spring();
  private readonly socket: Vector3;
  private on = false;

  constructor(private readonly sk: Skeleton, private readonly aimBody: AimBody) {
    const { b } = sk;
    this.bones = sk.parents.map((_, i) => i).filter((i) => i < sk.bodyCount && isBelow(sk, i, b.clavicle_l));
    this.blend = new LimbBlend(this.bones);
    this.arm = new Pose(sk);
    this.socket = sk.restPos[b.clavicle_l].clone().add(sk.restPos[b.upperarm_l]);
  }

  reset(): void {
    this.on = false;
    this.blend.reset();
  }

  /** `turn` takes the model to the way she faces. */
  update(pose: Pose, model: ModelSpace, turn: Quaternion, { on, throws, aside, rise, run, hurry }: Borne, dt: number): void {
    const { b } = this.sk;
    if (on) {
      _chest.multiplyQuaternions(turn, model.rot[b.spine_03]);
      _at.copy(model.pos[b.spine_03]).applyQuaternion(turn).add(_still.copy(this.socket).applyQuaternion(_chest));
      if (!this.on) {
        this.place.set(_at);
        this.ease.set(run);
      }
      const away = this.place.update(_at, C.bear.float, dt, _still).sub(_at).multiplyScalar(C.bear.steady).clampLength(0, FAR);
      const carried = clamp(this.ease.update(throws ? 0 : run, throws ? 0.02 : 0.09, dt), 0, 1);
      away.x += C.bear.out * carried;
      away.y -= C.bear.down * carried;
      this.aimBody.lend(_chest, aside, rise, away, this.arm);
      for (const i of this.bones) pose.rot[i].copy(this.arm.rot[i]);
    }
    if (on !== this.on) this.blend.transition(on ? C.bear.into : hurry ? C.blend.strike : C.bear.back);
    this.on = on;
    this.blend.apply(pose, dt);
    model.solve(pose, b.clavicle_l);
  }
}
