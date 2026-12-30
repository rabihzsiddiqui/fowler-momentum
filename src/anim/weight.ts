import { C } from '../config';
import { DEG, clamp, lerp } from '../core/math';
import { BLADE, CHANNELS, FOOT, mirrorChannels, newChannels } from './poser';

/** Steps per second. The picture shows a mix of the last two, so the frame rate does not matter. */
const RATE = 240;
const H = 1 / RATE;
/** Seconds of the past that can be looked up again, for the light behind the blades. */
const PAST = 0.25;

/**
 * Muscles that move a group of channels: how fast they answer (1/s, as a frequency), how much they
 * swallow of a swing (1 = no swinging at all), and how far a part gets away from its key at most.
 */
interface Link {
  from: number;
  to: number;
  hz: number;
  damp: number;
  most: number;
}
const LINKS: readonly Link[] = [
  { from: 0, to: 1, hz: 3.4, damp: 0.6, most: 0.1 },
  { from: 1, to: 2, hz: 3.1, damp: 0.5, most: 0.15 },
  { from: 2, to: 3, hz: 3.4, damp: 0.6, most: 0.12 },
  { from: 3, to: 6, hz: 3.4, damp: 0.5, most: 15 },
  { from: 6, to: 9, hz: 3.9, damp: 0.42, most: 17 },
  { from: 9, to: 12, hz: 4.6, damp: 0.5, most: 13 },
  { from: 12, to: 15, hz: 3.4, damp: 0.4, most: 36 },
  { from: 15, to: 17, hz: 4.4, damp: 0.42, most: 34 },
  { from: 17, to: 20, hz: 3.4, damp: 0.4, most: 36 },
  { from: 20, to: 22, hz: 4.4, damp: 0.42, most: 34 },
  { from: 22, to: 25, hz: 3.6, damp: 0.45, most: 24 },
  { from: 25, to: 27, hz: 4.2, damp: 0.42, most: 30 },
  { from: 27, to: 30, hz: 3.6, damp: 0.45, most: 24 },
  { from: 30, to: 32, hz: 4.2, damp: 0.42, most: 30 },
  // Feet keep to their spots. Blades swing around the wrist.
  { from: BLADE, to: CHANNELS, hz: 5.5, damp: 0.5, most: 0.55 },
];

/** What her muscles are doing at one moment of a move. */
export interface Mood {
  /** 0 to 1: how exactly they follow the keys. The rest is left to momentum. */
  drive: number;
  /** How hard they pull, 1 is the normal tension of a fight. */
  tension: number;
  /** Extra pull back onto the keys (1/s), so that a blow lands where it was drawn. */
  pin: number;
  /** Side of the arm that strikes: 0 left, 1 right, 2 both, -1 none. The other arm is along for the ride. */
  arm: number;
}

type Target = (t: number, out: Float32Array) => void;

/**
 * Weight under the key poses. The keys say where her muscles want her to be. This lets her body
 * get there like a body does: hips fall no faster than gravity pulls and sink when a foot takes them,
 * a chest that was turning goes on turning, arms swing through, hang and settle.
 *
 * Works on the distance to the keys: `off` is where a channel is besides its key, `rate` how fast that changes.
 */
export class Weight {
  private readonly off = newChannels();
  private readonly rate = newChannels();
  /** The keys now, one and two steps ago. */
  private readonly k = [newChannels(), newChannels(), newChannels()];
  /** What was shown at each step, newest at `head`. */
  private readonly past: { t: number; keys: Float32Array }[] = Array.from({ length: Math.ceil(PAST * RATE) }, () => ({ t: -1, keys: newChannels() }));
  private head = 0;
  private clock = 0;
  private fresh = true;
  /** Whether what she did a moment ago flows into the next move. */
  private carried = false;
  /** Speed her hips come down with when the next move begins (m/s). */
  private drop = 0;
  readonly mood: Mood = { drive: 1, tension: 1, pin: 0, arm: -1 };

