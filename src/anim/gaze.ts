import { Euler, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, Spring, TAU, UP, angleTo, clamp, dampTo, lerp, smoothstep, yawOf } from '../core/math';
import type { BodyLayer } from './body';
import { setModelRotation } from './ik';
import type { Locomotion } from './locomotion';
import type { ModelSpace, Pose, Skeleton } from './skeleton';

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const _q = new Quaternion();
const _turn = new Quaternion();
const _head = new Quaternion();
const _up = new Vector3();
const _v = new Vector3();
const _e = new Euler(0, 0, 0, 'YXZ');

/** Her neck turns no further than this against her shoulders. */
const NECK = 68 * DEG;
/** Share of a turn that the neck takes, the head does the rest. */
const SHARE = 0.4;
/** Half-life of her eyes (s). */
const EYES = 0.016;
/** Knows this far ahead where her body will face (s). */
const SOON = 0.045;
/** A direction that changes faster than this is a new direction and no curve (rad/s). */
const JUMP = 7;

export interface GazeInput {
  /** She runs, and nothing else moves her head. */
  on: boolean;
  /** Where the player wants to go. Zero when nobody steers or she has something else to look at. */
  wish: Vector3;
  /** Where her body faces. */
  yaw: number;
}

/**
 * Her head while she runs. The baked runs hold it perfectly still, whatever her shoulders do. Here it goes along
 * with them a little late, nods with her steps, and looks where she is going before her body turns there.
 * Her eyes are there first and stay on the way while the head moves.
 *
 * All angles are in radians, to her left, seen from the way her body faces.
 */
export class Gaze {
  /** How far her eyes are turned in her head. */
  eyes = 0;
  /** 0 to 1: how much of the head belongs to this layer. */
  weight = 0;
  private readonly look = new Spring();
  private readonly sway = new Spring();
  private readonly glance = new Spring();
  /** The way she wants to go, for her eyes. */
  private target = 0;
  /** The same for her head. */
  private soft = 0;
  /** How fast the way she wants to go turns. */
  private rate = 0;
  private lastWish: number | null = null;
  private lastYaw: number | null = null;
  private clock = 0;
  private readonly sk: Skeleton;

  constructor(sk: Skeleton) {
    this.sk = sk;
  }

  reset(): void {
    for (const s of [this.look, this.sway, this.glance]) s.set(0);
    this.eyes = this.weight = this.rate = this.target = this.soft = 0;
    this.lastWish = this.lastYaw = null;
  }

  /** Where she would like to look. */
  private aim({ wish, yaw }: GazeInput, dt: number): { head: number; eyes: number } {
    const cfg = C.head;
    const steers = wish.lengthSq() > 0.05;
    const to = steers ? yawOf(wish.x, wish.z) : null;
    const turned = to !== null && this.lastWish !== null ? angleTo(this.lastWish, to) / dt : 0;
    this.lastWish = to;
    this.rate = dampTo(this.rate, Math.abs(turned) > JUMP ? 0 : turned, 0.09, dt);
    const spin = this.lastYaw === null ? 0 : angleTo(this.lastYaw, yaw) / dt;
    this.lastYaw = yaw;
    if (to === null) return { head: 0, eyes: 0 };
    const off = angleTo(yaw, to);
    // The further behind her, the more her whole body whips round, and straight behind there is no side to look over yet.
    const side = 1 - smoothstep(115 * DEG, Math.PI, Math.abs(off));
    const max = Math.max(cfg.max * DEG, 1e-3);
    const curve = clamp(this.rate * cfg.curve, -0.4, 0.4);
    // Her body is already on its way, so the head starts back in time and does not swing past.
    const left = off > 0 ? Math.max(0, off - Math.max(0, spin) * SOON) : Math.min(0, off - Math.min(0, spin) * SOON);
    return { head: max * Math.tanh(((left * side + curve) * cfg.lead) / max), eyes: off * side + curve };
  }

  /** Picks what she looks at. Before the pose is made. */
  update(input: GazeInput, dt: number): void {
    this.clock += dt;
    this.weight = dampTo(this.weight, input.on ? 1 : 0, 0.05, dt);
    const aim = this.aim(input, dt);
    this.target = aim.eyes;
    // It starts softly, a moment after her eyes.
    this.soft = dampTo(this.soft, aim.head, 0.03, dt);
    this.look.update(this.soft, C.head.halflife, dt);
  }

  /** Turns neck and head. `model` has to match the pose, and does afterwards. */
  apply(pose: Pose, model: ModelSpace, body: BodyLayer, gait: Locomotion, dt: number): void {
    const cfg = C.head;
    const { b } = this.sk;
    const w = this.weight * gait.run;
    _v.set(0, 0, 1).applyQuaternion(model.rot[b.spine_03]);
    const chest = Math.atan2(_v.x, _v.z);
    // The shoulders only take her head along when she runs the way she faces. Sideways she watches somebody.
    this.sway.update(chest * cfg.sway * Math.max(0, gait.direction.z), cfg.late, dt);
    if (w < 1e-3) {
      this.eyes = this.glance.update(0, EYES, dt);
      return;
    }
    // Slow and never the same twice, so that no stride looks like the one before.
    const t = this.clock;
    const drift = cfg.drift * DEG * (0.6 * Math.sin(t * 1.31) + 0.4 * Math.sin(t * 2.17 + 1));
    const uneven = 1 + 0.25 * Math.sin(t * 1.73 + 2) * Math.sin(t * 0.61);
    // The chin drops a moment after each foot has taken her weight.
    const gain = lerp(Math.min(1, gait.stride), cfg.sprint, gait.fast);
    const nod = cfg.nod * DEG * gain * uneven * Math.cos(2 * TAU * (gait.phase - 0.07)) + 0.5 * cfg.drift * DEG * Math.sin(t * 0.97 + 4);

    // It leans over the foot she stands on, as the clips do a little.
    const tilt = cfg.tilt * DEG * Math.min(1, gait.stride) * uneven * Math.max(0, gait.direction.z) * Math.cos(TAU * (gait.phase - 0.72));

    // The spine already looks into the turn a little.
    const wanted = this.look.x + this.sway.x + drift;
    const turned = clamp(wanted, chest - NECK, chest + NECK) * w;
    // Whatever the head has not reached yet, or does on its own, is up to her eyes.
    const reach = cfg.eyes * DEG;
    this.eyes = this.glance.update(clamp(this.target * w - turned, -reach, reach), EYES, dt);
    const turn = turned - body.glance * w;
    _up.copy(UP).applyQuaternion(_q.setFromEuler(_e.set(body.tiltX.x, 0, body.tiltZ.x)).invert());
    const rock = (share: number, out: Quaternion) => out.setFromAxisAngle(X, nod * w * share).premultiply(_turn.setFromAxisAngle(Z, tilt * w * share));
    _head.copy(model.rot[b.head]).premultiply(rock(1, _q)).premultiply(_turn.setFromAxisAngle(_up, turn));
    rock(0.5, _q).premultiply(_turn.setFromAxisAngle(_up, turn * SHARE)).multiply(model.rot[b.neck_01]);
    setModelRotation(this.sk, pose, model, b.neck_01, _q);
    setModelRotation(this.sk, pose, model, b.head, _head);
  }
}
