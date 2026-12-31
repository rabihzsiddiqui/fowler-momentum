import { C } from '../config';
import { TAU, clamp, damp, saturate, smooth, smoothstep } from '../core/math';
import { DIVE_ROLL, HIP_SLIDE, SHOULDER_ROLL, SIDE_SLIDE, SLIDE_RISE } from './lowMoves';
import { type Key, Move, newChannels, sampleChain } from './poser';

export type LowKind = 'slide' | 'roll';

/** Her hips lead, her arms and forearms trail behind (s). */
const CHAIN = { hips: 0.01, torso: 0, arm: -0.015, forearm: -0.035 } as const;
/** Channel of the height of her hips. */
const HEIGHT = 1;
/** Steps in which the ground under a move is felt out (s). */
const STEP = 1 / 240;

/**
 * Key poses as curves whose speed and acceleration never jump. The ones of a strike rest for a moment at every
 * turning point, which is right for a blow and wrong for something that rolls.
 */
export class Flow {
  readonly end: number;
  private readonly times: number[];
  private readonly values: Float32Array[];
  private readonly slopes: Float32Array[];

  constructor(keys: readonly Key[]) {
    const move = new Move(keys);
    const T = (this.times = keys.map((k) => k.t));
    this.values = T.map((t) => move.sample(t, newChannels()));
    this.slopes = T.map(() => newChannels());
    this.end = T[T.length - 1];
    const n = T.length;
    const size = this.values[0].length;
    // The slopes at the keys that make the second derivative continuous. She comes to rest at both ends.
    const upper = new Float64Array(n);
    const right = new Float64Array(n);
    for (let c = 0; c < size; c++) {
      const v = (i: number) => this.values[i][c];
      upper[0] = right[0] = 0;
      for (let i = 1; i < n - 1; i++) {
        const [a, b] = [1 / (T[i] - T[i - 1]), 1 / (T[i + 1] - T[i])];
        const m = 2 * (a + b) - a * upper[i - 1];
        upper[i] = b / m;
        right[i] = (3 * (a * a * (v(i) - v(i - 1)) + b * b * (v(i + 1) - v(i))) - a * right[i - 1]) / m;
      }
      this.slopes[n - 1][c] = 0;
      for (let i = n - 2; i > 0; i--) this.slopes[i][c] = right[i] - upper[i] * this.slopes[i + 1][c];
      this.slopes[0][c] = 0;
    }
  }

  sample(t: number, out: Float32Array): Float32Array {
    const T = this.times;
    const last = T.length - 1;
    t = clamp(t, T[0], T[last]);
    let i = 0;
    while (i < last - 1 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i];
    const u = (t - T[i]) / h;
    const [u2, u3] = [u * u, u * u * u];
    const [a, b, p, q] = [this.values[i], this.values[i + 1], this.slopes[i], this.slopes[i + 1]];
    for (let c = 0; c < out.length; c++) {
      out[c] = (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * p[c] + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * q[c];
    }
    return out;
  }
}

/** A move together with the height at which she lies on the ground at each of its moments. */
class Grounded {
  private readonly flow: Flow;
  private height: Float32Array | null = null;
  private made = '';

  /** `hop` is how much of the jump in the config it has. */
  constructor(keys: readonly Key[], private readonly hop = 0) {
    this.flow = new Flow(keys);
  }

  get end(): number {
    return this.flow.end;
  }

  /** `unit` is how many seconds the time from 0 to 1 takes. */
  sample(t: number, unit: number, lowest: Lowest, out: Float32Array): Float32Array {
    const made = `${unit} ${C.low.hop} ${C.low.round}`;
    if (this.made !== made) {
      this.made = made;
      this.height = this.feel(unit, lowest);
    }
    this.pose(t, unit, out);
    const at = clamp(t / STEP, 0, this.height!.length - 1.001);
    const i = Math.floor(at);
    out[HEIGHT] += this.height![i] + (this.height![i + 1] - this.height![i]) * (at - i);
    return out;
  }

  private pose(t: number, unit: number, out: Float32Array): void {
    sampleChain(this.flow, (offset) => (t + offset) / unit, CHAIN, out);
  }