  /** Starts a move at `t`. With `carry` she comes out of another one and keeps its speed. */
  begin(t: number, carry: boolean, mirror = false): void {
    if (carry && mirror) {
      const { keys } = this.past[this.head];
      mirrorChannels(keys);
      mirrorChannels(this.rate);
      mirrorChannels(this.k[0]);
      mirrorChannels(this.k[1]);
    }
    this.carried = carry;
    this.fresh = true;
    this.clock = t;
  }

  /** Full turns are counted on, so a new move may start a turn lower than the last one ended. */
  unwind(channel: number, by: number): void {
    this.past[this.head].keys[channel] -= by;
  }

  private open(target: Target): void {
    const { off, rate, k } = this;
    const last = this.past[this.head].keys;
    const speed = _speed;
    for (let c = 0; c < CHANNELS; c++) speed[c] = rate[c] + (k[0][c] - k[1][c]) * RATE;
    target(this.clock, k[0]);
    for (let c = 0; c < CHANNELS; c++) {
      k[1][c] = k[2][c] = k[0][c];
      off[c] = this.carried ? last[c] - k[0][c] : 0;
      rate[c] = this.carried ? speed[c] : 0;
    }
    rate[1] -= this.drop;
    this.drop = 0;
    for (const p of this.past) p.t = -1;
    this.fresh = false;
    this.show();
  }

  /** Runs until `t` and writes the channels of that moment. `mood` is asked before every step. */
  run(t: number, target: Target, mood: (t: number, m: Mood) => void, out: Float32Array): void {
    if (this.fresh) this.open(target);
    // A long gap means nobody watched: go on from the keys.
    if (t - this.clock > PAST) this.begin(t, false), this.open(target);
    while (this.clock < t) {
      this.clock += H;
      const spare = this.k.pop()!;
      this.k.unshift(spare);
      target(this.clock, spare);
      mood(this.clock, this.mood);
      this.step();
      this.show();
    }
    this.at(t, out);
  }

  /** The channels at a moment that has just passed. */
  at(t: number, out: Float32Array): Float32Array {
    const { past } = this;
    const n = past.length;
    let b = this.head;
    for (let i = 0; i < n - 1; i++) {
      const a = (b + n - 1) % n;
      if (past[a].t < 0) break;
      if (past[a].t <= t) {
        const u = clamp((t - past[a].t) / Math.max(1e-6, past[b].t - past[a].t), 0, 1);
        for (let c = 0; c < CHANNELS; c++) out[c] = past[a].keys[c] + (past[b].keys[c] - past[a].keys[c]) * u;
        return out;
      }
      b = a;
    }
    out.set(past[b].keys);
    return out;
  }

  /** The blow meets something: whatever is moving loses this share of its speed, and catches up again. */
  resist(share: number): void {
    const { rate, k } = this;
    for (let c = 3; c < CHANNELS; c++) if (c < FOOT || c >= BLADE) rate[c] -= share * (rate[c] + (k[0][c] - k[1][c]) * RATE);
  }

  /** A foot takes her weight while her hips come down with this speed (m/s). */
  sink(speed: number): void {
    if (this.fresh) this.drop += speed;
    else this.rate[1] -= speed;
  }

  private show(): void {
    this.head = (this.head + 1) % this.past.length;
    const p = this.past[this.head];
    const key = this.k[0];
    const { off } = this;
    p.t = this.clock;
    p.keys.set(key);
    const swing = C.weight.swing;
    if (swing <= 0) return;
    for (const l of LINKS) {
      for (let c = l.from; c < l.to; c++) {
        // Soft at the end of a joint
        const most = c === 1 && off[c] > 0 ? 0.42 : l.most;
        p.keys[c] = key[c] + most * Math.tanh((off[c] * swing) / most);
      }
    }
    // Elbows and knees do not bend backwards.
    for (const c of [15, 20, 25, 30]) p.keys[c] = Math.max(p.keys[c], Math.min(key[c], 3));
  }

