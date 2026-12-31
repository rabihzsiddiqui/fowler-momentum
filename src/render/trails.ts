import { Group, Quaternion, Vector3 } from 'three';
import type { Animator } from '../anim/animator';
import { stageOf } from '../anim/fighter';
import { type StrikingBone, isLimb, strikingBone } from '../anim/strikes/stance';
import { C } from '../config';
import { clamp, lerp, smoothstep } from '../core/math';
import type { Character } from '../sim/character';
import type { Strike } from '../sim/combat/strikes';
import type { View } from '../sim/view';
import { BLUE, GOLD } from './colors';
import { Slash } from './slash';
import type { Weapon } from './weapon';

const LEFT = 0;
const RIGHT = 1;
/** The light follows the blade in pieces no longer than this, however few pictures a second there are. */
const PIECE = 0.09;
const MOST = 10;

const _a = new Vector3();
const _b = new Vector3();
const _v = new Vector3();
const _w = new Vector3();
const _o = new Vector3();
const _d = new Vector3();
/** The axis the cut of the moment turns around. */
const _n = new Vector3();
const _q = new Quaternion();

/** The light belongs to the blow itself: it grows with the last part of the wind-up and dies in the follow-through. */
const glow = (stage: number, from: number) => smoothstep(from, 1.0, stage) * (1 - smoothstep(1.6, 2.15, stage));

/** Where one edge was in the last picture, in the world and in her own space. */
class Track {
  readonly base = new Vector3();
  readonly tip = new Vector3();
  /** What layers on top of the strike add to its place: springs, blends, the lean of the body. */
  readonly offBase = new Vector3();
  readonly offTip = new Vector3();
  time = -1;
  /** Of the tip (m/s). */
  speed = 0;
  /** How the blade turns, as an axis with its speed (rad/s). */
  readonly spin = new Vector3();
  strike: Strike | null = null;
}

/**
 * Light behind blades, fists and feet. Asks the strike where they were between two pictures, so that it knows the same way
 * at every frame rate. `Slash` makes a clean arc out of it.
 */
export class Trails {
  readonly object = new Group();
  /** Left hand, right hand. */
  private readonly sweeps = [0, 1].map(() => new Slash(BLUE, 0xf2f9ff, 0.2, true));
  private readonly limb = new Slash(0x3f7bff, GOLD, 0.16, false);
  private readonly tracks = [new Track(), new Track(), new Track()];
  private readonly wasAt = new Vector3();
  private readonly wasTurned = new Quaternion();
  private readonly base = new Vector3();
  private readonly tip = new Vector3();

  constructor(private readonly animator: Animator) {
    this.object.add(...this.sweeps.map((r) => r.object), this.limb.object);
  }

  clear(): void {
    for (const r of [...this.sweeps, this.limb]) r.clear();
    for (const t of this.tracks) t.time = -1;
  }

  update(player: Character, view: View, weapons: readonly (Weapon | null)[], eye: Vector3, dt: number): void {
    const { fighter } = this.animator;
    const s = fighter.swing;
    const { fight } = player;
    const all = [...this.sweeps, this.limb];
    for (const r of all) r.age(dt);
    const life = C.trails.life;
    const blow = s ? fighter.current : null;
    const big = !blow ? 0 : blow.series === 'heavy' ? 1 + blow.charge : blow.finisher ? 1 : 0;
    const hot = s && s.stage > 0.4 && s.stage < 2.35 ? 1 : 0;
    const diving = player.state === 'dive' && fight.landed < 0.06;
    if (dt > 0) {
      for (const side of [LEFT, RIGHT] as const) {
        const weapon = weapons[side];
        const mine = s && !isLimb(s.hand) && (s.hand === 'both' || (s.hand === 'l') !== s.mirrored === (side === LEFT));
        const light = weapon && (weapon.kind === 'sword' ? fighter.sword : fighter.daggers[side]) > 0.5 ? (mine ? hot : diving ? 0.8 * (weapon.kind === 'sword' ? fighter.slam : smoothstep(0.08, 0.14, view.time)) : weapon.kind === 'sword' || !fighter.fusion.one ? 0.8 * fighter.fusion.trail : 0) : 0;
        const straight = s && fighter.current?.series === 'thrust' ? 0.3 : 1;
        this.sweeps[side].life = life * (weapon?.kind === 'sword' ? 1.1 : 1);
        if (!weapon) {
          this.tracks[side].strike = null;
          continue;
        }
        this.base.lerpVectors(weapon.localBase, weapon.localTip, C.trails.from);
        this.tip.copy(weapon.localTip).sub(weapon.localBase).multiplyScalar(C.trails.reach + C.trails.grow * big).add(weapon.localBase);
        this.follow(this.tracks[side], `hand_${side === LEFT ? 'l' : 'r'}`, view, light, dt, this.sweeps[side], side, C.trails.stab, straight);
        this.sweeps[side].power = C.trails.light * (1 + fighter.glow);
      }
      // Bare hands and feet leave a softer mark.
      const bare = s && hot > 0 && fighter.current?.arms === 'hands';
      this.base.set(0, 0, 0);
      this.tip.set(0, 0, 0);
      const bone = s ? strikingBone(s.hand, s.mirrored) : 'hand_r';
      this.limb.life = life * 0.8;
      this.follow(this.tracks[2], bone, view, bare ? hot * 0.75 : 0, dt, this.limb, null, s && isLimb(s.hand) ? 0.13 : 0.085);
    }
    this.wasAt.copy(this.animator.position);
    this.wasTurned.copy(this.animator.rotation);
    for (const r of all) r.draw(this.animator.position, eye);
  }

