import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, Spring, TAU, UP, angleTo, clamp, dampTo, lerp, saturate, smoothstep } from '../core/math';
import type { Character } from '../sim/character';
import type { Foe } from '../sim/combat/foe';
import type { SpellKind } from '../sim/combat/shots';
import type { Strike } from '../sim/combat/strikes';
import type { View } from '../sim/view';
import { add } from './body';
import { Contact, type Mark } from './contact';
import type { AimBody } from './aim/aimBody';
import { type Force, releaseOf, throwBody, throwEnd } from './aim/flick';
import type { Borne } from './bearing';
import { type CastPose, CASTS } from './casts';
import { AT_ONCE, Fusion } from './fusion';
import { BACKFLIP, CHARGE, DIVE_AIR, DIVE_LAND, DIVE_STEPS, DROP_AIR, DROP_LAND, DROP_ONTO, DROP_ONTO_LAND, FLINCH, GUARD, HOP_SIDE, STAGGER, STANCE, STANCE_HANDS } from './fightMoves';
import { type LimbTarget, setModelRotation, solveLimb } from './ik';
import type { KestrelData } from './kestrel';
import { ANKLE } from './locomotion';
import { BLADE, CHANNELS, type Chain, type Cut, FOOT, type Grip, type Move, Poser, bodyTurn, mirrorChannels, newChannels, newJoints, readGrip, readPalm, sampleChain } from './poser';
import { SWORD_CHARGE, SWORD_DIVE_AIR, SWORD_DIVE_LAND, SWORD_DIVE_STEPS, SWORD_GUARD, SWORD_STANCE } from './swordMoves';
import { ModelSpace, Pose, type Skeleton, nlerp } from './skeleton';
import { type StrikePose, strikePose } from './strikes';
import { AIR, JOIN, JOIN_MOVING, PART, PART_STEPS } from './strikes/fuse';
import { PUSH_OFF } from './strikes/rush';
import { READY } from './strikes/stance';
import { type Lowest, rounded } from './low';
import { type Mood, Weight, strikeMood } from './weight';

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
/** Steps per stage in which the ground under a strike is felt out. */
const LOW_STEPS = 40;
const _v = new Vector3();
const _q = new Quaternion();
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
/** Bend of the three joints of a finger around a grip. */
const CURL = [66, 92, 58] as const;
/** The same for a fist with nothing in it. */
const FIST = [74, 92, 46] as const;

/** The casts were timed for a spell that leaves her hand after this long. */
const RELEASE = 0.1;
/** Length of the recoil and of the way back into the stance, in seconds. */
const RECOIL = 0.26;
const RETURN = 0.32;
/** From the hand to the point of what is in it (m). */
const REACH = { daggers: 0.36, sword: 0.85, hands: 0 } as const;
/** Turn of the hips in her stance, the middle of every wind-up and follow-through. */
const REST_TURN = -24;

/** Muscles in a leap, and when she comes down on the floor. */
const LEAP: Mood = { drive: 0.55, tension: 1, pin: 0, arm: 2 };
/** Arms that fling two blades around. */
const LOOSE: Mood = { drive: 0.8, tension: 1.3, pin: 0, arm: 2 };
const TOUCHDOWN: Mood = { drive: 0.3, tension: 0.95, pin: 0, arm: 2 };
/** A leg that comes down hard, right to the spot. */
const CHOPS: Mood = { drive: 1, tension: 1.6, pin: 40, arm: 2 };

/** The sword comes over her head in the last moment of a dive (s), exactly like its keys want it. */
const SLAM = 0.1;
const SLAMMING: Mood = { drive: 1, tension: 1.6, pin: 40, arm: 2 };

/** A spell on its way: what her body does for it, how long it has been going on (s), and whether her palm has opened for a Bolt yet. */
interface Thrown {
  pose: CastPose;
  time: number;
  flicked: boolean;
  /** A Bolt on the run: only the arm throws it, and the rest of her runs on. */
  light: boolean;
}

/** With a Bolt in her hand she points it no further to the side than this until she lets go (rad). */
const POINTS = 0.6;
/** A quick Bolt on the run is over when the arm goes back to it (s), and takes her shoulder along this far at its furthest (rad). */
const TOSSED = 0.42;
const TOSS = 0.16;
/** How far ahead a quick Bolt takes the hand (m). */
const TOSS_REACH = 0.085;
/** Faster than this she runs, and a quick Bolt is not worth more than an arm (m/s). */
const ON_THE_RUN = 3;
/** So long after a Bolt her arms still belong to the run rather than to her stance (s). */
const RUNS_ON = 2.5;
/** Half of the last part of a throw is over when the arm goes back to what the rest of her does. */
const GOES_BACK = 0.7;
/** A hand trails behind a turn: seconds of it, and at most this far (rad). */
const TRAILS = 0.016;
const TRAIL = 0.07;
/** Nothing is thrown that moves her body. */
const STILL = { coil: 0, strike: 0, lunge: 0, kick: 0 };

/** Where she is in her run, for an arm that does something else meanwhile: how much she runs, from 0 to 1, how far into her steps, and how fast she turns (rad/s). */
export interface Stride {
  run: number;
  phase: number;
  turning: number;
}

type Pair<T> = [T, T];
const BOTH = [1, 1] as const;
const NONE = [0, 0] as const;
const noCuts = (): Pair<Cut> => [{ normal: new Vector3(), weight: 0 }, { normal: new Vector3(), weight: 0 }];

/** The step a foot is on, if it is on one. */
const stepOf = (steps: StrikePose['steps']['l'], stage: number) => steps?.find(([up, down]) => stage > up && stage < down);
/** How high a foot is on its way through a step, 0 to 1. */
const arch = ([up, down]: readonly [number, number], stage: number) => Math.sin((Math.PI * (stage - up)) / (down - up));

/** Seconds into a strike as key time: 0 to 1 wind-up, 1 to 2 the blow, 2 to 3 recovery. Hips that run ahead look a little further. */
export function stageOf(s: Strike, time: number): number {
  if (time < s.startup) return Math.max(0, time) / s.startup;
  if (time < s.startup + s.active) return 1 + (time - s.startup) / s.active;
  return 2 + (time - s.startup - s.active) / Math.max(s.recovery, 1e-3);
}

/** The other way around: seconds into a strike for a key time. */
export function momentOf(s: Strike, stage: number): number {
  return stage < 1 ? stage * s.startup : stage < 2 ? s.startup + (stage - 1) * s.active : s.startup + s.active + (stage - 2) * s.recovery;
}

/** How firmly she keeps to the drawn pose while her hands carry her (1/s). */
const GRIPS = 50;
/** The heel is pulled back and comes down in the last moment of a fall (s). */
const CHOP = 0.16;
/** A heel drop that ends this close to somebody lands on them, otherwise on the ground (m). */
const ONTO = 1.2;
/** From her feet to the shoulder her heel comes down on (m). */
const SHOULDER = 0.54;
/** Seconds until she meets the ground in a dive, `drop` metres below her. */
function fallTime({ delay, speed, pull, top }: typeof C.dive | typeof C.heelDrop, time: number, drop: number): number {
  const v = Math.min(top, speed + pull * Math.max(0, time - delay));
  return Math.max(0, delay - time) + (Math.sqrt(v * v + 2 * pull * Math.max(0, drop)) - v) / Math.max(pull, 1);
}
/** Key time of the heel drop: the leg is up at 1 and stays there however deep she falls, and is down at 2, when she meets the ground. */
function heelTime(time: number, left: number): number {
  const { delay } = C.heelDrop;
  const falling = Math.max(0, time - delay);
  const up = smoothstep(0, delay, time) + (1 - Math.exp(-5 * falling)) * (0.36 + 0.05 * Math.sin(falling * 16));
  // The game freezes on the touchdown, so she has to be all the way down a moment before it.
  return lerp(up, 2, (1 - saturate((left - 0.015) / CHOP)) ** 2);
}

