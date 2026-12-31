import * as THREE from 'three';
import type { SpellKind } from '../../sim/combat/shots';
import { Spring } from '../../core/math';
import type { Pose, Skeleton } from '../skeleton';
import { Flick, type Force, releaseOf, throwBody, throwEnd } from './flick';
import { Frame } from './frame';
import { Arm, type ArmPose, FINGERS, type HandPose, POSE_PARTS, turn } from './limbs';
import { follow, type Keys, kindle, LOB, lobArm, lobDrawn, lobKindled, lobPush } from './lob';
import { burst, pain, RECOILED, wristOf } from './recoil';
import { between, mix, Settling, type Stance } from './stance';
import { type Footing, Steps } from './steps';
import { CHARGE, HAND_POSES, STYLE, type Way } from './style';
import { type Arc, reach, swung } from './swing';
import { handAround, type Wind, windOf, woundUp } from './windup';

/*
 * How she stands, runs, jumps and casts while she aims. Hands, casts, legs and leaps are those of the third person body in Peak
 * Fowler. How she holds herself is after Stellar Blade: side on, the casting shoulder in front, and what she holds in her other hand
 * low and behind. Feet are placed on the ground first and the legs bend to reach them, so the body can crouch, lean and twist above
 * them in any direction of travel.
 *
 * Everything in here is told the way it is in Peak Fowler: she faces -z, right is +x, pitch is positive upwards, and she casts with
 * her right hand. `Frame` turns it round and swaps the sides, so in this game that is her left hand, and "right" in here means the
 * hand that casts.
 */

/** What she does this frame. */
export interface Aimed {
  spell: SpellKind;
  charge: number;
  over: number;
  grounded: boolean;
  /** Velocity in her own space: x to the side of the hand that casts, -z forward. */
  drift: THREE.Vector3;
  /** Where her hand has to point: up, and away from the side of the hand that casts. */
  pitch: number;
  aside: number;
  /** How fast she turns to that same side (rad/s). */
  turning: number;
  /** She has a weapon in her other hand. */
  armed: boolean;
}

const { lerp, clamp, smoothstep } = THREE.MathUtils;
/** How low the hips sink on the run. */
const SINK = STYLE.sprint[3] * 0.4 + 0.04;
const facing = (yaw: number) => new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
const frame = (along: THREE.Vector3, ahead: THREE.Vector3) => {
  const a = along.clone().normalize();
  const b = ahead.clone().addScaledVector(a, -ahead.dot(a)).normalize();
  return new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b));
};
const AHEAD = new THREE.Vector3(0, 0, -1);
const ACROSS = new THREE.Vector3(1, 0, 0);
/** How long before a foot lands its knee is furthest ahead, as a share of two steps. */
const LEAD = 0.2;
/** Seconds and the shape of a second jump: knees tucked up, arms thrown up, arms beaten down, legs kicked down, and how far the back arches. */
const AIR_JUMP: Keys = [
  [0, 0, 0, 0, 0, 0],
  [0.06, 0.85, 1, 0, 0, -0.8],
  [0.11, 1, 0.75, 0.2, 0, -1],
  [0.19, 0.35, 0, 1, 0.65, 0.3],
  [0.26, 0, 0, 0.95, 1, 1],
  [0.34, 0, 0, 0.65, 0.8, 0.8],
  [0.58, 0, 0, 0, 0, 0],
];
const AIR_JUMP_ENDS = AIR_JUMP.at(-1)![0]!;
/** How far each finger bends, from the thumb on, when Ray has burst the hand open. */
const STRAINED = [-0.1, 0.14, 0.24, 0.32, 0.38];
/** From the ball of a foot to its heel (m). */
const HEEL = 0.13;
/** How far ahead the hand goes for a quick Bolt in first person, in metres, which stretches the arm of a body right out. */
const REACH = 0.085;
/** Seen from further away, the sideways sweep and the snap of the wrist are larger: radians for each metre, and times as far. */
const SWEEP = 13;
const WRIST = 1.4;
/** How bright the light in the hand flares as each kind of Bolt leaves it. */
const FLASH: Record<Force, number> = { quick: 0.4, full: 0.8, gold: 1 };

/** How far her hand and chest stay behind when she turns: seconds of it, and at most this far (rad). */
const LAGS = 0.016, LAG = 0.07;
/** How quickly each part of the casting hand takes its shape (1/s). The first finger points before the others have closed. */
const SHAPES: Record<keyof HandPose, number> = { roll: 20, wrist: 16, thumb: 16, index: 24, middle: 19, ring: 16, pinky: 13.5, palm: 20 };

