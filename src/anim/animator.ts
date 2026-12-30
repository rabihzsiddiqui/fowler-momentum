import { Box3, Euler, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, TAU, UP, Spring, angleTo, clamp, damp, lerp, saturate, smooth, smoothstep } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { Character } from '../sim/character';
import type { Strike } from '../sim/combat/strikes';
import type { SimEvent } from '../sim/events';
import { leftAlong } from '../sim/probes';
import type { TrickKind } from '../sim/trick';
import type { View } from '../sim/view';
import { Airborne } from './airborne';
import { BodyLayer, add } from './body';
import { JUMP_TIMES } from './clips';
import { Feet } from './feet';
import { Fighter } from './fighter';
import { Garment } from './garment';
import { lowest } from './hull';
import { Inertializer } from './inertialize';
import { type KestrelData, Rig } from './kestrel';
import { Locomotion } from './locomotion';
import { LIE_BACK, LIE_FRONT, RISE_BACK, RISE_FRONT } from './fightMoves';
import { CLING, HANG, HOP, KONG, MANTLE, ROLL, SLIDE, SLIDE_LOW, VAULT } from './moves';
import { Plants, basis, plantWeight } from './plants';
import { type Move, Poser, mixChannels, newChannels } from './poser';
import { Ragdoll } from './ragdoll';
import { ModelSpace, Pose, type Skeleton } from './skeleton';

type Source = 'run' | 'air' | 'settle' | 'trick' | 'hang' | 'slide' | 'roll' | 'wall' | 'cling' | 'strike' | 'dodge' | 'dive' | 'hurt' | 'down' | 'rise';
/** States with a pose source of their own in the fight. */
const FIGHT: ReadonlySet<string> = new Set(['strike', 'rush', 'dodge', 'dive', 'hurt', 'down', 'rise']);

const _q = new Quaternion();
const _v = new Vector3();
const _e = new Euler(0, 0, 0, 'YXZ');
const _w = new Vector3();
const _hit = new RayHit();
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const TRICKS: Record<TrickKind, Move> = { vault: VAULT, kong: KONG, hop: HOP, mantle: MANTLE };

