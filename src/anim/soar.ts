import { C } from '../config';
import { DEG, Spring, clamp, damp, lerp, saturate, smooth, smoothstep } from '../core/math';
import { type Lift, timeToFall, timeToRise } from '../sim/jump';
import { Back, type Bend, driftBend, mirrorBend, mixBend, newBend, whole } from './back';
import { Flow } from './low';
import { FLICK, GATHERED, GLIDE, HITCH, LANDED, LOW_TOP, SOMERSAULT, TOP } from './moves';
import { drift, pace } from './pace';
import { mirrorChannels, mixChannels, newChannels, sampleChain } from './poser';
import { type Mood, Weight } from './weight';

/** Her hips lead, her forearms come last (s). */
const CHAIN = { hips: 0.03, torso: 0.015, arm: 0, forearm: -0.025 } as const;
/** How much slower or faster than drawn the keys may run. A somersault never slows down to a hover. */
const SLOW = 0.3;
const TURNING = 0.8;
const FAST = 2.6;
/** In a long fall she eases off here, and goes on when the ground is close. */
const FALLING = 0.68;
/** The same after a somersault. */
const UPRIGHT = 0.72;
/** Share of the turn's average speed that she still has when her feet touch. */
const ROLLING = 0.25;
/** She only turns over when she has this long until the ground (s). */
const ROOM = 0.42;
/** While the button stays down, a small jump grows into a big one from here to here after the press (s). */
const GROW = [0.07, 0.16] as const;
/** From here to here a small jump becomes a step in the air (m/s ahead). */
const STRIDE = [1.5, 5.5] as const;
const SMALL = new Flow(whole(FLICK));
const STEP = new Flow(whole(HITCH));
const SMALL_BACK = new Back(FLICK);
const STEP_BACK = new Back(HITCH);
/** At the end of a somersault she finds the ground ahead of her again, from here to here in the turn (degrees). */
const AHEAD_OF_HER = [6, 0, 0] as const;
const ROUND = [270, 345] as const;
/** What she turns around, seen from her hips: up and forward (m). */
const [ABOVE, AHEAD] = [0.19, 0.06];

/** What the physics is doing. `gather` is the time until the beat, `drop` the way down to the ground. */
export interface Flight {
  gather: number;
  vy: number;
  drop: number;
  lift: Lift;
  /** The button was held for the whole jump. */
  full: boolean;
  /** It only got a quick tap. */
  light: boolean;
}

/**
 * Her body in the second jump. The keys run with the physics: the top of them is the top of her jump and the last one
 * is the ground, wherever that is. A full jump turns her over once while her wings become the cape again. A light one
 * stays small: on the spot she unrolls once, in a run her legs change over.
 */
export class Soar {
  on = false;
  /** Place in the keys (s). */
  at = 0;
  /** She turns over in this one. */
  flips = false;
  /** How far around she is (degrees). */
  get turned(): number {
    return this.round.x;
  }
  private readonly round = new Spring();
  /** Place in the turn. It goes on while a long fall holds the keys up. */
  private roll = 0;
  /** Where it began. */
  private begun = 0;
  /** What is left of its speed at the end. A long fall leaves her time to come to rest in the air. */
  private rolling = 0;
  /** 0 while she is upright, 1 upside down. Her clothes stay with her then. */
  get over(): number {
    return this.on ? Math.sin((this.turned * DEG) / 2) : 0;
  }
  private time = 0;
  /** 0 to 1: how much of the somersault is in her shape. */
  private tuck = 0;
  /** And how much of a big jump. All of them begin small, because nobody knows yet how long the button stays down. */
  private big = 0;
  private asked = false;
  /** 0 to 1: how much a long fall holds the keys up. */
  private idle = 0;
  /** Her back and where she looks in a small jump, and how much that counts now. */
  readonly bend: Bend = newBend();
  get small(): number {
    return 1 - smooth(this.big);
  }
  /** 0 to 1: how much she looks at something. In the turn her head only goes along. */
  get looks(): number {
    return this.flips ? smoothstep(...ROUND, this.turned) : this.small;
  }
  private readonly spare = newBend();
  private readonly weight = new Weight();
  private readonly other = newChannels();

  /** 0 to 1: how much a small jump is a step. */
  private stride = 0;
  /** 1: her right leg comes to the front in it. */
  private side: 1 | -1 = 1;