/** How far the hand has opened for a charge, from 0 to 1. A quick tap barely moves it. */
export function openHand(charge: number): number {
  const t = clamp((charge - 0.06) / 0.6, 0, 1);
  return t * t * (3 - 2 * t);
}

export class AimBody {
  readonly frame: Frame;
  /** Where magic gathers, on the bone of her left hand as this game has it: at her fingertip for Ray, before her palm for the others. */
  readonly focus = new THREE.Vector3();
  /** Whether each foot is on the ground, her real left and right. */
  readonly contact: [boolean, boolean] = [true, true];
  /** How much she runs rather than stands, from 0 to 1. */
  moving = 0;
  /** The light that flares in the hand as a Bolt leaves it, and how much of it is gold. */
  flash = 0;
  gilt = 0;
  /** How far both hands are around the light of a charge instead of out in front, from 0 to 1. */
  hug = 0;
  /** Where the weapon in her other hand points, as this game has it: to her left, up, forward. */
  readonly blade = new THREE.Vector3(0, -1, 0);
  /** How far they are into gathering a Bolt's light. */
  wind: Wind = windOf(0, 0);
  /** How far the casting arm is up, from 0 to 1. */
  private raised = 0;
  /** How far she is into a run ahead, with her arms swinging, from 0 to 1. */
  private sprinting = 0;
  /** Where each arm should be, left then right. */
  private readonly arms: { arm: Arm; pose: ArmPose; base: THREE.Quaternion; shoulder: [number, number] }[];
  /** How far each hand trails behind its arm on the run, at the wrist. */
  private trailing = [0, 0];
  /** How far her hand has opened, and both hands as they are now. */
  private opened = 0;
  private readonly hand: HandPose = { ...HAND_POSES.bolt };
  private readonly free: HandPose = { ...HAND_POSES.guard };
  private strike = 0;
  private sinceCast = 9;
  /** A charged Bolt is thrown with the whole body: how hard, how far the hips lunge after it and how far it throws the arm up. */
  private force: Force = 'quick';
  private lunge = 0;
  private kick = 0;
  /** How far an overcharged Bolt is being pushed out with both hands, from 0 to 1. */
  private pushing = 0;
  private bolt = new Flick();
  private throws = false;
  /** Seconds since Ember was thrown, and how far the arm was drawn back at the time. */
  private thrown = Infinity;
  private from = 0;
  private drawn = 0;
  private turned = 0;
  /** How far the back foot has stepped out. */
  private braced = 0;
  /** How she holds herself between casts, moving over from one spell's stance to the next. */
  private readonly stand = new Settling();
  /** How much there is in her other hand, from 0 to 1, and how far she lags behind as she turns. */
  private armed = 0;
  private readonly lag = new Spring();
  private readonly steps: Record<Way, Steps>;
  /** How far she is through two steps, from the moment the right foot lands. */
  private phase = 0;
  private way = new THREE.Vector2(0, -1);
  private face = 0;
  private backwards = false;
  /** How much of her movement is sideways, from 0 to 1. */
  private aside = 0;
  private forwards = 1;
  private air = 0;
  /** Which knee drives up in a jump: 1 is the right one. From a run, it is the one that was coming forwards. */
  private drive = 1;
  private lead = 1;
  /** How far she is from rising to falling, from 0 to 1. */
  private falling = 0;
  /** Seconds since she jumped in the air. */
  private jumped = Infinity;
  private squash = 0;
  private landed = true;
  private time = 0;

  constructor(sk: Skeleton) {
    this.frame = new Frame(sk);
    this.arms = [-1, 1].map((side) => ({ arm: new Arm(this.frame, side), pose: { swing: 0, splay: 0, twist: 0, elbow: 0 }, base: new THREE.Quaternion(), shoulder: [0, 0] }));
    const start = (name: string) => this.frame.rest.get(name)!.start;
    const hip = start('thigh_r'), knee = start('calf_r'), ankle = start('foot_r');
    const leg = { hip: hip.y - ankle.y - SINK, thigh: hip.distanceTo(knee), shin: knee.distanceTo(ankle) };
    const { run, strafe, back } = STYLE.gaits;
    this.steps = { run: new Steps(run, leg), strafe: new Steps(strafe, leg), back: new Steps(back, leg, true) };
  }