  /** Adds the way of one edge since the last picture. `base` and `tip` lie in the space of the bone. `side` is the hand that holds a blade. */
  private follow(track: Track, name: StrikingBone, view: View, light: number, dt: number, slash: Slash, side: 0 | 1 | null, width: number, share = 1): void {
    const { animator } = this;
    const { fighter } = animator;
    const bone = animator.sk.b[name];
    const { matrixWorld } = animator.rig.bones[bone];
    animator.rig.bones[bone].updateWorldMatrix(true, false);
    const base = _a.copy(this.base).applyMatrix4(matrixWorld);
    const tip = _b.copy(this.tip).applyMatrix4(matrixWorld);
    const strike = fighter.swing ? fighter.current : null;
    const traced = strike !== null && light > 0.01;
    const near = track.strike === strike && track.time >= 0 && view.time >= track.time;
    // Frozen in a blow: nothing new to draw.
    if (near && view.time - track.time < 1e-5) return;
    if (light > 0.01 && !near) {
      // A new swing starts from nothing.
      track.speed = 0;
      track.spin.set(0, 0, 0);
      slash.cut(strike ? 1 : 1.9);
    }
    if (light > 0.01) {
      // Without a strike to trace there is only this picture and the last.
      const steps = near && traced ? clamp(Math.ceil(tip.distanceTo(track.tip) / PIECE), 1, MOST) : 1;
      const [offBase, offTip] = [new Vector3(), new Vector3()];
      if (traced) {
        // The difference between the bare strike and what is on the screen
        const inv = _q.copy(animator.rotation).invert();
        fighter.trace(view.time, bone, this.base, this.tip, offBase, offTip);
        offBase.subVectors(_v.subVectors(base, animator.position).applyQuaternion(inv), offBase);
        offTip.subVectors(_v.subVectors(tip, animator.position).applyQuaternion(inv), offTip);
      }
      const cut = traced && side !== null ? fighter.cutOf(side, _n) : 0;
      _n.applyQuaternion(animator.rotation);
      const [p, q, was, before] = [new Vector3(), new Vector3(), new Vector3().copy(near ? track.base : base), new Vector3().copy(near ? track.tip : tip)];
      const each = near ? (view.time - track.time) / steps : 1;
      for (let i = 1; i <= steps; i++) {
        const u = i / steps;
        _w.lerpVectors(this.wasAt, animator.position, near ? u : 1);
        if (i === steps) (p.copy(base), q.copy(tip));
        else {
          fighter.trace(track.time + (view.time - track.time) * u, bone, this.base, this.tip, p, q);
          _q.copy(this.wasTurned).slerp(animator.rotation, u);
          p.add(_v.lerpVectors(track.offBase, offBase, u)).applyQuaternion(_q).add(_w);
          q.add(_v.lerpVectors(track.offTip, offTip, u)).applyQuaternion(_q).add(_w);
        }
        const then = near ? track.time + (view.time - track.time) * u : view.time;
        _v.subVectors(q, before);
        const far = _v.length();
        const quick = 1 - Math.exp(-each / 0.008);
        // A blade that waits or drifts leaves no light, only one that cuts.
        // Out of a roll or a slide she is fast already, so there it has to be faster than she is.
        const own = side !== null && near && strike?.series === 'rush' ? _o.copy(_v).addScaledVector(animator.position, -1 / steps).addScaledVector(this.wasAt, 1 / steps).length() : far;
        track.speed += (own / each - track.speed) * quick;
        // Swinging back for the cut, and falling away after it, are no part of it.
        let sure = 1;
        if (side !== null) {
          _d.subVectors(q, p).normalize();
          _o.subVectors(before, was).normalize().cross(_d).divideScalar(each);
          track.spin.addScaledVector(_o.sub(track.spin), near ? quick : 0);
          if (cut > 0) sure = lerp(1, smoothstep(0, 0.55, track.spin.dot(_n) / Math.max(1, track.spin.length())), cut);
        }
        const stage = strike ? stageOf(strike, then) : 1;
        let bright = (strike ? light * glow(stage, side !== null && strike.series === 'rush' ? 0.62 : 0.4) : light) * smoothstep(4, 16, track.speed) * sure;
        // A thrust that is pulled back is no blow any more.
        if (share < 1) bright *= 1 - smoothstep(1.05, 1.35, stage);
        // A blade that flies along its own length draws a line in place of a band.
        const along = side === null ? 1 : far > 1e-4 ? smoothstep(0.7, 0.95, Math.abs(_v.dot(_d)) / far) : 0;
        if (far >= 0.012 || i === steps) slash.add(p, q, _w, bright, (1 - u) * dt, side === null ? width : lerp(C.trails.line, width, along));
        was.copy(p);
        before.copy(q);
      }
      track.offBase.copy(offBase);
      track.offTip.copy(offTip);
    } else if (track.time >= 0) slash.cut();
    track.base.copy(base);
    track.tip.copy(tip);
    track.time = light > 0.01 ? view.time : -1;
    track.strike = strike;
  }
}