const _w = new Vector3();
const _chest = new Quaternion();
const _part = new Quaternion();
const _spots = newChannels();
const _goals = [new Quaternion(), new Quaternion(), new Quaternion()] as const;
const SPREAD = [0.3, 0.65, 1] as const;
/** Seconds in which her left hand takes the sword or lets go of it. */
const GRABS = 0.1;
/** The left hand holds a sword this far behind the right one (m). */
const SECOND_HAND = 0.1;

/** Reads a clip time off its table. */
function clock(table: CastPose['clock'], t: number): number {
  let i = 0;
  while (i < table.length - 2 && t > table[i + 1][0]) i++;
  const [a, b] = [table[i], table[i + 1]];
  return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
}

/** Base poses and overlays for everything she does in a fight. */
export class Fighter {
  readonly grips: Pair<Grip>;
  /** Whether each foot stands in the current pose, and how high its ankle is. */
  readonly contact: Pair<boolean> = [true, true];
  readonly ankleY: Pair<number> = [ANKLE, ANKLE];
  /** How high the stepping feet are above their spots (m). */
  private readonly lifts: Pair<number> = [0, 0];
  /** How far each step goes, from where the foot stood, with the way she comes meanwhile (m). */
  private readonly strides: Pair<number> = [0, 0];
  /** How far she closes in during a strike (m), and in which time (s). */
  private readonly way = { long: 0, time: 1 };
  /** 0 to 1: how much each dagger is there. They dissolve when a hand is needed for something else. */
  readonly daggers: Pair<number> = [0, 0];
  /** The two daggers are the sword, taken apart. */
  readonly fusion = new Fusion();
  /** Weight of her arms while they do that on the run, and which movement it is in. */
  private readonly flow = new Weight();
  private flowing: Move | null = null;
  private flowTime = 0;
  private flowAt = 0;
  /** 0 to 1: how much there is of what she holds, dagger or sword, and how much her arms are busy joining it. */
  private readonly drawn: Pair<number> = [0, 0];
  private joining = 0;
  /** 0 to 1: her left hand around the grip of its dagger. */
  private closed = 0;
  /** The same for the sword in her right hand. */
  sword = 0;
  /** 0 to 1: the left hand is on the grip of the sword as well. */
  private both = 0;
  private bothBefore = 0;
  /** 0 to 1: how far each empty hand is closed. */
  readonly fists: Pair<number> = [0, 0];
  /** 0 to 1: light gathered in the blades. */
  glow = 0;
  /** How far she is in her fighting stance. */
  readonly ready = new Spring();
  /** Which part of her carries the current strike, and how far through its stages she is. */
  swing: { hand: StrikePose['hand']; stage: number; mirrored: boolean } | null = null;
  /** -1 swaps left and right in an attack out of a movement, so that she turns the way she goes. */
  side: 1 | -1 = 1;
  /** Her heel drop comes down on somebody, and this much further ahead than where she lands (m). */
  private onto = false;
  private ahead = 0;

  private readonly data: KestrelData;
  private readonly sk: Skeleton;
  private readonly poser: Poser;
  private readonly model: ModelSpace;
  private readonly base: Pose;
  private readonly written: Pose;
  private readonly idle: Pose;
  private readonly swapped: Pose;
  private readonly keys = newChannels();
  /** Scratch space for looking up where a blade is between two pictures. */
  private readonly between: { keys: Float32Array; written: Pose; base: Pose; model: ModelSpace; cuts: Pair<Cut> };
  /** Where the strike before this one left her, as the first key of this one. */
  private readonly from = newChannels();
  private chained = false;
  /** Gravity and momentum under the keys. */
  private readonly weight = new Weight();
  private readonly contacts: Contact;
  private mark: Mark | null = null;
  private readonly marked: Mark = { at: new Vector3(), radius: 0, height: 0 };
  /** The move made of keys that is playing, where it was in the last picture, and seconds since it began. */
  private played: { move: Move; mirrored: boolean; u: number; time: number } | null = null;
  /** Whether keys moved her in the last picture, and in this one. */
  private keyedBefore = false;
  private keyedNow = false;
  /** Length of this picture (s). */
  private dt = 0;
  /** How far the sword of a dive is on its way down, 0 to 1. */
  slam = 0;
  /** The plane each blade cuts in at the moment of the hit, and how much of a cut it is. */
  private readonly planes: Pair<Cut> = noCuts();
  private readonly cuts: Pair<Cut> = noCuts();
  current: Strike | null = null;
  /** Where her forearms and knees are in this strike, as if she was right-handed, and the same for looking back. */
  private readonly joints = newJoints();
  private readonly jointsThen = newJoints();
  /** How far into the strike that is (s). */
  private shownAt = 0;
  private readonly second: LimbTarget = { position: new Vector3(), pole: null, hinge: new Vector3(0, 1, 0) };
  private readonly fist: { bone: number; rot: Quaternion }[][];
  private readonly bare: { bone: number; rot: Quaternion }[][];
  private readonly upper: { bone: number; spine: boolean }[] = [];
  private readonly free: Pair<number> = [1, 1];
  private breath = 0;
  /** The spell being cast, in seconds since the button at the speed the clips were made for. */
  private spell: Thrown | null = null;
  /** It began in this picture. */
  private fresh = false;
  /** How much of her upper body belongs to the cast. */
  private castWeight = 0;
  private readonly clipModel: ModelSpace;
  private readonly castKeys = newChannels();
  private readonly aim = new Spring();
  /** Height of the target as an angle, for the pointing arm. */
  private readonly tilt = new Spring();
  /** A Bolt that she charges without aiming: whether there is one, what is in it, who it is for, and how much her arm belongs to it. */
  private held = false;
  private readonly load = { charge: 0, over: 0 };
  private prey: Foe | null = null;
  private readonly carries = new Spring();
  /** Seconds since she let the last one go, and how it was thrown. */
  private since = Infinity;
  private force: Force = 'quick';
  /** Her left arm belongs to a Bolt in this picture, whatever the rest of her does. */
  bears = false;
  /** Seconds since it last did, without a fight in between, and how much the other arm belongs to her run because of that. */
  private sinceBorne = Infinity;
  private readonly swings = new Spring();
  private readonly carried: Borne = { on: false, throws: false, aside: 0, rise: 0, run: 0, hurry: false };

  /** When she is off the ground in an attack out of her run, in stages. */
  air: readonly [number, number] | null = null;
  /** The roll or slide the current strike came out of, `t` seconds after the strike began. */
  private under: ((t: number, out: Float32Array) => void) | null = null;
  /** How much of her legs still belongs to the move that a strike grows out of, 1 to 0. */
  underfoot = 0;
  private readonly underKeys = newChannels();
  /** Height of her hips through the stages of the strikes in which she stays on the ground. */
  private readonly heights = new Map<StrikePose, Float32Array>();

