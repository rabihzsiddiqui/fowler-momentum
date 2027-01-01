import { type PerspectiveCamera, Vector3 } from 'three';
import { AT_ONCE, HURRY, touch } from '../anim/fusion';
import { C } from '../config';
import { clamp } from '../core/math';
import type { Character } from '../sim/character';
import type { Foe } from '../sim/combat/foe';
import type { SpellKind } from '../sim/combat/shots';
import { staysLow } from '../sim/combat/strikes';
import type { CourseEvent } from '../sim/course';
import { GroundCollider } from '../physics/ground';
import type { SimEvent } from '../sim/events';
import { type Cue, type Scene, bruteLine, cues, herLine } from './cues';
import { Music } from './music';
import { Samples, type SoundName } from './samples';
import { Footfalls, type Footing, rush, scrape, step } from './steps';
import { type Line, Voice } from './voice';

interface Tone {
  type?: OscillatorType;
  from: number;
  to?: number;
  /** Seconds. */
  time: number;
  gain: number;
  attack?: number;
  delay?: number;
}

interface Hiss {
  filter: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
  time: number;
  gain: number;
  attack?: number;
  delay?: number;
}

/** Where a sound comes from, or null for right here. */
type Place = Vector3 | null;

/** A recording that can still be cut short. */
interface Playing {
  source: AudioBufferSourceNode;
  gain: GainNode;
  file: string;
  /** Seconds until it is over. */
  length: number;
  /** When it can first be heard, by the clock of the sound. */
  from: number;
}

/** Somebody with a voice. */
interface Speaker {
  voice: Voice;
  said: Playing | null;
}

/** Recordings that build up for `rise` seconds and then repeat their last `hold` seconds. */
const BUILDUPS = {
  'bolt-charge': { rise: 0.9, hold: 1 },
  'gold-charge': { rise: 0, hold: 3 },
  'ember-charge': { rise: 1, hold: 2 },
} as const;

/** Rabih's own recordings are louder than the rest, and always play at the pitch they were made at. */
const RECORDED: Partial<Record<SoundName, number>> = { 'bolt-overcharge': 0.98, 'bolt-release': 0.56, takedown: 0.56 };
/** Brings the recordings to the level of the sounds that are made here. */
const LEVEL = 0.32;
/** The brute is far bigger than the man these growls were made for. */
const GIANT = 0.84;
/** The same recording is not started twice within this time, as when one blast hits three opponents (s). */
const ONCE = 0.03;
/** When the blades touch in these recordings, or let go of each other (s). */
const TOUCH = { join: 0.36, part: 0.2 } as const;
/** Whatever folds her wings before their time. */
const FOLDS: ReadonlySet<SimEvent['type']> = new Set(['strike', 'dive', 'wall', 'grab', 'trick', 'land', 'hurt', 'respawn']);
/** What she does here comes from her feet more than from her speed. */
const FIGHTING: ReadonlySet<Character['state']> = new Set(['strike', 'charge', 'rush']);
/** The bolt she aims is heard gathering from this much charge, so quick ones stay clean. */
const GATHERS = 0.15;
/** She may strain from this much charge. */
const STRAIN = 0.45;

/**
 * Everything that can be heard. Most of it are recordings: `cues.ts` says what plays when something happens, `steps.ts`
 * what goes with how she moves.
 * Fists, ward, lock-on and gates have none and are made here from noise and simple waves. The music of a map is in `music.ts`.
 */
