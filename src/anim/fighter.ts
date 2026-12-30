import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, Spring, TAU, UP, angleTo, clamp, dampTo, lerp, saturate, smoothstep } from '../core/math';
import type { Character } from '../sim/character';
import type { SpellKind } from '../sim/combat/shots';
import type { Strike } from '../sim/combat/strikes';
import type { View } from '../sim/view';
import { add } from './body';
import type { ClipName } from './clips';
import { BACKFLIP, CHARGE, DIVE_AIR, DIVE_LAND, FLINCH, GUARD, HOP_SIDE, STAGGER, STANCE, STANCE_HANDS } from './fightMoves';
import type { KestrelData } from './kestrel';
import { ANKLE } from './locomotion';
import { type Chain, type Grip, type Move, Poser, mirrorChannels, newChannels, readGrip, readPalm, sampleChain } from './poser';
import { ModelSpace, Pose, type Skeleton, nlerp } from './skeleton';
import { type StrikePose, strikePose } from './strikes';

const X = new Vector3(1, 0, 0);
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
/** Bend of the three joints of a finger around a grip. */
const CURL = [66, 92, 58] as const;

const CASTS: Record<SpellKind, ClipName> = { bolt: 'Cast_Bolt_Quick', ember: 'Cast_Ember', ray: 'Cast_Ray' };
/** All quick casts let go of the spell at this moment of the clip. */
const RELEASE = 0.1;
/** Turn of the hips in her stance, the middle of every wind-up and follow-through. */
const REST_TURN = -24;

type Pair<T> = [T, T];

/** Base poses and overlays for everything she does in a fight. */
export class Fighter {
  readonly grips: Pair<Grip>;
  /** Whether each foot stands in the current pose, and how high its ankle is. */
  readonly contact: Pair<boolean> = [true, true];
  readonly ankleY: Pair<number> = [ANKLE, ANKLE];
  /** 0 to 1: how much each dagger is there. They dissolve when a hand is needed for something else. */
  readonly daggers: Pair<number> = [0, 0];
  /** 0 to 1: light gathered in the daggers. */
  glow = 0;
  /** How far she is in her fighting stance. */
  readonly ready = new Spring();
  /** Which part of her carries the current strike, and how far through its stages she is. */
  swing: { hand: StrikePose['hand']; stage: number; mirrored: boolean } | null = null;

  private readonly data: KestrelData;
  private readonly sk: Skeleton;
  private readonly poser: Poser;
  private readonly model: ModelSpace;
  private readonly base: Pose;
  private readonly written: Pose;
  private readonly idle: Pose;
  private readonly keys = newChannels();
  /** Where the strike before this one left her, as the first key of this one. */
  private readonly from = newChannels();
  private chained = false;
  private current: Strike | null = null;
  private readonly fist: { bone: number; rot: Quaternion }[][];
  private readonly upper: { bone: number; spine: boolean }[] = [];
  private readonly free: Pair<number> = [1, 1];
  private breath = 0;
  /** The spell being cast, on the clock of its clip. */
  private spell: { clip: ClipName; time: number } | null = null;
  private readonly aim = new Spring();

  constructor(data: KestrelData, poser: Poser) {
    this.data = data;
    this.sk = data.skeleton;
    this.poser = poser;
    this.model = new ModelSpace(this.sk);
    this.base = new Pose(this.sk);
    this.written = new Pose(this.sk);
    this.idle = new Pose(this.sk);
    this.grips = [readGrip(this.sk, 'l'), readGrip(this.sk, 'r')];
    this.fist = (['l', 'r'] as const).map((side) => {
      const { face, fingers } = readPalm(this.sk, side);
      // Bends the fingers towards the palm. At rest all her bones share the axes of the model.
      const axis = new Vector3().crossVectors(fingers, face).normalize();
      const out: { bone: number; rot: Quaternion }[] = [];
      for (const [f, name] of FINGERS.entries()) {
        CURL.forEach((deg, j) => {
          out.push({ bone: this.sk.index(`${name}_0${j + 1}_${side}`), rot: new Quaternion().setFromAxisAngle(axis, (deg + (j === 0 ? f * 3 : 0)) * DEG) });
        });
      }
      const turn = side === 'l' ? 1 : -1;
      const around = fingers.clone();
      [[around, turn * -38], [axis, 34], [axis, 42]].forEach(([a, deg], j) => {
        out.push({ bone: this.sk.index(`thumb_0${j + 1}_${side}`), rot: new Quaternion().setFromAxisAngle(a as Vector3, (deg as number) * DEG) });
      });
      return out;
    });
    for (let i = 0; i < this.sk.bodyCount; i++) {
      const n = this.sk.names[i];
      if (/^(spine|neck|head)/.test(n)) this.upper.push({ bone: i, spine: true });
      else if (/^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(n)) this.upper.push({ bone: i, spine: false });
    }
  }