  constructor(data: KestrelData, poser: Poser, private readonly lowest: Lowest, private readonly aimBody: AimBody) {
    this.data = data;
    this.sk = data.skeleton;
    this.poser = poser;
    this.model = new ModelSpace(this.sk);
    this.clipModel = new ModelSpace(this.sk);
    this.base = new Pose(this.sk);
    this.written = new Pose(this.sk);
    this.idle = new Pose(this.sk);
    this.swapped = new Pose(this.sk);
    this.between = { keys: newChannels(), written: new Pose(this.sk), base: new Pose(this.sk), model: new ModelSpace(this.sk), cuts: noCuts() };
    this.contacts = new Contact(this.sk);
    this.grips = [readGrip(this.sk, 'l'), readGrip(this.sk, 'r')];
    this.fist = (['l', 'r'] as const).map((side) => {
      const { face, fingers } = readPalm(this.sk, side);
      // Bends the fingers towards the palm. At rest all her bones share the axes of the model.
      const axis = new Vector3().crossVectors(fingers, face).normalize();
      const out: { bone: number; rot: Quaternion }[] = [];
      for (const [f, name] of FINGERS.entries()) {
        CURL.forEach((deg, j) => {
          out.push({ bone: this.sk.index(`${name}_0${j + 1}_${side}`), rot: new Quaternion().setFromAxisAngle(axis, (deg + (j === 0 ? f * 3 : 0)) * DEG) });
        });
      }
      const turn = side === 'l' ? 1 : -1;
      const around = fingers.clone();
      [[around, turn * -38], [axis, 34], [axis, 42]].forEach(([a, deg], j) => {
        out.push({ bone: this.sk.index(`thumb_0${j + 1}_${side}`), rot: new Quaternion().setFromAxisAngle(a as Vector3, (deg as number) * DEG) });
      });
      return out;
    });
    this.bare = (['l', 'r'] as const).map((side) => {
      const { face, fingers } = readPalm(this.sk, side);
      const axis = new Vector3().crossVectors(fingers, face).normalize();
      const out: { bone: number; rot: Quaternion }[] = [];
      const at = (n: string) => this.sk.restPos[this.sk.index(`${n}_${side}`)];
      const across = at('pinky_01').clone().sub(at('index_01')).normalize();
      for (const name of FINGERS) {
        // The fingers lie next to each other instead of fanning out.
        const along = at(`${name}_02`).clone().normalize();
        const close = new Quaternion().setFromUnitVectors(along, along.clone().addScaledVector(across, -0.85 * along.dot(across)).normalize());
        FIST.forEach((deg, j) => {
          const rot = new Quaternion().setFromAxisAngle(axis, deg * DEG);
          out.push({ bone: this.sk.index(`${name}_0${j + 1}_${side}`), rot: j === 0 ? rot.multiply(close) : rot });
        });
      }
      // The thumb folds over the fingers: along the palm first, then across the knuckles towards the little finger.
      const point = (f: number, p: number, a: number) => new Vector3().addScaledVector(fingers, f).addScaledVector(face, p).addScaledVector(across, a).normalize();
      const goals = [point(0.6, 0.72, -0.2), point(0.45, 0.7, 0.55), point(0, 0.15, 1)];
      const before = new Quaternion();
      goals.forEach((goal, j) => {
        const rest = at(`thumb_0${Math.min(3, j + 2)}`).clone().normalize();
        const now = new Quaternion().setFromUnitVectors(rest, goal);
        out.push({ bone: this.sk.index(`thumb_0${j + 1}_${side}`), rot: before.clone().invert().multiply(now) });
        before.copy(now);
      });
      return out;
    });
    for (let i = 0; i < this.sk.bodyCount; i++) {
      const n = this.sk.names[i];
      if (/^(spine|neck|head)/.test(n)) this.upper.push({ bone: i, spine: true });
      else if (/^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(n)) this.upper.push({ bone: i, spine: false });
    }
  }

  reset(): void {
    this.drop();
    this.held = false;
    this.current = null;
    this.swing = null;
    this.played = null;
    this.ready.set(0);
    this.aim.set(0);
    this.glow = 0;
    this.drawn.fill(0);
  }

  /** Starts the baked cast over whatever she is doing. */
  cast(kind: SpellKind): void {
    if (kind === 'bolt' && this.spell?.pose !== CASTS.bolt) this.aimBody.palm.begin();
    this.spell = { pose: CASTS[kind], time: 0, flicked: false, light: false };
    this.fresh = true;
  }

  /** She takes her hand out of the cast, because it goes up to aim. */
  drop(): void {
    this.spell = null;
    this.since = Infinity;
    this.carries.set(0);
  }

  /** She stops aiming with a charge in her hand, and carries it on. */
  takeOver(): void {
    this.held = true;
    this.carries.set(1);
  }

  /** A Bolt that she has charged without aiming leaves her hand. */
  loose(charge: number, force: Force): void {
    this.since = 0;
    this.force = force;
    this.aimBody.palm.cast(force, charge);
  }

  /** It is on its way out, or her arm still on its way back. */
  get loosing(): boolean {
    return this.since < throwEnd(this.force === 'gold' ? 'gold' : 'full') * GOES_BACK;
  }

  /** How far the hand with a Bolt that she carries is up in front of her, from 0 to 1. A roll or a slide needs it elsewhere. */
  get lifted(): number {
    return this.held ? saturate(this.carries.x) : 1;
  }

  get casting(): boolean {
    return this.spell !== null;
  }

  /** Runs the clocks. Returns true when the overlay changed hands and needs a soft switch. */
  update(c: Character, view: View, dt: number, handsBusy: readonly [boolean, boolean]): boolean {
    const f = c.fight;
    this.breath += dt;
    this.dt = dt;
    this.keyedBefore = this.keyedNow;
    this.keyedNow = false;
    this.way.long = c.state === 'rush' ? 0 : Math.hypot(f.path.to.x - f.path.from.x, f.path.to.z - f.path.from.z);
    this.way.time = f.path.time;
    this.mark = null;
    if (f.mark && (c.state === 'strike' || c.state === 'rush')) {
      this.mark = this.marked;
      this.mark.at.subVectors(f.mark.pos, c.pos).applyAxisAngle(UP, -c.yaw);
      this.mark.radius = f.mark.radius;
      this.mark.height = f.mark.height;
    }
    this.since += dt;
    const { aiming } = f;
    const { loosing } = this;
    const alert = f.target || f.sinceFight < 2.2 || this.fusion.moving || this.spell || aiming.carries || c.state === 'guard' || c.state === 'charge';
    this.ready.update(alert && c.ground.on ? 1 : 0, alert ? 0.05 : 0.16, dt);

    this.bothBefore = this.both;
    this.both = 0;
    let changed = false;
    if (this.spell && this.fresh) this.spell.light = this.spell.pose === CASTS.bolt && c.state === 'ground' && view.speed > ON_THE_RUN;
    this.fresh = false;
    if (this.spell) {
      const wait = Math.max(C.cast.release, 1e-3);
      const early = this.spell.time < RELEASE;
      // As long as the button may still mean that she wants to aim, her arm slows down on its way out instead of stopping there.
      const slower = aiming.undecided ? Math.min(1, 0.12 + (1 - this.spell.time / RELEASE) / 0.55) : 1;
      this.spell.time += early ? (dt * RELEASE * slower) / wait : dt;
      if (early && f.cast && !f.cast.released) this.spell.time = Math.min(this.spell.time, RELEASE - 1e-3);
      // The arms come home on their own, so nothing has to be cut off. On the move they are needed sooner.
      const moving = view.speed > 1 || c.state !== 'ground';
      const [from, to] = moving ? [0.3, 0.52] : [0.36, 0.68];
      this.castWeight = 1 - smoothstep(from, to, this.spell.time);
      const cut = !['ground', 'squat', 'air'].includes(c.state);
      if (cut || this.castWeight <= 0) {
        this.spell = null;
        changed = cut;
      }
    }
    // A Bolt that she charges on the way stays in her hand through everything that needs it for a moment.
    if (aiming.carries && !this.held && this.carries.x < 0.01 && this.spell?.pose !== CASTS.bolt) this.aimBody.palm.begin();
    this.held = aiming.carries;
    this.load.charge = this.held ? aiming.charge : 0;
    this.load.over = this.held ? aiming.over : 0;
    const upright = c.state === 'ground' || c.state === 'squat' || c.state === 'air';
    const up = (this.bears = upright && !aiming.on && ((this.held && aiming.charge > 0.04) || loosing || (!!this.spell?.light && this.spell.time < TOSSED)));
    this.sinceBorne = up || this.held ? 0 : AT_ONCE.has(c.state) || (this.spell && !this.spell.light) ? Infinity : this.sinceBorne + dt;
    this.swings.update(this.sinceBorne < RUNS_ON && !f.target ? 1 : 0, 0.06, dt);
    this.carries.update(up ? 1 : 0, up ? 0.05 : upright ? 0.1 : 0.03, dt);

    this.prey = aiming.prey ?? (loosing ? this.prey : null);
    const throwing = this.spell !== null || loosing;
    const t = f.cast?.target ?? this.prey;
    const most = throwing ? 1.3 : POINTS;
    const off = t && (throwing || this.held) ? clamp(angleTo(view.yaw, Math.atan2(t.pos.x - view.pos.x, t.pos.z - view.pos.z)), -most, most) : throwing ? this.aim.x : 0;
    this.aim.update(off, throwing ? 0.05 : 0.12, dt);
    const flat = t ? Math.hypot(t.pos.x - view.pos.x, t.pos.z - view.pos.z) : 1;
    this.tilt.update(t && (throwing || this.held) ? clamp(Math.atan2(t.pos.y + t.height * 0.6 - view.pos.y - 1.3, Math.max(flat, 0.5)), -0.7, 0.7) : 0, throwing ? 0.05 : 0.12, dt);

    const bare = this.drawn[0] + this.drawn[1] === 0;
    for (const k of [0, 1] as const) {
      // Her left hand casts. What she holds in her right one stays there.
      const free = !handsBusy[k] && !(k === 0 && (aiming.on || this.held || loosing || (this.spell && this.spell.time < 0.44)));
      this.drawn[k] = clamp(this.drawn[k] + (f.arms !== 'hands' && free ? dt / 0.14 : -dt / 0.07), 0, 1);
    }
    const idle = c.state === 'ground' || c.state === 'squat' || c.state === 'air';
    this.fusion.update(f.arms, !bare, AT_ONCE.has(c.state), dt);
    this.joining = dampTo(this.joining, idle && !this.spell && !this.held && !loosing ? 1 : 0, 0.02, dt);
    this.daggers[0] = this.fusion.one ? 0 : this.drawn[0];
    this.daggers[1] = this.fusion.one ? 0 : this.drawn[1];
    this.sword = this.fusion.one ? this.drawn[1] : 0;
    this.closed = dampTo(this.closed, this.daggers[0], 0.025, dt);
    const punch = (c.state === 'strike' && f.strike?.series === 'light') || (c.state === 'rush' && f.strike?.arms === 'hands');
    for (const k of [0, 1] as const) {
      // The left hand has nothing to hold next to a sword either.
      const open = aiming.on || f.arms === 'daggers' || (k === 1 ? f.arms === 'sword' : this.spell !== null || this.held || loosing);
      this.fists[k] = dampTo(this.fists[k], open ? 0 : punch ? 1 : 0.42 * saturate(this.ready.x), punch ? 0.012 : 0.05, dt);
    }
    const heavy = c.state === 'strike' && f.strike?.series === 'heavy' ? f.strike.charge * (1 - smoothstep(0.2, 0.5, view.time)) : 0;
    this.glow = dampTo(this.glow, c.state === 'charge' ? f.charge : heavy, c.state === 'charge' ? 0.02 : 0.06, dt);
    return changed;
  }

