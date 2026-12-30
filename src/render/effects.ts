import { Group, type PerspectiveCamera, Vector3 } from 'three';
import type { Animator } from '../anim/animator';
import { C } from '../config';
import { DEG, clamp, damp, smoothstep } from '../core/math';
import type { Battle } from '../sim/combat/battle';
import type { Foe, FoeKind } from '../sim/combat/foe';
import type { Shot } from '../sim/combat/shots';
import type { SimEvent } from '../sim/events';
import type { View } from '../sim/view';
import type { Dagger } from './dagger';
import type { Opponents } from './opponents';
import { Ribbon } from './ribbon';
import { Sparks } from './sparks';
import { Flashes, HeldOrb, LIGHT, LockMark, Shocks, Spells, Ward } from './spells';

const BLUE = 0x4f8dff;
const PALE = 0xcfe2ff;
const GOLD = 0xffc45a;
const FIRE = 0xff5a1f;
const DUST = 0x5d6379;

/** What flies off each kind of opponent. */
const CHIPS: Record<FoeKind, { dust: number; spark: number; spark2: number }> = {
  dummy: { dust: 0xcaa25e, spark: GOLD, spark2: PALE },
  brute: { dust: 0x7c7a7c, spark: FIRE, spark2: GOLD },
  caster: { dust: 0x4a3f5e, spark: 0xff7a4a, spark2: PALE },
};

const _a = new Vector3();
const _b = new Vector3();
const _d = new Vector3();
const UP = new Vector3(0, 1, 0);

/** Light and dust for everything that happens. Reads the game, never changes it. */
export class Effects {
  readonly object = new Group();
  private readonly sparks = new Sparks(1100, true);
  private readonly dust = new Sparks(500, false);
  private readonly spells = new Spells();
  private readonly ward = new Ward();
  private readonly mark = new LockMark();
  private readonly flashes = new Flashes();
  private readonly shocks = new Shocks();
  /** Left blade, right blade. */
  private readonly blades = [new Ribbon(BLUE, 0xffffff, 0.19), new Ribbon(BLUE, 0xffffff, 0.19)];
  /** Bare hands and feet leave a softer mark. */
  private readonly limb = new Ribbon(0x3f7bff, GOLD, 0.16);
  private readonly limbWas = new Vector3();
  private readonly orbs = new Map<Foe, HeldOrb>();
  private readonly top = new Vector3();
  private marked: Foe | null = null;
  private clock = 0;

  constructor(
    private readonly battle: Battle,
    private readonly animator: Animator,
    private readonly daggers: readonly [Dagger, Dagger],
    private readonly opponents: Opponents,
  ) {
    const ribbons = [...this.blades, this.limb].map((r) => r.object);
    this.object.add(this.dust.object, this.sparks.object, this.spells.object, this.ward.object, this.mark.object, this.flashes.object, this.shocks.object, ...ribbons);
  }

  private bone(name: 'hand_l' | 'hand_r' | 'foot_l' | 'foot_r', out: Vector3): Vector3 {
    const { rig, sk } = this.animator;
    return out.setFromMatrixPosition(rig.bones[sk.b[name]].matrixWorld);
  }