  /** `speed` is how fast she goes ahead, `side` says which leg takes over. */
  start(speed = 0, side: 1 | -1 = 1): void {
    this.stride = smooth(saturate((speed - STRIDE[0]) / (STRIDE[1] - STRIDE[0])));
    this.side = side;
    // Once more in the air: she goes on from what she is doing.
    this.weight.begin(0, this.on);
    this.on = true;
    this.flips = this.asked = false;
    this.at = this.time = this.idle = this.tuck = this.big = this.roll = this.rolling = 0;
    this.round.x = this.round.v = 0;
  }

  stop(): void {
    this.on = false;
  }

  update({ gather, vy, drop, lift, full, light }: Flight, dt: number, out: Float32Array): void {
    const from = this.at;
    let to: number;
    if (gather > 0) to = GATHERED * clamp(1 - gather / Math.max(C.wings.open, 1e-3), 0, 1);
    else {
      const up = timeToRise(vy, lift);
      const top = light ? LOW_TOP : TOP;
      const rising = vy > 0 && from < top;
      if (full && !this.asked) {
        this.asked = true;
        this.begun = this.roll;
        // From the top she falls what she still rises and what is below her now.
        const time = up + timeToFall(0, drop + (Math.max(0, vy) * up) / 2, lift);
        this.flips = time > ROOM;
        this.rolling = ROLLING * (1 - smoothstep(1, 1.3, (time * TURNING) / (LANDED - this.begun)));
      }
      const { rate, least } = pace(from, vy, drop, lift, { top, ground: LANDED, wait: this.flips ? UPRIGHT : FALLING, least: this.flips ? TURNING : SLOW, most: FAST });
      to = Math.max(from, GATHERED) + dt * rate;
      // The turn itself needs no ground.
      this.roll = Math.max(to, this.roll + dt * Math.max(rate, least));
      this.idle += ((rising ? 0 : saturate((0.55 - rate) / 0.4)) - this.idle) * damp(0.12, dt);
    }
    to = Math.min(LANDED, Math.max(from, to));
    this.at = to;
    const start = this.time;
    this.time += dt;
    const { idle, tuck, big, other } = this;
    this.tuck = this.flips ? Math.min(1, tuck + dt / 0.1) : 0;
    this.big = light ? Math.max(0, big - dt / 0.06) : Math.max(big, saturate((this.time - GROW[0]) / (GROW[1] - GROW[0])));
    this.weight.run(this.time, (t, keys) => {
      const f = clamp((t - start) / Math.max(dt, 1e-5), 0, 1);
      const at = (offset: number) => lerp(from, to, f) + offset;
      sampleChain(SMALL, at, CHAIN, keys);
      if (this.stride > 0) mixChannels(keys, sampleChain(STEP, at, CHAIN, other), this.stride);
      if (this.side === -1) mirrorChannels(keys);
      const more = smooth(lerp(big, this.big, f));
      if (more > 0) mixChannels(keys, sampleChain(GLIDE, at, CHAIN, other), more);
      const over = smooth(lerp(tuck, this.tuck, f));
      if (over > 0) mixChannels(keys, sampleChain(SOMERSAULT, at, CHAIN, other), over);
      drift(keys, t, idle);
    }, (_, m) => mood(this.at, m), out);
    const { bend, spare } = this;
    SMALL_BACK.sample(to, bend);
    if (this.stride > 0) mixBend(bend, STEP_BACK.sample(to, spare), this.stride);
    driftBend(bend, this.time, idle);
    if (this.side === -1) mirrorBend(bend);
    if (this.flips) {
      bend.set(AHEAD_OF_HER, 6);
      // The beat already gave her the swing, and in a ball she turns fastest. So it never stops dead at either end.
      const x = saturate((this.roll - this.begun) / (LANDED - this.begun));
      this.round.update(360 * (0.75 * smooth(x) + 0.25 * x + (0.25 - this.rolling) * x * x * (1 - x)), 0.012, dt);
      if (x === 1 && this.round.x > 359.9) this.round.x = 360;
    }
    this.turnOver(out);
  }

  /** Around her middle, and not around her hips. */
  private turnOver(keys: Float32Array): void {
    if (this.turned <= 0) return;
    const [s, c] = [Math.sin(this.turned * DEG), Math.cos(this.turned * DEG)];
    keys[1] += ABOVE - (ABOVE * c - AHEAD * s);
    keys[2] += AHEAD - (AHEAD * c + ABOVE * s);
    keys[3] += this.turned;
  }
}

/** Tense for the gather and the beat, softer after it. Never so loose that anything swings back and forth. */
function mood(at: number, m: Mood): void {
  const soft = smoothstep(0.12, 0.24, at) * (1 - smoothstep(0.66, 0.78, at));
  m.drive = lerp(1, 0.85, soft);
  m.tension = lerp(1.5, 1.1, soft);
  m.pin = 6;
  m.arm = 2;
}
