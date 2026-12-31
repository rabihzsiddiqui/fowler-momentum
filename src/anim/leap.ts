import { C } from '../config';
import { clamp, damp, lerp, saturate, smooth, smoothstep } from '../core/math';
import { type Lift, riseLeft } from '../sim/jump';
import { Back, type Bend, driftBend, mirrorBend, mixBend, newBend, whole } from './back';
import { FROM_RUN, FROM_SPRINT, FROM_STAND, FROM_WALK, PEAK, QUIET, QUIET_STEP, STOOD, TOUCH, WOUND } from './leapMoves';
import { Flow } from './low';
import { drift, pace } from './pace';
import { mirrorChannels, mixChannels, newChannels, sampleChain } from './poser';
import { type Mood, Weight } from './weight';

/** Her hips lead, then her chest, and her forearms and hands come last (s). */
const CHAIN = { hips: 0.02, torso: 0, arm: -0.02, forearm: -0.05 } as const;
/** The jumps by the speed she goes at (m/s). In between she does a mix of both. */
const FROM = [[0.3, FROM_STAND], [2.6, FROM_WALK], [7.6, FROM_RUN], [11.6, FROM_SPRINT]] as const;
/** From here to here a hop is a step rather than one off both feet (m/s). */
const STEPS = [1.5, 5] as const;
/** Faster than this, only one foot pushes. */
const STRIDING = 1.5;
/** In a long fall she eases off here. */
const WAIT = 0.64;
/** Where a fall begins that was no jump. */
const OVER = 0.3;
const COURSE = { top: PEAK, ground: TOUCH, wait: WAIT, least: 0.45, most: 2.6 } as const;

export interface Leaping {
  vy: number;
  /** Way down to the ground (m). */
  drop: number;
  lift: Lift;
  /** Height of her feet in the world (m). */
  y: number;
  /** How fast she goes ahead (m/s). */
  speed: number;
}

/**
 * Every jump off the ground, and every fall. Winding up, taking off, flying and landing are one line of key poses, drawn
 * for standing, walking, running and sprinting, and her speed at every moment decides how much of each she does. The
 * physics decides how fast she goes along it.
 */
export class Leap {
  on = false;
  /** Place in the keys (s). */
  at = 0;
  /** 1: the left foot pushes and the right knee leads. */
  side: 1 | -1 = 1;
  private stage: 'wind' | 'air' | 'ground' = 'air';
  /** Her back and where she looks. */
  readonly bend: Bend = newBend();
  private readonly moves = FROM.map(([, keys]) => new Flow(whole(keys)));
  private readonly backs = FROM.map(([, keys]) => new Back(keys));
  private readonly quiet = [QUIET, QUIET_STEP].map((k) => new Flow(whole([k, { ...k, t: 1 }])).sample(0, newChannels()));
  private readonly easy = [QUIET, QUIET_STEP].map((k) => new Back([k, { ...k, t: 1 }]).sample(0, newBend()));
  /** Speed ahead at take-off, and now. */
  private speed = 0;
  private pace = 0;
  /** Where she left the ground. */
  private from = 0;
  /** 0 to 1: how big the jump is. */
  private size = 1;
  private idle = 0;
  private time = 0;
  private readonly weight = new Weight();
  private readonly other = newChannels();
  private readonly spare = newBend();

  /** The feet that push, left and right. */
  get pushing(): readonly [boolean, boolean] {
    if (this.speed < STRIDING || this.stage === 'ground') return BOTH;
    return this.side === 1 ? LEFT : RIGHT;
  }

  /** She winds up. `speed` is how fast she goes ahead. */
  wind(speed: number, side: 1 | -1): void {
    this.begin('wind', WOUND, speed, side);
  }

  /** Off the ground, out of the wind-up if there was one. `y` is where she takes off. */
  launch(speed: number, side: 1 | -1, y: number): void {
    if (this.on && this.stage === 'wind') this.stage = 'air';
    else this.begin('air', 0, speed, side);
    this.from = y;
  }

  /** The ground is gone. */
  fall(speed: number, side: 1 | -1, y: number): void {
    this.begin('air', OVER, speed, side);
    this.from = y - 0.5 * C.jump.height;
    this.size = 0.7;
  }

