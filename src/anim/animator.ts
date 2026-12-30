import { Euler, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { TAU, UP, Spring, angleTo, damp, smoothstep } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { Character } from '../sim/character';
import type { SimEvent } from '../sim/events';
import type { View } from '../sim/view';
import { Airborne } from './airborne';
import { BodyLayer, add } from './body';
import { JUMP_TIMES } from './clips';
import { Feet } from './feet';
import { Garment, type Plane } from './garment';
import { Inertializer } from './inertialize';
import { type KestrelData, Rig } from './kestrel';
import { Locomotion } from './locomotion';
import { ModelSpace, Pose, type Skeleton } from './skeleton';

type Source = 'run' | 'air' | 'settle';

const _q = new Quaternion();
const _v = new Vector3();
const _e = new Euler(0, 0, 0, 'YXZ');
const _hit = new RayHit();
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);

/**
 * Turns the movement state into a pose, once per drawn frame.
 *
 *   baked clip -> inertialization -> body layers -> feet IK -> cloth -> bones
 *
 * It only reads the character. Nothing here feeds back into movement.
 */
export class Animator {
  readonly rig: Rig;
  readonly sk: Skeleton;
  readonly gait: Locomotion;
  readonly feet: Feet;
  readonly body: BodyLayer;
  readonly model: ModelSpace;
  private readonly data: KestrelData;
  private readonly pose: Pose;
  private readonly blend: Inertializer;
  private readonly air: Airborne;
  private readonly cloth: Garment;

  /** Where the model stands in the world this frame. */
  readonly position = new Vector3();
  readonly rotation = new Quaternion();
  private readonly yawTurn = new Quaternion();

  private source: Source = 'run';
  private settleTime = 0;
  private readonly lastVel = new Vector3();
  private lastYaw = 0;
  private lastY = 0;
  private stepOffset = 0;
  private readonly pivot = new Spring();
  private readonly ankles: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly soles: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  private readonly floor: Plane = { point: new Vector3(), normal: new Vector3(0, 1, 0) };

  constructor(data: KestrelData) {
    this.data = data;
    this.sk = data.skeleton;
    this.rig = new Rig(data);
    this.gait = new Locomotion(data);
    this.pose = new Pose(this.sk);
    this.model = new ModelSpace(this.sk);
    this.blend = new Inertializer(this.sk);
    this.air = new Airborne(data);
    this.feet = new Feet(this.sk);
    this.body = new BodyLayer(this.sk);
    this.cloth = new Garment(this.sk);
  }

  private use(source: Source, halflife: number): void {
    this.source = source;
    this.blend.transition(halflife);
  }

  private onEvent(e: SimEvent, c: Character): void {
    switch (e.type) {
      case 'jump': {
        // The running clip takes off from the left foot. Swap sides when the right one is closer.
        const mirrored = !e.air && Math.abs(((this.gait.phase + 0.5) % 1) - 0.5) > 0.25;
        this.air.start(e.air ? 'double' : e.speed > 3 ? 'running' : 'standing', c.vel.y, mirrored);
        this.use('air', C.blend.jump);
        break;
      }
      case 'land':
        this.body.land(e.impact);
        if (c.speed > 1.5) {
          this.gait.stepInto(this.air.mirrored ? 1 : 0);
          this.use('run', C.blend.land);
        } else {
          this.settleTime = JUMP_TIMES.land;
          this.use('settle', C.blend.land);
        }
        break;
      case 'respawn':
        this.reset(c);
        break;
    }
  }

  private reset(c: Character): void {
    this.blend.reset();
    this.body.reset();
    this.feet.reset();
    this.cloth.reset();
    this.source = 'run';
    this.gait.run = 0;
    this.lastVel.set(0, 0, 0);
    this.lastYaw = c.yaw;
    this.lastY = c.pos.y;
    this.stepOffset = 0;
  }

