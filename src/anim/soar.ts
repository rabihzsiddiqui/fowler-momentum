import { C } from '../config';
import { TAU, clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import { type Lift, timeToFall, timeToRise } from '../sim/jump';
import { GATHERED, LANDED, SOAR, TOP } from './moves';
import { sampleChain } from './poser';
import { type Mood, Weight } from './weight';

/** Her hips lead, her forearms come last (s). */
const CHAIN = { hips: 0.03, torso: 0.015, arm: 0, forearm: -0.025 } as const;
/** How much slower or faster than drawn the keys may run. */
const SLOW = 0.3;
const FAST = 2.6;
/** In a long fall she waits here, until the ground is this close (s). */
const FALLING = 0.68;
const NEAR = 0.2;

/**
 * Her body in the second jump. The keys run with the physics: the top of them is the top of her jump and the last one
 * is the ground, wherever that is. Between them her muscles let go, so that arms, legs and chest swing on by their
 * own weight and never stop in a pose.
 */
export class Soar {
  on = false;
  /** Place in the keys (s). */
  at = 0;
  private time = 0;
  /** 0 to 1: how much a long fall holds the keys up. */
  private idle = 0;
  private readonly weight = new Weight();

  start(): void {
    // Once more in the air: she goes on from what she is doing.
    this.weight.begin(0, this.on);
    this.on = true;
    this.at = this.time = this.idle = 0;
  }

  stop(): void {
    this.on = false;
  }

  /** `gather` is the time until the beat, `drop` the way down to the ground. */
  update(gather: number, vy: number, drop: number, lift: Lift, dt: number, out: Float32Array): void {
    const from = this.at;
    let to: number;
    if (gather > 0) to = GATHERED * clamp(1 - gather / Math.max(C.wings.open, 1e-3), 0, 1);
    else {
      const rising = vy > 0 && from < TOP;
      const left = rising ? timeToRise(vy, lift) : timeToFall(vy, drop, lift);
      const rate = clamp(((rising ? TOP : LANDED) - from) / Math.max(left, 1e-3), SLOW, FAST);
      to = Math.max(from, GATHERED) + dt * rate;
      const far = !rising && left > NEAR;
      if (far) to = Math.min(to, Math.max(from, FALLING));
      this.idle += ((far ? saturate((0.75 - (to - from) / Math.max(dt, 1e-5)) / 0.45) : 0) - this.idle) * damp(0.07, dt);
    }
    to = Math.min(LANDED, Math.max(from, to));
    this.at = to;
    const start = this.time;
    this.time += dt;
    const { idle } = this;
    this.weight.run(this.time, (t, keys) => {
      const u = lerp(from, to, clamp((t - start) / Math.max(dt, 1e-5), 0, 1));
      sampleChain(SOAR, (offset) => u + offset, CHAIN, keys);
      tread(keys, t, idle);
    }, (_, m) => mood(this.at, m), out);
  }
}

/** A long way down: she keeps her balance with arms and legs. */
function tread(keys: Float32Array, t: number, much: number): void {
  if (much <= 0) return;
  const [a, b] = [Math.sin(t * TAU * 1.5) * much, Math.cos(t * TAU * 1.5) * much];
  keys[4] += 5 * a;
  keys[7] -= 6 * a;
  keys[12] += 16 * a;
  keys[13] += 8 * b;
  keys[17] -= 16 * a;
  keys[18] += 8 * b;
  keys[22] -= 17 * a;
  keys[25] += 12 * b;
  keys[27] += 17 * a;
  keys[30] -= 12 * b;
}

/** Tense for the gather and the beat, loose over the top, and ready for the ground. */
function mood(at: number, m: Mood): void {
  const loose = smoothstep(0.12, 0.24, at) * (1 - smoothstep(0.66, 0.78, at));
  m.drive = lerp(1, 0.55, loose);
  m.tension = lerp(1.5, 0.95, loose);
  m.pin = 0;
  m.arm = 2;
}
