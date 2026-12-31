import { Group, type PerspectiveCamera, Vector3 } from 'three';
import { type StrikingBone, isLimb, strikingBone } from '../anim/strikes/stance';
import type { Animator } from '../anim/animator';
import { C } from '../config';
import { DEG, clamp, damp, lerp, smoothstep } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { Battle } from '../sim/combat/battle';
import type { Foe, FoeKind } from '../sim/combat/foe';
import type { Shot } from '../sim/combat/shots';
import { diveReach } from '../sim/combat/strikes';
import type { SimEvent } from '../sim/events';
import type { View } from '../sim/view';
import { AimedSpells } from './aim/aimedSpells';
import type { Weapon } from './weapon';
import type { Opponents } from './opponents';
import { BLUE, GOLD, PALE } from './colors';
import { Trails } from './trails';
import { Sparks } from './sparks';
import { Joining } from './joining';
import type { Shimmer } from './shimmer';
import { FLYING, LANDED, SpellLights } from './spellLight';
import { Flashes, HeldOrb, LIGHT, LockMark, type Shock, Shocks, Spells, Ward } from './spells';

const FIRE = 0xff5a1f;
const DUST = 0x5d6379;
const VAPOUR = 0x56649c;
/** The air her wings throw down stirs up dust this far below her (m). */
const GUST = 3.2;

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
const _hit = new RayHit();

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
  private readonly trails: Trails;
  /** What all of it throws on the stone and on everybody around. */
  readonly lights: SpellLights;
  private readonly joining: Joining;
  /** The spells she aims, which look as they do in Peak Fowler. */
  private readonly aimed: AimedSpells;
  private readonly orbs = new Map<Foe, HeldOrb>();
  private readonly top = new Vector3();
  private marked: Foe | null = null;
  private clock = 0;
  /** Where the light gathers on the blade in her left and in her right hand. Sparks go along with it. */
  private readonly hearts = [new Vector3(), new Vector3()] as const;
  /** Her casting hand. */
  private readonly palm = new Vector3();
  /** The ring of the last beat of her wings. */
  private ring: Shock | null = null;

  constructor(
    private readonly battle: Battle,
    private readonly animator: Animator,
    /** What she holds in her left and in her right hand. */
    private readonly weapons: () => readonly [Weapon | null, Weapon | null],
    daggers: readonly [Weapon, Weapon],
    sword: Weapon,
    private readonly opponents: Opponents,
    private readonly shimmer: Shimmer,
  ) {
    this.trails = new Trails(animator);
    this.lights = new SpellLights(battle.world);
    this.joining = new Joining(daggers, sword, this.sparks, this.flashes, this.lights);
    this.aimed = new AimedSpells(battle, animator, this.lights, this.sparks, this.flashes, shimmer);
    this.object.add(this.aimed.object, this.dust.object, this.sparks.object, this.spells.object, this.ward.object, this.mark.object, this.flashes.object, this.shocks.object, this.trails.object);
  }

  private bone(name: StrikingBone, out: Vector3): Vector3 {
    const { rig, sk } = this.animator;
    return out.setFromMatrixPosition(rig.bones[sk.b[name]].matrixWorld);
  }

  /** The points of the blades she holds. */
  blades(): Vector3[] {
    return this.weapons().flatMap((w) => (w ? [w.tip] : []));
  }

  /** Call after everybody has been posed, so that light starts where hands and blades are. */
  handle(e: SimEvent, view: View): void {
    const { sparks, dust, flashes, shocks, lights } = this;
    switch (e.type) {
      case 'hit':
        return this.hit(e);
      case 'shot':
        return e.shot.aimed ? this.aimed.launch(e.shot) : this.shot(e.shot);
      case 'burst':
        return e.shot.aimed ? this.aimed.land(e.shot) : this.burst(e.shot);
      case 'ray':
        return this.aimed.strike(e.from, e.to, e.foe !== null, e.wall);
      case 'lock':
        if (e.on) this.mark.acquire();
        return;
      case 'charged':
        for (const d of this.weapons()) {
          if (!d) continue;
          // On the blade, wherever it goes.
          lights.flashOn(d.tip, BLUE, { strength: 24, reach: 9, seconds: 0.35 });
          flashes.add(d.tip, BLUE, 0.9, 0.3, 1, null, d.tip);
          sparks.spray(d.tip, UP, { count: 14, speed: 0.6, spread: 2.4, color: BLUE, color2: GOLD, size: 0.05, life: 0.45, on: d.tip });
        }
        return;
      case 'guard': {
        if (e.what === 'up') return;
        this.ward.strike(e.at);
        _d.subVectors(e.at, view.pos).setY(0.2).normalize();
        const broke = e.what === 'break';
        lights.flash(e.at, broke ? BLUE : GOLD, broke ? { strength: 50, reach: 11, seconds: 0.45 } : { strength: 20, reach: 7, seconds: 0.24 });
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
        lights.flash(e.at, FIRE, { strength: 14 + e.power, reach: 7, seconds: 0.24 });
        flashes.add(e.at, FIRE, 0.6 + e.power * 0.05, 0.16, 1);
        sparks.spray(e.at, _d.copy(e.dir).setY(0.4), { count: 14, speed: 2.5, spread: 2.6, color: FIRE, color2: GOLD, size: 0.05, life: 0.4, gravity: 6 });
        return;
      case 'dodge':
        this.puff(view.pos, 7, 1.1);
        return;
      case 'strike': {
        // Dust where she kicks off into it
        const { rush } = e.strike;
        if (!rush || rush === 'fly') return;
        const n = rush === 'wall' ? this.battle.player.lastWall?.normal : null;
        if (n) this.scuff(_a.copy(view.pos).addScaledVector(n, -C.wallRun.gap).setY(view.pos.y + 0.35), n, 0.8);
        else this.puff(view.pos, 8 + Math.round(view.speed), 0.8 + view.speed * 0.08);
        return;
      }
      case 'dive':
        if (!e.landed) return;
        _a.copy(view.pos).addScaledVector(_d.set(Math.sin(view.yaw), 0, Math.cos(view.yaw)), 0.6);
        shocks.add(_a, BLUE, diveReach(this.battle.player.fight.arms) * 1.15, 0.42);
        lights.flash(_b.copy(_a).setY(_a.y + 0.7), BLUE, { strength: 60, reach: 12, seconds: 0.45 });
        flashes.add(_b.copy(_a).setY(_a.y + 0.2), BLUE, 1.6, 0.18, 1);
        sparks.spray(_a, UP, { count: 18, speed: 3, spread: 2.6, color: BLUE, color2: PALE, size: 0.06, life: 0.4, gravity: 9 });
        this.puff(_a, 16, 2.4);
        return;
      case 'slam':
        this.shimmer.blast(e.at, e.radius * 0.7, 0.5);
        shocks.add(e.at, FIRE, e.radius * 1.2, 0.5);
        lights.flash(_a.copy(e.at).setY(e.at.y + 0.9), FIRE, { strength: 90, reach: 14, seconds: 0.55 });
        flashes.add(_a.copy(e.at).setY(e.at.y + 0.3), FIRE, 2.6, 0.2, 0);
        sparks.spray(_a, UP, { count: 34, speed: 5, spread: 3.4, color: FIRE, color2: GOLD, size: 0.07, life: 0.6, gravity: 11, radius: 0.4 });
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2;
          _d.set(Math.sin(a), 0, Math.cos(a));
          dust.emit(_a.copy(e.at).addScaledVector(_d, 0.4 + Math.random() * 0.5).setY(e.at.y + 0.12), _d.multiplyScalar(2.5 + Math.random() * 3.5).setY(0.5 + Math.random()), DUST, 0.75 + Math.random() * 0.5, 0.5 + Math.random() * 0.45, 0, 3.2);
        }
        return;
      case 'beat':
        return this.gust(view, e.light ? 0.5 : 1);
      case 'land':
        if (e.impact > 8 || e.kind === 'hard' || e.kind === 'crash') this.puff(view.pos, Math.round(clamp(e.impact * 1.1, 6, 22)), 0.8 + e.impact * 0.1);
        return;
      case 'wall':
      case 'jump': {
        // Dust and a glint where hand or foot meets the stone, so that a wall that counts can be seen.
        const { wall, lastWall } = this.battle.player;
        const n = e.type === 'wall' ? wall?.normal : e.wall ? lastWall?.normal : null;
        if (!n) return;
        _a.copy(view.pos).addScaledVector(n, -C.wallRun.gap).setY(view.pos.y + (e.type === 'wall' ? 0.95 : 0.35));
        this.scuff(_a, n, e.type === 'wall' ? 0.45 : 0.8);
        return;
      }
      case 'foe': {
        const actor = this.opponents.actors.get(e.foe);
        if (e.what === 'return') {
          actor?.returned();
          lights.flash(_a.copy(e.foe.pos).setY(e.foe.pos.y + 0.8), e.foe.kind === 'dummy' ? GOLD : FIRE, { strength: 18, reach: 6, seconds: 0.8 });
          shocks.add(e.foe.pos, e.foe.kind === 'dummy' ? GOLD : FIRE, 1.3, 0.8);
          sparks.spray(e.foe.pos, UP, { count: 22, speed: 2.6, spread: 0.7, color: CHIPS[e.foe.kind].spark, color2: GOLD, size: 0.05, life: 1, radius: 0.55, gravity: -0.5 });
        } else if (e.what === 'die') {
          _a.copy(e.foe.pos).setY(e.foe.pos.y + e.foe.height * 0.55);
          lights.flash(_a, CHIPS[e.foe.kind].spark, { strength: 46, reach: 10, seconds: 0.5 });
          flashes.add(_a, CHIPS[e.foe.kind].spark, 2.6, 0.32, 1);
          sparks.spray(_a, UP, { count: 40, speed: 2, spread: 2.6, color: CHIPS[e.foe.kind].spark, color2: GOLD, size: 0.07, life: 1.1, radius: 0.35, gravity: 1.5 });
        }
        return;
      }
      case 'respawn':
        this.sparks.clear();
        this.dust.clear();
        this.spells.clear();
        this.aimed.clear();
        this.lights.clear();
        this.shimmer.clear();
        this.trails.clear();
        return;
    }
  }

  /** Hand or foot against a wall with this normal. */
  private scuff(at: Vector3, normal: Vector3, light: number): void {
    this.flashes.add(at, BLUE, light, 0.14, 0);
    for (let i = 0; i < 9; i++) {
      _d.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).multiplyScalar(1.8).addScaledVector(normal, 0.8 + Math.random());
      this.dust.emit(at, _d, DUST, 0.24 + Math.random() * 0.25, 0.3 + Math.random() * 0.3, 0, 3.5);
    }
  }

  /** The air that her wings throw down when they lift her: a ring below her, vapour that shoots out, and dust off a floor that is near. */
  private gust(view: View, share: number): void {
    const much = C.impact.gust * share;
    if (much <= 0) return;
    const { pos, vel } = view;
    _a.copy(pos).setY(pos.y + 0.12);
    this.ring = this.shocks.add(_a, BLUE, 2.3 * much, 0.32);
    this.lights.flash(_b.copy(pos).setY(pos.y + 0.5), BLUE, { strength: 13 * much, reach: 8, seconds: 0.26 });
    for (let i = 0; i < 22 * much; i++) {
      const a = Math.random() * Math.PI * 2;
      _d.set(Math.sin(a), 0, Math.cos(a));
      _b.copy(_a).addScaledVector(_d, 0.35 + Math.random() * 0.25);
      _d.multiplyScalar(5 + Math.random() * 5).setY(-2 - Math.random() * 4);
      // It keeps some of her own way, or she would leave it behind at once.
      _d.x += vel.x * 0.4;
      _d.z += vel.z * 0.4;
      this.dust.emit(_b, _d, VAPOUR, 0.12 + Math.random() * 0.2, 0.16 + Math.random() * 0.16, 0, 6);
    }
    const near = this.battle.world.down(_b.copy(pos).setY(pos.y + 0.3), GUST, _hit) ? 1 - _hit.distance / GUST : 0;
    if (near > 0) this.puff(_hit.point, Math.round(20 * near * much), 1.4 + 2.2 * near);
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
    const strong = (e.weight === 'heavy' ? 1.7 : e.weight === 'finisher' ? 1.45 : e.weight === 'light' ? 1 : 0.7) + e.drive * 0.4;
    if (e.weight !== 'spell') e.at.y = clamp(this.height(e.foe.pos, e.at.y), e.foe.pos.y + 0.3, e.foe.pos.y + e.foe.height - 0.1);
    _d.copy(e.dir).setY(0.35).normalize();
    // Spells bring their own light where they land.
    if (e.weight !== 'spell') this.lights.flash(e.at, chips.spark, { strength: 9 * strong, reach: 4 + 1.5 * strong, seconds: 0.12 + 0.08 * strong });
    this.flashes.add(e.at, e.weight === 'spell' ? BLUE : PALE, 0.72 * strong, 0.07 + 0.05 * strong, 1);
    this.sparks.spray(e.at, _d, { count: Math.round(15 * strong), speed: 3.4 * strong, spread: 3.2, color: chips.spark, color2: chips.spark2, size: 0.055, life: 0.42, gravity: 9 });
    this.dust.spray(e.at, _d, { count: Math.round(7 * strong), speed: 1.6, spread: 1.5, color: chips.dust, size: 0.26, life: 0.42, drag: 3.5 });
    if (e.weight === 'heavy') this.shocks.add(_a.copy(e.foe.pos), BLUE, 1.7 + e.drive * 0.9, 0.35 + e.drive * 0.1);
  }

  /** How high the blade, fist or foot is that lands the blow. */
  private height(foe: Vector3, other: number): number {
    const { fighter, position, rotation } = this.animator;
    const { swing, current } = fighter;
    if (!swing || !current) return other;
    if (isLimb(swing.hand)) return this.bone(strikingBone(swing.hand, swing.mirrored), _b).y;
    const weapons = this.weapons();
    let sum = 0;
    let n = 0;
    for (const k of [0, 1] as const) {
      if (swing.hand !== 'both' && (swing.hand === 'l') !== swing.mirrored !== (k === 0)) continue;
      n++;
      const name = k === 0 ? 'hand_l' : 'hand_r';
      const w = weapons[k];
      if (!w) {
        sum += this.bone(name, _b).y;
        continue;
      }
      // The picture is a moment behind the blow, and a blade moves far in a moment: looks where it is in the blow itself.
      fighter.trace(current.startup, this.animator.sk.b[name], w.localBase, w.localTip, _b, _d);
      for (const v of [_b, _d]) v.applyQuaternion(rotation).add(position);
      let near = Infinity;
      let y = other;
      for (let i = 2; i <= 8; i++) {
        _a.lerpVectors(_b, _d, i / 8);
        const d = Math.hypot(_a.x - foe.x, _a.z - foe.z);
        if (d < near) (near = d), (y = _a.y);
      }
      sum += y;
    }
    return n > 0 ? sum / n : other;
  }

  private shot(shot: Shot): void {
    // The flash stays on the hand, which may be on its way at a sprint.
    let hand = this.bone('hand_r', this.palm);
    if (!shot.mine) {
      let near = Infinity;
      for (const [foe, actor] of this.opponents.actors) {
        const d = foe.pos.distanceTo(shot.pos);
        if (foe.kind !== 'caster' || d >= near) continue;
        near = d;
        hand = actor.hand;
      }
    }
    this.spells.launch(shot, hand);
    const l = LIGHT[shot.kind];
    this.lights.flashOn(hand, l.halo, { strength: 16, reach: 7, seconds: 0.2 });
    this.flashes.add(hand, l.halo, shot.kind === 'ray' ? 1 : 0.75, 0.13, 1, null, hand);
    this.sparks.spray(hand, _d.copy(shot.vel).normalize(), { count: 9, speed: 3, spread: 1.7, color: l.halo, color2: l.core, size: 0.045, life: 0.25 });
  }

  private burst(shot: Shot): void {
    this.spells.land(shot);
    if (shot.travelled > shot.range || shot.age > 6) return;
    const l = LIGHT[shot.kind];
    _d.copy(shot.vel).normalize().multiplyScalar(-1).setY(0.4);
    const big = shot.blast > 0;
    this.lights.flash(_a.copy(shot.pos).addScaledVector(_d, 0.25), l.halo, LANDED[shot.kind]);
    this.flashes.add(shot.pos, l.halo, big ? 1.2 + shot.blast * 0.9 : 0.9, big ? 0.24 : 0.14, 1);
    this.sparks.spray(shot.pos, _d, { count: big ? 30 : 12, speed: big ? 1.4 : 2.2, spread: big ? 4.2 : 2, color: l.halo, color2: l.core, size: big ? 0.075 : 0.05, life: big ? 0.55 : 0.32, gravity: 6 });
    if (big) {
      this.shimmer.blast(shot.pos, shot.blast, 0.45);
      this.shocks.add(_a.copy(shot.pos), l.halo, shot.blast * 1.1, 0.32);
    }
  }

  /** `dt` is game time, `real` keeps running while a hit freezes the game. */
  update(view: View, camera: PerspectiveCamera, height: number, alpha: number, dt: number, real: number): void {
    const { battle } = this;
    const { player } = battle;
    const { fight } = player;
    const eye = camera.position;
    this.clock += dt;
    // The button came up after the beat: a small jump has a small ring.
    if (this.ring && player.light) this.ring.size = Math.min(this.ring.size, lerp(this.ring.size, 1.15 * C.impact.gust, damp(0.02, dt)));

    this.trails.update(player, view, this.weapons(), eye, dt);

    this.joining.update(this.animator.fighter.fusion, view.vel, dt);

    this.bone('hand_r', this.palm);
    // Light streams into her blades while she charges. It flies to where they are now, not to where they were when it set off.
    const weapons = this.weapons();
    weapons.forEach((d, k) => d && this.hearts[k].lerpVectors(d.base, d.tip, 0.6));
    if (player.state === 'charge' && dt > 0) {
      for (const [k, d] of weapons.entries()) {
        if (!d) continue;
        if (Math.random() > dt * (24 + 50 * fight.charge)) continue;
        _d.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize();
        const life = 0.34;
        const r = 0.5 + Math.random() * 0.35;
        const heart = this.hearts[k];
        this.sparks.emit(_b.copy(heart).addScaledVector(_d, r), _d.multiplyScalar(-r / life), Math.random() < 0.3 ? GOLD : BLUE, 0.05, life, 0, 0, heart);
      }
    }

    this.ward.left = clamp(fight.guard / Math.max(1, C.guard.strength), 0, 1);
    this.ward.update(view.pos, view.yaw, player.state === 'guard', dt);
    this.spells.update(alpha, eye, this.sparks, dt);
    for (const [kind, at] of this.spells.places()) {
      const burns = kind === 'ember' || kind === 'orb';
      this.lights.shine(at, LIGHT[kind].halo, FLYING[kind], burns ? 0.85 + 0.15 * Math.sin(this.clock * 31) : 1);
      if (burns) this.shimmer.warm(at, 0.7, 0.03);
    }
    this.aimed.update(view, camera, alpha, dt);
    if (player.state === 'charge') for (const d of this.weapons()) if (d) this.lights.shine(d.tip, BLUE, { strength: 16, reach: 7, soft: 1 }, fight.charge);
    if (player.state === 'guard') this.lights.shine(_a.copy(view.pos).setY(view.pos.y + 1), BLUE, { strength: 7, reach: 5, soft: 1.2 });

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
      this.lights.shine(actor.hand, FIRE, { strength: 18, reach: 7, soft: 0.8 }, orb.grown);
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

    this.lights.update(camera, real);
    this.flashes.update(real);
    this.shocks.update(real);
    if (this.ring && this.ring.age >= this.ring.life) this.ring = null;
    const scale = height / (2 * Math.tan((camera.fov * DEG) / 2));
    this.sparks.update(real, scale);
    this.dust.update(real, scale);
  }
}