  reset(): void {
    this.spell = null;
    this.current = null;
    this.swing = null;
    this.ready.set(0);
    this.aim.set(0);
    this.glow = 0;
  }

  /** Starts the baked cast over whatever she is doing. */
  cast(kind: SpellKind): void {
    this.spell = { clip: CASTS[kind], time: 0 };
  }

  get casting(): boolean {
    return this.spell !== null;
  }

  /** Runs the clocks. Returns true when the overlay changed hands and needs a soft switch. */
  update(c: Character, view: View, dt: number, handsBusy: readonly [boolean, boolean]): boolean {
    const f = c.fight;
    this.breath += dt;
    const armed = f.style === 'lock';
    const alert = f.target || f.sinceFight < 2.2 || c.state === 'guard' || c.state === 'charge';
    this.ready.update(alert && c.ground.on ? 1 : 0, alert ? 0.05 : 0.16, dt);

    let changed = false;
    if (this.spell) {
      const wait = Math.max(C.cast.release, 1e-3);
      this.spell.time += this.spell.time < RELEASE ? (dt * RELEASE) / wait : dt;
      const long = view.speed > 1 || c.state !== 'ground' ? 0.5 : 0.95;
      const over = this.spell.time > long || !['ground', 'squat', 'air'].includes(c.state);
      if (over) {
        this.spell = null;
        changed = true;
      }
    }
    const t = f.cast?.target;
    const off = this.spell && t ? clamp(angleTo(view.yaw, Math.atan2(t.pos.x - view.pos.x, t.pos.z - view.pos.z)), -1.3, 1.3) : this.spell ? this.aim.x : 0;
    this.aim.update(off, 0.05, dt);

    for (const k of [0, 1] as const) {
      const here = armed && !handsBusy[k] && !(k === 1 && this.spell && this.spell.time < 0.45);
      this.daggers[k] = clamp(this.daggers[k] + (here ? dt / 0.14 : -dt / 0.07), 0, 1);
    }
    const heavy = c.state === 'strike' && f.strike?.series === 'heavy' ? f.strike.charge * (1 - smoothstep(0.2, 0.5, view.time)) : 0;
    this.glow = dampTo(this.glow, c.state === 'charge' ? f.charge : heavy, c.state === 'charge' ? 0.02 : 0.06, dt);
    return changed;
  }

  /** Her standing pose while she is on guard, to be used in place of the baked idle. */
  stance(c: Character): Pose | null {
    if (this.ready.x < 0.01) return null;
    this.data.clips.Idle_Bolt.sample(this.breath, this.idle);
    const { written } = this;
    written.copy(this.idle);
    this.sampleStance(c);
    this.breathe();
    this.poser.write(this.keys, written);
    this.poser.stand(this.keys, written, this.model, [1, 1]);
    if (c.fight.style === 'lock') this.poser.aimBlades(this.keys, written, this.model, this.grips);
    return this.idle.blend(written, saturate(this.ready.x));
  }

  private sampleStance(c: Character): void {
    if (c.state === 'guard') GUARD.sample(0, this.keys);
    else if (c.state === 'charge') CHARGE.sample(c.fight.charge, this.keys);
    else (c.fight.style === 'lock' ? STANCE : STANCE_HANDS).sample(0, this.keys);
  }

  private breathe(): void {
    const k = this.keys;
    const slow = Math.sin((this.breath * TAU) / 3.4);
    const sway = Math.sin((this.breath * TAU) / 5.1);
    k[1] += 0.007 * slow;
    k[0] += 0.012 * sway;
    k[6] += 1.6 * slow;
    k[8] += 1.2 * sway;
    k[12] += 2.5 * slow;
    k[17] -= 2 * slow;
    k[15] -= 3 * slow;
  }

