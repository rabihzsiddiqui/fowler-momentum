import { PerspectiveCamera, Vector3 } from 'three';
import { C } from '../config';
import type { Input } from '../core/input';
import { DEG, Spring, angleTo, clamp, damp, dampTo, invLerp, yawOf } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';

const _pivot = new Vector3();
const _back = new Vector3();
const _right = new Vector3();
const _hit = new RayHit();

export interface CameraSubject {
  /** Interpolated feet position. */
  pos: Vector3;
  vel: Vector3;
  speed: number;
  grounded: boolean;
  /** Extra roll in radians, for wall runs. */
  roll: number;
}

/** Orbit camera that follows softly, widens with speed and never clips into walls. */
export class FollowCamera {
  readonly camera = new PerspectiveCamera(62, 1, 0.08, 600);
  private readonly follow = new Vector3();
  private readonly ahead = new Vector3();
  private readonly dip = new Spring();
  private readonly roll = new Spring();
  private pull = 0;
  private arm = 5;
  private fov = 62;

  snap(pos: Vector3): void {
    this.follow.copy(pos);
    this.ahead.set(0, 0, 0);
    this.arm = C.camera.distance;
  }

  kick(impact: number): void {
    this.dip.v -= impact * C.camera.landDip * 14;
  }

  update(subject: CameraSubject, input: Input, world: CollisionWorld, dt: number): void {
    const cfg = C.camera;
    this.follow.x = dampTo(this.follow.x, subject.pos.x, cfg.followXZ, dt);
    this.follow.z = dampTo(this.follow.z, subject.pos.z, cfg.followXZ, dt);
    this.follow.y = dampTo(this.follow.y, subject.pos.y, subject.grounded ? cfg.followY : cfg.followY * 0.7, dt);
    this.follow.y = clamp(this.follow.y, subject.pos.y - 1.2, subject.pos.y + 1.2);
    this.ahead.lerp(_pivot.copy(subject.vel).setY(0).multiplyScalar(cfg.lookAhead), damp(0.25, dt));

    // Swings behind her when she steers sideways and the player leaves the camera alone.
    if (cfg.autoAlign > 0 && subject.speed > 2 && input.lookIdle > 0.7) {
      const off = angleTo(input.yaw, yawOf(subject.vel.x, subject.vel.z));
      if (Math.abs(off) < 150 * DEG) input.yaw += off * damp(0.6931 / cfg.autoAlign, dt) * Math.min(1, subject.speed / 8);
    }

    const fast = invLerp(C.run.speed * 0.95, C.sprint.speed, subject.speed);
    this.fov = dampTo(this.fov, cfg.fov + cfg.sprintFov * fast, cfg.fovHalflife, dt);
    this.pull = dampTo(this.pull, cfg.sprintPull * fast, 0.3, dt);
    this.dip.update(0, 0.09, dt);
    this.roll.update(subject.roll, 0.12, dt);

    const cp = Math.cos(input.pitch);
    _back.set(-Math.sin(input.yaw) * cp, Math.sin(input.pitch), -Math.cos(input.yaw) * cp);
    _right.set(-Math.cos(input.yaw), 0, Math.sin(input.yaw));
    _pivot.copy(this.follow).add(this.ahead);
    _pivot.y += cfg.height + this.dip.x;
    _pivot.addScaledVector(_right, cfg.shoulder);

    const want = cfg.distance + this.pull;
    let arm = want;
    if (world.sphereCast(_pivot, _back, 0.2, want, _hit)) arm = Math.max(0.6, _hit.distance);
    // In fast when something is in the way, out slowly afterwards.
    this.arm = arm < this.arm ? arm : dampTo(this.arm, arm, 0.16, dt);

    const cam = this.camera;
    cam.position.copy(_pivot).addScaledVector(_back, this.arm);
    cam.up.set(0, 1, 0).addScaledVector(_right, this.roll.x);
    cam.lookAt(_pivot);
    if (Math.abs(cam.fov - this.fov) > 1e-3) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }
}
