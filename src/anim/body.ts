import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, Spring, TAU, UP, clamp, damp, dampTo, lerp, smoothstep } from '../core/math';
import type { Locomotion } from './locomotion';
import type { Pose, Skeleton } from './skeleton';

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const _q = new Quaternion();
const _v = new Vector3();

/** Rotates a bone on top of its pose, in the space of its parent. */
export function add(pose: Pose, bone: number, axis: Vector3, angle: number): void {
  if (angle !== 0) pose.rot[bone].premultiply(_q.setFromAxisAngle(axis, angle));
}

/**
 * Whole body motion layered on the baked clips: leaning, shoulder and hip counter
 * swing, parts that trail behind, and the knee bend of a landing.
 */
export class BodyLayer {
  /** Tilt of the whole body around her feet: x forward, z towards her right. */
  readonly tiltX = new Spring();
  readonly tiltZ = new Spring();
  /** Forward lean that belongs to her speed. The whole body takes a part of it, her back the rest. */
  private readonly lean = new Spring();
  private readonly trailX = new Spring();
  private readonly trailY = new Spring();
  private readonly trailZ = new Spring();
  private readonly look = new Spring();
  /** Knee bend in metres. */
  readonly bend = new Spring();
  /** Speed of a landing that has yet to reach her knees, and of a jolt up or down that has yet to reach the rest of her. */
  private blow = 0;
  private jolt = 0;
  /** Speed of a push against her front that has yet to go through her. */
  private push = 0;
  private accelF = 0;
  private accelL = 0;
  private readonly sk: Skeleton;

  constructor(sk: Skeleton) {
    this.sk = sk;
  }

  reset(): void {
    for (const s of [this.tiltX, this.tiltZ, this.lean, this.trailX, this.trailY, this.trailZ, this.look, this.bend]) s.set(0);
    this.blow = this.jolt = this.push = 0;
    this.accelF = this.accelL = 0;
  }

  /** Tilt of the whole body forward, speed included. */
  get pitch(): number {
    return this.tiltX.x + this.lean.x * C.lean.whole;
  }

  /** `impact` is the speed she hit the ground with. */
  land(impact: number): void {
    const peak = Math.min(C.land.kneeMax, impact * C.land.kneeBend);
    // Peak travel of a critically damped spring that starts with speed v is v / (y e).
    const y = (2 * Math.LN2) / Math.max(C.land.kneeHalflife, 1e-3);
    this.blow += peak * y * Math.E;
  }

  /** Something throws her back at this speed (m/s), as a Bolt does that leaves her hand. Her chest and her free arm take it, and her knees give. */
  shove(speed: number): void {
    this.push += speed;
    this.blow += speed * 0.12;
  }

  /**
   * Feeds the springs. `step` is this frame's velocity change in her own space, `forward` how fast she runs the way she faces.
   * `crouch` is a wanted knee bend, `grade` the slope along her facing. `upright` lets go of the lean, for poses
   * that place her body and her feet themselves.
   */
  drive(dt: number, step: Vector3, speed: number, forward: number, yawRate: number, grade: number, grounded: boolean, crouch: number, upright = false, jumping = false): void {
    const cfg = C.lean;
    const inv = 1 / Math.max(dt, 1e-4);
    const k = damp(0.045, dt);
    this.accelF += (step.z * inv - this.accelF) * k;
    this.accelL += (step.x * inv - this.accelL) * k;
    const max = cfg.max * DEG;
    const squash = (a: number, gain: number) => max * Math.tanh((gain * a) / 26);
    const pitch = grounded ? squash(this.accelF, cfg.accel) + Math.atan(grade) * cfg.slope : squash(this.accelF, cfg.accel) * 0.4;
    // Leaning left turns her around +z by a negative angle.
    const roll = -squash(this.accelL, cfg.turn) * (grounded ? 1 : 0.45);
    this.tiltX.update(upright ? 0 : clamp(pitch, -max, max), cfg.halflife, dt);
    this.tiltZ.update(upright ? 0 : roll, cfg.halflife, dt);
    // It builds up with her speed and a little after it, so that every bit of speed shows.
    const pace = clamp(forward / C.sprint.speed, 0, 1.1);
    const lean = cfg.speed * pace ** cfg.curve - cfg.easy * smoothstep(0, 0.2, pace) * Math.max(0, 1 - pace);
    // In a jump out of a run she keeps leaning as her speed tells her.
    if (grounded || jumping) this.lean.update(upright ? 0 : lean * DEG, cfg.build, dt);
    this.look.update(clamp(yawRate * 0.09 * cfg.look * Math.min(1, speed / 4), -0.6, 0.6), 0.09, dt);

    const o = C.overlap;
    // Limbs behave like weights on springs: they get left behind by every change of speed.
    this.trailX.v -= step.x;
    // A landing takes a moment to run through her, else she would be in another pose from one picture to the next.
    const soak = damp(C.land.soak, dt);
    this.jolt += step.y;
    this.trailY.v -= this.jolt * soak;
    this.jolt -= this.jolt * soak;
    this.bend.v += this.blow * soak;
    this.blow -= this.blow * soak;
    this.trailZ.v -= step.z + this.push * soak;
    this.push -= this.push * soak;
    this.trailX.updateBouncy(0, o.halflife, o.bounce, dt);
    this.trailY.updateBouncy(0, o.halflife, o.bounce, dt);
    this.trailZ.updateBouncy(0, o.halflife, o.bounce, dt);
    for (const s of [this.trailX, this.trailY, this.trailZ]) s.x = clamp(s.x, -0.5, 0.5);

    this.bend.update(crouch, C.land.kneeHalflife, dt);
  }