  /** Her standing pose while she is on guard, to be used in place of the baked idle. */
  stance(c: Character): Pose | null {
    if (this.ready.x < 0.01) return null;
    this.data.clips.Idle_Bolt.sample(this.breath, this.idle);
    const { written } = this;
    written.copy(this.idle);
    this.sampleStance(c);
    if (this.spell) {
      // The cast moves her hips and feet. Everything above comes from the overlay.
      const stage = this.castStage();
      this.spell.pose.body.sample(stage, this.castKeys);
      const w = smoothstep(0, 0.35, stage) * (1 - smoothstep(2.6, 3, stage));
      for (let i = 0; i < 40; i++) if (i < 6 || i >= 22) this.keys[i] = lerp(this.keys[i], this.castKeys[i], w);
    }
    this.breathe();
    this.poser.write(this.keys, written);
    this.poser.stand(this.keys, written, this.model, [1, 1]);
    if (c.fight.arms !== 'hands') this.poser.aimBlades(this.keys, written, this.model, this.grips);
    return this.idle.blend(written, saturate(this.ready.x));
  }

  private sampleStance(c: Character): void {
    const { arms, charge } = c.fight;
    const sword = arms === 'sword';
    if (c.state === 'guard') (sword ? SWORD_GUARD : GUARD).sample(0, this.keys);
    else if (c.state === 'charge') (sword ? SWORD_CHARGE : CHARGE).sample(charge, this.keys);
    else (sword ? SWORD_STANCE : arms === 'daggers' ? STANCE : STANCE_HANDS).sample(0, this.keys);
  }

  private breathe(): void {
    const k = this.keys;
    const slow = Math.sin((this.breath * TAU) / 3.4);
    const sway = Math.sin((this.breath * TAU) / 5.1);
    k[1] += 0.007 * slow;
    k[0] += 0.012 * sway;
    k[6] += 1.6 * slow;
    k[8] += 1.2 * sway;
    k[12] += 2.5 * slow;
    k[17] -= 2 * slow;
    k[15] -= 3 * slow;
  }

  /**
   * Arms and chest while the legs belong to the runs, a jump or the idle. The stance colours the
   * strafing, guard and charge take over the arms, and casts play their baked upper body.
   */
  overlay(c: Character, out: Pose, { run: running, phase, turning }: Stride): void {
    const { state } = c;
    // With a Bolt in one hand the other arm and her chest stay with the run.
    const w = saturate(this.ready.x) * running * (1 - saturate(this.swings.x));
    if (w > 0.01) {
      this.written.copy(out);
      this.sampleStance(c);
      this.breathe();
      this.poser.write(this.keys, this.written);
      const firm = state === 'guard' || state === 'charge';
      this.model.solve(this.written);
      if (c.fight.arms !== 'hands') this.poser.aimBlades(this.keys, this.written, this.model, this.grips);
      for (const u of this.upper) nlerp(out.rot[u.bone], this.written.rot[u.bone], w * (firm ? (u.spine ? 0.6 : 0.95) : u.spine ? 0.25 : 0.72));
    }
    if (state === 'charge') {
      // The baked charge underneath: she gathers with the clip, and holds its last moment.
      const f = c.fight.charge;
      const clip = this.data.clips.Cast_Bolt_Charged.sample(0.12 + 0.8 * f, this.base);
      const share = C.chain.clip;
      for (const u of this.upper) if (u.spine) nlerp(out.rot[u.bone], clip.rot[u.bone], share);
      for (let m = 0; m < out.face.length; m++) out.face[m] = lerp(out.face[m], clip.face[m], 0.8);
    }
    this.join(out);
    const { spell } = this;
    const { palm } = this.aimBody;
    const bolt = spell?.pose === CASTS.bolt;
    if (bolt && !spell!.flicked && spell!.time >= RELEASE - releaseOf('quick')) {
      // Her hand opens the way it does when she aims, and the light leaves it as it does.
      spell!.flicked = true;
      palm.cast('quick', 0);
    }
    const carries = this.carries.x > 0.003;
    if (bolt || carries) {
      const beat = phase * TAU;
      palm.update({ ...this.load, rests: false, lag: clamp(turning * TRAILS, -TRAIL, TRAIL), step: Math.sin(beat) * running, passing: Math.cos(beat) * running }, this.dt);
    }
    if (spell && !spell.light) this.throwSpell(spell, c.fight.arms !== 'hands', out);
    if (carries) this.bear(out);
  }

  /**
   * What the rest of her does for a Bolt that she charges or throws without aiming, added to whatever pose she is in: that shoulder goes
   * ahead, she leans into a charge, and its force throws her back. The arm itself comes last, see `Bearing`.
   */
  private bear(out: Pose): void {
    const { model, since, force } = this;
    const { b } = this.sk;
    const { lunge, kick } = force === 'quick' || since > throwEnd(force) ? STILL : throwBody(force, since);
    const { ahead } = this.aimBody.palm.flick.arm;
    // The other arm gives way, so that what it holds stays clear of her face and of the light.
    const aside = C.bear.free * DEG * this.carries.x * this.swings.x;
    add(out, b.upperarm_r, Z, -aside);
    add(out, b.upperarm_r, X, aside);
    const toss = this.spell?.light ? TOSS * clamp(ahead / TOSS_REACH, 0, 1) : 0;
    const spine = [b.spine_01, b.spine_02, b.spine_03];
    model.solve(out);
    const head = _part.copy(model.rot[b.head]);
    const w = saturate(this.carries.x);
    _q.setFromAxisAngle(UP, (this.aim.x * 0.5 - C.bear.lead * DEG - toss - lunge * 0.2 + kick * 0.32) * w);
    _q.multiply(_chest.setFromAxisAngle(X, (C.bear.lean * DEG * this.aimBody.palm.opened + lunge * 0.12 - kick * 0.2) * w));
    spine.forEach((bone, i) => _goals[i].identity().slerp(_q, SPREAD[i]).multiply(model.rot[bone]));
    spine.forEach((bone, i) => setModelRotation(this.sk, out, model, bone, _goals[i]));
    model.solve(out);
    setModelRotation(this.sk, out, model, b.head, head);
  }