  private step(): void {
    const { off, rate, k, mood } = this;
    const cfg = C.weight;
    const g = cfg.gravity;
    // Pull of gravity on a limb as degrees per second squared
    const hang = (g / 0.38 / DEG) * cfg.hang;
    const x = this.past[this.head].keys;
    const bend = (x[3] + x[6]) * DEG;
    const lean = (x[5] + x[8]) * DEG;
    const twist = (k[0][4] + k[0][7] - 2 * (k[1][4] + k[1][7]) + k[2][4] + k[2][7]) * RATE * RATE;
    for (const l of LINKS) {
      const arm = l.from >= 12 && l.from < 17 ? 0 : l.from >= 17 && l.from < 22 ? 1 : l.from >= BLADE ? 3 : -1;
      const free = arm >= 0 && arm < 2 && mood.arm !== 2 && mood.arm !== arm;
      const drive = clamp(1 - (1 - mood.drive) * cfg.carry * (free ? 1.5 : 1) - (free ? 0.25 * cfg.carry : 0), 0, 1);
      const w = 2 * Math.PI * l.hz * mood.tension * cfg.muscle * (free ? 0.85 : 1);
      const d = 2 * l.damp * w;
      for (let c = l.from; c < l.to; c++) {
        const want = (k[0][c] - 2 * k[1][c] + k[2][c]) * RATE * RATE;
        let a = -w * w * off[c] - d * rate[c] - (1 - drive) * want;
        if (c === 1) {
          // Hips: down only as fast as she falls, up as hard as her legs can push. While she is still
          // above her key, the end of a dip in the keys does not throw her up again.
          const all = off[c] > 0 && want > 0 ? a + (1 - drive) * want : want + a;
          a = clamp(all, -g, 60) - want;
        } else if (c === 3 || c === 6) a += hang * 0.6 * Math.sin(bend);
        else if (c === 5 || c === 8) a += hang * 0.6 * Math.sin(lean);
        else if (arm === 0 || arm === 1) {
          const o = arm === 0 ? 12 : 17;
          const swing = x[o] * DEG - bend;
          if (c === o) a -= hang * Math.sin(swing);
          else if (c === o + 1) a += -hang * Math.sin(x[o + 1] * DEG) * Math.max(0, Math.cos(swing)) + (free ? (arm === 0 ? -1 : 1) * twist * 0.35 * cfg.carry : 0);
          else if (c === o + 3) a -= hang * 0.8 * Math.sin(swing + x[o + 3] * DEG);
        }
        rate[c] += a * H;
        off[c] += rate[c] * H;
        if (mood.pin > 0) {
          const e = Math.exp(-mood.pin * H);
          off[c] *= e;
          rate[c] *= e;
        }
        // Never further away than a joint lets it.
        const far = (c === 1 && off[c] > 0 ? 0.42 : l.most) * 2;
        if (Math.abs(off[c]) > far) {
          off[c] = clamp(off[c], -far, far);
          rate[c] *= 0.5;
        }
      }
    }
  }
}

const _speed = newChannels();

/** The tension of a strike over its stages: gathers, drives through the hit, lets go, comes back. */
export function strikeMood(stage: number, m: Mood): void {
  const at = (table: readonly (readonly [number, number])[]) => {
    let i = 0;
    while (i < table.length - 2 && stage > table[i + 1][0]) i++;
    const [a, b] = [table[i], table[i + 1]];
    return lerp(a[1], b[1], clamp((stage - a[0]) / (b[0] - a[0]), 0, 1));
  };
  m.drive = at(DRIVE);
  m.tension = at(TENSION);
  m.pin = at(PIN);
}
const DRIVE = [[0, 0.45], [0.3, 0.6], [0.8, 1], [1.08, 1], [1.5, 0.1], [2.3, 0.15], [3, 0.6]] as const;
const TENSION = [[0, 1.1], [0.8, 1.7], [1.1, 1.5], [1.6, 0.62], [2.3, 0.7], [3, 1.1]] as const;
const PIN = [[0.55, 0], [0.8, 50], [1.04, 50], [1.12, 0]] as const;
