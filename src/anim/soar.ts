import { C } from '../config';
import { DEG, Spring, TAU, clamp, damp, lerp, saturate, smooth, smoothstep } from '../core/math';
import { type Lift, timeToFall, timeToRise } from '../sim/jump';
import { FLICK, FLIPPED, GATHERED, GLIDE, LANDED, SOMERSAULT, TOP } from './moves';
import { mixChannels, newChannels, sampleChain } from './poser';
import { type Mood, Weight } from './weight';

/** Her hips lead, her forearms come last (s). */
const CHAIN = { hips: 0.03, torso: 0.015, arm: 0, forearm: -0.025 } as const;
/** How much slower or faster than drawn the keys may run. A somersault never slows down to a hover. */
const SLOW = 0.3;
const TURNING = 0.8;
const FAST = 2.6;
/** In a long fall she waits here, until the ground is this close (s). */
const FALLING = 0.68;
const NEAR = 0.2;
/** The same after a somersault. */
const UPRIGHT = 0.72;
/** She only turns over when she has this long until the ground (s). */
const ROOM = 0.42;
/** While the button stays down, a small jump grows into a big one from here to here after the press (s). */
const GROW = [0.07, 0.16] as const;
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
 * is the ground, wherever that is. A full jump turns her over once while her wings become the cape again. In a light
 * one she stays small: a short hop with a flick of her arms.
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
  private readonly weight = new Weight();
  private readonly other = newChannels();

  start(): void {
    // Once more in the air: she goes on from what she is doing.
    this.weight.begin(0, this.on);
    this.on = true;
    this.flips = this.asked = false;
    this.at = this.time = this.idle = this.tuck = this.big = this.roll = 0;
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
      const rising = vy > 0 && from < TOP;
      if (full && !this.asked) {
        this.asked = true;
        this.begun = this.roll;
        // From the top she falls what she still rises and what is below her now.
        this.flips = up + timeToFall(0, drop + (Math.max(0, vy) * up) / 2, lift) > ROOM;
      }
      const left = rising ? up : timeToFall(vy, drop, lift);
      const rate = clamp(((rising ? TOP : LANDED) - from) / Math.max(left, 1e-3), this.flips && from < FLIPPED ? TURNING : SLOW, FAST);
      to = Math.max(from, GATHERED) + dt * rate;
      // The turn itself needs no ground. She waits when it is nearly over.
      this.roll = Math.max(to, this.roll + dt * Math.max(rate, TURNING));
      const wait = this.flips ? UPRIGHT : FALLING;
      const far = !rising && left > NEAR * (LANDED - wait) / (LANDED - FALLING);
      if (far) to = Math.min(to, Math.max(from, wait));
      this.idle += ((far ? saturate((0.75 - (to - from) / Math.max(dt, 1e-5)) / 0.45) : 0) - this.idle) * damp(0.12, dt);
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
      sampleChain(FLICK, at, CHAIN, keys);
      const more = smooth(lerp(big, this.big, f));
      if (more > 0) mixChannels(keys, sampleChain(GLIDE, at, CHAIN, other), more);
      const over = smooth(lerp(tuck, this.tuck, f));
      if (over > 0) mixChannels(keys, sampleChain(SOMERSAULT, at, CHAIN, other), over);
      drift(keys, t, idle);
    }, (_, m) => mood(this.at, m), out);
    if (this.flips) {
      // The beat already gave her the swing, and in a ball she turns fastest. So it never stops dead at either end.
      const x = saturate((this.roll - this.begun) / (FLIPPED - this.begun));
      this.round.update(360 * lerp(x, smooth(x), 0.75), 0.012, dt);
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

/** A long way down: she sways slowly and her legs tread the air a little. Her arms stay where they are. */
function drift(keys: Float32Array, t: number, much: number): void {
  if (much <= 0) return;
  const [a, b] = [Math.sin(t * TAU * 0.6) * much, Math.cos(t * TAU * 0.6) * much];
  keys[4] += 4 * a;
  keys[7] -= 3 * a;
  keys[13] += 3 * b;
  keys[18] -= 3 * b;
  keys[22] -= 14 * a;
  keys[25] += 12 * b;
  keys[27] += 14 * a;
  keys[30] -= 12 * b;
}

/** Tense for the gather and the beat, softer after it. Never so loose that anything swings back and forth. */
function mood(at: number, m: Mood): void {
  const soft = smoothstep(0.12, 0.24, at) * (1 - smoothstep(0.66, 0.78, at));
  m.drive = lerp(1, 0.85, soft);
  m.tension = lerp(1.5, 1.1, soft);
  m.pin = 6;
  m.arm = 2;
}