  /**
   * What touches the ground changes from hand to shoulder to hip to foot. Taken as it comes, that would throw her
   * up and down at every change, so the way of her hips is rounded off over the time around it.
   */
  private feel(unit: number, lowest: Lowest): Float32Array {
    const keys = newChannels();
    const n = Math.ceil((this.end * unit) / STEP) + 2;
    const raw = Float32Array.from({ length: n }, (_, i) => {
      this.pose(i * STEP, unit, keys);
      return -lowest(keys);
    });
    return rounded(raw, C.low.round / STEP).map((v, i) => v + this.hop * C.low.hop * Math.sin(Math.PI * saturate((i * STEP) / unit / 0.42)) ** 2);
  }
}

/** Every value becomes the mean of the ones around it, `wide` steps to both sides. */
export function rounded(raw: Float32Array, wide: number): Float32Array {
  wide = Math.max(1e-4, wide);
  const reach = Math.ceil(3 * wide);
  return raw.map((_, i) => {
    let [sum, all] = [0, 0];
    for (let k = -reach; k <= reach; k++) {
      const w = Math.exp(-0.5 * (k / wide) ** 2);
      sum += w * raw[clamp(i + k, 0, raw.length - 1)];
      all += w;
    }
    return sum / all;
  });
}

/** Height of the lowest point of her body in a pose. */
export type Lowest = (keys: Float32Array) => number;

const rollTime = () => Math.max(0.05, C.roll.time);

/** Slides and rolls. There are two of each, and they take turns. */
export class Low {
  private readonly slides = [new Grounded(HIP_SLIDE), new Grounded(SIDE_SLIDE)];
  private readonly rolls = [new Grounded(SHOULDER_ROLL), new Grounded(DIVE_ROLL, 1)];
  private readonly up = new Grounded(SLIDE_RISE);
  /** Which of the two comes next. */
  private readonly next = { slide: 0, roll: 0 };
  private kind: LowKind = 'slide';
  private which = 0;
  private time = 0;
  /** Seconds since she got up again. */
  private since = 9;
  private lean = 0;

  /** All of them are worked out here, so the first slide of a run doesn't cost a picture. */
  constructor(readonly lowest: Lowest) {
    const keys = newChannels();
    for (const move of [...this.slides, this.up]) move.sample(0, 1, lowest, keys);
    for (const move of this.rolls) move.sample(0, rollTime(), lowest, keys);
  }

  start(kind: LowKind): void {
    this.kind = kind;
    this.which = this.next[kind];
    this.next[kind] = 1 - this.which;
    this.time = this.lean = 0;
    this.since = 9;
  }

  /** Goes on with the slide that an attack came out of, `t` seconds later. */
  resume(t: number): void {
    this.time += t;
    this.since = 9;
  }

  /** The same move `t` seconds from now, for an attack that grows out of it. */
  ahead(t: number, out: Float32Array): void {
    if (this.kind === 'roll') this.rolls[this.which].sample(this.time + t, rollTime(), this.lowest, out);
    else {
      this.slides[this.which].sample(this.time + t, 1, this.lowest, out);
      this.glide(out, this.time + t);
    }
  }

  /** She gets up and runs on. */
  leave(): void {
    this.since = 0;
  }

  /** `turning` is how fast her way bends to the left (rad/s). */
  update(speed: number, turning: number, dt: number, out: Float32Array): void {
    this.time += dt;
    if (this.kind === 'roll') this.rolls[this.which].sample(this.time, rollTime(), this.lowest, out);
    else {
      this.slides[this.which].sample(this.time, 1, this.lowest, out);
      this.lean += (clamp(turning * speed * 1.1, -1, 1) * C.low.lean - this.lean) * damp(0.12, dt);
      this.glide(out, this.time);
    }
  }

  /** A long slide breathes a little and leans into the curve. */
  private glide(keys: Float32Array, t: number): void {
    const much = C.low.sway * smoothstep(0.2, 0.6, t);
    const slow = Math.sin(t * TAU * 0.45);
    const other = Math.sin(t * TAU * 0.31 + 1);
    keys[3] += 1.6 * slow * much;
    keys[5] += this.lean * 0.6;
    keys[6] += 1.4 * other * much;
    keys[8] += this.lean * 0.4;
    keys[9] -= 1.6 * slow * much;
    keys[11] -= this.lean * 0.6;
    keys[12] += 2.5 * other * much;
    keys[17] += 3 * slow * much;
    keys[18] += 2 * other * much;
  }

  /** Getting up reaches into the run. Returns how much of it is left. */
  rise(dt: number, out: Float32Array): number {
    if (this.since > 1) return 0;
    this.since += dt;
    let long = Math.max(0.02, C.low.rise);
    if (this.kind === 'roll') {
      // The rest of the same curve, so nobody can see where the roll ends.
      const unit = rollTime();
      this.time += dt;
      this.rolls[this.which].sample(this.time, unit, this.lowest, out);
      long = 0.5 * unit;
    } else this.up.sample((this.since / long) * this.up.end, 1, this.lowest, out);
    const left = 1 - smooth(saturate((this.since / long - 0.25) / 0.75));
    if (left <= 0) this.since = 9;
    return left;
  }
}