  /**
   * Arms and chest while the legs belong to the runs, a jump or the idle. The stance colours the
   * strafing, guard and charge take over the arms, and casts play their baked upper body.
   */
  overlay(c: Character, out: Pose, running: number): void {
    const { state } = c;
    const w = saturate(this.ready.x) * running;
    if (w > 0.01) {
      this.written.copy(out);
      this.sampleStance(c);
      this.breathe();
      this.poser.write(this.keys, this.written);
      const firm = state === 'guard' || state === 'charge';
      this.model.solve(this.written);
      if (c.fight.style === 'lock') this.poser.aimBlades(this.keys, this.written, this.model, this.grips);
      for (const u of this.upper) nlerp(out.rot[u.bone], this.written.rot[u.bone], w * (firm ? (u.spine ? 0.6 : 0.95) : u.spine ? 0.25 : 0.72));
    }
    if (state === 'charge') {
      // The baked charge underneath: she gathers with the clip, and holds its last moment.
      const f = c.fight.charge;
      const clip = this.data.clips.Cast_Bolt_Charged.sample(0.12 + 0.8 * f, this.base);
      const share = C.chain.clip;
      for (const u of this.upper) if (u.spine) nlerp(out.rot[u.bone], clip.rot[u.bone], share);
      for (let m = 0; m < out.face.length; m++) out.face[m] = lerp(out.face[m], clip.face[m], 0.8);
    }
    if (this.spell) {
      const clip = this.data.clips[this.spell.clip].sample(this.spell.time, this.base);
      const whole = 1 - Math.max(running, saturate(this.ready.x), c.ground.on ? 0 : 1);
      if (whole > 0.01) out.blend(clip, whole);
      for (const u of this.upper) nlerp(out.rot[u.bone], clip.rot[u.bone], 1);
      out.face.set(clip.face);
      if (Math.abs(this.aim.x) > 0.01) for (const s of [this.sk.b.spine_01, this.sk.b.spine_02, this.sk.b.spine_03]) add(out, s, UP, this.aim.x / 3);
    }
  }

  /** Closes her hands around the daggers. */
  grip(out: Pose): void {
    for (const k of [0, 1] as const) {
      const w = smoothstep(0.1, 0.8, this.daggers[k]);
      if (w > 0) for (const f of this.fist[k]) nlerp(out.rot[f.bone], f.rot, w);
    }
  }

  // Full body poses

  /** `t` seconds into a strike. */
  strike(s: Strike, t: number, armed: boolean, out: Pose): void {
    const pose = strikePose(s);
    const mirrored = s.side === -1;
    if (s !== this.current) {
      // The next strike grows out of the follow-through of the last one, without a stop in her stance.
      this.chained = this.swing !== null && s.series !== 'heavy';
      if (this.chained) {
        this.from.set(this.keys);
        if (mirrored !== this.swing!.mirrored) mirrorChannels(this.from);
        this.from[4] -= 360 * Math.round((this.from[4] - REST_TURN) / 360);
      }
      this.current = s;
    }
    const stage = (time: number) =>
      time < s.startup ? Math.max(0, time) / s.startup
      : time < s.startup + s.active ? 1 + (time - s.startup) / s.active
      : 2 + Math.min(1, (time - s.startup - s.active) / Math.max(s.recovery, 1e-3));
    const now = stage(t);
    this.swing = { hand: pose.hand, stage: now, mirrored };

    const { written, base } = this;
    const clip = this.data.clips[pose.clip];
    const at = Math.max(0, pose.at + t - s.startup);
    if (pose.swap) written.mirrorFrom(clip.sample(at, base), this.sk);
    else clip.sample(at, written);
    base.copy(written);

    const chain: Chain = C.chain;
    // The hips start early, so that the blade, which comes last, still arrives when the strike hits.
    sampleChain(pose.move, (offset) => stage(t + offset + chain.blade), chain, this.keys, this.chained ? this.from : null);
    // The heavies swing wider the longer they were held.
    const twist = C.chain.twist * (1 + 0.15 * s.charge);
    if (!pose.spins) this.keys[4] = REST_TURN + (this.keys[4] - REST_TURN) * twist;
    this.keys[7] *= twist;
    this.poser.write(this.keys, written);
    const share = C.chain.clip * smoothstep(0.2, 1, now) * (1 - smoothstep(2, 2.8, now));
    if (share > 0) for (const u of this.upper) nlerp(written.rot[u.bone], base.rot[u.bone], share * (u.spine ? 1 : 0.22));

    const hop = pose.hop ? pose.hop * Math.sin(Math.PI * saturate((now - 0.45) / 1.3)) : 0;
    written.pos[this.sk.b.pelvis].y += hop;
    this.steps(pose, now);
    this.poser.stand(this.keys, written, this.model, this.free);
    if (armed) this.poser.aimBlades(this.keys, written, this.model, this.grips);
    if (mirrored) {
      out.mirrorFrom(written, this.sk);
      this.contact.reverse();
      this.ankleY.reverse();
    } else {
      out.copy(written);
    }
  }