  /** What the arm with the Bolt has to know, see `Bearing`. */
  borne(run: number): Borne {
    const { carried } = this;
    carried.throws = this.loosing ? this.since < throwEnd(this.force === 'gold' ? 'gold' : 'full') * 0.5 : !!this.spell?.light;
    carried.aside = this.aim.x;
    carried.rise = this.tilt.x;
    carried.run = run;
    return carried;
  }

  /** Two daggers become one sword in her hands, or the other way round, while her legs run or jump. */
  private join(out: Pose): void {
    const { fusion, flow, written, model } = this;
    const w = fusion.arms * this.joining;
    if (w < 0.01) {
      this.flowing = null;
      return;
    }
    const move = fusion.joins ? JOIN_MOVING : PART;
    if (move !== this.flowing || fusion.time < this.flowAt) {
      flow.begin(0, this.flowing !== null);
      this.flowing = move;
      this.flowTime = 0;
      this.flowAt = fusion.time;
    }
    const [u0, t0] = [this.flowAt, this.flowTime];
    const speed = (fusion.time - u0) / Math.max(this.dt, 1e-5);
    this.flowTime += this.dt;
    this.flowAt = fusion.time;
    flow.run(this.flowTime, (at, keys) => move.sample(u0 + (at - t0) * speed, keys), (_, m) => Object.assign(m, LOOSE), this.keys);
    written.copy(out);
    this.poser.write(this.keys, written);
    model.solve(written);
    this.poser.aimBlades(this.keys, written, model, this.grips);
    if (fusion.one) this.hold(written);
    for (const u of this.upper) nlerp(out.rot[u.bone], written.rot[u.bone], u.spine ? w * 0.9 : w);
  }

  /** The same with her whole body, for when she stands still. */
  fuse(out: Pose): void {
    const { time, joins } = this.fusion;
    const stand = joins ? 1 - smoothstep(AIR[0] - 0.05, AIR[0], time) * (1 - smoothstep(AIR[1] - 0.06, AIR[1], time)) : 1;
    this.keyed(joins ? JOIN : PART, time, true, [stand, stand], false, out, LOOSE, 0, joins ? undefined : PART_STEPS);
  }

  /** 0 to 1 until the spell leaves, 1 to 2 the recoil, 2 to 3 the way back. */
  private castStage(): number {
    const t = this.spell!.time;
    return t < RELEASE ? t / RELEASE : t < RELEASE + RECOIL ? 1 + (t - RELEASE) / RECOIL : 2 + Math.min(1, (t - RELEASE - RECOIL) / RETURN);
  }

  /**
   * The baked cast from the hips up. Her chest stands the way it does in the clip, whatever the hips
   * below are busy with, turned to the target on top of that. Without it a stance or a strafe
   * twists the throw away from where the spell goes.
   */
  private throwSpell(spell: Thrown, armed: boolean, out: Pose): void {
    const { pose, time } = spell;
    const { b } = this.sk;
    const { model, clipModel, base, written, castKeys } = this;
    const w = this.castWeight;
    const stage = this.castStage();
    const clip = this.swapped.mirrorFrom(this.data.clips[pose.clip].sample(clock(pose.clock, time), base), this.sk);
    clipModel.solve(clip);
    written.copy(out);
    for (const u of this.upper) written.rot[u.bone].copy(clip.rot[u.bone]);

    // Arms drawn back by the keys, let go into the clip
    pose.body.sample(stage, castKeys);
    const early = smoothstep(0, 0.35, stage);
    const away = smoothstep(0.55, 1, stage);
    const draw = early * (1 - away);
    const held = pose.hold * early * away * (1 - smoothstep(1.4, 2, stage));
    if (draw + held > 0.01) {
      this.poser.writeArms(castKeys, this.idle);
      for (const u of this.upper) if (!u.spine) {
        const casts = this.sk.names[u.bone].endsWith('_l');
        if (/^(clavicle|upperarm|lowerarm)/.test(this.sk.names[u.bone])) nlerp(written.rot[u.bone], this.idle.rot[u.bone], draw * pose.draw[casts ? 0 : 1] + (casts ? held : 0));
      }
    }

    // Chest: where the clip has it, plus the keys, plus the way to the target
    model.solve(written);
    bodyTurn(castKeys[6] - READY.spine![0], castKeys[7] - READY.spine![1], castKeys[8] - READY.spine![2], _q);
    _chest.setFromAxisAngle(UP, this.aim.x).multiply(_q).multiply(clipModel.rot[b.spine_03]);
    _q.copy(model.rot[b.spine_03]).invert().premultiply(_chest);
    // Spread over the three joints of her spine
    const goals = SPREAD.map((share, i) => _goals[i].identity().slerp(_q, share).multiply(model.rot[[b.spine_01, b.spine_02, b.spine_03][i]]));
    [b.spine_01, b.spine_02, b.spine_03].forEach((bone, i) => setModelRotation(this.sk, written, model, bone, goals[i]));
    model.solve(written);
    this.watch(written, 0.8, this.aim.x);

    // The arm points where the spell flies
    const exact = pose.point * smoothstep(0.7, 1, stage) * (1 - smoothstep(1.3, 2, stage));
    if (exact > 0.01) {
      _v.subVectors(model.pos[b.hand_l], model.pos[b.upperarm_l]).normalize();
      const rise = pose.arc ? Math.asin(clamp(_v.y, -1, 1)) : this.tilt.x;
      _w.set(Math.sin(this.aim.x - 0.03) * Math.cos(rise), Math.sin(rise), Math.cos(this.aim.x - 0.03) * Math.cos(rise));
      _q.setFromUnitVectors(_v, _w);
      const angle = 2 * Math.acos(clamp(Math.abs(_q.w), 0, 1));
      _part.identity().slerp(_q, exact * Math.min(1, 0.7 / Math.max(angle, 1e-3))).multiply(model.rot[b.upperarm_l]);
      setModelRotation(this.sk, written, model, b.upperarm_l, _part);
      model.solve(written);
    }
    if (pose === CASTS.bolt) {
      const hand = this.aimBody.snap(this.aim.x, this.tilt.x, this.idle);
      const share = smoothstep(0.03, 0.08, time) * (1 - smoothstep(0.4, 0.62, time));
      setModelRotation(this.sk, written, model, b.hand_l, _part.copy(model.rot[b.hand_l]).slerp(hand, share));
      for (const { bone } of this.fist[0]) nlerp(written.rot[bone], this.idle.rot[bone], share);
    }
    if (armed) {
      // Only what is in her right hand. The left dagger is gone while the hand is needed.
      castKeys.fill(0, BLADE, BLADE + 3);
      this.poser.aimBlades(castKeys, written, model, this.grips);
    }
    for (const u of this.upper) nlerp(out.rot[u.bone], written.rot[u.bone], w);
    for (let m = 0; m < out.face.length; m++) out.face[m] = lerp(out.face[m], clip.face[m], w);
  }

  /** Turns the hand with her weapon until it points along `way`, while the other one aims. */
  carry(way: Vector3, out: Pose): void {
    const much = Math.max(this.daggers[1], this.sword);
    if (much <= 0) return;
    this.keys.fill(0, BLADE);
    way.toArray(this.keys, BLADE + 3);
    for (let i = BLADE + 3; i < CHANNELS; i++) this.keys[i] *= much;
    this.model.solve(out);
    this.poser.aimBlades(this.keys, out, this.model, this.grips);
  }

