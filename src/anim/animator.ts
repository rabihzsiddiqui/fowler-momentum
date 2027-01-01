import { Box3, Euler, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, TAU, UP, Spring, angleTo, approach, clamp, damp, lerp, saturate, smooth, smoothstep, yawOf } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { Character } from '../sim/character';
import type { Strike } from '../sim/combat/strikes';
import type { SimEvent } from '../sim/events';
import { leftAlong } from '../sim/probes';
import { type TrickKind, hipsOver } from '../sim/trick';
import type { View } from '../sim/view';
import { Airborne } from './airborne';
import { AimBody, type Aimed } from './aim/aimBody';
import { forceOf, releaseOf } from './aim/flick';
import { Bearing } from './bearing';
import { BodyLayer, add } from './body';
import { Cape } from './cape';
import { Carry } from './carry';
import { Climb } from './climb';
import { JUMP_TIMES } from './clips';
import { BALL, Feet } from './feet';
import { Fighter, type Stride } from './fighter';
import { Gaze } from './gaze';
import { lowest, profile } from './hull';
import { Inertializer } from './inertialize';
import { type KestrelData, Rig } from './kestrel';
import { ANKLE, Locomotion } from './locomotion';
import { LIE_BACK, LIE_FRONT, RISE_BACK, RISE_FRONT } from './fightMoves';
import { CLING, HANG, HOP, KONG, LEAP, MANTLE, SPRING, VAULT } from './moves';
import { BALL_UP, Plants, isBelow, plantWeight } from './plants';
import { RollHolds } from './rollHolds';
import { strikePose } from './strikes';
import { StrikeHolds } from './strikeHolds';
import { MOVING } from './strikes/moving';
import { type Move, Poser, mirrorChannels, newChannels } from './poser';
import { Ragdoll } from './ragdoll';
import { ModelSpace, Pose, type Skeleton, nlerp } from './skeleton';
import { type GarmentInput, Skirt } from './skirt';
import { WallRun } from './wallRun';
import { Leap } from './leap';
import { Soar } from './soar';
import { Low } from './low';
import { Wings } from './wings';

type Source = 'run' | 'wind' | 'air' | 'settle' | 'trick' | 'hang' | 'slide' | 'roll' | 'wall' | 'cling' | 'strike' | 'dodge' | 'dive' | 'fuse' | 'hurt' | 'down' | 'rise' | 'aim';
/** From here to here a fall is too deep for her feet (m/s). */
const DEEP = [23, 30] as const;
/** Where a jump says what she looks at. */
const LEAPING: ReadonlySet<string> = new Set(['wind', 'air', 'settle']);
/** Where an arm is free to hold a Bolt. */
const BEARING: ReadonlySet<Source> = new Set<Source>(['run', 'wind', 'air', 'settle']);
/** States with a pose source of their own in the fight. */
const FIGHT: ReadonlySet<string> = new Set(['strike', 'rush', 'dodge', 'dive', 'hurt', 'down', 'rise']);

const _q = new Quaternion();
const _v = new Vector3();
const _e = new Euler(0, 0, 0, 'YXZ');
const _w = new Vector3();
const _u = new Vector3();
/** Heels off the wall she clings to. */
const HEELS = 0.6;
/** Off a wall: how far she leans out of it, and how much more the pushing leg points at it, in degrees. */
const LEAN = 25;
const REACH = 10;
const _hit = new RayHit();
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
/** A knee bent less than this counts as straight. */
const KNEE = 6 * DEG;
/** How far a knee is bent. */
const bend = (calf: Quaternion) => 2 * Math.atan2(calf.x, calf.w);
const TRICKS: Record<TrickKind, Move> = { vault: VAULT, kong: KONG, hop: HOP, mantle: MANTLE };

/**
 * Turns the movement state into a pose, once per drawn frame.
 *
 *   baked clip or key poses -> inertialization -> body layers -> head -> feet IK -> planted hands and feet -> skirt -> cape -> bones
 *
 * It only reads the character. Nothing here feeds back into movement.
 */
export class Animator {
  readonly rig: Rig;
  readonly sk: Skeleton;
  readonly gait: Locomotion;
  readonly feet: Feet;
  readonly body: BodyLayer;
  readonly gaze: Gaze;
  readonly model: ModelSpace;
  private readonly data: KestrelData;
  private readonly pose: Pose;
  private readonly blend: Inertializer;
  private readonly air: Airborne;
  private readonly skirt: Skirt;
  readonly cape: Cape;
  readonly wings: Wings;
  readonly plants: Plants;
  private readonly holds: RollHolds;
  private readonly palms: StrikeHolds;
  /** The run under an attack that grows out of it. */
  readonly carry = new Carry();
  /** The strike began in a roll. */
  private risen = false;
  /** 1 to 0 after an attack out of her run: how much her feet still go by the run alone. */
  private sure = 0;
  /** 0 to 1: how far she already reaches for the ground at the end of an attack in the air. */
  private reaching = 0;
  /** How her legs were turned in the last picture and in the one before. */
  private readonly seen = Array.from({ length: 6 }, () => new Quaternion());
  private readonly stepped = Array.from({ length: 6 }, () => new Quaternion());
  readonly wallRun: WallRun;
  private readonly legs: number[];
  /** Legs, arms, hands and fingers. */
  private readonly limbs: number[];
  private readonly poser: Poser;
  readonly fighter: Fighter;
  /** All of her while she aims. */
  readonly aimBody: AimBody;
  /** The arm with a Bolt in it while she doesn't. */
  readonly bearing: Bearing;
  /** A charged Bolt throws her back in so many seconds, this hard (m/s). */
  private readonly recoil = { wait: 0, speed: 0 };
  private golden = false;
  /** She aims with her feet on the ground. */
  private treads = true;
  private readonly stride: Stride = { run: 0, phase: 0, turning: 0 };
  private readonly aimed: Aimed = { spell: 'bolt', charge: 0, over: 0, grounded: true, phase: 0, drift: new Vector3(), pitch: 0, aside: 0, turning: 0, armed: false };
  readonly ragdoll: Ragdoll;
  /** Lying on her front rather than on her back. */
  private prone = false;
  private readonly scratch: Pose;
  private readonly scratchB: Pose;
  private readonly keys = newChannels();

  /** Where the model stands in the world this frame. */
  readonly position = new Vector3();
  readonly rotation = new Quaternion();
  readonly scale = 1;
  private readonly yawTurn = new Quaternion();