  /** Down again and standing. */
  land(): void {
    const size = this.on ? this.size : 1;
    this.begin('ground', TOUCH, 0, this.side);
    this.size = size;
  }

  /** She stands, and somebody else can take over. */
  get done(): boolean {
    return this.stage === 'ground' && this.at > STOOD - 0.12;
  }

  stop(): void {
    this.on = false;
  }

  private begin(stage: 'wind' | 'air' | 'ground', at: number, speed: number, side: 1 | -1): void {
    this.weight.begin(0, false);
    this.on = true;
    this.stage = stage;
    this.at = at;
    this.speed = this.pace = speed;
    this.side = side;
    this.size = 1;
    this.idle = this.time = 0;
  }

  /** `wound` is 0 to 1 through the wind-up. */
  update({ vy, drop, lift, y, speed }: Leaping, wound: number, dt: number, out: Float32Array): void {
    const from = this.at;
    let to: number;
    if (this.stage === 'wind') to = Math.max(from, WOUND * (1 - saturate(wound)) ** 1.5);
    else if (this.stage === 'ground') to = Math.min(STOOD, from + dt * C.jump.settle);
    else {
      const { rate } = pace(from, vy, drop, lift, COURSE);
      to = Math.min(TOUCH, Math.max(0, from) + dt * rate);
      this.idle += ((vy > 0 ? 0 : saturate((0.55 - rate) / 0.4)) - this.idle) * damp(0.12, dt);
      const size = saturate((y - this.from + riseLeft(vy, lift)) / Math.max(0.1, C.jump.height));
      this.pace += (Math.max(0, speed) - this.pace) * damp(0.1, dt);
      if (vy > 0) this.size += (Math.max(0.35, size) - this.size) * damp(0.03, dt);
    }
    this.at = to;
    const start = this.time;
    this.time += dt;
    const { idle, size, other } = this;
    let k = 0;
    while (k < FROM.length - 2 && this.pace > FROM[k + 1][0]) k++;
    const more = saturate((this.pace - FROM[k][0]) / (FROM[k + 1][0] - FROM[k][0]));
    const step = smoothstep(...STEPS, this.pace);
    const small = (1 - size) * 0.6;
    this.weight.run(this.time, (t, keys) => {
      const f = clamp((t - start) / Math.max(dt, 1e-5), 0, 1);
      const now = lerp(from, to, f);
      const at = (offset: number) => now + offset;
      sampleChain(this.moves[k], at, CHAIN, keys);
      if (more > 0) mixChannels(keys, sampleChain(this.moves[k + 1], at, CHAIN, other), more);
      // A hop has the same line, only drawn smaller.
      if (this.stage === 'air') {
        other.set(this.quiet[0]);
        mixChannels(keys, mixChannels(other, this.quiet[1], step), small * smooth(saturate(now / 0.12)));
      } else if (this.stage === 'ground') mixChannels(keys, this.moves[0].sample(STOOD, other), (1 - size) * 0.5);
      drift(keys, t, idle);
    }, (_, m) => mood(this.at, m), out);
    const { bend, spare } = this;
    this.backs[k].sample(to, bend);
    if (more > 0) mixBend(bend, this.backs[k + 1].sample(to, spare), more);
    if (this.stage === 'air') {
      spare.set(this.easy[0]);
      mixBend(bend, mixBend(spare, this.easy[1], step), small * smooth(saturate(to / 0.12)));
    } else if (this.stage === 'ground') mixBend(bend, this.backs[0].sample(STOOD, spare), (1 - size) * 0.5);
    driftBend(bend, this.time, idle);
    if (this.side === -1) {
      mirrorChannels(out);
      mirrorBend(bend);
    }
  }
}

/** Tense while she pushes, softer in the air. */
function mood(at: number, m: Mood): void {
  const soft = smoothstep(0.05, 0.2, at);
  m.drive = lerp(1, 0.85, soft);
  m.tension = lerp(1.5, 1.1, soft);
  m.pin = 6;
  m.arm = 2;
}

const BOTH = [true, true] as const;
const LEFT = [true, false] as const;
const RIGHT = [false, true] as const;
