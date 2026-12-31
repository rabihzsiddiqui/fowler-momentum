import { Group, Quaternion, Vector3 } from 'three';
import type { Animator } from '../anim/animator';
import { stageOf } from '../anim/fighter';
import { type StrikingBone, isLimb, strikingBone } from '../anim/strikes/stance';
import { C } from '../config';
import { clamp, smoothstep } from '../core/math';
import type { Character } from '../sim/character';
import type { Strike } from '../sim/combat/strikes';
import type { View } from '../sim/view';
import { BLUE, GOLD } from './colors';
import { Ribbon } from './ribbon';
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
const _q = new Quaternion();

/** The light belongs to the blow itself: it grows with the last part of the wind-up and dies in the follow-through. */
const glow = (stage: number, from: number) => smoothstep(from, 1.0, stage) * (1 - smoothstep(1.7, 2.35, stage));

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
  /** How much it flew along its own length. */
  along = 0;
  strike: Strike | null = null;
}

/** Light behind blades, fists and feet. Traces the strike between two pictures, so the arcs stay round. */
export class Trails {
  readonly object = new Group();
  /** Left hand, right hand. */
  private readonly sweeps = [0, 1].map(() => new Ribbon(BLUE, 0xf2f9ff, 0.2, 150, 'blade'));
  /** A blade that flies along its own length draws a line in place of a band. */
  private readonly stabs = [0, 1].map(() => new Ribbon(BLUE, 0xffffff, 0.2, 150, 'tail'));
  private readonly limb = new Ribbon(0x3f7bff, GOLD, 0.16, 120, 'tail');
  private readonly tracks = [new Track(), new Track(), new Track()];
  private readonly wasAt = new Vector3();
  private readonly wasTurned = new Quaternion();
  private readonly base = new Vector3();
  private readonly tip = new Vector3();

  constructor(private readonly animator: Animator) {
    this.object.add(...[...this.sweeps, ...this.stabs, this.limb].map((r) => r.object));
  }

  clear(): void {
    for (const r of [...this.sweeps, ...this.stabs, this.limb]) r.clear();
    for (const t of this.tracks) t.time = -1;
  }

  update(player: Character, view: View, weapons: readonly (Weapon | null)[], eye: Vector3, dt: number): void {
    const { fighter } = this.animator;
    const s = fighter.swing;
    const { fight } = player;
    const all = [...this.sweeps, ...this.stabs, this.limb];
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
        this.sweeps[side].life = this.stabs[side].life = life * (weapon?.kind === 'sword' ? 1.1 : 1);
        if (!weapon) {
          this.tracks[side].strike = null;
          continue;
        }
        this.base.lerpVectors(weapon.localBase, weapon.localTip, C.trails.from);
        this.tip.copy(weapon.localTip).sub(weapon.localBase).multiplyScalar(C.trails.reach + C.trails.grow * big).add(weapon.localBase);
        this.follow(this.tracks[side], `hand_${side === LEFT ? 'l' : 'r'}`, view, light, eye, dt, this.sweeps[side], this.stabs[side], C.trails.stab, straight);
        for (const r of [this.sweeps[side], this.stabs[side]]) r.object.material.uniforms.power.value = C.trails.light * (1 + fighter.glow);
      }
      // Bare hands and feet leave a softer mark.
      const bare = s && hot > 0 && fighter.current?.arms === 'hands';
      this.base.set(0, 0, 0);
      this.tip.set(0, 0, 0);
      const bone = s ? strikingBone(s.hand, s.mirrored) : 'hand_r';
      this.limb.life = life * 0.8;
      this.follow(this.tracks[2], bone, view, bare ? hot * 0.75 : 0, eye, dt, null, this.limb, s && isLimb(s.hand) ? 0.13 : 0.085);
    }
    this.wasAt.copy(this.animator.position);
    this.wasTurned.copy(this.animator.rotation);
    for (const r of all) r.draw();
  }

  /** Adds the way of one edge since the last picture. `base` and `tip` lie in the space of the bone. */
  private follow(
    track: Track, name: StrikingBone, view: View, light: number, eye: Vector3, dt: number,
    band: Ribbon | null, line: Ribbon, width: number, share = 1,
  ): void {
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
      band?.cut();
      line.cut();
      track.along = 0;
    }
    if (light > 0.01) {
      // Without a strike to trace there is only this picture and the last: the ribbon rounds the way between them.
      const steps = near && traced ? clamp(Math.ceil(tip.distanceTo(track.tip) / PIECE), 1, MOST) : 1;
      const [offBase, offTip] = [new Vector3(), new Vector3()];
      if (traced) {
        // The difference between the bare strike and what is on the screen
        const inv = _q.copy(animator.rotation).invert();
        fighter.trace(view.time, bone, this.base, this.tip, offBase, offTip);
        offBase.subVectors(_v.subVectors(base, animator.position).applyQuaternion(inv), offBase);
        offTip.subVectors(_v.subVectors(tip, animator.position).applyQuaternion(inv), offTip);
      }
      const [p, q, before] = [new Vector3(), new Vector3(), new Vector3().copy(near ? track.tip : tip)];
      const each = near ? (view.time - track.time) / steps : 1;
      for (let i = 1; i <= steps; i++) {
        const u = i / steps;
        if (i === steps) (p.copy(base), q.copy(tip));
        else {
          fighter.trace(track.time + (view.time - track.time) * u, bone, this.base, this.tip, p, q);
          _q.copy(this.wasTurned).slerp(animator.rotation, u);
          _w.lerpVectors(this.wasAt, animator.position, u);
          p.add(_v.lerpVectors(track.offBase, offBase, u)).applyQuaternion(_q).add(_w);
          q.add(_v.lerpVectors(track.offTip, offTip, u)).applyQuaternion(_q).add(_w);
        }
        const age = (1 - u) * dt;
        const then = near ? track.time + (view.time - track.time) * u : view.time;
        _v.subVectors(q, before);
        const far = _v.length();
        // A blade that waits or drifts leaves no light, only one that cuts.
        // Out of a roll or a slide she is fast already, so there it has to be faster than she is.
        const own = band && near && strike?.series === 'rush' ? _w.copy(_v).addScaledVector(animator.position, -1 / steps).addScaledVector(this.wasAt, 1 / steps).length() : far;
        track.speed += (own / each - track.speed) * (1 - Math.exp(-each / 0.008));
        const stage = strike ? stageOf(strike, then) : 1;
        const bright = (strike ? light * glow(stage, band && strike.series === 'rush' ? 0.62 : 0.4) : light) * smoothstep(4, 16, track.speed);
        if (far < 0.012 && i < steps) continue;
        // A thrust that is pulled back is no blow any more.
        band?.add(p, q, bright * (share < 1 ? share * (1 - smoothstep(1.05, 1.35, stage)) : 1), age);
        if (far > 1e-4 && far < 1.5) {
          _v.divideScalar(far);
          const along = band ? smoothstep(0.7, 0.95, Math.abs(_v.dot(_w.subVectors(q, p).normalize()))) : 1;
          if (along > 0) line.tail(q, _v, eye, width * (0.3 + 0.7 * along), bright * along, age);
          else if (track.along > 0) line.cut();
          track.along = along;
        }
        before.copy(q);
      }
      track.offBase.copy(offBase);
      track.offTip.copy(offTip);
    }
    track.base.copy(base);
    track.tip.copy(tip);
    track.time = light > 0.01 ? view.time : -1;
    track.strike = strike;
  }
}