  /** How far her spine turns her head into a turn. */
  get glance(): number {
    return this.look.x * 0.35;
  }

  /**
   * Adds everything to the pose. The feet are pinned afterwards, so hips can move freely here. `loose` is how much her arms trail,
   * `led` how much of her head is left to `Gaze`, `soft` how much a jolt goes through her back and neck.
   */
  apply(pose: Pose, gait: Locomotion, amount: number, loose = 1, led = 0, soft = 1): void {
    const { b } = this.sk;
    const t = C.twist;
    const run = gait.run * amount;
    if (run > 0.01) {
      const gain = run * lerp(Math.min(1, gait.stride), t.sprintGain, gait.fast);
      // The left foot is furthest forward just before it lands, a little before phase 0.
      const a = (gait.phase + 0.1) * TAU;
      const swing = Math.cos(a);
      const hips = -t.hips * DEG * gain * swing;
      const shoulders = t.shoulders * DEG * gain * swing;
      add(pose, b.pelvis, UP, hips);
      add(pose, b.pelvis, Z, -t.hipDrop * DEG * gain * Math.sin(a));
      const back = (shoulders - hips) / 3;
      for (const s of [b.spine_01, b.spine_02, b.spine_03]) add(pose, s, UP, back);
      // Her gaze stays level and ahead.
      add(pose, b.neck_01, UP, -shoulders * 0.5);
      add(pose, b.head, UP, -shoulders * 0.5);
      pose.pos[b.pelvis].y -= 0.03 * C.gait.bounce * gait.fast * run * Math.cos(2 * TAU * gait.phase);
    }

    const chest = C.lean.chest;
    for (const [bone, w] of [[b.spine_01, 0.3], [b.spine_02, 0.35], [b.spine_03, 0.35]] as const) {
      add(pose, bone, Z, this.tiltZ.x * chest * w);
      add(pose, bone, X, Math.max(0, this.tiltX.x) * chest * w * 0.5);
      add(pose, bone, UP, this.glance * w);
    }
    const stoop = this.lean.x * (1 - C.lean.whole);
    for (const [bone, w] of [[b.spine_01, 0.45], [b.spine_02, 0.35], [b.spine_03, 0.2]] as const) add(pose, bone, X, stoop * w);
    // The head turns into the corner and rolls back towards the horizon.
    add(pose, b.neck_01, UP, this.look.x * 0.35 * (1 - led));
    add(pose, b.head, UP, this.look.x * 0.4 * (1 - led));
    add(pose, b.head, Z, -this.tiltZ.x * 0.45);
    add(pose, b.head, X, -this.tiltX.x * 0.4 - this.lean.x * 0.35);
    add(pose, b.neck_01, X, -this.lean.x * 0.35);

    const o = C.overlap;
    const { x, y, z } = _v.set(this.trailX.x, this.trailY.x, this.trailZ.x);
    for (const s of [b.spine_01, b.spine_02, b.spine_03]) {
      add(pose, s, X, (z - y * 0.8) * 0.3 * o.spine * soft);
      add(pose, s, Z, -x * 0.25 * o.spine * soft);
    }
    add(pose, b.neck_01, X, (z * 0.6 - y * 0.6) * 0.5 * o.head * soft);
    add(pose, b.head, X, (z * 0.6 - y * 0.6) * 0.5 * o.head * soft);
    add(pose, b.head, Z, -x * 0.4 * o.head * soft);
    const arms = o.arms * loose;
    for (const side of [1, -1]) {
      const arm = side > 0 ? b.upperarm_l : b.upperarm_r;
      const fore = side > 0 ? b.lowerarm_l : b.lowerarm_r;
      add(pose, arm, Z, side * y * 1.1 * arms + x * 0.7 * arms);
      add(pose, arm, X, -z * 1.2 * arms);
      add(pose, fore, X, -y * 0.5 * arms);
    }

    // Knees bend, the trunk folds over them.
    const bend = this.bend.x;
    pose.pos[b.pelvis].y -= bend;
    pose.pos[b.pelvis].z -= bend * 0.16;
    add(pose, b.pelvis, X, bend * 0.7);
    add(pose, b.spine_02, X, bend * 0.5);
    add(pose, b.neck_01, X, -bend * 0.7);
  }

  /** Smoothly forgets the lean, for poses that place her body themselves. In a jump out of a run the part from her speed stays. */
  relax(dt: number, halflife = 0.06, jumping = false): void {
    this.tiltX.x = dampTo(this.tiltX.x, 0, halflife, dt);
    this.tiltZ.x = dampTo(this.tiltZ.x, 0, halflife, dt);
    // What her speed gave her goes slower.
    if (!jumping) this.lean.set(dampTo(this.lean.x, 0, halflife * 2, dt));
  }
}