  update(c: Character, view: View, events: readonly SimEvent[], world: CollisionWorld, dt: number): void {
    if (dt <= 0) return;
    for (const e of events) this.onEvent(e, c);
    const grounded = c.ground.on;
    if (!grounded && this.source !== 'air' && c.state === 'air') {
      this.air.start('fall', 0, false);
      this.use('air', C.blend.fall);
    }

    // Movement in her own space
    this.yawTurn.setFromAxisAngle(UP, view.yaw);
    _q.copy(this.yawTurn).invert();
    const local = _v.copy(view.vel).applyQuaternion(_q);
    const forward = local.z;
    const left = local.x;
    const step = view.vel.clone().sub(this.lastVel);
    this.lastVel.copy(view.vel);
    const localStep = step.clone().applyQuaternion(_q);
    const yawRate = angleTo(this.lastYaw, view.yaw) / dt;
    this.lastYaw = view.yaw;

    // Base pose
    this.gait.advance(dt, grounded ? forward : 0, grounded ? left : 0);
    if (this.source === 'air') {
      this.air.evaluate(this.pose, view.vel.y, this.dropBelow(world, view.pos), c.jumped, dt);
    } else if (this.source === 'settle') {
      this.settleTime += dt;
      this.data.clips.Jump.sample(this.settleTime, this.pose);
      if (view.speed > 0.8 || this.settleTime > this.data.clips.Jump.duration - 0.25) this.use('run', view.speed > 0.8 ? 0.07 : 0.14);
    } else {
      this.gait.evaluate(this.pose);
    }
    this.blend.apply(this.pose, dt);

    // Where the clips want her feet, before any layer moves the hips
    this.model.solve(this.pose);
    const { b } = this.sk;
    for (const k of [0, 1] as const) {
      const foot = k === 0 ? b.foot_l : b.foot_r;
      this.ankles[k].copy(this.model.pos[foot]);
      this.soles[k].copy(this.model.rot[foot]);
      if (this.source === 'run') this.gait.warp(this.ankles[k], k);
    }

    // Body layers
    const crouch = c.state === 'squat' ? C.blend.crouch : 0;
    this.body.drive(dt, localStep, view.speed, yawRate, grounded ? c.grade() : 0, grounded, crouch, this.gait.fast);
    this.body.apply(this.pose, this.gait, this.source === 'run' ? 1 : 0);
    if (this.source === 'air') this.brace(view.vel.y, dt);
    this.model.solve(this.pose);

    this.place(view, grounded, dt, c);
    this.feet.update(
      {
        pose: this.pose,
        model: this.model,
        position: this.position,
        rotation: this.rotation,
        yaw: this.yawTurn,
        ankles: this.ankles,
        soles: this.soles,
        contact: this.source === 'run' ? this.gait.contact : BOTH,
        grounded,
        velocity: view.vel,
      },
      world,
      dt,
    );

    this.floor.point.copy(this.position);
    this.floor.normal.copy(grounded ? c.ground.normal : UP);
    this.cloth.update(
      {
        pose: this.pose,
        model: this.model,
        position: this.position,
        rotation: this.rotation,
        velocity: view.vel,
        velocityStep: step,
        planes: grounded ? [this.floor] : [],
        loose: 1,
      },
      dt,
    );

    this.rig.object.position.copy(this.position);
    this.rig.object.quaternion.copy(this.rotation);
    this.rig.apply(this.pose);
  }

  /** Puts the model at her feet, tilted by the lean, with step edges smoothed out. */
  private place(view: View, grounded: boolean, dt: number, c: Character): void {
    // The simulation climbs a step in one tick. Hide everything the slope does not explain.
    const expected = grounded ? c.grade() * view.speed * dt : 0;
    if (grounded) this.stepOffset -= view.pos.y - this.lastY - expected;
    this.lastY = view.pos.y;
    this.stepOffset *= 1 - damp(C.feet.stepSmooth, dt);
    if (Math.abs(this.stepOffset) > 0.6) this.stepOffset = 0.6 * Math.sign(this.stepOffset);

    _e.set(this.body.tiltX.x, view.yaw, this.body.tiltZ.x);
    this.rotation.setFromEuler(_e);
    // On the ground she leans around her feet, in the air around her hips.
    this.pivot.update(grounded ? 0 : 0.95, 0.05, dt);
    _v.set(0, this.pivot.x, 0);
    this.position.copy(view.pos).add(_v);
    this.position.sub(_v.applyQuaternion(this.rotation));
    this.position.y += this.stepOffset;
  }

  private readonly flail = new Spring();
  private flailClock = 0;
  /** Long drops: arms come up and out for balance and the legs search for the ground. */
  private brace(vy: number, dt: number): void {
    const w = this.flail.update(smoothstep(9, 24, -vy), 0.12, dt);
    if (w < 0.01) return;
    this.flailClock += dt;
    const { b } = this.sk;
    const wave = Math.sin(this.flailClock * TAU * 1.3);
    add(this.pose, b.upperarm_l, Z, (0.95 + 0.16 * wave) * w);
    add(this.pose, b.upperarm_r, Z, -(0.95 - 0.16 * wave) * w);
    add(this.pose, b.upperarm_l, X, 0.25 * wave * w);
    add(this.pose, b.upperarm_r, X, -0.25 * wave * w);
    add(this.pose, b.spine_02, X, 0.16 * w);
    add(this.pose, b.head, X, 0.2 * w);
  }

  private dropBelow(world: CollisionWorld, p: Vector3): number {
    _v.set(p.x, p.y + 0.3, p.z);
    return world.down(_v, 60, _hit) ? Math.max(0, _hit.distance - 0.3) : 60;
  }
}

const BOTH = [true, true] as const;
