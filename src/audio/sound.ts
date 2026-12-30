import type { PerspectiveCamera, Vector3 } from 'three';
import { MEET } from '../anim/fusion';
import { C } from '../config';
import { clamp } from '../core/math';
import type { Foe } from '../sim/combat/foe';
import type { CourseEvent } from '../sim/course';
import type { SimEvent } from '../sim/events';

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

/** Placeholder sound cues, made on the fly from noise and simple waves. No files and no music. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  /** The hum of a charge that is still being held. */
  private hum: { gain: GainNode; tones: OscillatorNode[] } | null = null;
  /** Wind-ups that can still be interrupted. */
  private readonly winding = new Map<Foe, GainNode>();

  constructor(private readonly ears: PerspectiveCamera) {
    // Browsers only allow sound after the player did something. A finger counts once it is lifted.
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const) addEventListener(type, () => this.wake());
    // Nothing draws in a hidden tab, so nothing would end a sound that is being held.
    document.addEventListener('visibilitychange', () => void (document.hidden ? this.ctx?.suspend() : this.ctx?.resume()));
  }

  /** Call when the player did something. */
  wake(): void {
    if (document.hidden) return;
    this.ctx ??= this.open();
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
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return ctx;
    } catch {
      return null;
    }
  }

  /** Quieter with distance, and from the side it is on. */
  private place(at: Place): GainNode {
    const ctx = this.ctx!;
    if (!at) return this.out;
    const g = ctx.createGain();
    const p = ctx.createStereoPanner();
    const local = at.clone().applyMatrix4(this.ears.matrixWorldInverse);
    const d = local.length();
    g.gain.value = Math.min(1, 7 / Math.max(1, d));
    p.pan.value = clamp((local.x / Math.max(1, d)) * 0.8, -0.8, 0.8);
    g.connect(p).connect(this.out);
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

  /** Two daggers become one sword, or part again: a breath of air, the clang when they touch, and light that runs up or down the blade. */
  private join(one: boolean): void {
    const whole = C.weapons.fuse;
    const meet = whole * (one ? MEET : 1 - MEET);
    this.whoosh(null, 1100, 0.12, meet);
    this.ring(null, one ? 1500 : 1040, 0.08, 0.25, meet);
    this.ring(null, one ? 1040 : 1620, 0.08, one ? 0.6 : 0.3, meet + 0.03);
    const glow = one ? meet : meet - whole * 0.38;
    this.tone(this.out, { from: one ? 420 : 1300, to: one ? 1300 : 420, time: whole * 0.4, gain: 0.07, attack: 0.05, delay: Math.max(0, glow) });
  }

  private endHum(): void {
    const h = this.hum;
    if (!h || !this.ctx) return;
    this.hum = null;
    const t = this.ctx.currentTime;
    h.gain.gain.cancelScheduledValues(t);
    h.gain.gain.setTargetAtTime(0, t, 0.03);
    for (const o of h.tones) o.stop(t + 0.2);
  }

  handle(e: SimEvent): void {
    if (!this.ctx || this.ctx.state !== 'running' || C.sound.volume <= 0) return;
    this.out.gain.value = C.sound.volume;
    switch (e.type) {
      case 'respawn':
        // The arena is filled again, so nobody is left to finish a wind-up.
        for (const gain of this.winding.values()) gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
        return this.winding.clear();
      case 'lock':
        if (e.on) {
          this.ring(null, 1180, 0.1, 0.12);
          this.tone(this.out, { type: 'triangle', from: 1760, time: 0.14, gain: 0.1, delay: 0.055 });
        } else this.tone(this.out, { type: 'triangle', from: 900, to: 620, time: 0.12, gain: 0.07 });
        return;
      case 'style':
        if (e.arms !== 'hands' && e.from !== 'hands') return this.join(e.arms === 'sword');
        this.ring(null, e.arms === 'daggers' ? 1500 : e.arms === 'sword' ? 1040 : 760, 0.09, e.arms === 'sword' ? 0.4 : 0.22);
        return;
      case 'strike':
        if (e.strike.rush === 'wall') this.thud(null, 150, 0.3, 0.1);
        return this.whoosh(null, 420, 0.1, 0.1);
      case 'swing': {
        const big = e.strike.finisher || e.strike.series === 'heavy';
        // A whole body going past: lower and longer than a fist.
        if (e.strike.rush) return this.whoosh(null, 620, 0.44, 0.3);
        // The longer blade moves more air, and sings a little.
        const sword = e.strike.arms === 'sword';
        this.whoosh(null, (big ? 900 : 1500) * (sword ? 0.72 : 1), (big ? 0.42 : 0.28) * (sword ? 1.2 : 1), (big ? 0.24 : 0.14) * (sword ? 1.35 : 1));
        if (sword) this.ring(null, big ? 1650 : 2100, 0.022, 0.3);
        return;
      }
      case 'hit': {
        const heavy = (e.weight === 'heavy' ? 1.5 : e.weight === 'finisher' ? 1.25 : e.weight === 'light' ? 1 : 0.7) + e.drive * 0.25;
        if (e.foe.kind === 'dummy') {
          this.thud(e.at, 190, 0.42 * heavy, 0.12 * heavy);
          this.hiss(this.place(e.at), { filter: 'bandpass', from: 2400, to: 900, q: 2, time: 0.09, gain: 0.3 * heavy });
        } else if (e.foe.kind === 'brute') {
          this.thud(e.at, 105, 0.6 * heavy, 0.2 * heavy);
          this.hiss(this.place(e.at), { filter: 'highpass', from: 2600, time: 0.07, gain: 0.16 * heavy });
        } else {
          this.thud(e.at, 150, 0.4 * heavy, 0.14 * heavy);
          this.hiss(this.place(e.at), { filter: 'bandpass', from: 1100, to: 500, time: 0.12, gain: 0.3 * heavy });
        }
        if (heavy > 1.2) this.tone(this.place(e.at), { from: 74, to: 36, time: 0.34, gain: 0.55 });
        return;
      }
      case 'charge': {
        this.endHum();
        const t = this.ctx.currentTime;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + C.heavy.charge);
        gain.connect(this.out);
        const tones = [110, 165.5, 331].map((f) => {
          const o = this.ctx!.createOscillator();
          o.type = 'triangle';
          o.frequency.setValueAtTime(f * 0.7, t);
          o.frequency.exponentialRampToValueAtTime(f * 1.5, t + C.heavy.charge);
          o.connect(gain);
          o.start(t);
          return o;
        });
        this.hum = { gain, tones };
        return;
      }
      case 'charged':
        return this.ring(null, 1320, 0.16, 0.4);
      case 'cast':
        return this.hiss(this.out, { filter: 'bandpass', from: 700, to: 2600, q: 3, time: 0.12, gain: 0.14, attack: 0.08 });
      case 'shot': {
        const at = this.place(e.shot.pos);
        const k = e.shot.kind;
        if (k === 'bolt') {
          this.tone(at, { type: 'sawtooth', from: 1500, to: 320, time: 0.16, gain: 0.13 });
          this.hiss(at, { filter: 'bandpass', from: 3400, to: 900, time: 0.16, gain: 0.22 });
        } else if (k === 'ember') {
          this.hiss(at, { filter: 'lowpass', from: 500, to: 1900, time: 0.32, gain: 0.4, attack: 0.05 });
          this.tone(at, { from: 190, to: 330, time: 0.25, gain: 0.2 });
        } else if (k === 'ray') {
          this.tone(at, { type: 'square', from: 2600, to: 1100, time: 0.11, gain: 0.075 });
          this.tone(at, { type: 'sawtooth', from: 5200, to: 1700, time: 0.13, gain: 0.06 });
        } else {
          this.hiss(at, { filter: 'bandpass', from: 380, to: 900, q: 1.5, time: 0.35, gain: 0.5, attack: 0.04 });
          this.tone(at, { type: 'sawtooth', from: 210, to: 120, time: 0.3, gain: 0.16 });
        }
        return;
      }
      case 'burst': {
        if (e.shot.travelled > C.cast.range) return;
        const at = this.place(e.shot.pos);
        if (e.shot.blast > 0) {
          this.tone(at, { from: 130, to: 42, time: 0.36, gain: 0.55 });
          this.hiss(at, { filter: 'lowpass', from: 2400, to: 260, time: 0.4, gain: 0.5 });
        } else this.hiss(at, { filter: 'highpass', from: 2200, to: 4200, time: 0.1, gain: 0.2 });
        return;
      }
      case 'wall':
        this.hiss(this.out, { filter: 'highpass', from: 1500, to: 900, time: 0.05, gain: 0.12 });
        return this.thud(null, 190, e.run ? 0.16 : 0.26, 0.09);
      case 'jump':
        if (!e.wall) return;
        this.thud(null, 150, 0.3, 0.1);
        return this.whoosh(null, 700, 0.16, 0.2);
      case 'dodge':
        return this.whoosh(null, 620, 0.26, 0.22);
      case 'dive':
        if (!e.landed) return this.whoosh(null, 760, 0.3, 0.3);
        this.thud(null, 120, 0.6, 0.26);
        return this.ring(null, 620, 0.16, 0.3);
      case 'guard':
        if (e.what === 'up') return this.ring(null, 980, 0.055, 0.16);
        if (e.what === 'hit') {
          this.ring(e.at, 720, 0.26, 0.36);
          return this.thud(e.at, 150, 0.32, 0.12);
        }
        for (const [i, f] of [1900, 1430, 1130, 860].entries()) this.tone(this.out, { type: 'triangle', from: f, to: f * 0.6, time: 0.4, gain: 0.13, delay: i * 0.035 });
        return this.hiss(this.out, { filter: 'highpass', from: 1800, to: 5200, time: 0.4, gain: 0.34 });
      case 'hurt':
        this.thud(null, e.down ? 90 : 130, 0.6, 0.22);
        return this.hiss(this.out, { filter: 'bandpass', from: 800, to: 300, time: 0.16, gain: 0.36 });
      case 'foe': {
        const at = this.place(e.foe.pos);
        if (e.what === 'windup') {
          this.winding.set(e.foe, at);
          if (e.foe.kind === 'brute') {
            // A growl that climbs until the fists come down
            this.tone(at, { type: 'sawtooth', from: 48, to: 104, time: C.brute.windup, gain: 0.34, attack: C.brute.windup * 0.8 });
            this.hiss(at, { filter: 'bandpass', from: 160, to: 620, q: 2.5, time: C.brute.windup, gain: 0.5, attack: C.brute.windup * 0.85 });
          } else {
            this.hiss(at, { filter: 'bandpass', from: 500, to: 2300, q: 7, time: C.caster.windup, gain: 0.7, attack: C.caster.windup * 0.85 });
            this.tone(at, { type: 'triangle', from: 230, to: 520, time: C.caster.windup, gain: 0.16, attack: C.caster.windup * 0.85 });
          }
        } else if (e.what === 'strike') this.whoosh(e.foe.pos, e.foe.kind === 'brute' ? 330 : 700, 0.5, 0.2);
        else if (e.what === 'down') this.thud(e.foe.pos, e.foe.kind === 'brute' ? 62 : 96, 0.55, 0.32);
        else if (e.what === 'die') {
          this.tone(at, { type: 'triangle', from: 320, to: 52, time: 0.7, gain: 0.32 });
          this.hiss(at, { filter: 'lowpass', from: 3200, to: 190, time: 0.8, gain: 0.42 });
        } else this.hiss(at, { filter: 'bandpass', from: 260, to: 1100, q: 2, time: 0.7, gain: 0.2, attack: 0.3 });
        return;
      }
      case 'slam':
        this.tone(this.place(e.at), { from: 96, to: 27, time: 0.6, gain: 0.95 });
        return this.hiss(this.place(e.at), { filter: 'lowpass', from: 1700, to: 130, time: 0.5, gain: 0.85 });
    }
  }

  /** Chimes for the loop: brighter when she is ahead of her best lap. */
  lap(e: CourseEvent): void {
    if (!this.ctx || this.ctx.state !== 'running' || C.sound.volume <= 0) return;
    this.out.gain.value = C.sound.volume;
    const chime = (pitches: number[], gain: number, every = 0.07) =>
      pitches.forEach((p, i) => {
        this.tone(this.out, { type: 'sine', from: p, time: 0.55, gain, delay: i * every });
        this.tone(this.out, { type: 'triangle', from: p * 2, time: 0.25, gain: gain * 0.35, delay: i * every });
      });
    if (e.type === 'gate') chime(e.delta !== null && e.delta > 0 ? [660, 587] : [660, 880], 0.13);
    else if (e.type === 'open') chime([523, 784], 0.13);
    else if (e.type === 'finish') chime(e.best ? [523, 659, 784, 1047] : [523, 659, 784], 0.16, 0.09);
  }

  /** Call every frame: `charging` keeps the hum alive. */
  update(charging: boolean): void {
    if (this.hum && !charging) this.endHum();
    for (const [foe, gain] of this.winding) {
      if (foe.state === 'windup') continue;
      this.winding.delete(foe);
      if (foe.state !== 'strike') gain.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.03);
    }
  }
}