  /** She raises her hand. `phase` is where she is in her steps, from the moment her real left foot lands. */
  begin({ grounded, drift, armed }: Aimed, phase: number): void {
    this.raised = 0.35;
    this.sinceCast = 9;
    this.thrown = this.jumped = Infinity;
    this.strike = this.lunge = this.kick = this.pushing = this.drawn = this.braced = this.hug = this.opened = this.flash = this.squash = 0;
    this.throws = false;
    this.armed = armed ? 1 : 0;
    this.stand.set({ ...STYLE.enter, left: armed ? STYLE.carry.enter : STYLE.enter.left });
    this.lag.set(0);
    Object.assign(this.hand, HAND_POSES.run);
    this.bolt = new Flick();
    this.phase = phase;
    const pace = Math.hypot(drift.x, drift.z);
    this.moving = Math.min(1, pace / 6);
    if (pace > 0.5) this.way.set(drift.x / pace, drift.z / pace);
    this.backwards = this.way.y > 0.45 && pace > 0.5;
    this.forwards = this.backwards ? -1 : 1;
    this.aside = pace > 0.5 ? (drift.x / pace) ** 2 : 0;
    this.face = 0;
    this.landed = grounded;
    this.air = grounded ? 0 : 1;
    this.falling = grounded ? 0 : smoothstep(-drift.y, -3, 8);
  }

  /** The spell leaves the hand. */
  cast(spell: SpellKind, charge: number, force: Force): void {
    this.raised = Math.max(this.raised, 0.45);
    this.sinceCast = 0;
    this.force = force;
    this.from = this.drawn;
    if (spell === 'ember') this.thrown = 0;
    if (spell === 'bolt') this.bolt.start(force === 'quick' ? 1 - openHand(charge) * 0.5 : 1, force);
  }

  /** She jumps in the air. */
  leap(): void {
    this.jumped = 0;
    // It takes another step in the air.
    if (this.moving > 0.5) this.drive *= -1;
  }

  /** How much of Ember's flame is in the hand, from 0 to 1. A new one grows after every throw. */
  get held(): number {
    return this.thrown < LOB.release ? 1 : Math.max(0, kindle(lobKindled(this.thrown)).flame);
  }

  /** Where magic sits in a hand that casts without aiming first, like `focus`. */
  heart(spell: SpellKind, out: THREE.Vector3): THREE.Vector3 {
    const { tip, palm } = this.arms[1]!.arm;
    out.lerpVectors(tip, palm, HAND_POSES[spell].palm);
    out.z *= -1;
    return out;
  }

  /** An Ember has been cast and is still in the hand, or the hand is still on its way through. */
  get lobbing(): boolean {
    return this.thrown < LOB.release + 0.06;
  }

  private get throwing(): boolean {
    return this.force !== 'quick' && this.sinceCast < throwEnd(this.force);
  }

  /** The casting hand, moved on from how it is held by what it throws. */
  private gesture(held: HandPose, spell: SpellKind): HandPose {
    const hand = { ...held };
    if (this.throws) {
      const { bolt, raised } = this;
      hand.wrist += bolt.wrist[0] * WRIST * raised;
      hand.roll += bolt.arm.roll * raised;
      FINGERS.forEach((name, i) => {
        const { open, grip } = bolt.finger(i);
        hand[name] += (grip - held[name] * open * 0.8) * raised;
      });
    } else if (this.thrown < LOB.back) {
      hand.wrist += lobArm(this.thrown).wrist * this.raised;
    } else if (spell === 'ray' && this.sinceCast < RECOILED) {
      const { sinceCast } = this;
      hand.wrist += wristOf(sinceCast) * 1.4 + pain(sinceCast, 0.7) * 0.05;
      // From outside, the fingers wait for the arm to come forward before they close.
      const open = Math.max(burst(sinceCast, 0), burst(sinceCast - 0.12, 0));
      FINGERS.forEach((name, i) => (hand[name] += (STRAINED[i]! - held[name]) * open + pain(sinceCast, i * 1.3) * 0.07));
    } else hand.wrist -= this.trailing[1]!;
    return hand;
  }

  /** How far the right knee is ahead of the left one at some point in their steps, from -1 to 1. */
  private stepAt(phase: number): number {
    return Math.cos((phase + LEAD) * Math.PI * 2);
  }