  /** Closes her hands around what she holds. */
  grip(out: Pose): void {
    for (const k of [0, 1] as const) {
      if (this.fists[k] > 0.01) for (const f of this.bare[k]) nlerp(out.rot[f.bone], f.rot, this.fists[k]);
      const w = smoothstep(0.1, 0.8, k === 1 ? Math.max(this.daggers[1], this.sword) : Math.max(this.closed, this.both * this.sword));
      if (w > 0) for (const f of this.fist[k]) nlerp(out.rot[f.bone], f.rot, w);
    }
  }

  /** The key poses bring her left hand to the sword. The last bit is done here, so it really holds the grip. */
  private hold(written: Pose, least = 0): void {
    const { model, sk } = this;
    model.solve(written);
    const goal = this.second.position.copy(this.grips[1].axis).applyQuaternion(model.rot[sk.b.hand_r]).multiplyScalar(-SECOND_HAND).add(model.pos[sk.b.hand_r]);
    const hand = model.pos[sk.b.hand_l];
    // A hand closes and opens in its own time, however fast the sword goes by.
    const most = this.dt / GRABS;
    this.both = clamp(Math.max(least, 1 - smoothstep(0.08, 0.2, goal.distanceTo(hand))), this.bothBefore - most, this.bothBefore + most);
    if (this.both <= 0) return;
    goal.lerpVectors(hand, goal, this.both);
    solveLimb(sk, written, model, sk.b.upperarm_l, sk.b.lowerarm_l, sk.b.hand_l, this.second);
  }

  /** A blow of hers met a body. */
  meets(strength: number): void {
    if (this.swing) this.weight.resist(Math.min(0.9, C.weight.resist * strength));
  }

  // Full body poses

  private mirrored(s: Strike): boolean {
    return (s.series === 'rush' ? this.side : s.side) === -1;
  }

  /** The next strike grows out of a roll or a slide. */
  outOf(under: ((t: number, out: Float32Array) => void) | null): void {
    this.under = under;
    this.underfoot = 0;
  }

  /** Works out strikes along the ground before they are needed. */
  prepare(pose: StrikePose): Float32Array {
    let height = this.heights.get(pose);
    if (!height) {
      const keys = newChannels();
      const raw = Float32Array.from({ length: LOW_STEPS * 3 + 1 }, (_, i) => -this.lowest(pose.move.sample(i / LOW_STEPS, keys)));
      this.heights.set(pose, (height = rounded(raw, LOW_STEPS * 0.12)));
    }
    return height;
  }

  /** `t` seconds into a strike. */
  strike(s: Strike, t: number, out: Pose): void {
    const pose = strikePose(s);
    const mirrored = this.mirrored(s);
    if (s !== this.current) {
      // The next strike grows out of the follow-through of the last one, without a stop in her stance.
      this.chained = this.swing !== null && s.series !== 'heavy' && s.series !== 'rush' && this.current?.series !== 'rush' && this.current?.arms === s.arms;
      const flip = this.chained && mirrored !== this.swing!.mirrored;
      this.weight.begin(0, this.chained, flip);
      if (this.chained) {
        this.from.set(this.keys);
        if (flip) mirrorChannels(this.from);
        // Hips and feet go on from a full turn without spinning back.
        for (const c of [4, FOOT + 2, FOOT + 6]) {
          const turns = 360 * Math.round((this.from[c] - (c === 4 ? REST_TURN : 0)) / 360);
          this.from[c] -= turns;
          this.weight.unwind(c, turns);
        }
      }
      this.current = s;
      this.played = null;
      this.contact[0] = this.contact[1] = true;
      this.joints.dt = Infinity;
      this.joints.roll.fill(0);
      this.joints.want.fill(0);
      pose.move.start(this.chained ? this.from : null);
      this.plan(s, pose);
    }
    this.keyedNow = true;
    const { written } = this;
    const arm = pose.hand === 'both' ? 2 : pose.hand === 'l' ? 0 : pose.hand === 'r' ? 1 : -1;
    this.weight.run(t, (at, keys) => this.want(s, at, keys), (at, m) => {
      const stage = stageOf(s, at);
      strikeMood(stage, m);
      m.arm = arm;
      // On her hands she holds herself up. Thrown on by her own swing she would lose the ground.
      if (pose.palms && stage < 1) m.pin = Math.max(m.pin, GRIPS * smoothstep(pose.palms[0] - 0.4, pose.palms[0], stage));
    }, this.keys);
    const now = this.dress(s, t, this.keys, written, this.base);
    this.swing = { hand: pose.hand, stage: now, mirrored };
    this.model.solve(written);
    if (mirrored && this.mark) this.mark.at.x *= -1;
    if (this.contacts.lean(written, pose, now, this.mark, REACH[s.arms])) this.model.solve(written);
    this.steps(s, pose, now);
    this.poser.stand(this.keys, written, this.model, this.free, this.lifts, this.joints);
    this.contacts.meet(written, this.model, pose);
    if (s.arms !== 'hands') this.poser.aimBlades(this.keys, written, this.model, this.grips, this.cutting(pose, now, this.cuts), this.joints);
    this.joints.dt = this.dt;
    this.shownAt = t;
    if (s.arms === 'sword') this.hold(written, pose.grip ? smoothstep(pose.grip[0], pose.grip[0] + 0.4, now) * (1 - smoothstep(pose.grip[1], pose.grip[1] + 0.4, now)) : 0);
    if (!pose.spins || s.series !== 'rush') this.watch(written, C.chain.eyes);
    if (mirrored) {
      out.mirrorFrom(written, this.sk);
      this.contact.reverse();
      this.ankleY.reverse();
    } else {
      out.copy(written);
    }
  }

  /** Lies over the end of a kick in the air and over the jump that comes out of it, `t` seconds after the foot landed. */
  pushOff(t: number, out: Pose): void {
    const w = smoothstep(0, 0.055, t) * (1 - smoothstep(0.16, 0.36, t));
    if (w <= 0) return;
    PUSH_OFF.sample(t, this.keys);
    if (this.side === -1) mirrorChannels(this.keys);
    this.written.copy(out);
    this.poser.write(this.keys, this.written);
    out.blend(this.written, w);
  }

  /** How a strike that never turns around looks `t` seconds into it, in her own space. */
  foresee(s: Strike, t: number): ModelSpace {
    const { keys, written, base, model } = this.between;
    this.want(s, t, keys);
    this.dress(s, t, keys, written, base);
    model.solve(written);
    return model;
  }

  /** Looks ahead to the hit, to know where it lands and which way the edges have to face. */
  private plan(s: Strike, pose: StrikePose): void {
    const { keys, written, base, model } = this.between;
    const h = 0.008;
    const at = s.startup + 0.15 * s.active;
    this.want(s, s.startup, keys);
    this.dress(s, s.startup, keys, written, base);
    model.solve(written);
    if (s.arms !== 'hands') this.poser.aimBlades(keys, written, model, this.grips);
    this.contacts.plan(pose, model, keys, this.grips);
    for (const k of [0, 1] as const) this.planes[k].weight = 0;
    if (s.arms === 'hands' || pose.edge === null) return;
    const points = [-h, h].map((dt) => {
      this.want(s, at + dt, keys);
      this.dress(s, at + dt, keys, written, base);
      model.solve(written);
      this.poser.aimBlades(keys, written, model, this.grips);
      return [this.sk.b.hand_l, this.sk.b.hand_r].map((hand, k) => {
        const axis = this.grips[k].axis.clone().applyQuaternion(model.rot[hand]);
        return { axis, tip: axis.clone().multiplyScalar(0.4).add(model.pos[hand]) };
      });
    });
    for (const k of [0, 1] as const) {
      if (pose.hand !== 'both' && (pose.hand === 'l') !== (k === 0)) continue;
      const { axis } = points[0][k];
      const speed = points[1][k].tip.clone().sub(points[0][k].tip).divideScalar(2 * h);
      this.planes[k].normal.crossVectors(axis, speed);
      // Speed across the blade. A thrust has next to none.
      this.planes[k].weight = smoothstep(3, 8, this.planes[k].normal.length());
      this.planes[k].normal.normalize();
    }
  }