export class Sound {
  readonly music = new Music();
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  /** Sounds that are made here. */
  private made!: GainNode;
  /** Recordings, and among them everything that is said, shouted or growled. */
  private tape!: GainNode;
  private speech!: GainNode;
  private noise!: AudioBuffer;
  private readonly samples = new Samples();
  /** The build-up of a charge that is still being held, and the signal that it is full. */
  private charging: Playing[] = [];
  /** Her last bolt. Its rumble is long, so the next one fades it out. */
  private bolt: Playing | null = null;
  /** The beat of her wings, which comes a moment after the jump. */
  private flap: Playing | null = null;
  /** The daggers becoming one, or parting, until they touch at `at`. */
  private fusing: { name: keyof typeof TOUCH; sound: Playing | null; at: number } | null = null;
  /** Wind-ups that can still be interrupted. */
  private readonly winding = new Map<Foe, (() => void)[]>();
  private readonly her: Speaker = { voice: new Voice(), said: null };
  private readonly brutes = new WeakMap<Foe, Speaker>();
  private readonly recent = new Map<SoundName, number>();
  private readonly scene: Scene = { beaten: false, armed: true, charge: 0, direct: false };
  private readonly struck = new Vector3(NaN);
  private strained = false;
  private spell: SpellKind | null = null;
  private readonly feet = new Footfalls();
  private sliding = false;
  private unpacked: Promise<void> | null = null;
  /** A menu is open, so everything waits where it is. */
  private paused = false;
  /** Plays a sample of a volume while the rest is paused. */
  private sampler: { ctx: AudioContext; out: GainNode; last: AudioBufferSourceNode | null } | null = null;
  /** Sounds that go on for as long as something lasts, and how loud each is now. */
  private readonly beds = new Map<SoundName, Playing & { volume: number }>();

