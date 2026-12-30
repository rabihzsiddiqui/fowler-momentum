import { Group, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { TICK } from '../core/loop';
import { DEG, Spring, UP, angleTo, clamp, damp, smoothstep } from '../core/math';
import type { CollisionWorld } from '../physics/world';
import { FoeBody } from '../render/foeBody';
import type { Foe, FoeKind, FoeState } from '../sim/combat/foe';
import { add } from './body';
import { Feet } from './feet';
import { LIE_BACK, LIE_FRONT, RISE_BACK, RISE_FRONT } from './fightMoves';
import { BRUTE, CASTER, DUMMY, DUMMY_RISE, DUMMY_RISE_FRONT, HURL, SLAM } from './foeMoves';
import { lowest } from './hull';
import { Inertializer } from './inertialize';
import type { KestrelData } from './kestrel';
import { ANKLE, Locomotion } from './locomotion';
import { type Move, Poser, newChannels, sampleChain } from './poser';
import { Ragdoll } from './ragdoll';
import { ModelSpace, Pose, type Skeleton, nlerp } from './skeleton';

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const _v = new Vector3();
const _w = new Vector3();
const _q = new Quaternion();
const BOTH = [true, true] as const;
/** The floor of the ring is level, so their feet need no rays. */
const FLAT = { raycast: () => false } as unknown as CollisionWorld;

interface Build {
  scale: number;
  /** Thickness for the ragdoll, next to Kestrel's. */
  bulk: number;
  stance: Move;
  attack: Move | null;
  /** Upper body keeps this much of the stance while it walks. */
  hold: number;
  /** Legs hardly move: it glides. */
  glides?: boolean;
  /** Share of the height that the feet are lifted in the runs. */
  lift: number;
  shape: (name: string, p: Vector3) => void;
}

const BUILDS: Record<FoeKind, Build> = {
  dummy: { scale: 1, bulk: 1.05, stance: DUMMY, attack: null, hold: 1, lift: 1, shape: () => {} },
  brute: {
    scale: 1.3,
    bulk: 1.6,
    stance: BRUTE,
    attack: SLAM,
    hold: 0.8,
    lift: 0.34,
    // Wide shoulders, long arms, head low between them
    shape: (n, p) => {
      if (n.startsWith('upperarm')) p.x *= 2.1;
      if (n.startsWith('lowerarm') || n.startsWith('hand')) p.multiplyScalar(1.24);
      if (n.startsWith('thigh')) p.x *= 1.75;
      if (n === 'neck_01') p.set(0, p.y * 0.9, 0.05);
      if (n === 'head') p.set(0, p.y * 0.72, 0.045);
    },
  },
  caster: {
    scale: 1.07,
    bulk: 1.1,
    stance: CASTER,
    attack: HURL,
    hold: 0.92,
    glides: true,
    lift: 1,
    shape: (n, p) => {
      if (n.startsWith('lowerarm') || n.startsWith('hand')) p.multiplyScalar(1.08);
    },
  },
};

const skeletons = new Map<FoeKind, Skeleton>();

/** One opponent on screen: the same skeleton, runs, inertialization, foot lock and ragdoll as Kestrel, in another body. */
export class FoeActor {
  readonly object = new Group();
  readonly body: FoeBody;
  readonly model: ModelSpace;
  /** 0 to 1: how brightly it burns. */
  glow = 0.4;
  /** Where its right hand is, in the world. */
  readonly hand = new Vector3();
  /** 0 to 1: an attack that is about to come. */
  warning = 0;

  readonly position = new Vector3();
  readonly rotation = new Quaternion();
  readonly scale: number;
  private readonly build: Build;
  private readonly sk: Skeleton;
  private readonly gait: Locomotion;
  private readonly poser: Poser;
  private readonly blend: Inertializer;
  private readonly feet: Feet;
  readonly ragdoll: Ragdoll;
  private readonly pose: Pose;
  private readonly still: Pose;
  private readonly keys = newChannels();
  private readonly ankles: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly soles: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  private readonly upper: { bone: number; spine: boolean }[] = [];
  private readonly reelX = new Spring();
  private readonly reelZ = new Spring();
  private readonly yawTurn = new Quaternion();
  private state: FoeState = 'idle';
  private hits = 0;
  private clock = 0;
  private prone = false;
  private lift = 0;
  /** Seconds since it came back. */
  private back = 9;
  private quiet = 0;
  private stage = 0;

  constructor(
    data: KestrelData,
    public foe: Foe,
  ) {
    this.build = BUILDS[foe.kind];
    this.scale = this.build.scale;
    let sk = skeletons.get(foe.kind);
    if (!sk) skeletons.set(foe.kind, (sk = data.skeleton.reshape(this.build.shape)));
    this.sk = sk;
    this.body = new FoeBody(foe.kind, sk);
    this.object.add(this.body.object);
    this.model = new ModelSpace(sk);
    this.gait = new Locomotion(data);
    this.poser = new Poser(sk);
    this.blend = new Inertializer(sk);
    this.feet = new Feet(sk, []);
    this.ragdoll = new Ragdoll(sk, this.scale, this.build.bulk);
    this.pose = new Pose(sk);
    this.still = new Pose(sk);
    for (let i = 0; i < sk.bodyCount; i++) {
      if (/^(spine|neck|head)/.test(sk.names[i])) this.upper.push({ bone: i, spine: true });
      else if (/^(clavicle|upperarm|lowerarm|hand)/.test(sk.names[i])) this.upper.push({ bone: i, spine: false });
    }
    this.assign(foe);
  }

  /** Lets the same body play another opponent of its kind. */
  assign(foe: Foe): void {
    this.foe = foe;
    this.hits = foe.hit.count;
    this.reset();
  }

  private reset(): void {
    this.state = this.foe.state;
    this.blend.reset();
    this.feet.reset();
    this.ragdoll.stop();
    this.reelX.set(0);
    this.reelZ.set(0);
    this.gait.run = 0;
    this.quiet = 0;
    this.lift = 0;
    this.back = 9;
  }

  /** It came back after a defeat. */
  returned(): void {
    this.reset();
    this.back = 0;
  }

  /** Muscles go limp the moment it falls. */
  private enter(next: FoeState, world: CollisionWorld): void {
    const { foe } = this;
    if (next === 'down') {
      const { dir, power } = foe.hit;
      this.ragdoll.start(this.model, this, foe.vel);
      this.ragdoll.push(dir, Math.min(6, 1.5 + power * 0.35) * C.ragdoll.react, foe.hit.at, 0.6);
      this.ragdoll.topple(dir, Math.min(7, 1.8 + power * 0.42) * C.ragdoll.react, foe.pos.y);
      this.ragdoll.update(this.model, this, { limp: 1, anchor: this.position, settle: 0 }, world, TICK);
    } else if (next === 'rise') {
      this.ragdoll.stop();
      this.blend.transition(C.ragdoll.recover);
    } else if (this.state === 'windup' && next === 'strike') {
      // Same move, no switch. Only what is left of a hit has to go, or the blow comes out crooked.
      if (this.ragdoll.active) {
        this.blend.observe(this.pose, 1);
        this.blend.observe(this.pose, 1);
        this.ragdoll.stop();
        this.blend.transition(0.06);
      }
    } else if (this.state === 'strike' && next === 'recover') {
      // Still the same move.
    } else {
      this.blend.transition(next === 'windup' ? 0.09 : 0.12);
    }
    this.state = next;
  }

  update(world: CollisionWorld, alpha: number, dt: number): void {
    const { foe, sk, build, scale } = this;
    const { b } = sk;
    this.position.lerpVectors(foe.prevPos, foe.pos, alpha);
    const yaw = foe.prevYaw + angleTo(foe.prevYaw, foe.yaw) * alpha;
    this.yawTurn.setFromAxisAngle(UP, yaw);
    this.rotation.copy(this.yawTurn);
    this.warning = foe.warning;
    if (dt <= 0) return;
    this.clock += dt;
    this.back += dt;

    if (this.state === 'down' && foe.state !== 'down' && foe.state !== 'rise') this.returned();
    if (foe.state !== this.state) this.enter(foe.state, world);
    if (foe.hit.count !== this.hits) {
      this.hits = foe.hit.count;
      this.quiet = 0;
      if (foe.state !== 'down') this.flinch();
    }

    // Wood that nobody touches does not need to be animated.
    this.quiet += dt;
    if (foe.kind === 'dummy' && this.quiet > 2.5 && foe.state === 'idle' && foe.speed < 0.01) {
      this.place(0);
      return;
    }

    const time = foe.time + alpha * TICK;
    const local = foe.vel.clone().applyQuaternion(_q.copy(this.yawTurn).invert());
    const walks = foe.kind !== 'dummy' && (foe.state === 'idle' || foe.state === 'move');
    this.gait.advance(dt, walks ? local.z / scale : 0, walks ? local.x / scale : 0);

    // Base pose
    const { pose } = this;
    let planted = true;
    if (foe.state === 'down') {
      this.key(this.prone ? LIE_FRONT : LIE_BACK, 0, false, pose);
      planted = false;
    } else if (foe.state === 'rise') {
      const wooden = foe.kind === 'dummy';
      const move = this.prone ? (wooden ? DUMMY_RISE_FRONT : RISE_FRONT) : wooden ? DUMMY_RISE : RISE_BACK;
      const u = time / C.enemy.rise;
      this.key(move, u, false, pose);
      planted = false;
    } else if (build.attack && (foe.state === 'windup' || foe.state === 'strike' || foe.state === 'recover')) {
      this.attack(build.attack, time, pose);
    } else {
      this.key(build.stance, 0, true, this.still);
      this.gait.evaluate(pose, this.still);
      this.fit(pose);
      if (build.glides) {
        pose.blend(this.still, 0.72 * this.gait.run);
        // Leans into where it is going
        add(pose, b.pelvis, X, 0.05 * clamp(local.z, -3, 3));
        add(pose, b.pelvis, Z, -0.04 * clamp(local.x, -3, 3));
      }
      const w = this.gait.run * build.hold;
      if (w > 0.01) for (const u of this.upper) nlerp(pose.rot[u.bone], this.still.rot[u.bone], u.spine ? w * 0.85 : w);
    }
    this.breathe(pose);
    this.reel(pose, dt);
    if (foe.state !== 'down') this.blend.apply(pose, dt);
    this.model.solve(pose);

    // Rests on whatever part of it is lowest.
    const lying = foe.state === 'down' || foe.state === 'rise';
    this.lift += ((lying ? clamp(-lowest(this.body.shape.hull, this.model), -0.3, 0.45) : 0) - this.lift) * damp(0.03, dt);

    // Feet, in a world scaled to its own size
    if (planted) {
      for (const k of [0, 1] as const) {
        const foot = k === 0 ? b.foot_l : b.foot_r;
        this.ankles[k].copy(this.model.pos[foot]);
        this.soles[k].copy(this.model.rot[foot]);
        this.gait.warp(this.ankles[k], k);
        if (build.lift < 1 && walks) {
          // Heavy steps: low, with the soles close to level.
          const w = (1 - build.lift) * this.gait.run;
          this.ankles[k].y -= Math.max(0, this.ankles[k].y - ANKLE) * w;
          this.soles[k].slerp(_q.identity(), w * 0.8);
        }
      }
      this.feet.update(
        {
          pose,
          model: this.model,
          position: _w.copy(this.position).multiplyScalar(1 / scale),
          rotation: this.rotation,
          above: 0,
          up: UP,
          steps: this.rotation,
          stance: this.rotation,
          ankles: this.ankles,
          soles: this.soles,
          contact: walks ? this.gait.contact : BOTH,
          // Dummies stand on their disc and slide with it.
          grounded: foe.kind !== 'dummy' && !(build.glides && walks),
          standing: !walks || this.gait.run < 0.3,
          velocity: _v.copy(foe.vel).multiplyScalar(1 / scale),
        toes: false,
        },
        FLAT,
        dt,
      );
    } else {
      this.feet.reset();
    }
    this.physics(world, time, dt);

    this.hand.copy(this.model.pos[b.hand_r]).lerp(this.model.pos[sk.index('middle_01_r')], 1.6);
    this.place(this.lift);
    this.body.apply(this.model);
    this.hand.multiplyScalar(scale).applyQuaternion(this.object.quaternion).add(this.object.position);
    this.burn(dt);
  }

  private place(lift: number): void {
    const { foe } = this;
    this.object.position.copy(this.position);
    this.object.position.y += lift * this.scale;
    this.object.quaternion.copy(this.rotation);
    this.object.scale.setScalar(this.scale);
    if (foe.kind !== 'dummy') {
      // Defeated ones sink into the floor and climb back out of it.
      const gone = foe.dead && foe.state === 'down' ? smoothstep(2, 3.4, foe.time) : 0;
      const rise = 1 - smoothstep(0, 0.75, this.back);
      this.object.position.y -= gone * 1.1 + rise * 2.6;
      this.object.visible = gone < 1;
    }
  }

  private burn(dt: number): void {
    const { foe } = this;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * (2 + 9 * foe.warning));
    const want = foe.dead ? 0 : foe.kind === 'dummy' ? 0.55 : 0.45 + 0.15 * pulse + 2.6 * foe.warning ** 2 + (this.back < 1 ? 1 - this.back : 0);
    this.glow += (want - this.glow) * damp(foe.warning > 0 ? 0.02 : 0.09, dt);
    this.body.light.emissiveIntensity = this.glow * 2.2;
  }

  /** Every blow shoves the joints near it and bends the spine away. */
  private flinch(): void {
    const { foe } = this;
    const { dir, at, power } = foe.hit;
    const strength = foe.kind === 'brute' ? 1.2 : foe.kind === 'dummy' ? 1.6 : 1.25;
    // Its light flares up where the skin breaks.
    this.glow = Math.max(this.glow, 2.4);
    this.ragdoll.start(this.model, this, foe.vel);
    this.ragdoll.push(dir, Math.min(9, 3 + power * 0.9) * C.ragdoll.react * strength, at, 0.42 * this.scale);
    const local = _v.copy(dir).applyQuaternion(_q.copy(this.rotation).invert());
    const kick = C.enemy.reel * DEG * (0.5 + Math.min(1, power / 7)) * strength * (3.8 / Math.max(C.enemy.reelTime, 0.02));
    this.reelX.v += local.z * kick;
    this.reelZ.v -= local.x * kick;
  }

  private reel(pose: Pose, dt: number): void {
    const x = this.reelX.updateBouncy(0, C.enemy.reelTime, this.foe.kind === 'dummy' ? 0.28 : 0.6, dt);
    const z = this.reelZ.updateBouncy(0, C.enemy.reelTime, this.foe.kind === 'dummy' ? 0.28 : 0.6, dt);
    if (Math.abs(x) + Math.abs(z) < 1e-4) return;
    const { b } = this.sk;
    for (const [bone, w] of [[b.pelvis, 0.35], [b.spine_01, 0.25], [b.spine_02, 0.25], [b.spine_03, 0.25], [b.head, -0.3]] as const) {
      add(pose, bone, X, x * w);
      add(pose, bone, Z, z * w);
    }
  }

  private breathe(pose: Pose): void {
    const kind = this.foe.kind;
    if (kind === 'dummy' || this.foe.state === 'down') return;
    const { b } = this.sk;
    const slow = Math.sin(this.clock * (kind === 'brute' ? 1.7 : 1.9));
    add(pose, b.spine_02, X, (kind === 'brute' ? 0.045 : 0.025) * slow);
    add(pose, b.upperarm_l, Z, 0.04 * slow);
    add(pose, b.upperarm_r, Z, -0.04 * slow);
  }

  /** Key poses in its own proportions. */
  private key(move: Move, t: number, stand: boolean, out: Pose): void {
    move.sample(t, this.keys);
    this.poser.write(this.keys, out);
    this.fit(out);
    if (stand) this.poser.stand(this.keys, out, this.model, [1, 1]);
  }

  /** The runs were made for Kestrel's proportions. */
  private fit(pose: Pose): void {
    const { pelvis } = this.sk.b;
    for (let i = 0; i < this.sk.bodyCount; i++) if (i !== pelvis) pose.pos[i].copy(this.sk.restPos[i]);
  }

  private attack(move: Move, time: number, out: Pose): void {
    const { foe } = this;
    const brute = foe.kind === 'brute';
    const windup = brute ? C.brute.windup : C.caster.windup;
    const strike = brute ? C.brute.strike : 0.2;
    const recovery = brute ? C.brute.recovery : C.caster.recovery - strike;
    // One clock through all three states
    const since = foe.state === 'windup' ? time : foe.state === 'strike' ? windup + time : windup + (brute ? strike : 0) + time;
    const stage = (t: number) =>
      t < windup ? Math.max(0, t) / windup : t < windup + strike ? 1 + (t - windup) / strike : 2 + Math.min(1, (t - windup - strike) / Math.max(0.05, recovery));
    this.stage = stage(since);
    sampleChain(move, (offset) => stage(since + offset), C.chain, this.keys);
    this.poser.write(this.keys, out);
    this.fit(out);
    this.poser.stand(this.keys, out, this.model, [1, 1]);
    // Strains at the top of the wind-up
    if (brute && foe.state === 'windup') {
      const w = smoothstep(0.6, 1, this.stage) * 0.014 * Math.sin(this.clock * 60);
      add(out, this.sk.b.spine_02, Z, w);
    }
  }

  private physics(world: CollisionWorld, time: number, dt: number): void {
    const doll = this.ragdoll;
    const { foe } = this;
    if (foe.state === 'down') {
      if (time < 0.45) this.prone = doll.facing(_v).y < 0;
      const rested = smoothstep(0.35, 1, time);
      doll.start(this.model, this, foe.vel);
      doll.update(this.model, this, { limp: 1, anchor: this.position, settle: rested * (foe.dead ? 2 : 5) }, world, dt);
      doll.write(this.pose, this.model, this, false);
      this.blend.observe(this.pose, dt);
      this.lift = 0;
    } else if (foe.state !== 'rise' && doll.active) {
      doll.update(this.model, this, { limp: 0, anchor: this.position, settle: 0 }, world, dt);
      doll.write(this.pose, this.model, this, true, doll.grip);
      if (doll.grip <= 0) doll.stop();
    }
  }
}