  /** Poses all of her. */
  update(p: Aimed, dt: number): void {
    const { drift, pitch } = p;
    const time = (this.time += dt);
    const style = STYLE;
    const near = (rate: number) => 1 - Math.exp(-dt * rate);
    const bone = (name: string) => this.frame.bones.get(name)!;
    const rest = (name: string) => this.frame.rest.get(name)!.start;

    // ---- What she is doing ----
    this.sinceCast += dt;
    this.thrown += dt;
    this.raised += (1 - this.raised) * near(24);
    const striking = this.sinceCast < 0.09;
    this.bolt.update(dt);
    this.throws = p.spell === 'bolt' && this.bolt.moving;
    const thrown = p.spell === 'bolt' && this.force !== 'quick' && this.throwing ? throwBody(this.force, this.sinceCast) : undefined;
    // A quick Bolt takes the arm as far out as the hand goes in first person.
    if (thrown) this.strike += (thrown.strike - this.strike) * near(90);
    else if (p.spell === 'bolt') this.strike += (this.bolt.arm.ahead / REACH - this.strike) * near(90);
    else if (p.spell === 'ray') this.strike += (burst(this.sinceCast, 0) - this.strike) * near(90);
    else this.strike += ((striking ? 1 : 0) - this.strike) * near(striking ? 32 : style.casts[p.spell].recover!);
    const gold = thrown && this.force === 'gold';
    this.pushing += ((gold ? 1 : 0) - this.pushing) * near(gold ? 60 : 14);
    const leaves = this.sinceCast - dt - (this.force === 'quick' ? 0 : releaseOf(this.force));
    if (p.spell === 'bolt' && leaves <= 0 && leaves > -dt - 1e-6) this.flash = FLASH[this.force];
    else this.flash *= Math.exp(-dt * (this.bolt.pouring ? 4.5 : 16));
    this.gilt = this.force === 'gold' ? Math.min(1, this.flash * 6) : 0;
    this.lunge += ((thrown?.lunge ?? 0) - this.lunge) * near(thrown ? 60 : 14);
    this.kick += ((thrown?.kick ?? 0) - this.kick) * near(thrown ? 60 : 14);
    const winding = p.spell === 'bolt' && p.charge > 0;
    if (winding) this.wind = windOf(p.charge, p.over);
    const draw = winding ? this.wind.begun : 0;
    this.drawn += (draw - this.drawn) * near(draw > this.drawn ? 30 : 22);

    const pace = Math.hypot(drift.x, drift.z);
    this.moving += (Math.min(1, pace / 6) - this.moving) * near(12);
    if (pace > 0.5) {
      this.way.lerp(new THREE.Vector2(drift.x / pace, drift.z / pace), near(14));
      this.backwards = this.way.y > (this.backwards ? 0.25 : 0.45);
    }
    // While she turns round, `way` shrinks and grows again, and so do the steps.
    const { way } = this, facingBack = this.backwards ? -1 : 1;
    this.forwards += (facingBack - this.forwards) * near(14);
    const { forwards } = this;
    // Hips face the way she runs. Going backwards or sideways they stay turned towards the fight.
    const heading = clamp(Math.atan2(-way.x * facingBack, -way.y * facingBack), -1.5, 1.5);
    this.face += (heading * this.moving - this.face) * near(11);
    if (!p.grounded && this.landed) {
      this.landed = false;
      this.drive = this.lead = this.moving > 0.5 && this.stepAt(this.phase) < 0 ? -1 : 1;
      this.falling = 0;
    } else if (p.grounded && !this.landed) {
      this.landed = true;
      this.squash = 0.13;
      // Out of a leap she runs on from the leg that was ahead.
      if (this.moving > 0.5) this.phase = this.drive > 0 ? 0.94 : 0.44;
    }
    this.lead += (this.drive - this.lead) * near(16);
    // On the ground she stays the way she came down.
    if (!p.grounded) this.falling += (smoothstep(-drift.y, -3, 8) - this.falling) * near(20);
    this.squash *= Math.exp(-dt * 7);
    this.air += ((p.grounded ? 0 : 1) - this.air) * near(p.grounded ? 24 : 16);
    this.jumped += dt;
    const jumping = this.jumped < AIR_JUMP_ENDS;
    // Landing early cuts it short.
    const [tuck, up, down, kickOff, arch] = (jumping ? follow(AIR_JUMP, this.jumped).map((part) => part * this.air) : [0, 0, 0, 0, 0]) as [number, number, number, number, number];
    const { moving, face, air, raised } = this;
    const running = moving * (1 - air), still = 1 - moving;

    // Which of the three ways to move her steps are made of.
    const toSide = pace > 0.5 ? (drift.x / pace) ** 2 : this.aside;
    this.aside += (toSide - this.aside) * near(14);
    const back = 1 - (forwards + 1) / 2, aside = (1 - back) * this.aside, ahead = 1 - back - aside;
    const shares: [Steps, number][] = [[this.steps.run, ahead], [this.steps.strafe, aside], [this.steps.back, back]];
    const blend = (value: (steps: Steps) => number) => shares.reduce((sum, [steps, share]) => sum + value(steps) * share, 0);
    // Only a run ahead swings both arms freely. Going sideways or backwards they stay ready to cast at the opponent.
    const free = ahead + aside * 0.35 + back * 0.15, sprint = moving * free, ready = 1 - sprint;
    this.sprinting = sprint;

    // ---- Her steps ----
    // Slower movement takes shorter steps, so that a foot on the ground still stays where it is.
    const cycle = blend((s) => s.gait.cycle), contact = blend((s) => s.contact);
    if (p.grounded) this.phase = (this.phase + (pace * dt) / (cycle * Math.max(0.4, moving))) % 1;
    const beat = this.phase * Math.PI * 2, middleOfStep = contact * Math.PI;
    // The knee is furthest ahead well before its foot lands. The arms and shoulders turn with it, not with the landing.
    // The hips turn to bring that leg forwards, and the chest turns the other way, to bring the opposite arm forwards.
    // In a leap they stay as far apart as they get, and come together again on the way down.
    const { falling } = this;
    const knees = lerp(this.stepAt(this.phase), this.lead * lerp(1.2, 0.5, falling), air) * forwards, passing = this.stepAt(this.phase + 0.25) * forwards * (1 - air);
    const step = knees * moving;
    /** An arm that swings with the legs, or only part of the way. The left one goes with the right knee. */
    const swinging = (arms: Arc, side: number, much = 1) => swung(arms, -side * knees * much, -side * passing * much);

    // ---- The pose from the hips up ----
    const spell = style.casts[p.spell];
    const { carry } = style;
    this.armed += ((p.armed ? 1 : 0) - this.armed) * near(14);
    const { armed } = this;
    const stand = this.stand.update({ ...spell.ready, left: between(spell.ready.left, carry.ready, armed) }, dt);
    const lag = this.lag.updateBouncy(clamp(-p.turning * LAGS, -LAG, LAG), 0.05, 0.25, dt);
    // With something in her other hand she pushes with the one.
    const strike = spell.push ? mix(spell.strike, spell.push, this.pushing * (1 - armed)) : spell.strike;
    // How far she still is from her aim, and from there to the strike.
    const coil = thrown ? this.from * thrown.coil : this.drawn, windup = 'call' in spell.charge ? spell.charge : undefined;
    this.hug = windup ? clamp(coil, 0, 1) * clamp(1 - this.strike, 0, 1) : 0;
    this.turned = Math.sin(time * 2.1) * this.hug;
    const charging = 'call' in spell.charge ? woundUp(spell.charge, this.wind, this.turned) : spell.charge;
    let casting = mix(mix(stand, charging, coil), strike, this.strike);
    if (p.spell === 'ember' && this.thrown < LOB.back) {
      // The body turns into the throw while the hand goes round: forwards and up, over with a flick, down and back.
      const before = mix(stand, charging, this.from * lobDrawn(this.thrown)), { swing, elbow } = lobArm(this.thrown), from = before.right;
      casting = mix(before, spell.strike, lobPush(this.thrown));
      casting.right = [from[0] + swing, from[1], from[2], from[3] + elbow];
    }
    const strain = this.wind.strain * this.hug, effort = windup?.effort ?? { shake: 0, heave: 0, brace: 0 };
    this.braced += (this.hug * still * (1 - air) - this.braced) * near(9);
    // A charged Bolt pulls the body after the hand, and then its force throws the arm up and the shoulders back.
    // Quick ones in a row sweep from side to side and up and down, and the shoulders go with them.
    const { lunge, kick } = this, [swing, splay, twist, elbow] = casting.right, [hipTurn, chestTurn, bend, low] = casting.body;
    const sweep = this.throws && this.force === 'quick' ? this.bolt.arm.across * SWEEP : 0, shake = this.throws ? this.bolt.tremor * Math.sin(time * 95) * 0.025 : 0;
    casting.right = [swing + kick * 0.42 + shake - sweep * 0.45, splay + kick * 0.06 - sweep, twist + sweep * 0.5, elbow + kick * 0.55];
    casting.body = [hipTurn + lunge * 0.1 + sweep * 0.25, chestTurn + lunge * 0.14 - kick * 0.22 + sweep * 0.7 + lag * 0.6, bend + lunge * 0.1 - kick * 0.16, low + lunge * 0.025];
    // A weapon stays low and behind her, out of the way of the light.
    casting.left = between(casting.left, between(between(stand.left, carry.charge, clamp(coil, 0, 1)), carry.strike, this.strike), armed);
    // The free arm balances a cast made standing. On the run it swings with the legs instead, cast or no cast.
    const { arms } = style.run;
    const swings = (much = 1) => between(swinging(arms, -1, much), swinging(carry.run, -1, much), armed);
    casting.left = between(casting.left, swings(free), moving);
    const freely: Stance = { right: swinging(arms, 1), left: swings(), body: style.sprint };
    const { right, left, body } = mix(mix(stand, freely, sprint), casting, raised);
    // Weight goes over to one leg and comes back.
    const breath = Math.sin(time * style.restless.pace) + Math.sin(time * 6.2) * strain * effort.heave, shift = Math.sin(time * style.restless.pace * 0.45);

    const lean = body[2] * (1 - moving * 0.25) - arch * 0.3, into = style.run.lean * moving * (1 - air * lerp(0.2, 0.7, falling)) * lerp(0.35, 1, forwards / 2 + 0.5);
    // Backing away she still leans towards the opponent, not away from them.
    const onward = Math.max(0, -way.y) * into;
    const hips = lerp(body[0], face * lerp(0.6, 0.36, aside), moving) + step * 0.2;
    const chest = lerp(body[1], body[1] * 0.75 + face * 0.18, moving) - step * 0.26 * (1 - raised * 0.6);
    const pelvis = turn(-lean * 0.35 - onward * 0.5, hips, -way.x * into * 0.35 + Math.cos(beat - middleOfStep) * style.run.roll * running + shift * 0.03 * still);
    const upper = turn(-lean - onward + breath * 0.012 + pitch * 0.3 * this.hug, chest, -way.x * into * 0.5 - Math.cos(beat - middleOfStep) * style.run.roll * 0.6 * running);
    const sink = lerp(body[3], SINK + blend((s) => s.gait.low ?? 0), moving) + this.squash + breath * style.restless.bob * still;
    // The body is lowest over a foot on the ground, and highest in the air between steps.
    const bounce = -Math.cos((beat - middleOfStep) * 2) * style.run.bounce * running;
    const middle = rest('pelvis').clone().add(new THREE.Vector3(shift * style.restless.sway * still, -sink * (1 - air * 0.6) + bounce, (lean * 0.12 - lunge * 0.13 - clamp(this.strike, 0, 1) * 0.035 + this.braced * effort.brace * 0.8) * still));
    bone('pelvis').position.copy(middle);
    bone('pelvis').quaternion.copy(pelvis);
    const third = new THREE.Quaternion().slerp(pelvis.clone().invert().multiply(upper), 1 / 3);
    for (const name of ['spine_01', 'spine_02', 'spine_03']) bone(name).quaternion.copy(third);

    // Her eyes never leave what she aims at, whatever the body does.
    const level = upper.clone().invert();
    const look = level.clone().multiply(turn(pitch * 0.7 - 0.05, p.aside * 0.7 + Math.sin(time * 0.7) * 0.03 * still, shift * 0.02 * still - style.sights * raised * (1 - this.hug)));
    const neck = new THREE.Quaternion().slerp(look, 0.45);
    bone('neck_01').quaternion.copy(neck);
    bone('head').quaternion.copy(neck.invert().multiply(look));

    // ---- Legs ----
    const { feet, run } = style;
    const hipBack = rest('thigh_r').z - rest('pelvis').z;
    for (const side of [-1, 1]) {
      const s = side > 0 ? 'r' : 'l';
      const ankle = rest(`foot_${s}`);
      const at = new THREE.Vector3(side * feet.wide + feet.lead * 0.15, ankle.y, ankle.z + side * feet.lead);
      const behind = side * feet.lead > 0 ? 1 : 0;
      let toes = -side * feet.out + body[0] * 0.4, tilt = -feet.heel * behind;
      at.y += Math.sin(feet.heel) * HEEL * behind;
      if (side < 0) at.add(new THREE.Vector3(-0.3, Math.sin(this.braced * Math.PI) * 0.35, 1).multiplyScalar(this.braced * effort.brace));

      const foot: Footing = { along: 0, up: 0, tilt: 0 }, turnOf = this.phase + (side > 0 ? 0 : 0.5);
      for (const [steps, share] of shares) if (share > 0.001) steps.add(turnOf, share, foot);
      const beside = facing(face).cross(new THREE.Vector3(0, 1, 0)).multiplyScalar(side * run.narrow);
      const stepping = new THREE.Vector3(middle.x + beside.x + way.x * foot.along * forwards, ankle.y + foot.up, middle.z + hipBack + beside.z + way.y * foot.along * forwards);
      at.lerp(stepping, moving);
      toes = lerp(toes, face * lerp(0.75, 0.5, aside), moving);
      tilt = lerp(tilt, foot.tilt, moving);
      this.contact[side > 0 ? 0 : 1] = p.grounded && (moving < 0.12 || turnOf % 1 < contact);

      // In the air one knee drives up while the other leg trails, and both reach down to land.
      const first = 0.5 + (side * this.lead) / 2;
      const hop = new THREE.Vector3(side * feet.wide * 0.55, middle.y - lerp(lerp(0.6, 0.42, first), lerp(0.76, 0.68, first), falling), ankle.z + lerp(0.3, -0.2, first) * lerp(1, 0.6, falling));
      // Running, it is a leap: the legs split far apart along the way she goes.
      const split = lerp(-0.63, 0.42, first) * lerp(1, 0.5, falling) * (ahead + aside * 0.55 + back * 0.45) * forwards;
      const leap = new THREE.Vector3(middle.x + beside.x + way.x * split, middle.y - lerp(lerp(0.48, 0.37, first), lerp(0.7, 0.72, first), falling), middle.z + hipBack + beside.z + way.y * split);
      at.lerp(hop.lerp(leap, moving), air);
      tilt = lerp(tilt, lerp(-0.7, -0.35, first), air);
      if (jumping) {
        // Both knees come up to the chest, and then both feet kick down against the air.
        at.lerp(new THREE.Vector3(side * feet.wide * 0.5, middle.y - lerp(0.36, 0.3, first), middle.z + lerp(0.08, -0.06, first)), tuck);
        at.lerp(new THREE.Vector3(side * feet.wide * 0.3, middle.y - lerp(0.92, 0.84, first), middle.z + lerp(0.2, 0.04, first)), kickOff * 0.9);
        tilt = lerp(tilt, -1, Math.max(tuck * 0.6, kickOff));
      }
      this.plant(s, at, toes, tilt, lerp(-side * feet.out * 0.8, 0, moving) + lerp(hips, toes, 0.5), pelvis, middle);
    }

    // ---- Arms ----
    this.hold(p, dt);
    const leaping = air * sprint;
    for (const [i, [swing, splay, twist, elbow]] of [left, right].entries()) {
      const loose = i ? 1 - raised * 0.9 : 1, side = i ? 1 : -1;
      const { arm, pose, base, shoulder } = this.arms[i]!;
      // An arm that casts still sways a little with the steps.
      const sway = i ? -step * free * reach(arms) * raised * 0.1 : 0;
      // The shoulder goes ahead of its arm.
      const much = sprint * loose, at = -side * (knees * 0.95 + passing * 0.3);
      shoulder[0] = arms.shoulder.ahead * at * much;
      shoulder[1] = (arms.shoulder.up * (at * at - at) * much) / 2;
      if (i) {
        // Behind a hand that is held out, the shoulder goes with it.
        const out = raised * (1 - this.hug);
        shoulder[0] += out * lerp(style.reaches.ahead, style.reaches.struck, clamp(this.strike, 0, 1));
        shoulder[1] += out * style.reaches.up;
      }
      this.trailing[i] = -side * passing * arms.trails * much;
      const tremble = Math.sin(time * 71 + i * 2) * strain * effort.shake;
      pose.swing = swing + sway + breath * 0.02 + tremble;
      // In a leap the arms open, and spread out for balance on the way down.
      pose.splay = splay + breath * 0.015 + lerp(0.12, 0.5, falling) * leaping * loose;
      pose.twist = twist;
      pose.elbow = elbow - tremble * 1.3 + sway * 0.55 - lerp(0.25, 0.55, falling) * leaping * loose;
      if (jumping) {
        const beaten = down * loose;
        (['swing', 'splay', 'twist', 'elbow'] as const).forEach((part, k) => {
          pose[part] = lerp(lerp(pose[part], style.beat.up[k]!, up * loose), style.beat.down[k]!, beaten);
        });
      }
      // The casting arm points where she aims, however the chest is turned, unless it holds light close to the body.
      const aimed = i ? lerp(raised, 1, ready * 0.7) * (1 - this.hug) : 0;
      base.identity().slerp(level.clone().multiply(turn(0, p.aside + lag)).multiply(turn(pitch)), aimed * (1 - Math.max(up, down) * loose));
      arm.pose(pose, i ? this.gesture(this.hand, p.spell) : { ...this.free, wrist: this.free.wrist - this.trailing[0]! }, base, shoulder);
    }
    const { tip, palm, back: out } = this.arms[1]!.arm;
    this.focus.lerpVectors(tip, palm, this.hand.palm);
    // Light that she gathers floats between her hands.
    this.focus.addScaledVector(out, -this.hug * this.wind.closed * (0.05 + 0.06 * this.wind.grown));
    this.focus.z *= -1;

    // The weapon turns with its arm, but less, as something heavy does.
    const point = (to: readonly [number, number, number], share: number) => this.blade.lerp(new THREE.Vector3(...to), share);
    this.blade.set(...carry.blade.ready);
    point(carry.blade.charge, clamp(coil, 0, 1));
    point(carry.blade.strike, this.strike);
    point(carry.blade.run, moving);
    this.blade.applyAxisAngle(ACROSS, -(this.arms[0]!.pose.swing - lerp(carry.ready[0], carry.run.past[0], moving)) * 0.6).normalize();
  }

