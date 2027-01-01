import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { Flick, type Force, releaseOf } from './flick';
import { Idle } from './idle';

/*
 * Her hand with a Bolt in it, moved as Peak Fowler moves the one that the player sees in first person. It holds the light like a ball,
 * with hooked fingers. A quick shot snaps it open and the fingers unroll one after another. A charge opens it slowly and pushes it back
 * towards her, palm to the enemy and fingers wide. A charged shot closes round the light, drives out, and is thrown back up by its force.
 *
 * All numbers are those of `arm.ts` in that game. There an eye looks at the hand from right behind it, and here a camera from further
 * away, so what moves the whole hand goes a little further. The arm of the body is then bent to reach it, see `Arm.reach`.
 */

/** Finger angles (rad). Curl bends each joint towards the palm, spread leans the finger towards the thumb, twist turns it about its length. */
interface Finger {
  curl: [number, number, number];
  spread: number;
  twist: number;
}

interface Gesture {
  /** Where the forearm points: up, then to the left. */
  arm: [number, number];
  /** How the wrist bends: up, then towards the thumb. */
  wrist: [number, number];
  /** Turns the forearm. With none the palm faces down. */
  roll: number;
  /** Where the wrist is, from the shoulder: right, up, back towards her. */
  place: [number, number, number];
  digits: [Finger, Finger, Finger, Finger, Finger];
  /** Where the light is, from the wrist. */
  focus: [number, number, number];
}

const finger = (a: number, b: number, c: number, spread = 0, twist = 0): Finger => ({ curl: [a, b, c], spread, twist });

/** Reaching out as if to take hold of a ball: fingers hooked over at the tips, the thumb apart. */
const READY: Gesture = {
  arm: [0.45, 0.1],
  wrist: [0.45, 0],
  roll: 0.05,
  place: [-0.1, -0.01, -0.39],
  digits: [finger(0.05, 0.5, 0.55, 0.05, 0.45), finger(0.05, 0.85, 0.55, 0.18), finger(0.04, 0.92, 0.5, 0.04), finger(0.12, 1, 0.55, -0.08), finger(0.22, 1.05, 0.55, -0.2)],
  focus: [-0.032, -0.028, -0.073],
};
/** At full charge: an open hand held up, palm to the enemy, pushed back towards the shoulder by the power in it. */
const CHARGED: Gesture = {
  arm: [0.4, 0.12],
  wrist: [0.95, 0.04],
  roll: 0.1,
  place: [-0.16, 0.016, -0.334],
  digits: [finger(-0.1, 0, 0.05, 0.1), finger(-0.02, 0.08, 0.06, 0.14), finger(-0.06, 0.05, 0.05, 0.03), finger(0, 0.1, 0.07, -0.07), finger(0.06, 0.14, 0.1, -0.18)],
  focus: [-0.034, -0.05, -0.058],
};

/** How a shot opens the hand: the share of each finger's bend that it loses, how it closes round the light, and how far the fingers fan out. */
const OPENED = { bend: 0.62, grip: [[0.25, 0.6, 0.5], [0.45, 1, 0.7]], knuckle: 0.1, fan: [0.12, 0.17, 0.04, -0.1, -0.2] };
/** How far each fingertip hooks in to hold a charge. */
const HOOKS = [0.5, 1.1, 1, 0.75, 0.7];
/** How much further an overcharge pushes the hand back (m). */
const STRAINED = 0.018;
/** How strong the burst of light is that each kind of Bolt leaves in her palm. */
const STAR: Record<Force, number> = { quick: 0.42, full: 0.7, gold: 0.85 };
/** What moves the whole hand is this much larger than in first person. */
const LARGER = 1.3;

/** How each part of each finger of that hand faces from the one before it when the finger is straight, from the thumb on. */
const STRAIGHT = [
  [[0.006, 0.377, 0.629, 0.68], [0.084, -0.077, -0.083, 0.99], [0.059, 0.065, 0.085, 0.993]],
  [[-0.036, -0.016, 0.032, 0.999], [-0.01, -0.01, -0.028, 0.999], [0.072, -0.027, -0.015, 0.997]],
  [[-0.047, -0.047, -0.009, 0.998], [-0.002, -0.009, -0.01, 1], [0.093, -0.005, -0.034, 0.995]],
  [[-0.045, -0.112, -0.051, 0.991], [-0.009, -0.014, -0.034, 0.999], [0.025, 0.029, -0.005, 0.999]],
  [[-0.051, -0.114, -0.12, 0.985], [0.009, -0.059, -0.038, 0.998], [0.024, 0.049, 0.001, 0.999]],
].map((digit) => digit.map(([x, y, z, w]) => new Quaternion(x, y, z, w).normalize()));
/** The first joint of the thumb makes this much of its bend, and the next one the rest. */
const SHARE = 0.66;

