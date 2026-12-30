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
import { SWORD_CHARGE, SWORD_DIVE_AIR, SWORD_DIVE_LAND, SWORD_GUARD, SWORD_STANCE } from './swordMoves';
import type { KestrelData } from './kestrel';
import { ANKLE } from './locomotion';
import { type Chain, type Cut, type Grip, type Move, Poser, mirrorChannels, newChannels, readGrip, readPalm, sampleChain } from './poser';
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
const noCuts = (): Pair<Cut> => [{ normal: new Vector3(), weight: 0 }, { normal: new Vector3(), weight: 0 }];

/** Seconds into a strike as key time: 0 to 1 wind-up, 1 to 2 the blow, 2 to 3 recovery. */
export function stageOf(s: Strike, time: number): number {
  if (time < s.startup) return Math.max(0, time) / s.startup;
  if (time < s.startup + s.active) return 1 + (time - s.startup) / s.active;
  return 2 + Math.min(1, (time - s.startup - s.active) / Math.max(s.recovery, 1e-3));
}

/** Base poses and overlays for everything she does in a fight. */
export class Fighter {
  readonly grips: Pair<Grip>;
  /** Whether each foot stands in the current pose, and how high its ankle is. */
  readonly contact: Pair<boolean> = [true, true];
  readonly ankleY: Pair<number> = [ANKLE, ANKLE];
  /** How high the stepping feet are above their spots (m). */
  private readonly lifts: Pair<number> = [0, 0];
  /** 0 to 1: how much each dagger is there. They dissolve when a hand is needed for something else. */
  readonly daggers: Pair<number> = [0, 0];
  /** The same for the sword in her right hand. */
  sword = 0;
  /** 0 to 1: light gathered in the blades. */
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
  /** Scratch space for looking up where a blade is between two pictures. */
  private readonly between: { keys: Float32Array; written: Pose; base: Pose; model: ModelSpace; cuts: Pair<Cut> };
  /** Where the strike before this one left her, as the first key of this one. */
  private readonly from = newChannels();
  private chained = false;
  /** The plane each blade cuts in at the moment of the hit, and how much of a cut it is. */
  private readonly planes: Pair<Cut> = noCuts();
  private readonly cuts: Pair<Cut> = noCuts();
  current: Strike | null = null;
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
    this.between = { keys: newChannels(), written: new Pose(this.sk), base: new Pose(this.sk), model: new ModelSpace(this.sk), cuts: noCuts() };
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
      const free = !handsBusy[k] && !(k === 1 && this.spell && this.spell.time < 0.45);
      const fade = (now: number, here: boolean) => clamp(now + (here && free ? dt / 0.14 : -dt / 0.07), 0, 1);
      this.daggers[k] = fade(this.daggers[k], f.arms === 'daggers');
      if (k === 1) this.sword = fade(this.sword, f.arms === 'sword');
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
    if (c.fight.arms !== 'hands') this.poser.aimBlades(this.keys, written, this.model, this.grips);
    return this.idle.blend(written, saturate(this.ready.x));
  }

  private sampleStance(c: Character): void {
    const { arms, charge } = c.fight;
    const sword = arms === 'sword';
    if (c.state === 'guard') (sword ? SWORD_GUARD : GUARD).sample(0, this.keys);
    else if (c.state === 'charge') (sword ? SWORD_CHARGE : CHARGE).sample(charge, this.keys);
    else (sword ? SWORD_STANCE : arms === 'daggers' ? STANCE : STANCE_HANDS).sample(0, this.keys);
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
      if (c.fight.arms !== 'hands') this.poser.aimBlades(this.keys, this.written, this.model, this.grips);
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

  /** Closes her hands around what she holds. */
  grip(out: Pose): void {
    for (const k of [0, 1] as const) {
      const w = smoothstep(0.1, 0.8, k === 1 ? Math.max(this.daggers[1], this.sword) : this.daggers[0]);
      if (w > 0) for (const f of this.fist[k]) nlerp(out.rot[f.bone], f.rot, w);
    }
  }

  // Full body poses

  /** `t` seconds into a strike. */
  strike(s: Strike, t: number, out: Pose): void {
    const pose = strikePose(s);
    const mirrored = s.side === -1;
    if (s !== this.current) {
      // The next strike grows out of the follow-through of the last one, without a stop in her stance.
      this.chained = this.swing !== null && s.series !== 'heavy' && this.current?.arms === s.arms;
      if (this.chained) {
        this.from.set(this.keys);
        if (mirrored !== this.swing!.mirrored) mirrorChannels(this.from);
        this.from[4] -= 360 * Math.round((this.from[4] - REST_TURN) / 360);
      }
      this.current = s;
      strikePose(s).move.start(this.chained ? this.from : null);
      this.plan(s, strikePose(s));
    }
    const { written } = this;
    const now = this.shape(s, t, this.keys, written, this.base);
    this.swing = { hand: pose.hand, stage: now, mirrored };
    this.steps(pose, now);
    this.poser.stand(this.keys, written, this.model, this.free, this.lifts);
    if (s.arms !== 'hands') this.poser.aimBlades(this.keys, written, this.model, this.grips, this.cutting(now, this.cuts));
    if (mirrored) {
      out.mirrorFrom(written, this.sk);
      this.contact.reverse();
      this.ankleY.reverse();
    } else {
      out.copy(written);
    }
  }

  /** Looks ahead to the hit, to know which way the edges have to face. */
  private plan(s: Strike, pose: StrikePose): void {
    const { keys, written, base, model } = this.between;
    const h = 0.008;
    const at = s.startup + 0.15 * s.active;
    for (const k of [0, 1] as const) this.planes[k].weight = 0;
    if (s.arms === 'hands') return;
    const points = [-h, h].map((dt) => {
      this.shape(s, at + dt, keys, written, base);
      model.solve(written);
      this.poser.aimBlades(keys, written, model, this.grips);
      return [this.sk.b.hand_l, this.sk.b.hand_r].map((hand, k) => {
        const axis = this.grips[k].axis.clone().applyQuaternion(model.rot[hand]);
        return { axis, tip: axis.clone().multiplyScalar(0.4).add(model.pos[hand]) };
      });
    });
    for (const k of [0, 1] as const) {
      if (pose.hand !== 'both' && (pose.hand === 'l') !== (k === 0)) continue;
      const { axis } = points[0][k];
      const speed = points[1][k].tip.clone().sub(points[0][k].tip).divideScalar(2 * h);
      this.planes[k].normal.crossVectors(axis, speed);
      // Speed across the blade. A thrust has next to none.
      this.planes[k].weight = smoothstep(3, 8, this.planes[k].normal.length());
      this.planes[k].normal.normalize();
    }
  }

  private cutting(stage: number, out: Pair<Cut>): Pair<Cut> {
    const w = smoothstep(0.15, 0.7, stage) * (1 - smoothstep(2.4, 2.95, stage));
    for (const k of [0, 1] as const) {
      out[k].normal.copy(this.planes[k].normal);
      out[k].weight = this.planes[k].weight * w;
    }
    return out;
  }

  /** The body of a strike at one moment, as if she was right-handed and without feet on the floor. Returns its stage. */
  private shape(s: Strike, t: number, keys: Float32Array, written: Pose, base: Pose): number {
    const pose = strikePose(s);
    const stage = (time: number) => stageOf(s, time);
    const now = stage(t);
    const clip = this.data.clips[pose.clip];
    const at = Math.max(0, pose.at + t - s.startup);
    if (pose.swap) written.mirrorFrom(clip.sample(at, base), this.sk);
    else clip.sample(at, written);
    base.copy(written);

    const chain: Chain = C.chain;
    // Hips, torso and arm lead the blade in the wind-up and in the follow-through. In the blow they all meet,
    // because the game freezes on that picture. In a full turn they have to stay together.
    const most = s.startup * 0.25;
    const apart = pose.spins ? 0.25 : 1;
    const lead = (offset: number) =>
      apart * (t < s.startup ? Math.min(offset, most) * Math.sin((Math.PI * Math.max(0, t)) / s.startup) : offset * smoothstep(0, 0.14, t - s.startup));
    sampleChain(pose.move, (offset) => stage(t + lead(offset)), chain, keys);
    // The heavies swing wider the longer they were held.
    const twist = C.chain.twist * (1 + 0.15 * s.charge);
    if (!pose.spins) keys[4] = REST_TURN + (keys[4] - REST_TURN) * twist;
    keys[7] *= twist;
    this.poser.write(keys, written);
    const share = C.chain.clip * smoothstep(0.2, 1, now) * (1 - smoothstep(2, 2.8, now));
    if (share > 0) for (const u of this.upper) nlerp(written.rot[u.bone], base.rot[u.bone], share * (u.spine ? 1 : 0.22));

    const [up, down] = pose.air ?? [0.45, 1.75];
    if (pose.hop) written.pos[this.sk.b.pelvis].y += pose.hop * Math.sin(Math.PI * saturate((now - up) / (down - up)));
    return now;
  }

  /**
   * Where two points on a hand or foot are `t` seconds into the current strike, in her own space.
   * The light behind the blades asks for the moments between two pictures.
   */
  trace(t: number, bone: number, a: Vector3, b: Vector3, outA: Vector3, outB: Vector3): void {
    const s = this.current!;
    const { keys, written, base, model } = this.between;
    this.shape(s, t, keys, written, base);
    model.solve(written);
    if (s.arms !== 'hands') this.poser.aimBlades(keys, written, model, this.grips, this.cutting(stageOf(s, t), this.between.cuts));
    const mirrored = s.side === -1;
    const at = mirrored ? this.sk.mirror[bone] : bone;
    for (const [from, out] of [[a, outA], [b, outB]] as const) {
      out.copy(from);
      if (mirrored) out.x = -out.x;
      out.applyQuaternion(model.rot[at]).add(model.pos[at]);
      if (mirrored) out.x = -out.x;
    }
  }

  /** Works out which feet stand, and lifts the ones that step. */
  private steps(pose: StrikePose, stage: number): void {
    for (const k of [0, 1] as const) {
      const windows = k === 0 ? pose.steps.l : pose.steps.r;
      const step = windows?.find(([up, down]) => stage > up && stage < down);
      const free = k === 0 ? pose.free?.l : pose.free?.r;
      this.contact[k] = !step;
      this.lifts[k] = step ? C.chain.lift * Math.sin((Math.PI * (stage - step[0])) / (step[1] - step[0])) : 0;
      const o = 32 + k * 4;
      const heel = this.keys[o + 3] * DEG;
      this.ankleY[k] = 0.02 + 0.125 * Math.sin(heel) + (ANKLE - 0.02) * Math.cos(heel) + this.lifts[k];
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
    const armed = c.fight.arms !== 'hands';
    const back = c.fight.dodge === 0;
    const u = view.time / Math.max(back ? C.dodge.backTime : C.dodge.sideTime, 1e-3);
    this.keyed(back ? BACKFLIP : HOP_SIDE, u, armed, false, c.fight.dodge === -1, out);
  }

  dive(c: Character, view: View, out: Pose): void {
    const { landed, arms } = c.fight;
    const [air, land] = arms === 'sword' ? [SWORD_DIVE_AIR, SWORD_DIVE_LAND] : [DIVE_AIR, DIVE_LAND];
    if (landed < 0) this.keyed(air, smoothstep(C.dive.delay * 0.4, C.dive.delay + 0.06, view.time), true, false, false, out);
    else this.keyed(land, landed / Math.max(C.dive.recovery, 1e-3), true, true, false, out);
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