  /** Works out which feet stand, and lifts the ones that step. */
  private steps(pose: StrikePose, stage: number): void {
    for (const k of [0, 1] as const) {
      const step = k === 0 ? pose.steps.l : pose.steps.r;
      const free = k === 0 ? pose.free?.l : pose.free?.r;
      this.contact[k] = !(step && stage > step[0] && stage < step[1]);
      const o = 32 + k * 4;
      const heel = this.keys[o + 3] * DEG;
      this.ankleY[k] = 0.02 + 0.125 * Math.sin(heel) + (ANKLE - 0.02) * Math.cos(heel);
      this.free[k] = free ? 1 - smoothstep(free[0], free[0] + 0.5, stage) * (1 - smoothstep(free[1] - 0.35, free[1], stage)) : 1;
    }

  }

  /** Any other move that is made of keys. `stand` pins the feet to the spots in the keys. */
  keyed(move: Move, t: number, armed: boolean, stand: boolean, mirrored: boolean, out: Pose): void {
    const { written } = this;
    this.swing = null;
    this.data.clips.Idle_Bolt.sample(this.breath, written);
    move.sample(t, this.keys);
    this.poser.write(this.keys, written);
    this.contact[0] = this.contact[1] = stand;
    for (const k of [0, 1] as const) {
      const heel = this.keys[35 + k * 4] * DEG;
      this.ankleY[k] = 0.02 + 0.125 * Math.sin(heel) + (ANKLE - 0.02) * Math.cos(heel);
    }
    if (stand) this.poser.stand(this.keys, written, this.model, [1, 1]);
    else this.model.solve(written);
    if (armed) this.poser.aimBlades(this.keys, written, this.model, this.grips);
    if (mirrored) out.mirrorFrom(written, this.sk);
    else out.copy(written);
  }

  dodge(c: Character, view: View, out: Pose): void {
    const armed = c.fight.style === 'lock';
    const back = c.fight.dodge === 0;
    const u = view.time / Math.max(back ? C.dodge.backTime : C.dodge.sideTime, 1e-3);
    this.keyed(back ? BACKFLIP : HOP_SIDE, u, armed, false, c.fight.dodge === -1, out);
  }

  dive(c: Character, view: View, out: Pose): void {
    const { landed } = c.fight;
    if (landed < 0) this.keyed(DIVE_AIR, smoothstep(C.dive.delay * 0.4, C.dive.delay + 0.06, view.time), true, false, false, out);
    else this.keyed(DIVE_LAND, landed / Math.max(C.dive.recovery, 1e-3), true, true, false, out);
  }

  /** `t` from 0 to 1. */
  hurt(t: number, staggered: boolean, armed: boolean, out: Pose): void {
    this.keyed(staggered ? STAGGER : FLINCH, t, armed, true, false, out);
    const wince = 1 - smoothstep(0.4, 1, t);
    out.face.fill(0);
    out.face[2] = wince;
  }

  /** Small additive tremble while the charge is full. */
  shiver(out: Pose): void {
    if (this.glow < 0.98) return;
    const w = Math.sin(this.breath * 74) * 0.012;
    add(out, this.sk.b.spine_02, X, w);
    add(out, this.sk.b.upperarm_l, X, -w * 1.5);
    add(out, this.sk.b.upperarm_r, X, w * 1.5);
  }

}