/**
 * Turns the movement state into a pose, once per drawn frame.
 *
 *   baked clip or key poses -> inertialization -> body layers -> feet IK -> planted hands and feet -> cloth -> bones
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
  readonly plants: Plants;
  private readonly poser: Poser;
  readonly fighter: Fighter;
  readonly ragdoll: Ragdoll;
  /** Lying on her front rather than on her back. */
  private prone = false;
  private readonly scratch: Pose;
  private readonly keys = newChannels();
  private readonly keysB = newChannels();

  /** Where the model stands in the world this frame. */
  readonly position = new Vector3();
  readonly rotation = new Quaternion();
  readonly scale = 1;
  private readonly yawTurn = new Quaternion();

  private source: Source = 'run';
  private settleTime = 0;
  private readonly lastVel = new Vector3();
  private lastYaw = 0;
  private lastY = 0;
  private stepOffset = 0;
  private readonly pivot = new Spring();
  /** How much each foot belongs to the floor during fight moves, and whether it stands there. */
  private readonly floor: [number, number] = [0, 0];
  private readonly stands: [boolean, boolean] = [false, false];
  private wasPlanted = false;
  private wasGrounded = false;
  private readonly ankles: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly soles: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  /** How far stride warping moved each ankle. Fades when another source takes over. */
  private readonly warp: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private warpWeight = 1;
  /** Ground she is laid out along while sliding and rolling. */
  private readonly surface = new Vector3(0, 1, 0);
  private readonly swing = new Spring(1);
  private side: 1 | -1 = 1;
  private readonly around = new Box3();
  /** How far she is laid out against a wall, and the wall itself. Fades after she leaves it. */
  private readonly onWall = new Spring();
  private readonly wallNormal = new Vector3(1, 0, 0);
  private readonly wallAlong = new Vector3(0, 0, 1);
  private wallSide: 1 | -1 = 1;
  private wallGap = 0;
  private readonly coil = new Spring();
  private readonly steps = new Quaternion();
  private readonly stance = new Quaternion();
  private readonly up = new Vector3(0, 1, 0);

  constructor(data: KestrelData) {
    this.data = data;
    this.sk = data.skeleton;
    this.rig = new Rig(data);
    this.gait = new Locomotion(data);
    this.pose = new Pose(this.sk);
    this.model = new ModelSpace(this.sk);
    this.blend = new Inertializer(this.sk);
    this.air = new Airborne(data);
    this.feet = new Feet(this.sk, data.hull);
    this.body = new BodyLayer(this.sk);
    this.cloth = new Garment(this.sk);
    this.plants = new Plants(this.sk);
    this.poser = new Poser(this.sk);
    this.fighter = new Fighter(data, this.poser);
    this.scratch = new Pose(this.sk);
    this.ragdoll = new Ragdoll(this.sk);
  }

  private use(source: Source, halflife: number): void {
    // Anything she does on purpose starts from the pose on screen and leaves the physics behind.
    if (this.ragdoll.active && source !== 'hurt' && source !== 'down') {
      this.blend.observe(this.pose, 1);
      this.blend.observe(this.pose, 1);
      this.ragdoll.stop();
    }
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
        this.body.land(e.kind === 'roll' ? e.impact * 0.35 : e.impact);
        if (e.kind === 'roll' || c.state === 'slide') break;
        if (c.speed > 1.5) {
          this.gait.stepInto(this.air.mirrored ? 1 : 0);
          this.use('run', C.blend.land);
        } else {
          this.settleTime = JUMP_TIMES.land;
          this.use('settle', C.blend.land);
        }
        break;
      case 'trick':
        this.side = c.trick!.side;
        this.use('trick', C.blend.trick);
        break;
      case 'grab':
        // She swings in with the speed she arrived at.
        this.swing.set(1 - Math.min(1, e.speed * 0.09 * C.hands.swing), -e.speed * 0.9 * C.hands.swing);
        this.use('hang', C.blend.trick);
        break;
      case 'wall':
        this.wallSide = e.side;
        this.coil.set(0);
        if (e.run) {
          this.gait.stepInto(e.side === 1 ? 0 : 1);
          this.use('wall', C.blend.trick);
        } else {
          // She lands on the wall with both feet and gives way.
          this.coil.v = Math.min(9, e.speed * 1.4);
          this.use('cling', C.blend.trick);
        }
        break;
      case 'strike':
        // Every strike of a combo is a switch of its own.
        this.use('strike', C.blend.strike);
        break;
      case 'dive':
        this.use('dive', e.landed ? 0.025 : C.blend.strike);
        if (e.landed) this.body.land(Math.max(5, -this.lastVel.y) * 0.3);
        break;
      case 'hit':
        this.fighter.meets(e.weight === 'heavy' ? 1.5 : e.weight === 'finisher' ? 1.2 : e.weight === 'light' ? 1 : 0);
        break;
      case 'hurt':
        this.ragdoll.start(this.model, this, c.vel);
        if (e.down) {
          this.prone = false;
          this.ragdoll.topple(e.dir, Math.min(7, 1.5 + e.power * 0.5) * C.ragdoll.react, c.pos.y);
        } else {
          this.ragdoll.push(e.dir, Math.min(5.5, 1.4 + e.power * 0.6) * C.ragdoll.react, e.at, 0.5);
          // A blow that knocks her back also restarts the stagger.
          this.use('hurt', C.blend.strike);
        }
        break;
      case 'guard':
        if (e.what === 'up') break;
        this.ragdoll.start(this.model, this, c.vel);
        this.ragdoll.push(_v.set(-Math.sin(c.yaw), 0.15, -Math.cos(c.yaw)), (e.what === 'break' ? 4.5 : 2) * C.ragdoll.react, _w.copy(c.pos).setY(c.pos.y + 1.2), 0.45);
        break;
      case 'cast':
        this.fighter.cast(e.spell);
        this.blend.transition(0.025);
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
    this.plants.clear();
    this.fighter.reset();
    this.ragdoll.stop();
    this.surface.copy(UP);
    this.onWall.set(0);
    this.source = 'run';
    this.sinceTrick = 9;
    this.gait.run = 0;
    this.lastVel.set(0, 0, 0);
    this.lastYaw = c.yaw;
    this.lastY = c.pos.y;
    this.stepOffset = 0;
  }

  update(c: Character, view: View, events: readonly SimEvent[], world: CollisionWorld, dt: number): void {
    if (dt <= 0) return;
    for (const e of events) this.onEvent(e, c);
    this.follow(c);
    if (this.source !== 'strike') this.fighter.swing = null;
    const grounded = c.ground.on;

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

    const busy = [this.plants.hands[0].weight > 0.05, this.plants.hands[1].weight > 0.05] as const;
    const held = this.source === 'trick' || this.source === 'hang' || this.source === 'cling';
    if (this.fighter.update(c, view, dt, held ? BOTH : busy)) this.blend.transition(0.09);

    // Base pose
    if (this.source === 'wall') this.gait.advance(dt, view.vel.length(), 0);
    else this.gait.advance(dt, grounded ? forward : 0, grounded ? left : 0);
    if (this.source === 'air') {
      this.air.evaluate(this.pose, view.vel.y, this.dropBelow(world, view.pos), c.jumped, dt);
    } else if (this.source === 'settle') {
      this.settleTime += dt;
      this.data.clips.Jump.sample(this.settleTime, this.pose);
      if (view.speed > 0.8 || this.settleTime > this.data.clips.Jump.duration - 0.25) this.use('run', view.speed > 0.8 ? 0.07 : 0.14);
    } else if (this.source === 'run' || this.source === 'wall') {
      this.gait.evaluate(this.pose, this.source === 'run' ? this.fighter.stance(c) : null);
    } else if (this.source === 'strike') {
      this.fighter.strike(c.fight.strike ?? this.lastStrike!, view.time, this.pose);
      this.lastStrike = c.fight.strike ?? this.lastStrike;
    } else if (this.source === 'dodge') {
      this.fighter.dodge(c, view, this.pose);
    } else if (this.source === 'dive') {
      this.fighter.dive(c, view, this.pose);
    } else if (this.source === 'hurt') {
      const { staggered } = c.fight;
      this.fighter.hurt(view.time / (staggered ? C.guard.stagger : C.kestrel.hurt), staggered, c.fight.arms !== 'hands', this.pose);
    } else {
      this.keyed(c, view, dt);
    }
    if (this.source === 'run' || this.source === 'air' || this.source === 'settle') this.fighter.overlay(c, this.pose, this.source === 'run' ? this.gait.run : 0);
    this.fighter.grip(this.pose);
    this.fighter.shiver(this.pose);
    if (this.source !== 'down') this.blend.apply(this.pose, dt);

    // Where the clips want her feet, before any layer moves the hips
    this.model.solve(this.pose);
    const { b } = this.sk;
    const planted = (this.source === 'strike' && c.state !== 'rush') || this.source === 'hurt' || (this.source === 'dive' && c.fight.landed >= 0);
    for (const k of [0, 1] as const) {
      const foot = k === 0 ? b.foot_l : b.foot_r;
      this.ankles[k].copy(this.model.pos[foot]);
      this.soles[k].copy(this.model.rot[foot]);
      if (this.source === 'run' || this.source === 'wall') {
        this.warpWeight = Math.min(1, this.warpWeight + dt / 0.12);
        this.warp[k].copy(this.ankles[k]);
        this.gait.warp(this.warp[k], k);
        this.warp[k].sub(this.ankles[k]).multiplyScalar(this.warpWeight);
      } else {
        this.warpWeight = 0;
        this.warp[k].multiplyScalar(1 - damp(0.04, dt));
      }
      this.ankles[k].add(this.warp[k]);
      // Standing feet stay on the floor while the switch from the last pose still fades.
      // A foot that was in the air needs a moment to get there, and one that leaves lets go softly.
      if (!planted) this.floor[k] = 0;
      else if (!this.wasPlanted && (this.feet.feet[k].locked || this.source === 'dive')) this.floor[k] = 1;
      else this.floor[k] = saturate(this.floor[k] + (this.fighter.contact[k] ? dt / 0.07 : -dt / 0.07));
      this.ankles[k].y = lerp(this.ankles[k].y, this.fighter.ankleY[k], smooth(this.floor[k]));
      this.stands[k] = this.floor[k] >= 1;
    }
    this.wasPlanted = planted;

    // Body layers
    const pushing = c.state === 'wall' && c.wall!.run && c.wall!.push >= 0;
    const crouch = c.state === 'squat' ? C.blend.crouch : pushing ? C.wall.crouch : 0;
    this.body.drive(dt, localStep, view.speed, yawRate, grounded ? c.grade() : 0, grounded, crouch, this.gait.fast);
    this.body.apply(this.pose, this.gait, this.source === 'run' || this.source === 'wall' ? 1 : 0);
    this.lay(c, view, dt);
    if (this.source === 'air') this.brace(view.vel.y, dt);
    this.model.solve(this.pose);

    this.rest(c, dt);

    const standing = (grounded && (this.source === 'run' || this.source === 'settle' || planted)) || this.source === 'wall';
    this.place(view, grounded, dt, c);
    this.position.addScaledVector(this.surface, this.lift);
    if (this.source === 'wall') this.touchWall(view);
    else this.plants.reach(this.model, this.position, this.rotation, dt);
    this.feet.update(
      {
        pose: this.pose,
        model: this.model,
        position: this.position,
        rotation: this.rotation,
        above: this.source === 'wall' ? 0 : this.stepOffset,
        up: this.up,
        steps: this.steps,
        stance: this.stance,
        ankles: this.ankles,
        soles: this.soles,
        contact: this.source === 'run' || this.source === 'wall' ? this.gait.contact : planted ? this.stands : BOTH,
        grounded: standing,
        standing: this.source === 'hurt' || this.source === 'settle' || (this.source === 'run' && this.gait.run < 0.3),
        velocity: view.vel,
        toes: planted,
      },
      world,
      dt,
    );
    this.sinceTrick = this.source === 'trick' ? 0 : this.sinceTrick + dt;
    if (c.trick && this.sinceTrick < 0.4) this.plants.clearLegs(this.pose, this.model, this.position, this.rotation, c.trick.over);
    this.plants.solve(this.pose, this.model, this.position, this.rotation, dt, world);
    this.physics(c, view, world, dt);

    this.around.setFromCenterAndSize(_v.copy(this.position).setY(this.position.y + 0.8), _w.set(3, 3.4, 3));
    const solids = world.query(this.around);
    this.cloth.update(
      {
        pose: this.pose,
        model: this.model,
        position: this.position,
        rotation: this.rotation,
        velocity: view.vel,
        velocityStep: step,
        solids,
        loose: this.source === 'roll' || this.source === 'down' ? 0.2 : 1,
        whip: this.fighter.swing ? C.chain.cloth : 1,
      },
      dt,
    );

    this.rig.object.position.copy(this.position);
    this.rig.object.quaternion.copy(this.rotation);
    this.rig.apply(this.pose);
  }

  /** Picks the source of the base pose from the movement state. */
  private follow(c: Character): void {
    const { state } = c;
    // Guard, charge and both styles stand differently, and none of them may pop in.
    const kind = state === 'guard' || state === 'charge' ? `${state} ${c.fight.arms}` : c.fight.arms;
    if (kind !== this.stanceKind) {
      this.stanceKind = kind;
      if (this.source === 'run') this.blend.transition(0.06);
    }
    if (FIGHT.has(state)) {
      const source = state === 'rush' ? 'strike' : (state as Source);
      if (this.source === source) return;
      if (state === 'down' && c.landing.kind === 'crash' && c.landing.since < 0.1) this.crash(c);
      this.use(source, state === 'rise' ? C.ragdoll.recover : C.blend.strike);
      return;
    }
    if (state === 'air' && this.source !== 'air') {
      this.air.start('fall', 0, false);
      this.use('air', C.blend.fall);
    } else if (state === 'slide' && this.source !== 'slide') {
      this.side = c.lead;
      this.use('slide', C.blend.trick * 1.3);
    } else if (state === 'roll' && this.source !== 'roll') {
      this.side = c.lead;
      this.use('roll', C.blend.trick);
    } else if (GROUNDED.has(state) && this.source !== 'run' && this.source !== 'settle') {
      // Out of a trick on the foot that is in front.
      const front = this.source === 'trick' && (c.trick?.kind === 'vault' || c.trick?.kind === 'kong') ? 1 : 0;
      if (c.speed > 1.5) this.gait.stepInto((this.side === 1 ? front : 1 - front) as 0 | 1);
      this.use('run', FIGHT.has(this.source) ? C.blend.strikeOut : C.blend.trickOut);
    }
  }

  /** Hits the ground too hard to stay on her feet. */
  private crash(c: Character): void {
    const forward = Math.sin(c.yaw) * this.lastVel.x + Math.cos(c.yaw) * this.lastVel.z;
    this.prone = forward > -1;
    _v.copy(this.lastVel).setY(-Math.min(9, c.landing.impact * 0.4));
    this.ragdoll.start(this.model, this, _v);
    this.ragdoll.topple(_v.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)).multiplyScalar(this.prone ? 1 : -1), 2 + Math.abs(forward) * 0.4, c.pos.y);
  }

  /** Hits, knockdowns and falls: physics moves her joints, the animation pulls them back. */
  private physics(c: Character, view: View, world: CollisionWorld, dt: number): void {
    const doll = this.ragdoll;
    if (this.source === 'down') {
      const rested = c.ground.on ? smoothstep(0.1, 0.7, view.time) : 0;
      // Which side she ends up on is decided by the fall, not by the pose.
      if (c.ground.on && view.time < 0.35) this.prone = doll.facing(_v).y < 0;
      doll.start(this.model, this, view.vel);
      doll.update(this.model, this, { limp: 1, anchor: view.pos, settle: rested * 5 }, world, dt);
      this.position.addScaledVector(this.surface, -this.lift);
      doll.write(this.pose, this.model, this, false);
      this.blend.observe(this.pose, dt);
    } else if (this.source === 'rise') {
      doll.stop();
    } else if (doll.active) {
      doll.update(this.model, this, { limp: 0, anchor: view.pos, settle: 0 }, world, dt);
      doll.write(this.pose, this.model, this, true, doll.grip);
      if (doll.grip <= 0) doll.stop();
    }
  }

  /** Base pose for everything the file has no clip for: key poses on top of the idle, with its hands, face and cloth. */
  private keyed(c: Character, view: View, dt: number): void {
    const out = this.scratch;
    this.data.clips.Idle_Bolt.sample(c.clock, out);
    const { hands, feet } = this.plants;
    if (this.source === 'trick' && c.trick) {
      const t = c.trick;
      TRICKS[t.kind].sample(view.time / t.duration, this.keys);
      for (const k of [0, 1] as const) {
        const hand = t.hands[k];
        const foot = t.feet[k];
        if (hand) hands[k].set(hand, plantWeight(hand, view.time));
        if (foot) feet[k].set(foot, plantWeight(foot, view.time, 0.09));
      }
    } else if (this.source === 'hang' && c.hang) {
      this.side = 1;
      this.swing.updateBouncy(1, 0.16, 0.55, dt);
      HANG.sample(this.swing.x, this.keys);
      this.hangPlants(c, dt);
    } else if (this.source === 'cling' && c.wall) {
      this.side = 1;
      this.coil.updateBouncy(c.wall.push >= 0 ? 1 : 0.25, 0.05, 0.3, dt);
      CLING.sample(clamp(this.coil.x, 0, 1), this.keys);
      this.clingPlants(c, dt);
    } else if (this.source === 'slide') {
      SLIDE.sample(0, this.keys);
      mixChannels(this.keys, SLIDE_LOW.sample(0, this.keysB), smoothstep(6, 13, view.speed));
    } else if (this.source === 'roll') {
      ROLL.sample(view.time / C.roll.time, this.keys);
    } else if (this.source === 'down') {
      this.side = 1;
      (this.prone ? LIE_FRONT : LIE_BACK).sample(0, this.keys);
    } else if (this.source === 'rise') {
      this.side = 1;
      (this.prone ? RISE_FRONT : RISE_BACK).sample(view.time / C.kestrel.rise, this.keys);
    }
    this.poser.write(this.keys, out);
    if (this.side === 1) this.pose.copy(out);
    else this.pose.mirrorFrom(out, this.sk);
  }

  private hangPlants(c: Character, dt: number): void {
    const h = c.hang!;
    const left = leftAlong(h.out);
    const glide = damp(0.035, dt);
    const ease = smoothstep(0, Math.max(0.04, C.ledge.snapTime * 0.85), c.time);
    for (const k of [0, 1] as const) {
      const s = k === 0 ? 1 : -1;
      const point = _w.copy(h.hands[k]).addScaledVector(h.out, -0.055);
      this.plants.hands[k].set({ point, normal: UP, along: _v.copy(h.out).negate() }, ease, glide);
      // Balls of the feet on the wall, one a little higher. They lift off while she swings out.
      point.copy(h.edge).addScaledVector(left, s * 0.12).addScaledVector(UP, -C.ledge.footDrop - (k === 0 ? 0 : C.ledge.footSplit));
      const pressed = Math.max(0, 1 - Math.abs(1 - this.swing.x) * 3.5) * ease;
      this.plants.feet[k].set({ point, normal: h.out, along: UP }, pressed, glide);
    }
  }

  private lastStrike: Strike | null = null;
  private stanceKind = 'daggers';
  private sinceTrick = 9;
  private lift = 0;
  private lying = 0;
  /** Slides and rolls: whatever part of her is lowest rests on the ground, no more and no less. */
  private rest(c: Character, dt: number): void {
    const flat = (LYING.has(this.source) || (c.state === 'rush' && c.fight.strike?.rush === 'slide')) && c.ground.on;
    this.lying += ((flat ? 1 : 0) - this.lying) * damp(0.03, dt);
    this.lift = 0;
    if (this.lying < 0.01) return;
    this.lift = clamp(-lowest(this.data.hull, this.model), -0.3, 0.3) * this.lying;
  }

  /** Hands and feet against a wall she met head on. */
  private clingPlants(c: Character, dt: number): void {
    const w = c.wall!;
    const left = leftAlong(w.normal);
    const ease = smoothstep(0, 0.07, c.time);
    const glide = damp(0.02, dt);
    for (const k of [0, 1] as const) {
      const s = k === 0 ? 1 : -1;
      const point = _w.copy(w.point).addScaledVector(left, s * 0.2).addScaledVector(UP, C.wall.handHeight + s * 0.05);
      this.plants.hands[k].set({ point, normal: w.normal, along: UP }, ease * C.wall.hand, glide);
      point.copy(w.point).addScaledVector(left, s * 0.13).addScaledVector(UP, 0.32 + s * 0.13);
      this.plants.feet[k].set({ point, normal: w.normal, along: UP }, ease, glide);
    }
  }

  /** Wall runs: works out how far she lies against the wall and rolls chest and head back towards upright. */
  private lay(c: Character, view: View, dt: number): void {
    const running = this.source === 'wall' && c.wall;
    if (running) {
      this.wallNormal.copy(c.wall!.normal);
      this.wallAlong.copy(c.wall!.along);
      this.wallGap = Math.max(0, _v.subVectors(view.pos, c.wall!.point).dot(this.wallNormal));
    }
    const w = this.onWall.update(running ? 1 : 0, running ? C.wall.halflife : C.wall.halflife * 1.6, dt);
    if (w < 0.002) return;
    const { b } = this.sk;
    const lean = this.wallSide * C.wall.tilt * DEG * w;
    for (const bone of [b.spine_01, b.spine_02, b.spine_03]) add(this.pose, bone, Z, (-lean * C.wall.chest) / 3);
    add(this.pose, b.neck_01, Z, -lean * (1 - C.wall.chest) * 0.35);
    add(this.pose, b.head, Z, -lean * (1 - C.wall.chest) * 0.35);
  }

  /** The hand next to the wall runs along it. */
  private touchWall(view: View): void {
    const k = this.wallSide === 1 ? 0 : 1;
    const n = this.wallNormal;
    const ahead = this.wallAlong;
    const sway = 0.16 + 0.07 * Math.sin(this.gait.phase * TAU);
    const point = view.pos.clone().addScaledVector(n, -this.wallGap).addScaledVector(ahead, sway).addScaledVector(UP, C.wall.handHeight);
    const along = _v.copy(UP).addScaledVector(ahead, 0.8);
    this.plants.hands[k].set({ point, normal: n, along }, smoothstep(0.35, 0.95, this.onWall.x) * C.wall.hand);
  }

  /** Puts the model at her feet, tilted by the lean, with step edges smoothed out. */
  private place(view: View, grounded: boolean, dt: number, c: Character): void {
    // The simulation climbs a step in one tick. Hide everything the slope does not explain.
    const expected = grounded ? c.grade() * view.speed * dt : 0;
    // The last bit of a fall is no step.
    if (grounded && this.wasGrounded) this.stepOffset -= view.pos.y - this.lastY - expected;
    this.wasGrounded = grounded;
    this.lastY = view.pos.y;
    this.stepOffset *= 1 - damp(C.feet.stepSmooth, dt);
    if (Math.abs(this.stepOffset) > 0.6) this.stepOffset = 0.6 * Math.sign(this.stepOffset);

    const flat = LYING.has(this.source);
    if (!grounded || flat || this.source === 'trick' || FIGHT.has(this.source)) this.body.relax(dt);
    _e.set(this.body.tiltX.x, view.yaw, this.body.tiltZ.x);
    this.rotation.setFromEuler(_e);
    // Low moves lie along the slope instead of standing upright on it.
    this.surface.lerp(flat && grounded ? c.ground.normal : UP, damp(0.05, dt)).normalize();
    this.rotation.premultiply(_q.setFromUnitVectors(UP, this.surface));
    this.steps.copy(this.rotation);
    this.stance.copy(this.yawTurn);
    this.up.copy(UP);
    const w = clamp(this.onWall.x, 0, 1);
    if (w > 0.002) {
      // Tilt away from the wall around her direction of travel, with the steps laid flat against it.
      const n = this.wallNormal;
      this.rotation.premultiply(_q.setFromAxisAngle(_v.crossVectors(UP, n).normalize(), C.wall.tilt * DEG * w));
      basis(n, this.wallAlong, _q);
      this.steps.copy(this.rotation).slerp(_q, w);
      this.stance.copy(this.rotation).slerp(_q, C.wall.soles * w);
      if (this.source === 'wall') this.up.copy(n);
    }
    // On the ground she leans around her feet, in the air around her hips.
    this.pivot.update(grounded || this.source === 'wall' ? 0 : 0.95, 0.05, dt);
    _v.set(0, this.pivot.x, 0);
    this.position.copy(view.pos).add(_v);
    this.position.sub(_v.applyQuaternion(this.rotation));
    this.position.y += this.stepOffset;
    this.position.addScaledVector(this.wallNormal, -this.wallGap * w);
  }

  private readonly flail = new Spring();
  private flailClock = 0;
  /** Long drops: arms come up and out for balance and the legs search for the ground. */
  private brace(vy: number, dt: number): void {
    const w = this.flail.update(smoothstep(C.fall.from, Math.max(C.fall.full, C.fall.from + 0.1), -vy), 0.12, dt);
    if (w < 0.01) return;
    this.flailClock += dt;
    const { b } = this.sk;
    const wave = Math.sin(this.flailClock * TAU * C.fall.rate) * C.fall.arms;
    const up = C.fall.arms;
    add(this.pose, b.upperarm_l, Z, (up + 0.17 * wave) * w);
    add(this.pose, b.upperarm_r, Z, -(up - 0.17 * wave) * w);
    add(this.pose, b.upperarm_l, X, 0.26 * wave * w);
    add(this.pose, b.upperarm_r, X, -0.26 * wave * w);
    add(this.pose, b.spine_02, X, 0.17 * up * w);
    add(this.pose, b.head, X, 0.21 * up * w);
  }

  private dropBelow(world: CollisionWorld, p: Vector3): number {
    _v.set(p.x, p.y + 0.3, p.z);
    return world.down(_v, 60, _hit) ? Math.max(0, _hit.distance - 0.3) : 60;
  }
}

const BOTH = [true, true] as const;
const LYING: ReadonlySet<string> = new Set(['slide', 'roll', 'rise', 'down']);
const GROUNDED: ReadonlySet<string> = new Set(['ground', 'squat', 'guard', 'charge']);