  /** The axis one blade turns around in the blow, in her own space. `side` 0 is her left hand. Returns how much of a cut it is, 0 for a thrust. */
  cutOf(side: 0 | 1, out: Vector3): number {
    const mirrored = this.swing?.mirrored ?? false;
    const { normal, weight } = this.planes[mirrored ? 1 - side : side];
    out.copy(normal);
    // An axis in a mirror
    if (mirrored) out.set(out.x, -out.y, -out.z);
    return weight;
  }

  private cutting(pose: StrikePose, stage: number, out: Pair<Cut>): Pair<Cut> {
    const [on, off] = pose.edge ?? [0.15, 2.4];
    const w = smoothstep(on, on + 0.55, stage) * (1 - smoothstep(off, off + 0.55, stage));
    for (const k of [0, 1] as const) {
      out[k].normal.copy(this.planes[k].normal);
      out[k].weight = this.planes[k].weight * w;
    }
    return out;
  }

  /** What the keys of a strike ask for at one moment, as if she was right-handed. */
  private want(s: Strike, t: number, keys: Float32Array): void {
    const pose = strikePose(s);
    const chain: Chain = C.chain;
    // Hips, torso and arm lead the blade in the wind-up and in the follow-through. In the blow they all meet,
    // because the game freezes on that picture. In a full turn they have to stay together.
    const most = s.startup * 0.25;
    const apart = pose.spins ? 0.25 : 1;
    const lead = (offset: number) =>
      apart * (t < s.startup ? Math.min(offset, most) * Math.sin((Math.PI * Math.max(0, t)) / s.startup) : offset * smoothstep(0, 0.14, t - s.startup));
    sampleChain(pose.move, (offset) => stageOf(s, t + lead(offset)), chain, keys);
    // The heavies swing wider the longer they were held.
    const twist = C.chain.twist * (1 + 0.15 * s.charge);
    if (!pose.spins) keys[4] = REST_TURN + (keys[4] - REST_TURN) * twist;
    keys[7] *= twist;
    const stage = stageOf(s, t);
    if (pose.low) {
      const height = this.prepare(pose);
      const at = clamp(stage * LOW_STEPS, 0, height.length - 1.001);
      const i = Math.floor(at);
      keys[1] += lerp(height[i], height[i + 1], at - i);
    }
    if (pose.outOf && this.under) this.growOut(pose, stage, t, keys);
    this.balance(pose, stageOf(s, t), keys);
  }

  /** Mixes in the move she comes from. It goes on at its own speed, so nothing stops when the strike begins. */
  private growOut(pose: StrikePose, stage: number, t: number, keys: Float32Array): void {
    const { arms, legs } = pose.outOf!;
    const under = this.underKeys;
    this.under!(t, under);
    // Back into the slide at the end, however often she went around
    const back = pose.low ? smoothstep(2, 2.9, stage) : 0;
    if (back > 0) under[4] += 360 * Math.round((keys[4] - under[4]) / 360);
    const a = smoothstep(arms[0], arms[1], stage) * (1 - back);
    const l = smoothstep(legs[0], legs[1], stage) * (1 - back);
    this.underfoot = 1 - l;
    for (let c = 0; c < FOOT; c++) keys[c] = lerp(under[c], keys[c], c < 6 || c >= 22 ? l : a);
    for (let c = BLADE; c < CHANNELS; c++) keys[c] = lerp(under[c], keys[c], a);
  }

  /** A foot in the air: the hips move over the other one, and drop a little on the open side. */
  private balance(pose: StrikePose, stage: number, keys: Float32Array): void {
    if (pose.free) return;
    for (const k of [0, 1] as const) {
      const step = stepOf(k === 0 ? pose.steps.l : pose.steps.r, stage);
      if (!step) continue;
      const w = arch(step, stage) * C.weight.balance;
      keys[0] += (keys[36 - k * 4] - keys[0]) * 0.3 * w;
      keys[5] += (k === 0 ? 4 : -4) * w;
      keys[8] -= (k === 0 ? 3 : -3) * w;
    }
  }

  /** The body of a strike with these keys, without feet on the floor. Returns its stage. */
  private dress(s: Strike, t: number, keys: Float32Array, written: Pose, base: Pose): number {
    const pose = strikePose(s);
    const now = stageOf(s, t);
    const clip = this.data.clips[pose.clip];
    const at = Math.max(0, pose.at + t - s.startup);
    if (pose.swap) written.mirrorFrom(clip.sample(at, base), this.sk);
    else clip.sample(at, written);
    base.copy(written);
    this.poser.write(keys, written);
    const share = C.chain.clip * smoothstep(0.2, 1, now) * (1 - smoothstep(2, 2.8, now));
    if (share > 0) for (const u of this.upper) nlerp(written.rot[u.bone], base.rot[u.bone], share * (u.spine ? 1 : 0.22));

    if (pose.hop) {
      // Up and down like a thing that was thrown
      const [up, down] = (pose.leaves && this.air) || pose.air || [0.45, 1.75];
      const u = saturate((now - up) / (down - up));
      written.pos[this.sk.b.pelvis].y += pose.hop * 4 * u * (1 - u);
    }
    return now;
  }

  /**
   * Where two points on a hand or foot are `t` seconds into the current strike, in her own space.
   * The light behind the blades asks for the moments between two pictures.
   */
  trace(t: number, bone: number, a: Vector3, b: Vector3, outA: Vector3, outB: Vector3): void {
    const s = this.current!;
    const { keys, written, base, model } = this.between;
    this.weight.at(t, keys);
    this.dress(s, t, keys, written, base);
    model.solve(written);
    if (s.arms !== 'hands') {
      this.jointsThen.dt = Math.abs(this.shownAt - t);
      for (const of of ['roll', 'want', 'turn'] as const) for (const k of [0, 1] as const) this.jointsThen[of][k] = this.joints[of][k];
      this.poser.aimBlades(keys, written, model, this.grips, this.cutting(strikePose(s), stageOf(s, t), this.between.cuts), this.jointsThen);
    }
    const mirrored = this.mirrored(s);
    const at = mirrored ? this.sk.mirror[bone] : bone;
    for (const [from, out] of [[a, outA], [b, outB]] as const) {
      out.copy(from);
      if (mirrored) out.x = -out.x;
      out.applyQuaternion(model.rot[at]).add(model.pos[at]);
      if (mirrored) out.x = -out.x;
    }
  }

  /** Turns neck and head back towards the target, however far the shoulders went around. Needs `model` solved. */
  private watch(out: Pose, weight: number, at = 0): void {
    const { b } = this.sk;
    const { model } = this;
    _v.set(0, 0, 1).applyQuaternion(model.rot[b.head]);
    const off = angleTo(Math.atan2(_v.x, _v.z), at);
    // In a full turn she loses sight of it for a moment.
    const back = clamp(off, -1.3, 1.3) * weight * (1 - smoothstep(1.6, 2.5, Math.abs(off)));
    for (const [bone, share] of [[b.neck_01, 0.45], [b.head, 0.55]] as const) {
      model.solveOne(out, bone);
      setModelRotation(this.sk, out, model, bone, _q.setFromAxisAngle(UP, back * share).multiply(model.rot[bone]));
    }
  }