  constructor(private readonly ears: PerspectiveCamera) {
    this.samples.fetch();
    // Browsers only allow sound after the player did something. A finger counts once it is lifted.
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const) addEventListener(type, () => this.wake());
    // Nothing draws in a hidden tab, so nothing would end a sound that is being held.
    document.addEventListener('visibilitychange', () => void (document.hidden ? this.ctx?.suspend() : this.paused || this.ctx?.resume()));
  }

  /** Holds every sound where it is, until `resume`. */
  pause(): void {
    this.paused = true;
    this.music.run(false);
    void this.ctx?.suspend();
  }

  resume(): void {
    this.paused = false;
    this.music.run(true);
    this.wake();
  }

  /** Lets a volume be heard in the menu, at the level it has in the game. */
  taste(name: SoundName, voice: boolean): void {
    const take = this.samples.pick(name);
    if (!take || document.hidden) return;
    if (!this.sampler) {
      const ctx = new AudioContext();
      const out = ctx.createGain();
      out.connect(ctx.destination);
      this.sampler = { ctx, out, last: null };
    }
    const { ctx, out, last } = this.sampler;
    last?.stop();
    void ctx.resume().catch(() => {});
    out.gain.value = C.sound.volume * LEVEL * (voice ? C.sound.voices * C.sound.voice : C.sound.effects);
    const source = (this.sampler.last = ctx.createBufferSource());
    source.buffer = take.buffer;
    source.connect(out);
    source.start();
  }

  /** Resolves when every sound can be played at once. Before that, one that is still on its way stays silent. */
  async ready(): Promise<void> {
    this.ctx ??= this.open();
    await this.unpacked;
  }

  /** Call when the player did something. */
  wake(): void {
    if (document.hidden) return;
    this.music.follow();
    this.ctx ??= this.open();
    if (this.paused) return void (this.ctx?.state === 'running' && this.ctx.suspend());
    // iPhones have a third state, after a call or another app took the sound away.
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  private open(): AudioContext | null {
    try {
      const ctx = new AudioContext();
      const squash = ctx.createDynamicsCompressor();
      squash.threshold.value = -14;
      this.out = ctx.createGain();
      this.out.connect(squash).connect(ctx.destination);
      this.made = ctx.createGain();
      this.tape = ctx.createGain();
      this.speech = ctx.createGain();
      for (const bus of [this.made, this.tape, this.speech]) bus.connect(this.out);
      this.unpacked = this.samples.unpack(ctx);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return ctx;
    } catch {
      return null;
    }
  }

  /** Quieter with distance, and from the side it is on. */
  private place(at: Place, bus = this.made): GainNode {
    const ctx = this.ctx!;
    if (!at) return bus;
    const g = ctx.createGain();
    const p = ctx.createStereoPanner();
    const local = at.clone().applyMatrix4(this.ears.matrixWorldInverse);
    const d = local.length();
    g.gain.value = Math.min(1, C.sound.reach / Math.max(1, d));
    p.pan.value = clamp((local.x / Math.max(1, d)) * 0.8, -0.8, 0.8);
    g.connect(p).connect(bus);
    return g;
  }

  private shape(time: number, gain: number, attack: number, delay: number): { env: GainNode; t: number; end: number } {
    const ctx = this.ctx!;
    const env = ctx.createGain();
    const t = ctx.currentTime + delay;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, time));
    return { env, t, end: t + Math.max(attack + 0.01, time) + 0.02 };
  }

  private tone(at: AudioNode, o: Tone): void {
    const { env, t, end } = this.shape(o.time, o.gain, o.attack ?? 0.004, o.delay ?? 0);
    const osc = this.ctx!.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.from, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, end);
    osc.connect(env).connect(at);
    osc.start(t);
    osc.stop(end);
  }

  private hiss(at: AudioNode, o: Hiss): void {
    const { env, t, end } = this.shape(o.time, o.gain, o.attack ?? 0.004, o.delay ?? 0);
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.filter;
    f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.from, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, end);
    src.connect(f).connect(env).connect(at);
    src.start(t, Math.random() * 0.9);
    src.stop(end);
  }

  /** Air cut by something fast. */
  private whoosh(at: Place, pitch: number, gain: number, time = 0.16): void {
    this.hiss(this.place(at), { filter: 'bandpass', from: pitch * 0.55, to: pitch * 1.5, q: 1.4, time, gain, attack: time * 0.35 });
  }

  private thud(at: Place, pitch: number, gain: number, time = 0.18): void {
    const n = this.place(at);
    this.tone(n, { from: pitch, to: pitch * 0.4, time, gain });
    this.hiss(n, { filter: 'lowpass', from: pitch * 9, to: pitch * 3, time: time * 0.6, gain: gain * 0.7 });
  }

  /** Metal or glass. */
  private ring(at: Place, pitch: number, gain: number, time = 0.3, delay = 0): void {
    const n = this.place(at);
    for (const [k, g] of [[1, 1], [2.76, 0.5], [5.4, 0.28]] as const) this.tone(n, { type: 'triangle', from: pitch * k, to: pitch * k * 0.985, time: time / Math.sqrt(k), gain: gain * g, attack: 0.002, delay });
  }

  // Recordings

  private play({ name, mix, at, volume = 1, pitch = 1, delay = 0, until, dull }: Cue): Playing | null {
    const rate = name in RECORDED ? 1 : pitch * (0.96 + 0.08 * Math.random());
    const p = this.start(name, volume * C.sound[mix], rate, at ?? null, { delay, dull });
    if (p && until !== undefined) p.gain.gain.setTargetAtTime(0, p.from + until / rate, 0.03);
    return p;
  }

  /**
   * `peak` is when it should be loudest, in seconds from now. It starts right away if that is too soon. With `rise`, the moment that far
   * into the recording is meant instead, and if that is too soon it starts somewhere on the way there.
   */
  private start(name: SoundName, volume: number, rate: number, at: Place, { delay = 0, peak = 0, file, rise, dull }: { delay?: number; peak?: number; file?: string; rise?: number; dull?: number } = {}): Playing | null {
    const ctx = this.ctx!;
    if (volume <= 0 || ctx.currentTime + delay - (this.recent.get(name) ?? -1) < ONCE) return null;
    const take = this.samples.pick(name, file);
    if (!take) return null;
    const lead = (rise ?? take.rise) / rate;
    const into = rise === undefined ? 0 : Math.max(0, lead - peak);
    delay = Math.max(delay, peak - lead);
    const from = ctx.currentTime + delay;
    this.recent.set(name, from);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = take.buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume * (RECORDED[name] ?? 1);
    if (dull) {
      const soft = ctx.createBiquadFilter();
      soft.frequency.value = dull;
      source.connect(soft).connect(gain);
    } else source.connect(gain);
    gain.connect(this.place(at, name.startsWith('voice-') ? this.speech : this.tape));
    if (into > 0) {
      gain.gain.setValueAtTime(0, from);
      gain.gain.linearRampToValueAtTime(volume * (RECORDED[name] ?? 1), from + 0.008);
    }
    source.start(from, into * rate);
    return { source, gain, file: take.file, length: delay + take.buffer.duration / rate - into, from };
  }

  /** Two daggers become one sword, or part again. They touch `wait` seconds from now. */
  private fuse(name: keyof typeof TOUCH, wait: number): void {
    this.fade(this.fusing?.sound ?? null, 0.015);
    this.recent.delete(name);
    this.fusing = { name, sound: this.start(name, C.sound.fusing, 1, null, { peak: wait, rise: TOUCH[name] }), at: this.ctx!.currentTime + wait };
  }

  /** She attacks while the blades are still on their way: then they touch much sooner, and so does the sound. */
  private hurry(state: Character['state']): void {
    const { fusing } = this;
    if (!fusing) return;
    const left = fusing.at - this.ctx!.currentTime;
    if (left > 0.05 && AT_ONCE.has(state)) this.fuse(fusing.name, left / HURRY);
    if (left <= 0.05 || AT_ONCE.has(state)) this.fusing = null;
  }

  /** Builds up over `fill` seconds and goes on until it is faded out. `done` is the share of it that is already over. */
  private gather(name: keyof typeof BUILDUPS, fill: number, volume: number, at: Place, ease = 0.04, done = 0): Playing | null {
    const { rise, hold } = BUILDUPS[name];
    const p = this.start(name, volume, rise > 0 ? clamp(rise / Math.max(fill, 0.01), 0.5, 2) : 1, at, done > 0 ? { rise: rise * done } : {});
    if (!p) return null;
    p.gain.gain.cancelScheduledValues(0);
    p.source.loop = true;
    p.source.loopStart = p.source.buffer!.duration - hold;
    p.source.loopEnd = p.source.buffer!.duration;
    p.gain.gain.setValueAtTime(0, p.from);
    p.gain.gain.setTargetAtTime(volume, p.from, ease);
    return p;
  }

  /** To about a third in `seconds`, and gone soon after. */
  private fade(p: Playing | null, seconds: number): void {
    if (!p) return;
    const now = this.ctx!.currentTime;
    p.gain.gain.cancelScheduledValues(now);
    p.gain.gain.setTargetAtTime(0, now, seconds);
    p.source.stop(now + seconds * 8);
  }

  /** Keeps a sound going that repeats without a seam. At no volume it ends. */
  private bed(name: SoundName, volume: number, rate: number): void {
    const now = this.ctx!.currentTime;
    let p = this.beds.get(name);
    if (volume < 0.004) {
      if (!p) return;
      this.beds.delete(name);
      return this.fade(p, 0.06);
    }
    if (!p) {
      const take = this.samples.pick(name);
      if (!take) return;
      const source = this.ctx!.createBufferSource();
      const gain = this.ctx!.createGain();
      source.buffer = take.buffer;
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(this.tape);
      // From anywhere in it, or every slide would begin the same.
      source.start(now, Math.random() * take.buffer.duration);
      this.beds.set(name, (p = { source, gain, file: take.file, length: Infinity, from: now, volume: 0 }));
    }
    if (Math.abs(volume - p.volume) < 0.01 && p.volume > 0) return;
    p.volume = volume;
    p.gain.gain.cancelScheduledValues(now);
    p.gain.gain.setTargetAtTime(volume, now, 0.05);
    p.source.playbackRate.setTargetAtTime(rate, now, 0.05);
  }

  /** Her feet, the ground under a slide and the air past her ears. */
  private move(player: Character, feet: readonly Footing[], dt: number): void {
    const s = C.sound;
    const speed = player.vel.length();
    const fighting = FIGHTING.has(player.state);
    const tread = this.feet.update(feet, dt, fighting, player.state === 'wall' ? player.wall?.normal : undefined);
    // On the training grounds she mostly runs over grass.
    const soft = player.state !== 'wall' && player.ground.collider instanceof GroundCollider;
    if (tread) this.play(step(tread, speed, fighting, soft));
    const sliding = player.ground.on && (player.state === 'slide' || (player.state === 'rush' && staysLow(player.fight.strike)));
    if (sliding && !this.sliding) this.play({ name: 'skid', mix: 'moves', volume: 0.9 });
    this.sliding = sliding;
    const ground = sliding ? scrape(speed) : { volume: 0, rate: 1 };
    this.bed('slide', ground.volume * s.slide * (soft ? 0.75 : 1), ground.rate * (soft ? 0.8 : 1));
    const air = rush(speed);
    this.bed('wind', air.volume * s.wind, air.rate);
  }

  /** Has somebody say something, unless they are busy with something that matters more, or said it a moment ago. */
  private say(who: Speaker, line: Line, name: SoundName, volume: number, pitch: number, at: Place, peak?: number): void {
    const now = this.ctx!.currentTime;
    if (!who.voice.wants(line, now)) return;
    // The shout that ends a strain is from the same recording as the strain.
    const same = line === 'overcast' && who.said?.file.includes('strain') ? who.said.file.replace('strain', 'overcast') : undefined;
    const said = this.start(name, volume, pitch * (0.97 + 0.06 * Math.random()), at, { peak, file: same });
    if (!said) return;
    this.fade(who.said, 0.015);
    who.said = said;
    who.voice.speak(line, now, said.length);
  }

  private speak(e: SimEvent): void {
    const hers = herLine(e, this.scene);
    if (hers && Math.random() < hers.chance) this.say(this.her, hers.line, `voice-${hers.line}`, C.sound.voice, 1, null, hers.peak);
    const growl = bruteLine(e);
    if (!growl || (e.type !== 'foe' && e.type !== 'hit')) return;
    let brute = this.brutes.get(e.foe);
    if (!brute) this.brutes.set(e.foe, (brute = { voice: new Voice(), said: null }));
    this.say(brute, growl, `voice-tusk-${growl}`, 1.3 * C.sound.foes, GIANT, _mouth.copy(e.foe.pos).setY(e.foe.pos.y + e.foe.height));
  }

  handle(e: SimEvent, player: Character): void {
    if (!this.ctx || this.ctx.state !== 'running' || C.sound.volume <= 0) return;
    this.level();
    this.unwing(e);
    const { scene } = this;
    scene.beaten = player.fight.beaten;
    scene.armed = player.fight.arms !== 'hands';
    if (e.type === 'swing') scene.charge = e.strike.charge;
    // A spell that hits somebody ends in the same place at the same time.
    if (e.type === 'hit' && e.weight === 'spell') this.struck.copy(e.at);
    scene.direct = e.type === 'burst' && this.struck.equals(e.shot.pos);
    for (const cue of cues(e, scene)) {
      const p = this.play(cue);
      // A landing is louder than a step, and her feet come down in the same moment.
      if (cue.name === 'land' || e.type === 'dive') this.feet.hush();
      if (cue.name === 'bolt' && p) {
        this.fade(this.bolt, 0.04);
        this.bolt = p;
      } else if (cue.name === 'bird') this.flap = p;
    }
    this.speak(e);
    this.make(e);
  }

  /** Whatever ends a jump also ends the wings, and then their beat is not heard any more. */
  private unwing(e: SimEvent): void {
    const { flap } = this;
    if (!flap || !FOLDS.has(e.type)) return;
    this.flap = null;
    if (this.ctx!.currentTime < flap.from) this.fade(flap, 0.01);
  }

  /** The volumes as they are in the panel now. */
  private level(): void {
    this.out.gain.value = C.sound.volume;
    this.made.gain.value = C.sound.made * C.sound.effects;
    this.tape.gain.value = LEVEL * C.sound.effects;
    this.speech.gain.value = LEVEL * C.sound.voices;
    this.music.follow();
  }

  /** What builds up and what is made here. */
  private make(e: SimEvent): void {
    switch (e.type) {
      case 'respawn':
        // The arena is filled again, so nobody is left to finish a wind-up.
        for (const ends of this.winding.values()) for (const end of ends) end();
        return this.winding.clear();
      case 'lock':
        if (e.on) {
          this.ring(null, 1180, 0.1, 0.12);
          this.tone(this.made, { type: 'triangle', from: 1760, time: 0.14, gain: 0.1, delay: 0.055 });
        } else this.tone(this.made, { type: 'triangle', from: 900, to: 620, time: 0.12, gain: 0.07 });
        return;
      case 'style':
        if (e.arms !== 'hands' && e.from !== 'hands') this.fuse(e.arms === 'sword' ? 'join' : 'part', touch(e.arms === 'sword'));
        return;
      case 'strike':
        return this.whoosh(null, 420, 0.1, 0.1);
      case 'swing':
        // A whole body going past: lower and longer than a fist.
        if (e.strike.rush && e.strike.arms === 'hands') return this.whoosh(null, 620, 0.44, 0.3);
        if (e.strike.arms === 'hands') this.whoosh(null, e.strike.finisher ? 900 : 1500, e.strike.finisher ? 0.42 : 0.28, e.strike.finisher ? 0.24 : 0.14);
        return;
      case 'hit': {
        // The recordings are blows of magic and of bodies. This is the edge going through straw, over stone or through cloth.
        if (e.weight === 'spell' || e.drive > 0) return;
        const k = e.weight === 'light' ? 1 : 1.3;
        const at = this.place(e.at);
        if (e.foe.kind === 'dummy') this.hiss(at, { filter: 'bandpass', from: 2400, to: 900, q: 2, time: 0.09, gain: 0.3 * k });
        else if (e.foe.kind === 'brute') this.hiss(at, { filter: 'highpass', from: 2600, time: 0.07, gain: 0.16 * k });
        else this.hiss(at, { filter: 'bandpass', from: 1100, to: 500, time: 0.12, gain: 0.3 * k });
        return;
      }
      case 'charge':
        this.endCharge();
        this.strained = false;
        this.charging = [this.gather('bolt-charge', C.heavy.charge, C.sound.spells, null)].filter((p) => p !== null);
        return;
      case 'gold':
      case 'charged': {
        // It settles into a hum under the signal, for as long as she holds it.
        for (const p of this.charging) this.fade(p, 0.1);
        this.charging = [this.play({ name: 'bolt-overcharge', mix: 'spells' }), this.gather('gold-charge', 0, C.sound.spells, null, 0.1)].filter((p) => p !== null);
        return;
      }
      case 'dodge':
        return this.whoosh(null, 620, 0.16, 0.22);
      case 'dive':
        if (!e.landed) this.whoosh(null, 760, 0.3, 0.3);
        return;
      case 'guard':
        if (e.what === 'up') return this.ring(null, 980, 0.055, 0.16);
        if (e.what === 'hit') {
          this.ring(e.at, 720, 0.26, 0.36);
          return this.thud(e.at, 150, 0.32, 0.12);
        }
        for (const [i, f] of [1900, 1430, 1130, 860].entries()) this.tone(this.made, { type: 'triangle', from: f, to: f * 0.6, time: 0.4, gain: 0.13, delay: i * 0.035 });
        return;
      case 'foe':
        return this.foe(e.foe, e.what);
    }
  }

  private foe(foe: Foe, what: 'windup' | 'strike' | 'down' | 'die' | 'return'): void {
    if (what === 'windup') {
      const brute = foe.kind === 'brute';
      // Both have a fire in them that climbs until the blow falls. The brute growls over it, the caster draws in air.
      const fire = this.gather('ember-charge', brute ? C.brute.windup : C.caster.windup, (brute ? 1.6 : 1.1) * C.sound.foes, foe.pos);
      const ends = fire ? [() => this.fade(fire, 0.03)] : [];
      if (!brute) {
        const at = this.place(foe.pos);
        this.hiss(at, { filter: 'bandpass', from: 500, to: 2300, q: 7, time: C.caster.windup, gain: 0.7, attack: C.caster.windup * 0.85 });
        ends.push(() => void at.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.03));
      }
      this.winding.set(foe, ends);
    } else if (what === 'strike') {
      if (foe.kind === 'brute') this.whoosh(foe.pos, 330, 0.5, 0.2);
    } else if (what === 'die') {
      // The fire goes out of it.
      if (foe.kind !== 'dummy') this.hiss(this.place(foe.pos), { filter: 'lowpass', from: 3200, to: 190, time: 0.8, gain: 0.3 });
    } else if (what === 'return') this.hiss(this.place(foe.pos), { filter: 'bandpass', from: 260, to: 1100, q: 2, time: 0.7, gain: 0.2, attack: 0.3 });
  }

  private endCharge(): void {
    for (const p of this.charging) this.fade(p, 0.02);
    this.charging = [];
  }

  /** Chimes for the loop: brighter when she is ahead of her best lap. */
  lap(e: CourseEvent): void {
    if (!this.ctx || this.ctx.state !== 'running' || C.sound.volume <= 0) return;
    this.level();
    if (e.type === 'open') return void this.play({ name: 'start', mix: 'moves', volume: 1.6 });
    const chime = (pitches: number[], gain: number, every = 0.07) =>
      pitches.forEach((p, i) => {
        this.tone(this.made, { type: 'sine', from: p, time: 0.55, gain, delay: i * every });
        this.tone(this.made, { type: 'triangle', from: p * 2, time: 0.25, gain: gain * 0.35, delay: i * every });
      });
    if (e.type === 'gate') chime(e.delta !== null && e.delta > 0 ? [660, 587] : [660, 880], 0.13);
    else if (e.type === 'finish') chime(e.best ? [523, 659, 784, 1047] : [523, 659, 784], 0.16, 0.09);
  }

  /** Call every frame. Ends what is over, and hears about things that have no event. `feet` are hers in this picture. */
  update(player: Character, feet: readonly Footing[], dt: number): void {
    const { fight, state } = player;
    const spell = fight.spell;
    const turned = this.spell !== null && spell !== this.spell;
    this.spell = spell;
    if (this.ctx?.state !== 'running') return;
    this.level();
    this.move(player, feet, dt);
    this.hurry(state);
    // The keys that choose and cast at once have the sound of the spell.
    if (turned && !fight.cast && C.sound.volume > 0) this.play({ name: 'switch', mix: 'spells', volume: 1.5 });

    const { aiming } = fight;
    const held = state === 'charge' ? fight.charge : aiming.charge;
    if (aiming.charge > GATHERS && !this.charging.length && C.sound.volume > 0) {
      this.strained = false;
      const p = this.gather('bolt-charge', C.aim.charge, C.sound.spells, null, 0.04, aiming.charge);
      if (p) this.charging.push(p);
    }
    if (state === 'charge' || held > 0) {
      if (!this.strained && held >= STRAIN && C.sound.volume > 0) {
        this.strained = true;
        if (Math.random() < C.sound.strain) this.say(this.her, 'strain', 'voice-strain', C.sound.voice, 1, null);
      }
    } else {
      if (this.charging.length) this.endCharge();
      // The shout of the heavy strike has already cut in where there is one.
      if (this.her.voice.straining(this.ctx.currentTime)) {
        this.her.voice.stop();
        this.fade(this.her.said, 0.03);
      }
    }
    for (const [foe, ends] of this.winding) {
      if (foe.state === 'windup') continue;
      this.winding.delete(foe);
      for (const end of ends) end();
    }
  }
}

const _mouth = new Vector3();
