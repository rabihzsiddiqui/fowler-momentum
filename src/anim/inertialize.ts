import { Quaternion, Vector3 } from 'three';
import { quatExp, quatLog } from '../core/math';
import { Pose, type Skeleton } from './skeleton';

const _q = new Quaternion();
const _v = new Vector3();
const MAX_SPIN = 24;

class Offset {
  readonly x = new Vector3();
  readonly v = new Vector3();

  /** Critically damped decay towards zero. */
  decay(y: number, e: number, dt: number): void {
    _v.copy(this.x).multiplyScalar(y).add(this.v);
    this.x.addScaledVector(_v, dt).multiplyScalar(e);
    this.v.addScaledVector(_v, -y * dt).multiplyScalar(e);
  }
}

/** The same constants for every joint of a switch that takes this long. */
const decayOf = (halflife: number, dt: number) => {
  const y = (2 * Math.LN2) / Math.max(halflife, 1e-3);
  return { y, e: Math.exp(-y * dt) };
};

/**
 * Inertialization. A switch never crossfades two poses. The new pose plays at once
 * and the difference to what was on screen, with its velocity, is carried over and
 * dies away. Nothing pops and only one source is ever evaluated.
 */
export class Inertializer {
  private readonly rot: Offset[];
  private readonly pos: Offset[];
  private readonly scl: Offset[];
  private readonly face: Float32Array;
  private readonly shown: Pose;
  private readonly shownBefore: Pose;
  private readonly sourceBefore: Pose;
  private shownDt = 1 / 60;
  private frames = 0;
  private pending = false;
  private settle = false;
  private halflife = 0.1;

  constructor(sk: Skeleton) {
    const make = (n: number) => Array.from({ length: n }, () => new Offset());
    this.rot = make(sk.count + 4);
    this.pos = make(sk.count);
    this.scl = make(sk.count);
    this.shown = new Pose(sk);
    this.shownBefore = new Pose(sk);
    this.sourceBefore = new Pose(sk);
    this.face = new Float32Array(this.shown.face.length);
  }

  /** Call when the source of the pose changes. The next `apply` absorbs the jump. */
  transition(halflife: number): void {
    // Two switches in one frame are one jump, and the quicker one is the one she needs.
    this.halflife = this.pending ? Math.min(this.halflife, halflife) : halflife;
    this.pending = true;
  }

  /** Her whole model was turned by `yaw` in one step: what was on screen stays where it was. Needs a transition. */
  turn(yaw: number, root: number): void {
    _q.setFromAxisAngle(_v.set(0, 1, 0), -yaw);
    for (const pose of [this.shown, this.shownBefore]) pose.rot[root].premultiply(_q);
  }

  /** Forget everything, for teleports. */
  reset(): void {
    this.frames = 0;
    this.pending = this.settle = false;
    for (const set of [this.rot, this.pos, this.scl]) {
      for (const o of set) {
        o.x.set(0, 0, 0);
        o.v.set(0, 0, 0);
      }
    }
    this.face.fill(0);
  }

  /**
   * Records a pose that was shown without coming through here, so the next switch starts from it. After drawing,
   * its cloth is no longer the one the clips know, so `count` leaves out the bones from there on.
   */
  observe(pose: Pose, dt: number, count = pose.rot.length): void {
    this.reset();
    this.shownBefore.copy(this.shown);
    this.shown.copy(pose, count);
    this.shownDt = Math.max(dt, 1e-4);
    this.frames = 2;
  }

  /**
   * These bones were moved after `apply`. The next switch starts from where they really are. Call it for every
   * picture, or with the turns they had in the picture `before`, or she takes over a speed that nobody saw.
   */
  correct(pose: Pose, bones: readonly number[], before?: readonly Quaternion[]): void {
    bones.forEach((i, n) => {
      this.shown.rot[i].copy(pose.rot[i]);
      if (before) this.shownBefore.rot[i].copy(before[n]);
    });
  }