  /** Call after everybody has been posed, so that light starts where hands and blades are. */
  handle(e: SimEvent, view: View): void {
    const { sparks, dust, flashes, shocks } = this;
    switch (e.type) {
      case 'hit':
        return this.hit(e);
      case 'shot':
        return this.shot(e.shot);
      case 'burst':
        return this.burst(e.shot);
      case 'lock':
        if (e.on) this.mark.acquire();
        return;
      case 'charged':
        for (const d of this.daggers) {
          flashes.add(d.tip, BLUE, 0.9, 0.3, 1);
          sparks.spray(d.tip, UP, { count: 14, speed: 0.6, spread: 2.4, color: BLUE, color2: GOLD, size: 0.05, life: 0.45 });
        }
        return;
      case 'guard': {
        if (e.what === 'up') return;
        this.ward.strike(e.at);
        _d.subVectors(e.at, view.pos).setY(0.2).normalize();
        const broke = e.what === 'break';
        flashes.add(e.at, broke ? PALE : GOLD, broke ? 1.7 : 0.8, broke ? 0.25 : 0.14, 1);
        sparks.spray(e.at, _d, { count: broke ? 30 : 16, speed: 1.5, spread: 3.4, color: GOLD, color2: PALE, size: 0.055, life: 0.4, gravity: 6 });
        if (broke) {
          // Shards of the ward
          _a.copy(view.pos).setY(view.pos.y + 1).addScaledVector(_d, 0.7);
          sparks.spray(_a, _d, { count: 46, speed: 1.2, spread: 3.2, color: BLUE, color2: PALE, size: 0.13, life: 0.75, gravity: 7, drag: 1.2, radius: 0.7 });
        }
        return;
      }
      case 'hurt':
        flashes.add(e.at, FIRE, 0.6 + e.power * 0.05, 0.16, 1);
        sparks.spray(e.at, _d.copy(e.dir).setY(0.4), { count: 14, speed: 2.5, spread: 2.6, color: FIRE, color2: GOLD, size: 0.05, life: 0.4, gravity: 6 });
        return;
      case 'dodge':
        this.puff(view.pos, 7, 1.1);
        return;
      case 'dive':
        if (!e.landed) return;
        _a.copy(view.pos).addScaledVector(_d.set(Math.sin(view.yaw), 0, Math.cos(view.yaw)), 0.6);
        shocks.add(_a, BLUE, C.dive.reach * 1.15, 0.42);
        flashes.add(_b.copy(_a).setY(_a.y + 0.2), BLUE, 1.6, 0.18, 1);
        sparks.spray(_a, UP, { count: 18, speed: 3, spread: 2.6, color: BLUE, color2: PALE, size: 0.06, life: 0.4, gravity: 9 });
        this.puff(_a, 16, 2.4);
        return;
      case 'slam':
        shocks.add(e.at, FIRE, e.radius * 1.2, 0.5);
        flashes.add(_a.copy(e.at).setY(e.at.y + 0.3), FIRE, 2.6, 0.2, 0);
        sparks.spray(_a, UP, { count: 34, speed: 5, spread: 3.4, color: FIRE, color2: GOLD, size: 0.07, life: 0.6, gravity: 11, radius: 0.4 });
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2;
          _d.set(Math.sin(a), 0, Math.cos(a));
          dust.emit(_a.copy(e.at).addScaledVector(_d, 0.4 + Math.random() * 0.5).setY(e.at.y + 0.12), _d.multiplyScalar(2.5 + Math.random() * 3.5).setY(0.5 + Math.random()), DUST, 0.75 + Math.random() * 0.5, 0.5 + Math.random() * 0.45, 0, 3.2);
        }
        return;
      case 'land':
        if (e.impact > 8 || e.kind === 'hard' || e.kind === 'crash') this.puff(view.pos, Math.round(clamp(e.impact * 1.1, 6, 22)), 0.8 + e.impact * 0.1);
        return;
      case 'foe': {
        const actor = this.opponents.actors.get(e.foe);
        if (e.what === 'return') {
          actor?.returned();
          shocks.add(e.foe.pos, e.foe.kind === 'dummy' ? GOLD : FIRE, 1.3, 0.8);
          sparks.spray(e.foe.pos, UP, { count: 22, speed: 2.6, spread: 0.7, color: CHIPS[e.foe.kind].spark, color2: GOLD, size: 0.05, life: 1, radius: 0.55, gravity: -0.5 });
        } else if (e.what === 'die') {
          _a.copy(e.foe.pos).setY(e.foe.pos.y + e.foe.height * 0.55);
          flashes.add(_a, CHIPS[e.foe.kind].spark, 2.6, 0.32, 1);
          sparks.spray(_a, UP, { count: 40, speed: 2, spread: 2.6, color: CHIPS[e.foe.kind].spark, color2: GOLD, size: 0.07, life: 1.1, radius: 0.35, gravity: 1.5 });
        }
        return;
      }
      case 'respawn':
        this.sparks.clear();
        this.dust.clear();
        this.spells.clear();
        for (const r of [...this.blades, this.limb]) r.clear();
        return;
    }
  }

  private puff(at: Vector3, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      _d.set(Math.sin(a), 0, Math.cos(a));
      _b.copy(at).addScaledVector(_d, 0.15).setY(at.y + 0.08);
      this.dust.emit(_b, _d.multiplyScalar(speed * (0.5 + Math.random())).setY(0.25 + Math.random() * 0.5), DUST, 0.3 + Math.random() * 0.35, 0.3 + Math.random() * 0.35, 0, 3.5);
    }
  }

  private hit(e: Extract<SimEvent, { type: 'hit' }>): void {
    const chips = CHIPS[e.foe.kind];
    const strong = e.weight === 'heavy' ? 1.7 : e.weight === 'finisher' ? 1.45 : e.weight === 'light' ? 1 : 0.7;
    _d.copy(e.dir).setY(0.35).normalize();
    this.flashes.add(e.at, e.weight === 'spell' ? BLUE : PALE, 0.72 * strong, 0.07 + 0.05 * strong, 1);
    this.sparks.spray(e.at, _d, { count: Math.round(15 * strong), speed: 3.4 * strong, spread: 3.2, color: chips.spark, color2: chips.spark2, size: 0.055, life: 0.42, gravity: 9 });
    this.dust.spray(e.at, _d, { count: Math.round(7 * strong), speed: 1.6, spread: 1.5, color: chips.dust, size: 0.26, life: 0.42, drag: 3.5 });
    if (e.weight === 'heavy') this.shocks.add(_a.copy(e.foe.pos), BLUE, 1.7, 0.35);
  }

  private shot(shot: Shot): void {
    let hand = this.bone('hand_r', _a);
    if (!shot.mine) {
      let near = Infinity;
      for (const [foe, actor] of this.opponents.actors) {
        const d = foe.pos.distanceTo(shot.pos);
        if (foe.kind !== 'caster' || d >= near) continue;
        near = d;
        hand = _a.copy(actor.hand);
      }
    }
    this.spells.launch(shot, hand);
    const l = LIGHT[shot.kind];
    this.flashes.add(hand, l.halo, shot.kind === 'ray' ? 1 : 0.75, 0.13, 1);
    this.sparks.spray(hand, _d.copy(shot.vel).normalize(), { count: 9, speed: 3, spread: 1.7, color: l.halo, color2: l.core, size: 0.045, life: 0.25 });
  }

  private burst(shot: Shot): void {
    this.spells.land(shot);
    if (shot.travelled > C.cast.range || shot.age > 6) return;
    const l = LIGHT[shot.kind];
    _d.copy(shot.vel).normalize().multiplyScalar(-1).setY(0.4);
    const big = shot.blast > 0;
    this.flashes.add(shot.pos, l.halo, big ? 1.2 + shot.blast * 0.9 : 0.9, big ? 0.24 : 0.14, 1);
    this.sparks.spray(shot.pos, _d, { count: big ? 30 : 12, speed: big ? 1.4 : 2.2, spread: big ? 4.2 : 2, color: l.halo, color2: l.core, size: big ? 0.075 : 0.05, life: big ? 0.55 : 0.32, gravity: 6 });
    if (big) this.shocks.add(_a.copy(shot.pos), l.halo, shot.blast * 1.1, 0.32);
  }

  /** `dt` is game time, `real` keeps running while a hit freezes the game. */
  update(view: View, camera: PerspectiveCamera, height: number, alpha: number, dt: number, real: number): void {
    const { battle, animator } = this;
    const { player } = battle;
    const { fight } = player;
    const { fighter } = animator;
    const eye = camera.position;
    this.clock += dt;

    // Trails
    const s = fighter.swing;
    const diving = player.state === 'dive' && fight.landed < 0.06;
    const hot = s ? smoothstep(0.75, 1.05, s.stage) * (1 - smoothstep(1.9, 2.25, s.stage)) : 0;
    this.blades.forEach((ribbon, side) => {
      const d = this.daggers[side];
      const mine = s && s.hand !== 'foot' && (s.hand === 'both' || (s.hand === 'l') !== s.mirrored === (side === 0));
      const light = fighter.daggers[side] > 0.5 ? (mine ? hot : diving ? 0.7 : 0) : 0;
      // The light reaches a little further than the steel.
      if (light > 0.02 && dt > 0) ribbon.add(d.base, _a.subVectors(d.tip, d.base).multiplyScalar(1.3).add(d.base), light);
      ribbon.object.material.uniforms.power.value = 1.5 + fighter.glow * 1.5;
      ribbon.update(dt);
    });
    if (s && hot > 0.02 && dt > 0 && fighter.daggers[0] + fighter.daggers[1] < 0.5) {
      const left = (s.hand === 'l') !== s.mirrored;
      this.bone(s.hand === 'foot' ? (s.mirrored ? 'foot_l' : 'foot_r') : left ? 'hand_l' : 'hand_r', _a);
      _d.subVectors(_a, this.limbWas);
      if (_d.lengthSq() > 1e-6 && _d.lengthSq() < 1) this.limb.tail(_a, _d.normalize(), eye, s.hand === 'foot' ? 0.13 : 0.085, hot * 0.75);
      this.limbWas.copy(_a);
    }
    this.limb.update(dt);

    // Light streams into the daggers while she charges.
    if (player.state === 'charge' && dt > 0) {
      for (const d of this.daggers) {
        if (Math.random() > dt * (24 + 50 * fight.charge)) continue;
        _d.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize();
        const life = 0.34;
        const r = 0.5 + Math.random() * 0.35;
        _a.lerpVectors(d.base, d.tip, 0.6);
        this.sparks.emit(_b.copy(_a).addScaledVector(_d, r), _d.multiplyScalar(-r / life), Math.random() < 0.3 ? GOLD : BLUE, 0.05, life);
      }
    }

    this.ward.left = clamp(fight.guard / Math.max(1, C.guard.strength), 0, 1);
    this.ward.update(view.pos, view.yaw, player.state === 'guard', dt);
    this.spells.update(alpha, eye, this.sparks, dt);

    // Orbs in the hands of casters
    for (const [foe, orb] of this.orbs) if (!this.opponents.actors.has(foe)) (orb.object.removeFromParent(), this.orbs.delete(foe));
    for (const [foe, actor] of this.opponents.actors) {
      if (foe.kind !== 'caster') continue;
      let orb = this.orbs.get(foe);
      if (!orb) {
        this.orbs.set(foe, (orb = new HeldOrb()));
        this.object.add(orb.object);
      }
      orb.update(actor.hand, foe.state === 'windup' && actor.object.visible ? smoothstep(0.05, 0.9, foe.warning) : 0, this.clock);
      if (orb.grown > 0.1 && dt > 0 && Math.random() < dt * 40) {
        _d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        this.sparks.emit(_a.copy(actor.hand).addScaledVector(_d, 0.45), _d.multiplyScalar(-1.5), FIRE, 0.05, 0.28);
      }
    }

    // Marker on the target
    const t = fight.target;
    const actor = t && this.opponents.actors.get(t);
    if (t && actor) {
      _a.copy(actor.position);
      _a.y += t.state === 'down' ? t.height * 0.55 : t.height;
      if (t === this.marked) this.top.lerp(_a, damp(0.035, real));
      else this.top.copy(_a);
    }
    this.marked = t;
    this.mark.update(t && actor ? this.top : null, t ? clamp(t.health / Math.max(1, t.max), 0, 1) : 0, real);

    this.flashes.update(real);
    this.shocks.update(real);
    const scale = height / (2 * Math.tan((camera.fov * DEG) / 2));
    this.sparks.update(real, scale);
    this.dust.update(real, scale);
  }
}