const { lerp } = MathUtils;
const _e = new Euler();
const _bent = new Quaternion();
const _rest = new Quaternion();
const _part = new Quaternion();

/** How far the hand has opened for a charge, from 0 to 1. A quick tap barely moves it. */
export function openHand(charge: number): number {
  const t = MathUtils.clamp((charge - 0.06) / 0.6, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Trembling, from -1 to 1. `late` keeps two parts of the hand from doing the same. */
const quiver = (time: number, late: number) => 0.6 * Math.sin(time * 67 + late * 2.1) + 0.4 * Math.sin(time * 101 + late * 3.7);

/** What the rest of her does to the hand this frame. */
export interface Carried {
  charge: number;
  over: number;
  /** She stands still with a Bolt in her hand and does nothing. */
  rests: boolean;
  /** How far the hand is behind a turn (rad, to the left), and where she is in her steps, from -1 to 1. */
  lag: number;
  step: number;
  passing: number;
}

export class Palm {
  readonly flick = new Flick();
  /** From her shoulder to her wrist, and the way her forearm points, as she aims: right, up, back towards her. */
  readonly wrist = new Vector3();
  readonly along = new Vector3();
  /** How the hand is turned from lying palm down with its fingers ahead, and each part of each finger from the hand. */
  readonly turned = new Quaternion();
  readonly fingers = STRAIGHT.map((digit) => digit.map(() => new Quaternion()));
  /** Where the light is, from the wrist: away from the thumb, out of the back of the hand, away from the fingertips. */
  readonly light = new Vector3();
  /** How far the hand has opened for a charge, and how much of a Bolt past its full charge is in it. */
  opened = 0;
  swell = 0;
  /** The burst of light as a Bolt leaves her palm, how much of it is gold, and how much of the light in the hand has gone with it. */
  star = 0;
  gilt = 0;
  recoil = 0;
  /** What the light shows: how far it is charged, how far past that, and how swollen. It stays in the closing hand until it is let go. */
  readonly load = { charge: 0, over: 0, swell: 0 };
  /** How far the hand has closed round a charge that is about to leave it, from 0 to 1. */
  closing = 0;
  private readonly idle = new Idle();
  private readonly pose = structuredClone(READY);
  /** How far her fingertips have curled in to hold a full charge. An overcharge forces them straight. */
  private clench = 0;
  /** How much of a throw is seen. A half opened hand hides some of a quick one. */
  private thrust = 1;
  /** Seconds until the light leaves the hand, how strong it is, and what is left of it. */
  private waiting = 0;
  private strength = 0;
  private force: Force = 'quick';
  private flash = 0;
  private kick = 0;
  private time = 0;

  /** She takes it up. */
  begin(): void {
    this.closing = this.opened = this.swell = this.clench = this.star = this.gilt = this.recoil = this.waiting = this.flash = this.kick = 0;
    this.thrust = 1;
    Object.assign(this.load, { charge: 0, over: 0, swell: 0 });
    this.flick.stop();
    this.idle.stop();
    Object.assign(this.pose, structuredClone(READY));
  }

  /** A Bolt with this much charge leaves as the palm opens. */
  cast(force: Force, charge: number): void {
    this.force = force;
    this.strength = 0.45 + charge * 0.55;
    this.waiting = releaseOf(force);
    if (force === 'quick') return this.flick.start(1 - this.opened);
    this.thrust = 1;
    this.flick.start(0.6 + this.opened * 0.4, force);
  }

  update({ charge, over, rests, lag, step, passing }: Carried, dt: number): void {
    const time = (this.time += dt);
    const near = (rate: number) => 1 - Math.exp(-dt * rate);
    const { flick, pose } = this;
    flick.update(dt);
    const { arm, wrist, strong, tremor, pouring } = flick;
    if (this.waiting > 0 && (this.waiting -= dt) <= 0) this.kick = this.flash = this.strength;
    else this.flash *= Math.exp(-dt * (pouring ? 4.5 : 16));
    this.star = this.flash * STAR[this.force];
    this.gilt = this.force === 'gold' ? Math.min(1, this.flash * 6) : 0;
    this.kick *= Math.exp(-dt * 11);
    this.recoil = lerp(this.recoil, this.kick, near(30));
    const gold = over >= 1;
    this.swell = gold ? lerp(this.swell, 1, near(14)) : 0;
    if (charge > 0 || this.waiting <= 0) Object.assign(this.load, { charge, over, swell: this.swell });
    this.closing = charge > 0 || this.waiting <= 0 ? 0 : 1 - this.waiting / releaseOf(this.force);
    // The hand opens as the light grows, and closes again a moment after it is let go.
    this.opened = Math.max(openHand(charge), this.opened * Math.exp(-dt * (pouring ? 0 : strong ? 3.5 : 6)));
    const { opened, swell } = this;
    this.clench += ((charge > 0 && !gold ? opened : 0) - this.clench) * near(gold ? 16 : 22);
    this.thrust = strong ? 1 : lerp(this.thrust, 1 - opened, near(25));
    const { thrust } = this;
    const idle = this.idle.update(!rests || flick.moving || charge > 0, 1 - opened, time, dt);

    // The gesture it is held in follows the charge softly.
    const ease = near(16);
    const go = (now: number[], from: readonly number[], to: readonly number[]) => now.forEach((v, i) => (now[i] = lerp(v, lerp(from[i]!, to[i]!, opened), ease)));
    go(pose.arm, READY.arm, CHARGED.arm);
    go(pose.wrist, READY.wrist, CHARGED.wrist);
    go(pose.place, READY.place, CHARGED.place);
    go(pose.focus, READY.focus, CHARGED.focus);
    pose.roll = lerp(pose.roll, lerp(READY.roll, CHARGED.roll, opened), ease);

    const shake = LARGER * (charge * 0.001 + swell * 0.0022 + tremor * 0.003);
    const strain = swell * 0.007 + tremor * 0.015;
    this.wrist.set(
      pose.place[0] - arm.across * thrust * LARGER + idle.place[0] + quiver(time, 0) * shake,
      pose.place[1] + arm.up * thrust * LARGER + idle.place[1] + quiver(time, 1.4) * shake,
      pose.place[2] - arm.ahead * thrust * LARGER + idle.place[2] + swell * STRAINED * LARGER + passing * 0.012,
    );
    const tip = pose.arm[0] + arm.tip * thrust + idle.arm[0] + quiver(time, 0.4) * strain;
    const swing = pose.arm[1] + arm.swing * thrust + idle.arm[1] + quiver(time, 2.2) * strain;
    this.turned.setFromEuler(_e.set(tip, swing, pose.roll + arm.roll * thrust + idle.roll - lag * 1.3 + step * 0.05));
    this.along.set(0, 0, -1).applyQuaternion(this.turned);
    this.turned.multiply(_part.setFromEuler(_e.set(pose.wrist[0] + wrist[0] * thrust + idle.wrist[0] + passing * 0.04, pose.wrist[1] + wrist[1] * thrust + idle.wrist[1] + lag * 1.4, 0)));
    // It grows out of the palm, so that the hand never sinks into it.
    this.light.set(pose.focus[0] + idle.light[0], pose.focus[1] - idle.light[1] - this.load.charge * 0.03 - this.load.swell * 0.012, pose.focus[2] - idle.light[2]).multiplyScalar(0.9);

    pose.digits.forEach((held, i) => {
      const from = READY.digits[i]!;
      const to = CHARGED.digits[i]!;
      go(held.curl, from.curl, to.curl);
      held.spread = lerp(held.spread, lerp(from.spread, to.spread, opened), ease);
      held.twist = lerp(held.twist, lerp(from.twist, to.twist, opened), ease);
      const [knuckle, middle, lean] = idle.fingers[i]!;
      const cast = flick.finger(i);
      const wide = cast.open * thrust;
      const bent = 1 - wide * OPENED.bend;
      const grip = OPENED.grip[i ? 1 : 0]!.map((part) => part * (cast.grip * thrust + quiver(time, i * 1.3) * tremor * 0.06));
      // The fingertips hook in around a charge. An overcharge pushes them out straight, trembling.
      const hook = this.clench * HOOKS[i]! + swell * quiver(time, i * 1.9) * 0.06;
      this.bend(i, [
        held.curl[0] + knuckle - wide * OPENED.knuckle + grip[0]!,
        held.curl[1] * bent + middle + hook * 0.26 + grip[1]!,
        held.curl[2] * bent + middle * 0.6 + hook * 0.48 + grip[2]!,
      ], held.spread + lean + OPENED.fan[i]! * cast.fan * thrust, held.twist);
    });
  }

  private bend(digit: number, curl: readonly number[], spread: number, twist: number): void {
    const straight = STRAIGHT[digit]!;
    const share = digit ? 1 : SHARE;
    this.fingers[digit]!.forEach((out, joint) => {
      _bent.setFromEuler(_e.set(-curl[joint]!, joint ? 0 : spread, joint ? 0 : twist, 'YXZ'));
      _e.order = 'XYZ';
      if (share < 1 && joint === 0) {
        _rest.identity().slerp(_bent, 1 - share);
        _bent.slerp(_part.identity(), 1 - share);
      } else if (share < 1 && joint === 1) {
        // What the first joint leaves over, as the second one sees it.
        _bent.premultiply(_rest.multiply(straight[1]!)).premultiply(_part.copy(straight[1]!).invert());
      }
      out.copy(straight[joint]!).multiply(_bent);
      if (joint) out.premultiply(this.fingers[digit]![joint - 1]!);
    });
  }
}