  /** Works out which feet stand, and lifts the ones that step. */
  private steps(s: Strike, pose: StrikePose, stage: number): void {
    // The share of her way she has behind her at a stage
    const gone = (at: number) => smoothstep(0, this.way.time, Math.min(at, 1) * s.startup + Math.max(0, at - 1) * s.active);
    for (const k of [0, 1] as const) {
      const step = stepOf(k === 0 ? pose.steps.l : pose.steps.r, stage);
      const free = k === 0 ? pose.free?.l : pose.free?.r;
      // Her weight comes down on a foot that lands.
      if (!step && !this.contact[k] && stage > 0.1) this.weight.sink(C.weight.step * (pose.hop ? 1 + pose.hop * 6 : 1));
      if (step && this.contact[k]) {
        const o = FOOT + k * 4;
        const to = pose.move.sample(step[1], _spots);
        // The ground runs back under her while she closes in.
        const ground = this.way.long * (gone(step[1]) - gone(step[0]));
        this.strides[k] = Math.hypot(to[o] - this.keys[o], to[o + 1] - this.keys[o + 1] + ground);
      }
      this.contact[k] = !step;
      // A long step goes higher than a short one.
      this.lifts[k] = step ? C.chain.lift * clamp(this.strides[k] / 0.35, 1, 2.2) * arch(step, stage) : 0;
      // A leg follows its angles only while the foot is up, or it would drag over the ground.
      const [from, to] = free && step ? [Math.max(free[0], step[0]), Math.min(free[1], step[1])] : [0, 0];
      this.free[k] = to > from ? 1 - smoothstep(from, from + 0.35, stage) * (1 - smoothstep(to - 0.35, to, stage)) : 1;
    }
    if (C.weight.pivot > 0) this.poser.pivot(this.keys, this.model, C.weight.pivot, this.lifts);
    for (const k of [0, 1] as const) {
      const heel = this.keys[35 + k * 4] * DEG;
      this.ankleY[k] = 0.02 + 0.125 * Math.sin(heel) + (ANKLE - 0.02) * Math.cos(heel) + this.lifts[k];
    }
  }

  /**
   * Any other move that is made of keys. `stand` pins each foot to its spot in the keys, 0 to 1, but for the
   * `steps` it takes. `drop` is the speed she comes down with when it begins.
   */
  keyed(move: Move, t: number, armed: boolean, stand: readonly [number, number], mirrored: boolean, out: Pose, mood: Mood | null = null, drop = 0, steps?: StrikePose['steps']): void {
    const { written } = this;
    this.data.clips.Idle_Bolt.sample(this.breath, written);
    if (mood) {
      if (this.played?.move !== move || t < this.played.u) {
        const on = this.played !== null && this.keyedBefore;
        this.weight.begin(0, on, on && this.played!.mirrored !== mirrored);
        this.weight.sink(drop);
        this.played = { move, mirrored, u: t, time: 0 };
      }
      this.keyedNow = true;
      const p = this.played;
      const [u0, t0] = [p.u, p.time];
      const speed = (t - u0) / Math.max(this.dt, 1e-5);
      p.time += this.dt;
      p.u = t;
      this.weight.run(p.time, (at, keys) => move.sample(u0 + (at - t0) * speed, keys), (_, m) => Object.assign(m, mood), this.keys);
    } else {
      this.played = null;
      move.sample(t, this.keys);
    }
    this.swing = null;
    this.current = null;
    this.poser.write(this.keys, written);
    for (const k of [0, 1] as const) {
      const step = stepOf(k === 0 ? steps?.l : steps?.r, t);
      this.contact[k] = stand[k] >= 1 && !step;
      this.lifts[k] = step ? C.chain.lift * arch(step, t) : 0;
      const heel = this.keys[35 + k * 4] * DEG;
      this.ankleY[k] = 0.02 + 0.125 * Math.sin(heel) + (ANKLE - 0.02) * Math.cos(heel) + this.lifts[k];
    }
    this.poser.stand(this.keys, written, this.model, stand, this.lifts);
    if (armed) this.poser.aimBlades(this.keys, written, this.model, this.grips);
    if (armed && this.sword > 0.5 && !mirrored) this.hold(written);
    if (mirrored) out.mirrorFrom(written, this.sk);
    else out.copy(written);
  }

  dodge(c: Character, view: View, out: Pose): void {
    const armed = c.fight.arms !== 'hands';
    const back = c.fight.dodge === 0;
    const u = view.time / Math.max(back ? C.dodge.backTime : C.dodge.sideTime, 1e-3);
    this.keyed(back ? BACKFLIP : HOP_SIDE, u, armed, NONE, c.fight.dodge === -1, out, LEAP);
  }

  /** `drop` is the height below her (m). */
  dive(c: Character, view: View, drop: number, out: Pose): void {
    const { landed, arms } = c.fight;
    if (arms === 'hands') return this.heelDrop(c, view, drop, out);
    const { delay, recovery } = C.dive;
    const sword = arms === 'sword';
    if (landed >= 0) {
      this.keyed(sword ? SWORD_DIVE_LAND : DIVE_LAND, landed / Math.max(recovery, 1e-3), true, BOTH, false, out, TOUCHDOWN, C.weight.fall, sword ? SWORD_DIVE_STEPS : DIVE_STEPS);
    } else if (sword) this.plunge(view, drop, out);
    else {
      // 0 to 1 while she hangs in the air, up to 2 on the way down
      const fall = saturate((view.time - delay - 0.06) / 0.16);
      this.keyed(DIVE_AIR, smoothstep(delay * 0.4, delay + 0.06, view.time) + fall, true, NONE, false, out, LEAP);
    }
  }

  /** The sword hangs behind her for as long as she falls, and is down when she is. */
  private plunge(view: View, drop: number, out: Pose): void {
    const { delay } = C.dive;
    const left = fallTime(C.dive, view.time, drop) - 1 / 60;
    const hang = 0.5 * smoothstep(0, delay, view.time) + 0.12 * saturate((view.time - delay) / 0.4);
    this.slam = saturate(1 - left / SLAM);
    const before = this.played?.move === SWORD_DIVE_AIR ? this.played.u : 0;
    this.keyed(SWORD_DIVE_AIR, Math.max(lerp(hang, 1, this.slam ** 1.5), before), true, NONE, false, out, left < SLAM ? SLAMMING : LEAP);
  }

  private heelDrop(c: Character, view: View, drop: number, out: Pose): void {
    const { landed } = c.fight;
    if (landed >= 0) {
      const t = landed / Math.max(C.heelDrop.recovery, 1e-3);
      // The heel stops on the target first, and only then goes through to the ground.
      const heel = this.onto ? smoothstep(0.08, 0.24, t) : 1;
      this.keyed(this.onto ? DROP_ONTO_LAND : DROP_LAND, t, false, [1, heel], false, out, TOUCHDOWN, C.weight.fall);
      out.pos[this.sk.b.pelvis].z += this.ahead * (1 - smoothstep(0.2, 1, t));
      return;
    }
    const left = fallTime(C.heelDrop, view.time, drop);
    const foe = c.fight.aim(c, 7);
    const far = foe ? Math.hypot(foe.pos.x - view.pos.x, foe.pos.z - view.pos.z) - view.speed * left : Infinity;
    // Too late to change her mind once the leg comes down.
    if (left > CHOP * 0.6) this.onto = far < ONTO && Math.abs(foe!.pos.y - view.pos.y + drop) < 0.6;
    if (foe) this.ahead = this.onto ? clamp(far - SHOULDER, 0, 0.6) : 0;
    this.keyed(this.onto ? DROP_ONTO : DROP_AIR, heelTime(view.time, left), false, NONE, false, out, left < CHOP ? CHOPS : LEAP);
    out.pos[this.sk.b.pelvis].z += this.ahead * (1 - saturate(left / CHOP));
  }

  /** `t` from 0 to 1. */
  hurt(t: number, staggered: boolean, armed: boolean, out: Pose): void {
    this.keyed(staggered ? STAGGER : FLINCH, t, armed, BOTH, false, out);
    const wince = 1 - smoothstep(0.4, 1, t);
    out.face.fill(0);
    out.face[2] = wince;
  }

  /** Small additive tremble while the charge is full. */
  shiver(out: Pose): void {
    if (this.glow < 0.98) return;
    const w = Math.sin(this.breath * 74) * 0.012;
    add(out, this.sk.b.spine_02, X, w);
    add(out, this.sk.b.upperarm_l, X, -w * 1.5);
    add(out, this.sk.b.upperarm_r, X, w * 1.5);
  }

}