  apply(pose: Pose, dt: number): void {
    if (dt <= 0) dt = 1e-4;
    const n = pose.pos.length;
    const rots = pose.allRot;
    const { y, e } = decayOf(this.halflife, dt);

    if (this.settle) {
      // One frame later the speed of the new source is known, so take it out of the carried velocity.
      for (let i = 0; i < rots.length; i++) {
        quatLog(_q.copy(this.sourceBefore.allRot[i]).invert().premultiply(rots[i]), _v);
        this.rot[i].v.addScaledVector(_v, -1 / dt).clampLength(0, MAX_SPIN);
      }
      for (let i = 0; i < n; i++) {
        this.pos[i].v.addScaledVector(_v.subVectors(pose.pos[i], this.sourceBefore.pos[i]), -1 / dt).clampLength(0, 8);
      }
      this.settle = false;
    }

    if (this.pending && this.frames >= 2) {
      const back = 1 / this.shownDt;
      for (let i = 0; i < rots.length; i++) {
        quatLog(_q.copy(rots[i]).invert().premultiply(this.shown.allRot[i]), this.rot[i].x);
        quatLog(_q.copy(this.shownBefore.allRot[i]).invert().premultiply(this.shown.allRot[i]), this.rot[i].v).multiplyScalar(back).clampLength(0, MAX_SPIN);
      }
      for (let i = 0; i < n; i++) {
        this.pos[i].x.subVectors(this.shown.pos[i], pose.pos[i]);
        this.pos[i].v.subVectors(this.shown.pos[i], this.shownBefore.pos[i]).multiplyScalar(back).clampLength(0, 8);
        this.scl[i].x.subVectors(this.shown.scl[i], pose.scl[i]);
        this.scl[i].v.set(0, 0, 0);
      }
      for (let m = 0; m < this.face.length; m++) this.face[m] = this.shown.face[m] - pose.face[m];
      this.settle = true;
    }
    this.pending = false;

    this.sourceBefore.copy(pose);
    for (let i = 0; i < rots.length; i++) {
      this.rot[i].decay(y, e, dt);
      rots[i].premultiply(quatExp(this.rot[i].x, _q));
    }
    for (let i = 0; i < n; i++) {
      this.pos[i].decay(y, e, dt);
      this.scl[i].decay(y, e, dt);
      pose.pos[i].add(this.pos[i].x);
      pose.scl[i].add(this.scl[i].x);
    }
    for (let m = 0; m < this.face.length; m++) {
      this.face[m] *= e;
      pose.face[m] += this.face[m];
    }

    this.shownBefore.copy(this.shown);
    this.shown.copy(pose);
    this.shownDt = dt;
    this.frames++;
  }
}

/**
 * The same for one limb that is placed after everything else has moved her body. What takes it over and what gives it back may be
 * as far apart as they like: the limb goes on from where it was on screen, as fast as it was going.
 */
export class LimbBlend {
  private readonly off: Offset[];
  private readonly shown: Quaternion[];
  private readonly shownBefore: Quaternion[];
  private readonly sourceBefore: Quaternion[];
  private shownDt = 1 / 60;
  private frames = 0;
  private pending = false;
  private settle = false;
  private halflife = 0.1;

  constructor(private readonly bones: readonly number[]) {
    this.off = bones.map(() => new Offset());
    [this.shown, this.shownBefore, this.sourceBefore] = [0, 1, 2].map(() => bones.map(() => new Quaternion())) as [Quaternion[], Quaternion[], Quaternion[]];
  }

  /** Something else places the limb from the next `apply` on. */
  transition(halflife: number): void {
    this.halflife = halflife;
    this.pending = true;
  }

  /** Forget everything, for teleports. */
  reset(): void {
    this.frames = 0;
    this.pending = this.settle = false;
    for (const o of this.off) {
      o.x.set(0, 0, 0);
      o.v.set(0, 0, 0);
    }
  }

  apply(pose: Pose, dt: number): void {
    if (dt <= 0) dt = 1e-4;
    const { y, e } = decayOf(this.halflife, dt);
    const start = this.pending && this.frames >= 2;
    this.bones.forEach((i, n) => {
      const now = pose.rot[i];
      const { x, v } = this.off[n];
      const [shown, before, source] = [this.shown[n], this.shownBefore[n], this.sourceBefore[n]];
      // One picture after the switch the speed of the new source is known.
      if (this.settle) v.addScaledVector(quatLog(_q.copy(source).invert().premultiply(now), _v), -1 / dt).clampLength(0, MAX_SPIN);
      if (start) {
        quatLog(_q.copy(now).invert().premultiply(shown), x);
        quatLog(_q.copy(before).invert().premultiply(shown), v).multiplyScalar(1 / this.shownDt).clampLength(0, MAX_SPIN);
      }
      source.copy(now);
      this.off[n].decay(y, e, dt);
      now.premultiply(quatExp(x, _q));
      before.copy(shown);
      shown.copy(now);
    });
    this.settle = start;
    this.pending = false;
    this.shownDt = dt;
    this.frames++;
  }
}