  /** Puts all of it into a pose of this game. */
  write(out: Pose): void {
    this.frame.write(out);
  }

  /** Each spell has its own gesture. */
  private hold(p: Aimed, dt: number): void {
    const { sprinting, pushing, hug, wind, turned, raised } = this;
    this.opened = Math.max(openHand(p.charge), this.opened * Math.exp(-dt * (pushing > 0.5 ? 0 : this.throwing ? 2.5 : 6)));
    const open = p.spell === 'bolt' ? this.opened : 0;
    for (const part of POSE_PARTS) {
      const own = HAND_POSES[p.spell][part];
      const casting = lerp(lerp(own, HAND_POSES.charged[part], open), handAround(CHARGE.hands.right, part, wind, turned), hug);
      const free = lerp(lerp(HAND_POSES.guard[part], handAround(CHARGE.hands.left, part, wind, turned), hug), HAND_POSES.charged[part], pushing);
      this.free[part] = lerp(lerp(free, HAND_POSES.loose[part], sprinting), 0, this.armed);
      const resting = lerp(own, HAND_POSES.run[part], sprinting);
      this.hand[part] += (lerp(resting, casting, raised) - this.hand[part]) * (1 - Math.exp(-dt * SHAPES[part]));
    }
  }

  /** Bends a leg so that its ankle is at a point, with the knee towards `knee` and the foot turned and tilted. */
  private plant(s: string, ankle: THREE.Vector3, toes: number, tilt: number, knee: number, pelvis: THREE.Quaternion, middle: THREE.Vector3): void {
    const rest = (name: string) => this.frame.rest.get(`${name}_${s}`)!.start;
    const bone = (name: string) => this.frame.bones.get(`${name}_${s}`)!;
    const thigh = rest('calf').clone().sub(rest('thigh')), shin = rest('foot').clone().sub(rest('calf'));
    const hip = rest('thigh').clone().sub(this.frame.rest.get('pelvis')!.start).applyQuaternion(pelvis).add(middle);
    const to = ankle.clone().sub(hip), a = thigh.length(), b = shin.length();
    // The leg eases into being straight, so that the knee never snaps.
    const straight = a + b - 0.003, ease = 0.05, over = to.length() - straight + ease;
    const far = Math.max(Math.abs(a - b) + 0.05, over > 0 ? straight - ease * Math.exp(-over / ease) : to.length());
    to.normalize();
    const ahead = facing(knee);
    ahead.addScaledVector(to, -ahead.dot(to)).normalize();
    const cos = (a * a + far * far - b * b) / (2 * a * far);
    const upper = to.clone().multiplyScalar(cos).addScaledVector(ahead, Math.sqrt(Math.max(0, 1 - cos * cos)));
    const lower = to.clone().multiplyScalar(far).addScaledVector(upper, -a);
    const turned = (way: THREE.Vector3, from: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(frame(way, ahead).multiply(frame(from, AHEAD).transpose()));
    const top = turned(upper, thigh), bottom = turned(lower, shin);
    bone('thigh').quaternion.copy(pelvis).invert().multiply(top);
    bone('calf').quaternion.copy(top).invert().multiply(bottom);
    bone('foot').quaternion.copy(bottom).invert().multiply(turn(0, toes).multiply(turn(tilt)));
  }
}