  private source: Source = 'run';
  private settleTime = 0;
  private readonly lastVel = new Vector3();
  private lastYaw = 0;
  /** How fast she turns to the left (rad/s). */
  private bend = 0;
  /** How much her shoulders and hips turn with her steps, 0 to 1. It comes and goes softly, the poses are blended before it. */
  private striding = 0;
  private readonly climb = new Climb();
  private readonly pivot = new Spring();
  /** How much each foot belongs to the floor during fight moves, and whether it stands there. */
  private readonly floor: [number, number] = [0, 0];
  private readonly stands: [boolean, boolean] = [false, false];
  private wasPlanted = false;
  private readonly ground = [{ down: false, at: new Vector3() }, { down: false, at: new Vector3() }];
  private readonly ankles: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly soles: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  /** The same for the run under a blow, and which of its feet are on the ground. */
  private readonly run: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly runSoles: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  private readonly stepping: [boolean, boolean] = [false, false];
  /** How far stride warping moved each ankle. Fades when another source takes over. */
  private readonly warp: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private warpWeight = 1;
  /** Seconds since a kick in the air landed. */
  private sinceKick = 9;
  /** Ground she is laid out along while sliding and rolling. */
  private readonly surface = new Vector3(0, 1, 0);
  private readonly swing = new Spring(1);
  private side: 1 | -1 = 1;
  private readonly around = new Box3();
  private readonly coil = new Spring();
  /** The pose of a jump off a wall, whether her right leg pushes last, and the way out of that wall. */
  private leaping: Move | null = null;
  private leapRight = false;
  /** A jump on her wings. */
  private readonly soar = new Soar();
  /** Every other jump, from the wind-up to the landing. */
  readonly leap = new Leap();
  /** Slides and rolls. */
  private readonly low: Low;
  private readonly away = new Vector3();
  /** The foot that catches a wall last. */
  private second: 0 | 1 = 0;
  /** Seconds since she last ran on a wall. */
  private offWall = 9;

  constructor(data: KestrelData) {
    this.data = data;
    this.sk = data.skeleton;
    this.cape = new Cape(this.sk, data.scene);
    this.wings = new Wings(this.sk);
    this.rig = new Rig(data, this.cape, this.wings);
    this.gait = new Locomotion(data);
    this.pose = new Pose(this.sk);
    this.model = new ModelSpace(this.sk);
    this.blend = new Inertializer(this.sk);
    this.air = new Airborne(data);
    this.feet = new Feet(this.sk, data.hull);
    this.body = new BodyLayer(this.sk);
    this.gaze = new Gaze(this.sk);
    this.skirt = new Skirt(this.sk, data.scene);
    this.plants = new Plants(this.sk);
    this.wallRun = new WallRun(this.sk);
    const { b } = this.sk;
    this.legs = [b.thigh_l, b.calf_l, b.foot_l, b.thigh_r, b.calf_r, b.foot_r];
    const arms = [b.upperarm_l, b.upperarm_r];
    this.limbs = this.sk.parents.map((_, i) => i).filter((i) => i < this.sk.bodyCount && (this.legs.includes(i) || arms.some((a) => isBelow(this.sk, i, a))));
    this.poser = new Poser(this.sk);
    this.scratch = new Pose(this.sk);
    this.scratchB = new Pose(this.sk);
    this.holds = new RollHolds(this.sk, this.poser, this.plants, this.scratchB);
    this.ragdoll = new Ragdoll(this.sk);
    this.aimBody = new AimBody(this.sk);
    this.bearing = new Bearing(this.sk, this.aimBody);
    const model = new ModelSpace(this.sk);
    const pose = new Pose(this.sk);
    const strike = (keys: Float32Array) => {
      data.clips.Idle_Bolt.sample(0, pose);
      this.poser.write(keys, pose);
      model.solve(pose);
    };
    const { sk } = this;
    const limbs = data.hull.flatMap((h) => {
      const limb = isBelow(sk, h.bone, b.hand_l) ? 'handL' : isBelow(sk, h.bone, b.hand_r) ? 'handR' : isBelow(sk, h.bone, b.foot_l) ? 'footL' : isBelow(sk, h.bone, b.foot_r) ? 'footR' : null;
      return h.points.map(() => limb);
    });
    this.low = new Low(
      Object.assign((keys: Float32Array) => (strike(keys), lowest(data.hull, model)), { outline: (keys: Float32Array) => (strike(keys), profile(data.hull, model)), limbs }),
    );
    this.fighter = new Fighter(data, this.poser, this.low.lowest, this.aimBody);
    this.palms = new StrikeHolds(this.sk, this.fighter, this.plants);
    this.fighter.prepare(MOVING.daggers.slide!);
  }

  /** Her feet in this picture, left and right: whether they stand on something, and where the ankles are in the world. */
  footing(): readonly { down: boolean; at: Vector3 }[] {
    const { b } = this.sk;
    return this.ground.map((foot, k) => {
      foot.down = this.source === 'wall' ? !this.wallRun.steps[k].free : this.feet.feet[k].down;
      foot.at.copy(this.model.pos[k === 0 ? b.foot_l : b.foot_r]).applyQuaternion(this.rotation).add(this.position);
      return foot;
    });
  }

  private use(source: Source, halflife: number): void {
    // Anything she does on purpose starts from the pose on screen and leaves the physics behind.
    if (this.ragdoll.active && source !== 'hurt' && source !== 'down') {
      this.blend.observe(this.pose, 1, this.sk.bodyCount);
      this.blend.observe(this.pose, 1, this.sk.bodyCount);
      this.ragdoll.stop();
    }
    if (this.source === 'aim' && source !== 'aim' && this.aimed.spell === 'bolt' && this.aimed.charge > 0) this.fighter.takeOver();
    this.source = source;
    // Out of a somersault she has a longer way to go.
    const far = 1 + 1.3 * this.soar.over;
    // Physics lays her down a little deeper than her outline allows. She comes out of that bit by bit.
    if (source === 'rise') this.lying = 0;
    if (source !== 'air') {
      this.leaping = null;
      this.soar.stop();
      this.wings.fold();
      if (source !== 'wind' && source !== 'settle') this.leap.stop();
    }
    this.blend.transition(halflife * far);
  }

