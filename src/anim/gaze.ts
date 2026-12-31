import { Euler, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, Spring, TAU, angleTo, clamp, dampTo, lerp, smoothstep, yawOf } from '../core/math';
import type { BodyLayer } from './body';
import { setModelRotation } from './ik';
import type { Locomotion } from './locomotion';
import type { ModelSpace, Pose, Skeleton } from './skeleton';

const NONE = Object.freeze(new Quaternion()) as Quaternion;
const _q = new Quaternion();
const _lean = new Quaternion();
const _head = new Quaternion();
const _v = new Vector3();
const _e = new Euler(0, 0, 0, 'YXZ');

/** Her neck turns no further than this against her shoulders. */
const NECK = 68 * DEG;
/** And no further than this up and down. */
const NOD = [-48 * DEG, 58 * DEG] as const;
/** How far she looks to the side in a jump. */
const SIDE = 18 * DEG;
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
  /** Off the ground: how much of her head belongs to the jump, and where she looks in it (degrees down, left, tilted left). */
  air: number;
  look: ArrayLike<number>;
}

/**
 * Her head while she runs and jumps. The baked runs hold it perfectly still, whatever her shoulders do. Here it goes along
 * with them a little late, nods with her steps, and looks where she is going before her body turns there.
 * Her eyes are there first and stay on the way while the head moves.
 *
 * In a jump the key poses say where she looks, and her neck makes up for whatever her back does under it.
 *
 * All angles are in radians, to her left, seen from the way her body faces.
 */
export class Gaze {
  /** How far her eyes are turned in her head. */
  eyes = 0;
  /** 0 to 1: how much of the head belongs to this layer. */
  weight = 0;
  /** The same for a jump. */
  private air = 0;
  private readonly look = new Spring();
  private readonly sway = new Spring();
  private readonly glance = new Spring();
  /** How her head is held, without the rocking of her body. */
  private readonly down = new Spring();
  private readonly tilt = new Spring();
  /** The way she wants to go, for her eyes. */
  private target = 0;
  /** The same for her head. */
  private soft = 0;
  /** How fast the way she wants to go turns. */
  private rate = 0;
  private lastWish: number | null = null;
  private lastYaw: number | null = null;
  private clock = 0;
  private readonly sight = [0, 0, 0];
  private readonly sk: Skeleton;

  constructor(sk: Skeleton) {
    this.sk = sk;
  }

  reset(): void {
    for (const s of [this.look, this.sway, this.glance, this.down, this.tilt]) s.set(0);
    this.eyes = this.weight = this.air = this.rate = this.target = this.soft = 0;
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
  update(input: GazeInput, gait: Locomotion, dt: number): void {
    this.clock += dt;
    this.weight = dampTo(this.weight, input.on ? 1 : 0, 0.05, dt);
    // Nothing to follow yet when a jump begins. After that her head comes a moment behind her eyes.
    const { sight } = this;
    for (let i = 0; i < 3; i++) sight[i] = this.air < 0.01 ? input.look[i] * DEG : dampTo(sight[i], input.look[i] * DEG, 0.035, dt);
    this.air = dampTo(this.air, input.air, 0.045, dt);
    const aim = this.aim(input, dt);
    this.target = aim.eyes;
    // It starts softly, a moment after her eyes.
    this.soft = dampTo(this.soft, aim.head, 0.03, dt);
    this.look.update(this.soft, lerp(C.head.halflife, C.head.sprint, gait.fast), dt);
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

    // Where the pose holds her head, seen from the way she faces, with up as up. The lean comes after this layer.
    _lean.setFromEuler(_e.set(body.pitch, 0, body.tiltZ.x));
    _e.setFromQuaternion(_head.multiplyQuaternions(_lean, model.rot[b.head]));
    const { x: down, z: tilt } = _e;
    // Her neck takes up what her body does under it. A runner's head hardly rocks, however hard the rest works.
    const keep = 1 - cfg.level;
    if (w < 1e-3) {
      this.down.set(down * keep);
      this.tilt.set(tilt * keep);
      if (this.air > 1e-3) this.jump(pose, model, chest, 0, dt);
      else this.eyes = this.glance.update(0, EYES, dt);
      return;
    }
    this.down.update(down * keep, cfg.steady, dt);
    this.tilt.update(tilt * keep, cfg.steady, dt);

    // Slow and never the same twice, so that no stride looks like the one before.
    const t = this.clock;
    const drift = cfg.drift * DEG * (0.6 * Math.sin(t * 1.31) + 0.4 * Math.sin(t * 2.17 + 1));
    const calm = lerp(1, cfg.calm, gait.fast);
    // The chin drops a moment after each foot has taken her weight.
    const nod = cfg.nod * DEG * Math.min(1, gait.stride) * calm * Math.cos(2 * TAU * (gait.phase - 0.07)) + 0.4 * cfg.drift * DEG * Math.sin(t * 0.97 + 4);

    const wanted = this.look.x + this.sway.x * calm + drift;
    const turned = clamp(wanted, chest - NECK, chest + NECK);
    // Whatever the head has not reached yet, or does on its own, is up to her eyes.
    const reach = cfg.eyes * DEG;
    this.eyes = this.glance.update(clamp(this.target - turned, -reach, reach) * w, EYES, dt);

    _e.set(lerp(down, this.down.x + nod, w), lerp(_e.y, turned, w), lerp(tilt, this.tilt.x, w));
    if (this.air > 1e-3) this.jump(pose, model, chest, w, dt);
    else this.hold(pose, model);
  }

  /** The look of a jump, over where `_e` holds her head. */
  private jump(pose: Pose, model: ModelSpace, chest: number, running: number, dt: number): void {
    const { b } = this.sk;
    const [down, left, tilt] = this.sight;
    _v.set(0, 0, 1).applyQuaternion(model.rot[b.spine_03]).applyQuaternion(_lean);
    const bent = Math.atan2(-_v.y, Math.hypot(_v.x, _v.z));
    // She looks a little to where she steers. Her body comes round slowly in the air, so a head that is there at once would only look wrung.
    const turned = clamp(left + SIDE * Math.tanh(this.look.x / SIDE), chest - NECK, chest + NECK);
    const reach = C.head.eyes * DEG;
    if (running < 0.5) this.eyes = this.glance.update(clamp(this.target - turned, -reach, reach) * this.air, EYES, dt);
    _e.set(lerp(_e.x, bent + this.reach(down - bent), this.air), lerp(_e.y, turned, this.air), lerp(_e.z, tilt, this.air));
    this.hold(pose, model);
  }

  /** How far her neck really goes, without a hard stop where it ends. */
  private reach(nod: number): number {
    const most = nod < 0 ? NOD[0] : NOD[1];
    return most * Math.tanh(nod / most);
  }

  /** Neck and head to `_e`. */
  private hold(pose: Pose, model: ModelSpace): void {
    const { b } = this.sk;
    _head.setFromEuler(_e).premultiply(_lean.invert());
    // The neck goes a part of the way.
    _q.copy(model.rot[b.head]).invert().premultiply(_head);
    _q.slerp(NONE, 1 - SHARE).multiply(model.rot[b.neck_01]);
    setModelRotation(this.sk, pose, model, b.neck_01, _q);
    setModelRotation(this.sk, pose, model, b.head, _head);
  }
}
