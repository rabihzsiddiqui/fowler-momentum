import { C } from '../config';
import { TAU, clamp, damp, lerp, saturate, smooth, smoothstep } from '../core/math';
import { DIVE_ROLL, DIVE_TURN, HIP_RISE, HIP_SLIDE, KNEE_RISE, KNEE_SLIDE, ROLL_RISE, SHOULDER_ROLL, SHOULDER_TURN } from './lowMoves';
import { type Move, sampleChain } from './poser';
import { type Mood, Weight } from './weight';

export type LowKind = 'slide' | 'roll';

/** Her hips lead, her forearms come last (s). */
const CHAIN = { hips: 0.02, torso: 0.01, arm: 0, forearm: -0.03 } as const;

interface Slide {
  down: Move;
  up: Move;
}
interface Roll {
  over: Move;
  turn: readonly (readonly [number, number])[];
  /** Height of the jump into it, 1 is the one in the config. */
  hop: number;
}
const SLIDES: readonly Slide[] = [{ down: HIP_SLIDE, up: HIP_RISE }, { down: KNEE_SLIDE, up: KNEE_RISE }];
const ROLLS: readonly Roll[] = [{ over: SHOULDER_ROLL, turn: SHOULDER_TURN, hop: 0.3 }, { over: DIVE_ROLL, turn: DIVE_TURN, hop: 1 }];

/** Slides and rolls. There are two of each, and they take turns. The springs of a fight carry her from key to key. */
export class Low {
  /** Which of the two comes next. */
  private readonly next = { slide: 0, roll: 0 };
  private kind: LowKind = 'slide';
  private which = 0;
  private time = 0;
  /** Seconds since she got up again. */
  private up = 9;
  private lean = 0;
  private readonly weight = new Weight();
  /** How far off the ground a dive takes her right now (m). */
  hop = 0;

  start(kind: LowKind): void {
    this.kind = kind;
    this.which = this.next[kind];
    this.next[kind] = 1 - this.which;
    this.time = this.lean = this.hop = 0;
    this.up = 9;
    this.weight.begin(0, false);
  }

  /** She gets up and runs on. */
  leave(): void {
    this.up = 0;
    this.hop = 0;
  }

  /** `turning` is how fast her way bends to the left (rad/s). */
  update(speed: number, turning: number, dt: number, out: Float32Array): void {
    const start = this.time;
    this.time += dt;
    const { kind } = this;
    const aim = clamp(turning * speed * 1.1, -1, 1) * C.low.lean;
    const before = this.lean;
    this.lean += (aim - before) * damp(0.07, dt);
    if (kind === 'slide') {
      const { down } = SLIDES[this.which];
      const fast = smoothstep(5, 13, speed);
      this.weight.run(this.time, (t, keys) => {
        sampleChain(down, (offset) => t + offset, CHAIN, keys);
        const f = clamp((t - start) / Math.max(dt, 1e-5), 0, 1);
        this.ride(keys, t, fast, lerp(before, this.lean, f));
      }, (t, m) => mood(smoothstep(0.1, 0.3, t), m), out);
      return;
    }
    const long = Math.max(0.05, C.roll.time);
    const { over, turn, hop } = ROLLS[this.which];
    this.weight.run(this.time, (t, keys) => sampleChain(over, (offset) => (t + offset) / long, CHAIN, keys), (_, m) => mood(0.5, m), out);
    const u = this.time / long;
    out[3] += around(turn, u);
    this.hop = C.low.hop * hop * Math.sin(Math.PI * saturate((u - 0.02) / 0.32));
  }

  /** Stone under her, wind in her face and the curve she takes: a long slide never stands still. */
  private ride(keys: Float32Array, t: number, fast: number, lean: number): void {
    const much = C.low.sway * smoothstep(0.12, 0.4, t);
    const slow = Math.sin(t * TAU * 0.9);
    const other = Math.sin(t * TAU * 1.37 + 1);
    const rough = (Math.sin(t * TAU * 7.3) + Math.sin(t * TAU * 11.1 + 2)) * fast * much;
    keys[3] += -9 * fast + (2.5 * slow + 0.5 * rough) * much;
    keys[4] += 3 * other * much;
    keys[5] += lean * 0.7;
    keys[6] += (3 * other - 0.6 * rough) * much;
    keys[8] += lean * 0.4;
    keys[9] += 7 * fast - 2.5 * slow * much;
    keys[11] -= lean * 0.6;
    // The arm on the inside goes down, the other one up.
    keys[12] += 7 * slow * much;
    keys[13] += 6 * other * much - lean * 0.9;
    keys[17] += 8 * other * much;
    keys[18] += 7 * slow * much + lean * 0.9;
    keys[27] += 2.5 * other * much;
    keys[30] += (4 * slow + 0.8 * rough) * much;
  }

  /** Getting up reaches into the run. Returns how much of it is left. */
  rise(dt: number, out: Float32Array): number {
    if (this.up > 1) return 0;
    this.up += dt;
    const move = this.kind === 'roll' ? ROLL_RISE : SLIDES[this.which].up;
    const long = Math.max(0.02, C.low.rise * (this.kind === 'roll' ? 0.7 : 1));
    const left = 1 - smooth(saturate((this.up / long - 0.3) / 0.7));
    if (left <= 0) this.up = 9;
    else move.sample((this.up / long) * move.end, out);
    return left;
  }
}

function around(turn: Roll['turn'], u: number): number {
  const last = turn.length - 1;
  if (u >= turn[last][0]) return turn[last][1];
  let i = 0;
  while (i < last - 1 && u > turn[i + 1][0]) i++;
  const [a, b] = [turn[i], turn[i + 1]];
  const h = b[0] - a[0];
  const s = (b[1] - a[1]) / h;
  const at = (p: number, q: number) => (turn[q][1] - turn[p][1]) / (turn[q][0] - turn[p][0]);
  const m0 = (i > 0 ? at(i - 1, i + 1) : s) * h;
  const m1 = (i + 2 <= last ? at(i, i + 2) : s * 0.4) * h;
  const f = clamp((u - a[0]) / h, 0, 1);
  const [f2, f3] = [f * f, f * f * f];
  return (2 * f3 - 3 * f2 + 1) * a[1] + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * b[1] + (f3 - f2) * m1;
}

/** Firm on the way down, softer once she is there. */
function mood(soft: number, m: Mood): void {
  m.drive = lerp(0.95, 0.6, soft);
  m.tension = lerp(1.6, 1.05, soft);
  m.pin = 0;
  m.arm = 2;
}