  private onEvent(e: SimEvent, c: Character, view: View, world: CollisionWorld, dt: number): void {
    // Her body stays with her aim in a jump and out of it.
    if (c.fight.aiming.on && (e.type === 'jump' || e.type === 'land')) {
      if (e.type === 'jump' && (e.wings || e.wall)) this.aimBody.leap();
      if (e.type === 'jump' && e.wings) this.wings.flap();
      if (e.type === 'land' && c.speed > 1.5) this.gait.stepInto(this.ankles[1].z > this.ankles[0].z ? 1 : 0);
      if (this.source === 'aim') return;
    }
    switch (e.type) {
      case 'jump': {
        if (e.wall && c.lastWall) {
          this.away.copy(c.lastWall.normal);
          if (this.source === 'cling') this.shove();
          else this.wallRun.leave();
          const turn = angleTo(view.yaw, yawOf(this.away.x, this.away.z));
          if (Math.abs(turn) > 2) {
            // She faces the wall and has to come round. It ends up on the outside of her turn, and that leg points at it all the way.
            this.leapRight = turn > 0;
            this.leaping = SPRING;
          } else {
            this.leapRight = this.wallRun.kick === null ? e.wall < 0 : this.wallRun.kick === 1;
            this.leaping = LEAP;
          }
          this.air.start('running', c.vel.y, this.leapRight);
          this.leap.stop();
          this.leap.launch(c.speed, this.leapRight ? -1 : 1, view.pos.y);
          this.use('air', C.blend.jump);
          break;
        }
        this.leaping = null;
        this.wallRun.stop();
        this.soar.stop();
        if (e.wings) {
          // The leg that is behind comes to the front.
          this.soar.start(this.ahead(c), this.ankles[1].z > this.ankles[0].z ? -1 : 1);
          this.leap.stop();
          this.wings.flap();
          this.air.start('double', c.vel.y, false);
          this.use('air', C.blend.wings);
          break;
        }
        const wound = this.source === 'wind';
        const speed = this.ahead(c);
        this.leap.launch(speed, e.air ? 1 : this.pushes(speed), view.pos.y);
        this.air.start(e.air ? 'double' : e.speed > 3 ? 'running' : 'standing', c.vel.y, !e.air && this.leap.side === -1);
        // Out of the wind-up it is the same movement that goes on.
        if (wound) this.source = 'air';
        else this.use('air', C.blend.jump);
        break;
      }
      case 'beat':
        // The baked jump rises with the speed the wings gave her.
        this.air.start('double', e.speed, false);
        break;
      case 'land':
        // On the spot her key poses bend her knees already.
        this.body.land(e.impact * (e.kind === 'roll' ? 0.35 : c.speed > 1.5 ? C.land.running : lerp(1, 0.4, C.jump.flow)));
        if (e.kind === 'roll' || c.state === 'slide') break;
        if (c.speed > 1.5) {
          // The foot that is in front lands first and takes the next step.
          const right = this.ankles[1].z > this.ankles[0].z;
          if (this.source !== 'strike' || this.reaching === 0) this.gait.stepInto(right ? 1 : 0);
          this.use('run', C.blend.land);
        } else {
          this.settleTime = JUMP_TIMES.land;
          this.leap.land();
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
        this.coil.set(0);
        if (e.run && c.wall) {
          this.wallRun.begin(c.wall, view, this.ankles, dt);
          this.use('wall', C.wall.halflife);
        } else {
          // She lands on the wall with one foot after the other and gives way.
          this.second = this.ankles[1].z < this.ankles[0].z ? 1 : 0;
          this.coil.v = Math.min(9, e.speed * 1.4);
          this.use('cling', C.blend.trick);
        }
        break;
      case 'strike':
        if (e.strike.rush) {
          this.fighter.side = this.carry.begin(e.strike, this.gait, this.sideOf(e.strike, c));
          this.fighter.air = this.carry.on ? this.carry.air : null;
        } else this.carry.stop();
        if (this.source === 'wall') this.wallRun.spring(world);
        else this.wallRun.stop();
        this.fighter.outOf(this.below(e.strike));
        this.risen = this.source === 'roll';
        this.palms.start();
        this.reaching = 0;
        // Every strike of a combo is a switch of its own.
        this.use('strike', e.strike.rush ? C.blend.rushIn : C.blend.strike);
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
      case 'aim':
        if (!e.on || this.source === 'aim') break;
        this.fighter.drop();
        this.point(c, view, 0);
        this.aimBody.begin(this.aimed);
        break;
      case 'fire':
        if (e.aimed) this.aimBody.cast(e.spell, e.charge, forceOf(e.charge, e.gold));
        else if (e.charge > 0) {
          const force = forceOf(e.charge, e.gold);
          this.fighter.loose(e.charge, force);
          this.recoil.wait = releaseOf(force);
          this.recoil.speed = force === 'gold' ? C.bear.goldKick : C.bear.kick * e.charge;
        }
        break;
      case 'respawn':
        this.reset(c);
        break;
    }
  }

  /** Her body is the one from Peak Fowler that aims. */
  get aims(): boolean {
    return this.source === 'aim';
  }

  /** Which way around she does an attack: it goes on with the turn, the wall or the leap it comes from. */
  private sideOf({ rush, arms }: Strike, c: Character): 1 | -1 | null {
    // The sword stays in her right hand.
    if (arms === 'sword') return 1;
    if (arms === 'daggers' && rush !== 'wall') return this.side;
    if (rush === 'wheel') return angleTo(yawOf(c.vel.x, c.vel.z), c.fight.rush.yaw) < -0.2 ? -1 : 1;
    if (rush === 'wall') return this.wallRun.side === 1 ? -1 : 1;
    if (rush === 'fly') return this.air.mirrored ? -1 : 1;
    // For a knee or a ram she takes the leg that is ready.
    return rush === 'knee' || rush === 'ram' ? null : 1;
  }

  /** The roll or slide that goes on under the start of an attack. */
  private below(s: Strike): ((t: number, out: Float32Array) => void) | null {
    if (!s.rush || s.arms === 'hands' || (this.source !== 'slide' && this.source !== 'roll' && !this.gliding)) return null;
    const flip = this.side === -1 && this.fighter.side === 1;
    return (t, out) => {
      this.low.ahead(t, out);
      if (flip) mirrorChannels(out);
    };
  }

  /** In an attack that her run carries. */
  private get carried(): boolean {
    return this.source === 'strike' && this.carry.on;
  }

  /** The run goes on below the blow: its feet, and how far each leg still belongs to it. */
  private runUnder(view: View, dt: number): void {
    const { carry, scratch: run } = this;
    const { b } = this.sk;
    carry.update(view.time, dt);
    this.gait.evaluate(run);
    this.runFeet(run);
    for (const k of [0, 1] as const) {
      const share = 1 - carry.legs[k];
      this.stepping[k] = this.gait.contact[k] && share > 0.95;
      // Near enough for the last bit to be found by IK
      for (const i of k === 0 ? [b.thigh_l, b.calf_l, b.foot_l] : [b.thigh_r, b.calf_r, b.foot_r]) nlerp(this.pose.rot[i], run.rot[i], share);
    }
  }

  /** Before an attack in the air meets the ground, she reaches for it with the foot in front and lands in a step of her run. */
  private comeDown(c: Character, view: View, world: CollisionWorld, dt: number): void {
    const { rush } = this.lastStrike!;
    if (rush !== 'fly' && rush !== 'wall') return;
    const fall = -view.vel.y;
    const near = c.fight.rush.hit < 0 && fall > 1 && view.speed > 1.5 && !c.ground.on && this.dropBelow(world, view.pos) < fall * C.momentum.reach;
    // In the middle of a turn there is no way down to a step.
    if (near && this.reaching === 0 && strikePose(this.lastStrike!).spins && (this.fighter.swing?.stage ?? 0) < 1.7) return;
    if (near && this.reaching === 0) this.gait.stepInto(this.ankles[1].z > this.ankles[0].z ? 1 : 0);
    this.reaching = approach(this.reaching, near ? 1 : 0, dt / C.momentum.reach);
    if (this.reaching === 0) return;
    this.gait.run = 1;
    this.gait.evaluate(this.scratch);
    this.pose.blend(this.scratch, smooth(this.reaching));
  }

  /** Where the run alone has her feet. */
  private runFeet(run: Pose): void {
    this.model.solve(run);
    const { b } = this.sk;
    for (const k of [0, 1] as const) {
      this.run[k].copy(this.model.pos[k === 0 ? b.foot_l : b.foot_r]);
      this.runSoles[k].copy(this.model.rot[k === 0 ? b.foot_l : b.foot_r]);
    }
  }

  /** In a cut that stays down in the slide. */
  private get gliding(): boolean {
    return this.source === 'strike' && this.lastStrike?.arms === 'daggers' && this.lastStrike.rush === 'slide';
  }

  private reset(c: Character): void {
    this.blend.reset();
    this.body.reset();
    this.gaze.reset();
    this.feet.reset();
    this.skirt.reset();
    this.cape.reset();
    this.wings.reset();
    this.soar.stop();
    this.plants.clear();
    this.fighter.reset();
    this.bearing.reset();
    this.recoil.speed = 0;
    this.ragdoll.stop();
    this.surface.copy(UP);
    this.wallRun.stop();
    this.offWall = 9;
    this.leaping = null;
    this.flail.set(0);
    this.source = 'run';
    this.sinceTrick = 9;
    this.gait.run = 0;
    this.lastVel.set(0, 0, 0);
    this.lastYaw = c.yaw;
    this.climb.reset(c.pos);
  }

  update(c: Character, view: View, events: readonly SimEvent[], world: CollisionWorld, dt: number): void {
    if (dt <= 0) return;
    this.legs.forEach((i, n) => this.stepped[n].copy(this.seen[n]) && this.seen[n].copy(this.pose.rot[i]));
    for (const e of events) this.onEvent(e, c, view, world, dt);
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
    const turned = angleTo(this.lastYaw, view.yaw);
    const yawRate = turned / dt;
    // A kick off a wall faces its target from one frame to the next. She turns there.
    if (c.state === 'rush' && c.fight.strike?.rush === 'wall' && view.time < 0.05 && Math.abs(turned) > 0.1) {
      this.blend.turn(turned, this.sk.b.root);
      this.blend.transition(C.blend.strike);
    }
    this.lastYaw = view.yaw;
    this.bend = yawRate;

    const [lh, rh] = this.plants.hands.map((h) => h.weight > 0.05 && !h.fist);
    const busy = [lh, rh] as const;
    const held = this.source === 'trick' || this.source === 'hang' || this.source === 'cling';
    if (this.fighter.update(c, view, dt, held ? BOTH : busy)) this.blend.transition(0.09);

    // Base pose
    const wall = this.source === 'wall' ? c.wall : null;
    if (wall) {
      this.wallRun.advance(wall, view, world, c.time - view.time, dt);
      this.gait.advance(dt, view.vel.length(), 0);
      this.gait.phase = this.wallRun.phase;
      this.gait.run = 1;
    } else this.gait.advance(dt, grounded ? forward : 0, grounded ? left : 0, this.carried ? this.carry.pace(view.time, this.gait) : 1);
    if (this.source === 'settle') {
      this.settleTime += dt;
      // Before the pose is taken: a switch has to see the pose it goes to, or she is thrown past it.
      if (view.speed > 0.8 || this.leap.done) this.use('run', view.speed > 0.8 ? 0.07 : 0.14);
    }
    if (this.source === 'air') {
      const was = this.air.time;
      this.air.evaluate(this.pose, view.vel.y, this.dropBelow(world, view.pos), c.lift, dt);
      // A step that comes up below her makes the fall shorter at once, and the clip skips ahead.
      if (this.air.time - was > dt + 0.04) this.blend.transition(0.06);
      if (this.leap.on) this.flow(c, view, world, dt);
      this.springOff(view);
      if (this.soar.on) {
        const { keys } = this;
        this.soar.update({ gather: c.gather, vy: view.vel.y, drop: this.dropBelow(world, view.pos), lift: c.lift, full: c.full, light: c.light }, dt, keys);
        if (c.light) this.wings.small();
        this.poser.write(keys, this.scratch.copy(this.pose));
        this.poser.bend(this.soar.bend, this.soar.small, this.scratch);
        this.pose.blend(this.scratch, C.wings.leap);
      }
    } else if (this.source === 'settle') {
      this.data.clips.Jump.sample(this.settleTime, this.pose);
      this.flow(c, view, world, dt);
    } else if (this.source === 'wind') {
      this.gait.evaluate(this.pose, this.fighter.stance(c));
      this.flow(c, view, world, dt);
    } else if (this.source === 'run' || this.source === 'wall') {
      this.gait.evaluate(this.pose, this.source === 'run' ? this.fighter.stance(c) : null);
      if (wall) this.wallRun.write(this.pose, this.poser, view);
      else this.getUp(dt);
    } else if (this.source === 'aim') {
      // Standing and in the air all of her is her aim. On the move she runs as ever from the hips down.
      if (grounded !== this.treads) this.blend.transition(grounded ? C.blend.land : C.blend.jump);
      this.treads = grounded;
      this.gait.evaluate(this.pose);
      this.aimBody.update(this.point(c, view, dt), dt);
      if (grounded && this.gait.run > 0.001) {
        this.aimBody.write(this.scratchB.copy(this.pose), null);
        this.gait.evaluate(this.scratch, this.scratchB);
        this.aimBody.write(this.pose, this.scratch);
      } else this.aimBody.write(this.pose, null);
      this.fighter.carry(this.aimBody.blade, this.pose);
      this.strain(c.fight.aiming.charge);
    } else if (this.source === 'strike') {
      this.fighter.strike(c.fight.strike ?? this.lastStrike!, view.time, this.pose);
      this.lastStrike = c.fight.strike ?? this.lastStrike;
      this.struck = view.time;
      if (this.carried) this.runUnder(view, dt);
      this.palms.update(this.lastStrike!, c, view, world);
      this.comeDown(c, view, world, dt);
      // Out of a roll she still gets up on her feet first.
      if (this.risen && this.fighter.underfoot > 0) this.holds.update(c, view, this.low, this.side, world, view.time);
    } else if (this.source === 'dodge') {
      this.fighter.dodge(c, view, this.pose);
    } else if (this.source === 'fuse') {
      this.fighter.fuse(this.pose);
    } else if (this.source === 'dive') {
      this.fighter.dive(c, view, this.dropBelow(world, view.pos), this.pose);
    } else if (this.source === 'hurt') {
      const { staggered } = c.fight;
      this.fighter.hurt(view.time / (staggered ? C.guard.stagger : C.kestrel.hurt), staggered, c.fight.arms !== 'hands', this.pose);
    } else {
      this.keyed(c, view, world, dt);
    }
    // A kick in the air pushes her off whoever it hit
    this.sinceKick = c.state === 'rush' ? (c.fight.rush.hit < 0 ? 9 : c.fight.rush.hit) : this.source === 'air' ? this.sinceKick + dt : 9;
    this.fighter.pushOff(this.sinceKick, this.pose);
    if (this.source === 'run' || this.source === 'wind' || this.source === 'air' || this.source === 'settle') {
      this.stride.run = this.source === 'run' ? this.gait.run : 0;
      this.stride.phase = this.gait.phase;
      this.stride.turning = this.bend;
      this.fighter.overlay(c, this.pose, this.stride);
      if (c.fight.aiming.carries) this.strain(c.fight.aiming.charge);
    }
    this.fighter.grip(this.pose);
    this.fighter.shiver(this.pose);
    if (this.source !== 'down') this.blendIn(dt);

    // Out of an attack her feet go on exactly where the run has them, while her hips are still coming back from the blow.
    this.sure = this.source === 'run' ? approach(this.sure, 0, dt / RETURNS) : 0;
    if (this.sure > 0) {
      this.gait.evaluate(this.scratch);
      this.runFeet(this.scratch);
    }
    // Where the clips want her feet, before any layer moves the hips
    this.model.solve(this.pose);
    const { b } = this.sk;
    const planted = this.source === 'fuse' || (this.source === 'strike' && c.state !== 'rush') || this.source === 'hurt' || (this.source === 'dive' && c.fight.landed >= 0);
    for (const k of [0, 1] as const) {
      const foot = k === 0 ? b.foot_l : b.foot_r;
      this.ankles[k].copy(this.model.pos[foot]);
      this.soles[k].copy(this.model.rot[foot]);
      if (this.carried) {
        // The leg that runs stands where the run has it, whatever the hips above do.
        const share = 1 - this.carry.legs[k];
        this.warpWeight = 1;
        this.warp[k].copy(this.run[k]);
        this.gait.warp(this.warp[k], k);
        this.warp[k].sub(this.ankles[k]).multiplyScalar(share);
        this.soles[k].slerp(this.runSoles[k], share);
      } else if (this.source === 'run' || (this.source === 'aim' && grounded)) {
        this.warpWeight = Math.min(1, this.warpWeight + dt / 0.12);
        const sure = smooth(saturate(this.sure * 2));
        this.warp[k].copy(this.ankles[k]).lerp(this.run[k], sure);
        this.soles[k].slerp(this.runSoles[k], sure);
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
      else if (!this.wasPlanted && (this.feet.feet[k].locked || (this.source === 'dive' && this.fighter.contact[k]))) this.floor[k] = 1;
      else this.floor[k] = saturate(this.floor[k] + (this.fighter.contact[k] ? dt / 0.07 : -dt / 0.07));
      this.ankles[k].y = lerp(this.ankles[k].y, this.fighter.ankleY[k], smooth(this.floor[k]));
      this.stands[k] = this.floor[k] >= 1;
      // The foot that pushes comes down to the ground in the wind-up, wherever it was in her step.
      if (this.source === 'wind' && this.leap.pushing[k]) this.ankles[k].y = lerp(this.ankles[k].y, ANKLE, C.jump.flow * smooth(this.wound(view)));
      else if (this.source === 'settle') this.ankles[k].y = lerp(this.ankles[k].y, ANKLE, C.jump.flow);
    }
    this.wasPlanted = planted;

    // Body layers
    // She dips as soon as the slide button goes down, whatever it turns into.
    const aims = this.source === 'aim';
    const crouch = c.state === 'squat' ? C.blend.crouch * (aims ? 0.6 : 1 - C.jump.flow) : c.state === 'ground' && c.low === 'wait' ? C.blend.crouch : 0;
    const jumping = this.leap.on && this.source === 'air';
    this.jolts(c, dt);
    this.body.drive(dt, localStep, view.speed, forward, yawRate, grounded ? c.grade() : 0, grounded, crouch, planted || aims, jumping);
    // With somebody or something else to look at, she doesn't look where she is going.
    const { fight, intent } = c;
    const free = !fight.cast && this.rising < 0.5;
    const jumps = LEAPING.has(this.source) && free;
    const elsewhere = (c.state !== 'ground' && !jumps) || fight.engaged(c);
    const { bend } = this.soar.on ? this.soar : this.leap;
    const air = !jumps ? 0 : this.soar.on ? this.soar.looks : this.leap.on ? this.upright(view) * C.jump.flow : 0;
    this.gaze.update({ on: this.source === 'run' && free, wish: elsewhere ? NOWHERE : intent.move, yaw: view.yaw, air, look: bend.subarray(6) }, this.gait, dt);
    // In a jump her arms go their own quiet way, and neither the push nor the landing throws her back and neck around.
    this.soft += ((this.leap.on ? lerp(1, 0.25, C.jump.flow) : 1) - this.soft) * damp(this.leap.on ? 0.02 : 0.12, dt);
    this.striding += ((this.source === 'run' ? 1 - this.rising : 0) - this.striding) * damp(C.blend.stride, dt);
    this.body.apply(this.pose, this.gait, this.striding, aims || this.soar.on ? 0.2 : this.leap.on ? lerp(1, 0.25, C.jump.flow) : 1, this.gaze.weight * this.gait.run, aims ? 0.3 : this.soft);
    this.brace(this.source === 'air' && !this.soar.on ? -view.vel.y : 0, dt);
    this.model.solve(this.pose);
    this.gaze.apply(this.pose, this.model, this.body, this.gait, dt);

    this.rest(c, dt);

    const standing = grounded && (this.source === 'run' || this.source === 'wind' || this.source === 'settle' || aims || planted || this.carried);
    this.place(view, grounded, dt, c, world);
    this.position.addScaledVector(this.surface, this.lift);
    this.plants.reach(this.model, this.position, this.rotation, dt);
    this.feet.update(
      {
        pose: this.pose,
        model: this.model,
        position: this.position,
        rotation: this.rotation,
        above: this.climb.offset,
        stance: this.yawTurn,
        ankles: this.ankles,
        soles: this.soles,
        contact: this.source === 'run' || aims ? this.gait.contact : this.carried ? this.stepping : this.source === 'wind' ? this.leap.pushing : planted ? this.stands : BOTH,
        grounded: standing,
        steps: this.source === 'hurt' || this.source === 'settle' || ((this.source === 'run' || aims) && this.gait.run < 0.3) ? C.feet.stepAt : planted ? C.feet.stepFight : Infinity,
        velocity: view.vel,
        stride: aims || this.source === 'run' || this.carried || this.source === 'wind' ? this.gait.run : 0,
        toes: planted,
      },
      world,
      dt,
    );
    this.offWall = this.source === 'wall' ? 0 : this.offWall + dt;
    this.stepOnWall(dt);
    this.bear(dt);
    this.sinceTrick = this.source === 'trick' ? 0 : this.sinceTrick + dt;
    if (c.trick && this.sinceTrick < 0.4) this.plants.clearLegs(this.pose, this.model, this.position, this.rotation, c.trick.over);
    this.plants.solve(this.pose, this.model, this.position, this.rotation, dt, world);
    if (this.source === 'cling' || this.source === 'roll' || (this.source === 'strike' && this.risen)) this.blend.correct(this.pose, this.limbs);
    this.physics(c, view, world, dt);

    this.around.setFromCenterAndSize(_v.copy(this.position).setY(this.position.y + 0.8), _w.set(3, 3.4, 3));
    const solids = world.query(this.around);
    const cloth: GarmentInput = {
      pose: this.pose,
      model: this.model,
      position: this.position,
      rotation: this.rotation,
      velocity: view.vel,
      velocityStep: step,
      solids,
      loose: this.source === 'roll' || this.source === 'down' ? 0.2 : 1 - 0.9 * this.soar.over,
      whip: this.fighter.swing ? C.chain.cloth : 1,
    };
    this.skirt.update(cloth, dt, this.source === 'down');

    // The cape hangs over everything else, so it comes last.
    this.cape.update(
      {
        pose: this.pose,
        model: this.model,
        position: this.position,
        rotation: this.rotation,
        velocity: view.vel,
        velocityStep: step,
        feet: view.pos,
        tumbling: this.source === 'roll' || this.source === 'down' || this.source === 'rise',
        solids,
      },
      dt,
    );
    this.wings.update({ model: this.model, position: this.position, rotation: this.rotation, velocity: view.vel }, world, dt);

    this.rig.object.position.copy(this.position);
    this.rig.object.quaternion.copy(this.rotation);
    this.rig.apply(this.pose);
    this.rig.look(this.gaze.eyes);
  }

  /**
   * Takes over from the pose before. The blend carries the speed of every joint on, and a knee that was
   * thrown open must not swing past straight with it.
   */
  private blendIn(dt: number): void {
    const [left, right] = [this.legs[1], this.legs[4]];
    const { rot } = this.pose;
    const from = [Math.min(bend(rot[left]), KNEE), Math.min(bend(rot[right]), KNEE)];
    this.blend.apply(this.pose, dt);
    [left, right].forEach((calf, k) => {
      const now = bend(rot[calf]);
      const over = from[k] - now;
      if (over > 0) add(this.pose, calf, X, over - KNEE * (1 - Math.exp(-over / KNEE)));
    });
  }

  /** The force of a Bolt that she doesn't aim, when it leaves her hand and, much less, when it turns to gold in there. */
  private jolts(c: Character, dt: number): void {
    const { recoil } = this;
    if (recoil.speed > 0 && (recoil.wait -= dt) <= 0) {
      this.body.shove(recoil.speed);
      recoil.speed = 0;
    }
    const golden = c.fight.aiming.carries && c.fight.aiming.over >= 1;
    if (golden && !this.golden && this.fighter.bears) this.body.shove(C.bear.goldKick * 0.3);
    this.golden = golden;
  }

  /** The arm with a Bolt in it, after everything else has moved her. */
  private bear(dt: number): void {
    const { fighter } = this;
    const borne = fighter.borne(this.source === 'run' ? this.gait.run : 1);
    borne.hurry = !BEARING.has(this.source);
    borne.on = fighter.bears && !borne.hurry;
    this.bearing.update(this.pose, this.model, _q.copy(this.yawTurn).invert().multiply(this.rotation), borne, dt);
  }

  /** What she aims at, told the way `AimBody` has it, with left and right swapped. Her hand points there, and with `dt` it gets there softly. */
  private point(c: Character, view: View, dt: number): Aimed {
    const { aimed } = this;
    const { spell, aiming } = c.fight;
    aimed.spell = spell;
    aimed.charge = aiming.charge;
    aimed.over = aiming.over;
    aimed.grounded = c.ground.on;
    // The runs are counted from the middle of the step that is the left foot's.
    aimed.phase = (this.gait.phase + 0.1) % 1;
    const s = Math.sin(view.yaw);
    const k = Math.cos(view.yaw);
    aimed.drift.set(view.vel.x * k - view.vel.z * s, view.vel.y, -(view.vel.x * s + view.vel.z * k));
    aimed.turning = -this.bend;
    aimed.armed = c.fight.arms !== 'hands';
    _v.copy(aiming.point).sub(view.pos);
    _v.y -= SHOULDER;
    const flat = Math.hypot(_v.x, _v.z);
    // Something right in front of her face would twist her arm, so close up she just points ahead.
    const near = smoothstep(0.8, 2.5, flat);
    const soft = dt > 0 ? damp(0.02, dt) : 1;
    aimed.pitch += (lerp(Math.asin(clamp(aiming.look.y, -1, 1)), Math.atan2(_v.y, Math.max(flat, 1e-3)), near) - aimed.pitch) * soft;
    aimed.aside += (clamp(angleTo(yawOf(_v.x, _v.z), view.yaw), -0.4, 0.4) * near - aimed.aside) * soft;
    return aimed;
  }

  /** Her face while she holds a charge, taken from the baked one. */
  private strain(charge: number): void {
    if (charge <= 0) return;
    const { face } = this.data.clips.Cast_Bolt_Charged.sample(0.12 + 0.8 * charge, this.scratch);
    const w = 0.8 * smoothstep(0.1, 0.35, charge);
    for (let m = 0; m < face.length; m++) this.pose.face[m] = lerp(this.pose.face[m], face[m], w);
  }

  /** Picks the source of the base pose from the movement state. */
  private follow(c: Character): void {
    const { state } = c;
    // An ember that is already on its way round is thrown to the end.
    if (UPRIGHT.has(state) && (c.fight.aiming.on || (this.source === 'aim' && this.aimBody.lobbing))) {
      if (this.source === 'aim') return;
      if (!BEARING.has(this.source) && c.speed > 1.5) this.gait.stepInto(this.ankles[1].z > this.ankles[0].z ? 1 : 0);
      this.treads = c.ground.on;
      this.use('aim', C.blend.aim);
      return;
    }
    // Guard, charge and both styles stand differently, and none of them may pop in.
    const kind = state === 'guard' || state === 'charge' ? `${state} ${c.fight.arms}` : c.fight.arms;
    if (kind !== this.stanceKind) {
      this.stanceKind = kind;
      if (this.source === 'run') this.blend.transition(0.06);
    }
    if (FIGHT.has(state)) {
      // The blow is done, and the run already has her again.
      if (state === 'rush' && this.carry.on && this.carry.over(c.time)) {
        if (this.source === 'strike') {
          this.use('run', C.blend.rushOut);
          this.sure = 1;
        }
        return;
      }
      const source = state === 'rush' ? 'strike' : (state as Source);
      if (this.source === source) return;
      if (state === 'down' && c.landing.kind === 'crash' && c.landing.since < 0.1) this.crash(c);
      this.use(source, state === 'rise' ? C.ragdoll.recover : C.blend.strike);
      return;
    }
    if (state === 'squat') {
      if (this.source === 'wind') return;
      const speed = this.ahead(c);
      this.leap.wind(speed, this.pushes(speed));
      this.use('wind', C.blend.wind);
    } else if (state === 'air' && this.source !== 'air') {
      this.air.start('fall', 0, false);
      const speed = this.ahead(c);
      this.leap.fall(speed, this.pushes(speed), c.pos.y);
      this.use('air', C.blend.fall);
    } else if (state === 'slide' && this.gliding) {
      this.low.resume(this.struck);
      this.use('slide', C.blend.low);
    } else if (state === 'slide' && this.source !== 'slide') {
      this.side = c.lead;
      this.low.start('slide');
      this.use('slide', C.blend.low);
    } else if (state === 'roll' && this.source !== 'roll') {
      this.side = this.source === 'run' && this.gait.run > 0.5 ? this.rollsOver() : c.lead;
      this.holds.start(this.standing());
      this.low.start('roll', c.speed);
      // From her last step as it was on screen, with everything that kept her feet on the ground.
      if (this.source === 'run') {
        this.blend.correct(this.pose, this.legs, this.stepped);
        this.feet.release();
        for (const warp of this.warp) warp.set(0, 0, 0);
      }
      this.use('roll', C.blend.low);
    } else if (this.fuses(c)) {
      if (this.source !== 'fuse') this.use('fuse', C.blend.strike);
    } else if (GROUNDED.has(state) && this.source !== 'run' && this.source !== 'settle') {
      const slid = this.source === 'slide' || this.gliding;
      const low = slid ? C.blend.slideOut : this.source === 'roll' ? C.blend.rollOut : 0;
      if (slid && state === 'ground') this.low.leave();
      // Out of a trick on the foot that is in front.
      const front = this.source === 'slide' || (this.source === 'trick' && (c.trick?.kind === 'vault' || c.trick?.kind === 'kong')) ? 1 : 0;
      if (this.carried) {
        this.carry.stop();
        this.sure = 1;
      }
      // Out of her aim she runs on in the same step.
      else if (c.speed > 1.5 && this.source !== 'aim') this.gait.stepInto((this.side === 1 ? front : 1 - front) as 0 | 1);
      this.use('run', low || (this.source === 'aim' ? C.blend.aimOut : FIGHT.has(this.source) ? C.blend.strikeOut : C.blend.trickOut));
    }
  }

  /** How fast she goes the way she faces. Sideways and backwards she only makes the small jumps. */
  private ahead(c: Character): number {
    const ahead = c.vel.x * Math.sin(c.yaw) + c.vel.z * Math.cos(c.yaw);
    return Math.max(ahead, Math.min(2.8, 0.4 * c.speed));
  }

  /** Which way around she rolls: the foot she runs on right now, or the next one for a dive that comes late in a step, is the one drawn on the right. */
  private rollsOver(): 1 | -1 {
    const { foot, past } = this.gait.last;
    const pushes = this.low.dives && past > 0.03 ? 1 - foot : foot;
    return pushes === 1 ? 1 : -1;
  }

  /** The balls of the feet that stand on the ground in the picture that is on screen. */
  private standing(): [Vector3 | null, Vector3 | null] {
    const { b } = this.sk;
    const at = (k: 0 | 1) => {
      if (this.source !== 'run' || !this.feet.feet[k].down) return null;
      const foot = k === 0 ? b.foot_l : b.foot_r;
      const ball = BALL.clone().applyQuaternion(this.model.rot[foot]).add(this.model.pos[foot]).applyQuaternion(this.rotation).add(this.position);
      return ball.addScaledVector(UP, -BALL_UP);
    };
    return [at(0), at(1)];
  }

  /** Which leg pushes: in a run the one that is on the ground or closest to it, else the one behind. */
  private pushes(speed: number): 1 | -1 {
    if (speed < 1.5) return this.ankles[1].z > this.ankles[0].z ? 1 : -1;
    return Math.abs(((this.gait.phase + 0.5) % 1) - 0.5) > 0.25 ? -1 : 1;
  }

  /** How far she is through the wind-up, 0 to 1. */
  private wound(view: View): number {
    return saturate(view.time / Math.max(C.jump.anticipation, 1e-3));
  }

  /** Her jump, from the wind-up to the landing. */
  private flow(c: Character, view: View, world: CollisionWorld, dt: number): void {
    const { keys } = this;
    const flight = { vy: view.vel.y, drop: this.dropBelow(world, view.pos), lift: c.lift, y: view.pos.y, speed: this.ahead(c) };
    this.leap.update(flight, this.wound(view), dt, keys);
    this.poser.write(keys, this.scratch.copy(this.pose));
    this.poser.bend(this.leap.bend, 1, this.scratch);
    // Falling this fast there is no landing on her feet any more, and the baked fall takes over.
    this.pose.blend(this.scratch, C.jump.flow * this.upright(view));
  }

  /** 1 as long as a fall leaves her a landing on her feet. */
  private upright(view: View): number {
    return 1 - smoothstep(...DEEP, -view.vel.y);
  }

  /** Standing still she joins or parts her blades with her whole body. It never holds her back: one step, and only her arms go on. */
  private fuses(c: Character): boolean {
    const { fusion, casting } = this.fighter;
    if (c.state !== 'ground' || casting || !fusion.moving) return false;
    return this.source === 'fuse' ? c.speed < 1.2 : (this.source === 'run' || this.source === 'settle') && c.speed < 0.6 && fusion.time < 0.12;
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
  private keyed(c: Character, view: View, world: CollisionWorld, dt: number): void {
    const out = this.scratch;
    this.data.clips.Idle_Bolt.sample(c.clock, out);
    const { hands, feet } = this.plants;
    if (this.source === 'trick' && c.trick) {
      const t = c.trick;
      TRICKS[t.kind].sample(view.time / t.duration, this.keys);
      // Her hips fly over it in one calm curve, whatever her legs do.
      if (t.above !== undefined) this.keys[1] = hipsOver(t, view.time, view.pos.y);
      for (const k of [0, 1] as const) {
        const hand = t.hands[k];
        const foot = t.feet[k];
        hands[k].passing = t.above !== undefined;
        if (hand) hands[k].set(hand, plantWeight(hand, view.time));
        if (foot) feet[k].set(foot, plantWeight(foot, view.time, 0.09));
      }
    } else if (this.source === 'hang' && c.hang) {
      hands[0].passing = hands[1].passing = false;
      this.side = 1;
      this.swing.updateBouncy(1, 0.16, 0.55, dt);
      HANG.sample(this.swing.x, this.keys);
      this.hangPlants(c, dt);
    } else if (this.source === 'cling' && c.wall) {
      hands[0].passing = hands[1].passing = false;
      this.side = 1;
      this.coil.updateBouncy(c.wall.push >= 0 ? 1 : 0.25, 0.05, 0.3, dt);
      CLING.sample(clamp(this.coil.x, 0, 1), this.keys);
      this.clingPlants(c, view.time, dt);
    } else if (this.source === 'slide') {
      this.low.update(view.speed, this.bend * this.side, dt, this.keys);
    } else if (this.source === 'roll') {
      this.low.update(view.speed, 0, dt, this.keys);
      this.holds.update(c, view, this.low, this.side, world);
      this.holds.clear(this.keys, view, world);
    } else if (this.source === 'down') {
      this.side = 1;
      (this.prone ? LIE_FRONT : LIE_BACK).sample(0, this.keys);
    } else if (this.source === 'rise') {
      this.side = 1;
      (this.prone ? RISE_FRONT : RISE_BACK).sample(view.time / C.kestrel.rise, this.keys);
    }
    this.poser.write(this.keys, out);
    if ((this.source === 'slide' || this.source === 'roll') && c.fight.arms !== 'hands') {
      // Her blades lie along the ground instead of standing in it.
      this.model.solve(out);
      this.poser.aimBlades(this.keys, out, this.model, this.fighter.grips);
    }
    if (this.side === 1) this.pose.copy(out);
    else this.pose.mirrorFrom(out, this.sk);
  }

  /** Out of a slide and into her stride. */
  private getUp(dt: number): void {
    const left = (this.rising = this.low.rise(dt, this.keys));
    if (left <= 0) return;
    this.poser.write(this.keys, this.scratch.copy(this.pose));
    if (this.side === 1) this.pose.blend(this.scratch, left);
    else this.pose.blend(this.scratchB.mirrorFrom(this.scratch, this.sk), left);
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
  /** How long that strike has been going (s). */
  private struck = 0;
  private stanceKind = 'daggers';
  private sinceTrick = 9;
  private lift = 0;
  private lying = 0;
  /** How much of getting up from a slide is left, 1 to 0. */
  private rising = 0;
  /** Falls and the sliding kick: whatever part of her is lowest rests on the ground, no more and no less. `Low` does the same for slides and rolls. */
  private rest(c: Character, dt: number): void {
    const flat = (this.source === 'rise' || this.source === 'down' || (c.state === 'rush' && c.fight.strike?.rush === 'slide' && c.fight.strike.arms === 'hands')) && c.ground.on;
    this.lying += ((flat ? 1 : 0) - this.lying) * damp(0.03, dt);
    this.lift = 0;
    if (this.lying < 0.01) return;
    this.lift = clamp(-lowest(this.data.hull, this.model), -0.3, 0.3) * this.lying;
  }

  /** Hands and feet against a wall she met head on. */
  private clingPlants(c: Character, time: number, dt: number): void {
    const w = c.wall!;
    const left = leftAlong(w.normal);
    const ease = smoothstep(0, 0.07, time);
    const glide = damp(0.02, dt);
    for (const k of [0, 1] as const) {
      const s = k === 0 ? 1 : -1;
      const point = _w.copy(w.point).addScaledVector(left, s * 0.2).addScaledVector(UP, C.wall.handHeight + s * 0.05);
      this.plants.hands[k].set({ point, normal: w.normal, along: UP }, ease * C.wall.hand, glide);
      // On the balls of her feet, or no ankle could do it
      const along = _v.copy(UP).multiplyScalar(Math.cos(HEELS)).addScaledVector(w.normal, -Math.sin(HEELS));
      const normal = _u.copy(w.normal).multiplyScalar(Math.cos(HEELS)).addScaledVector(UP, Math.sin(HEELS));
      point.copy(w.point).addScaledVector(left, s * 0.13).addScaledVector(UP, 0.46 + s * 0.13).addScaledVector(along, -0.13);
      this.plants.feet[k].set({ point, normal, along }, k === this.second ? smoothstep(0, 0.12, time) : ease, glide);
    }
  }

  /** The feet that have reached the wall push her off it, the hands let go. */
  private shove(): void {
    const { feet, hands } = this.plants;
    this.wallRun.shove(this.away, feet.map((f) => (f.weight > 0.9 ? f.point.clone().addScaledVector(f.normal, ANKLE) : null)), HEELS / DEG);
    for (const limb of [...feet, ...hands]) limb.clear();
  }

  /** Feet on a wall she runs along, and the ones that push her off a wall. */
  private stepOnWall(dt: number): void {
    const run = this.wallRun;
    const before = run.pushing;
    const off = (this.source === 'air' || this.source === 'strike') && before > 0;
    if (this.source !== 'wall' && !off) return run.stop();
    if (off) run.extend(dt);
    run.pin(this.pose, this.model, this.position, this.rotation, off);
    this.blend.correct(this.pose, this.legs);
    // A push is over: from here on that leg follows the jump.
    if (off && run.pushing < before) this.blend.transition(C.wall.follow);
  }

  /** Off a wall: her body leans out of it and opens, the leg that pushed last keeps pointing at it. Then the baked jump takes over. */
  private springOff(view: View): void {
    const w = this.leaping ? 1 - smoothstep(0.16, 0.42, view.time) : 0;
    if (w <= 0) return;
    const { b } = this.sk;
    this.leaping!.sample(view.time, this.keys);
    if (this.leapRight) mirrorChannels(this.keys);
    const out = this.scratch.copy(this.pose);
    this.poser.write(this.keys, out);
    // The way out of the wall in her own space. It moves while she turns.
    const axis = _v.copy(this.away).applyAxisAngle(UP, -view.yaw).cross(UP).negate();
    const hips = out.rot[b.pelvis];
    const thigh = out.rot[this.leapRight ? b.thigh_r : b.thigh_l];
    thigh.premultiply(hips).premultiply(_q.setFromAxisAngle(axis, (LEAN + REACH) * DEG));
    hips.premultiply(_q.setFromAxisAngle(axis, LEAN * DEG));
    thigh.premultiply(_q.copy(hips).invert());
    axis.applyQuaternion(_q.copy(hips).invert());
    add(out, b.neck_01, axis, -0.25 * LEAN * DEG);
    add(out, b.head, axis, -0.35 * LEAN * DEG);
    this.pose.blend(out, w);
  }

  /** Puts the model at her feet, tilted by the lean, with step edges smoothed out. */
  private place(view: View, grounded: boolean, dt: number, c: Character, world: CollisionWorld): void {
    const flat = LYING.has(this.source);
    this.climb.update(view, grounded, flat, world, dt);
    // Over a fence she keeps the lean of her run, so nothing throws her hips back.
    const passing = this.source === 'trick' && c.trick?.above !== undefined;
    if (!passing && (!grounded || flat || this.source === 'trick' || FIGHT.has(this.source))) {
      const jumping = this.leap.on && this.source === 'air';
      this.body.relax(dt, jumping ? C.blend.lean : undefined, jumping);
    }
    _e.set(this.body.pitch, view.yaw, this.body.tiltZ.x);
    this.rotation.setFromEuler(_e);
    // Low moves lie along the slope instead of standing upright on it.
    this.surface.lerp(flat && grounded ? this.climb.lie(c.ground.normal, _v) : UP, damp(0.05, dt)).normalize();
    this.rotation.premultiply(_q.setFromUnitVectors(UP, this.surface));
    // On the ground she leans around her feet, in the air around her hips.
    this.pivot.update(grounded || passing ? 0 : 0.95, 0.05, dt);
    _v.set(0, this.pivot.x, 0);
    this.position.copy(view.pos).add(_v);
    this.position.sub(_v.applyQuaternion(this.rotation));
    this.position.y += this.climb.offset;
  }

  private soft = 1;
  private readonly flail = new Spring();
  private flailClock = 0;
  /** Long drops: arms float up and out and drift a little, they never flap. They come down again once she has something to hold on to. */
  private brace(falling: number, dt: number): void {
    const w = this.flail.update(smoothstep(C.fall.from, Math.max(C.fall.full, C.fall.from + 0.1), falling), falling > 0 ? 0.12 : 0.05, dt);
    if (w < 0.01) return;
    this.flailClock += dt;
    const { b } = this.sk;
    const wave = Math.sin(this.flailClock * TAU * C.fall.rate) * C.fall.arms;
    const up = C.fall.arms;
    add(this.pose, b.upperarm_l, Z, (up + 0.08 * wave) * w);
    add(this.pose, b.upperarm_r, Z, -(up + 0.05 * wave) * w);
    add(this.pose, b.upperarm_l, X, 0.12 * wave * w);
    add(this.pose, b.upperarm_r, X, 0.08 * wave * w);
    add(this.pose, b.spine_02, X, 0.17 * up * w);
    add(this.pose, b.head, X, 0.21 * up * w);
  }

  private dropBelow(world: CollisionWorld, p: Vector3): number {
    _v.set(p.x, p.y + 0.3, p.z);
    return world.down(_v, 60, _hit) ? Math.max(0, _hit.distance - 0.3) : 60;
  }
}

/** Her hips need this long to come back from a blow (s). */
const RETURNS = 0.35;
const BOTH = [true, true] as const;
const NOWHERE = Object.freeze(new Vector3()) as Vector3;
const LYING: ReadonlySet<string> = new Set(['slide', 'roll', 'rise', 'down']);
/** States in which she can aim. */
const UPRIGHT: ReadonlySet<string> = new Set(['ground', 'squat', 'air']);
/** Height of her shoulders over the ground (m). */
const SHOULDER = 1.38;
const GROUNDED: ReadonlySet<string> = new Set(['ground', 'squat', 'guard', 'charge']);
