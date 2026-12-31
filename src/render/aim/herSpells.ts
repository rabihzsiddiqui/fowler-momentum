import { Color, Group, Matrix4, type PerspectiveCamera, type Quaternion, Vector3 } from 'three';
import { forceOf, releaseOf } from '../../anim/aim/flick';
import { LOB } from '../../anim/aim/lob';
import type { Animator } from '../../anim/animator';
import { C } from '../../config';
import { TICK } from '../../core/loop';
import { DEG, clamp, lerp } from '../../core/math';
import type { Battle } from '../../sim/combat/battle';
import type { Shot, SpellKind } from '../../sim/combat/shots';
import type { Shimmer } from '../shimmer';
import type { Sparks } from '../sparks';
import type { Flash, Shine, SpellLights } from '../spellLight';
import type { Flashes } from '../spells';
import { Beam } from './beam';
import { Bolts } from './bolts';
import { Conjured } from './conjured';
import { Eruptions } from './eruptions';
import { Fireballs } from './fireballs';
import { Held } from './held';
import { faceNear } from './marks';
import { COLOURS, OVERCHARGED } from './radiance';
import { Splashes } from './splashes';

/** Metres that a spell takes to drift from the drawn hand onto its true path. */
const JOINS = 3.5;
/** How far the light flies where a Bolt lands (m): a quick one on stone and on somebody, from no charge to a full one, a gold one, and a Ray. */
const SPLASH = { quick: 0.36, struck: 0.24, least: 0.35, full: 1.15, gold: 1.6, ray: 0.7 };

// What each of them throws on the stone around it. In her hand it is less than in Peak Fowler, because here she stands in that light herself.
const FLYING = { quick: { strength: 10, reach: 6 }, full: { strength: 24, reach: 9 }, gold: { strength: 42, reach: 12 }, ember: { strength: 16, reach: 7.5 } };
const LANDED = { quick: { strength: 17, reach: 7 }, full: { strength: 42, reach: 11 }, gold: { strength: 80, reach: 15 }, ember: { strength: 90, reach: 14, seconds: 0.55 } };
const RAY: Record<'beam' | 'mark', Flash> = { beam: { strength: 26, reach: 8, seconds: 0.32 }, mark: { strength: 42, reach: 10, seconds: 0.4 } };
const WAITING: Record<SpellKind, Shine> = { bolt: { strength: 8, reach: 6, soft: 1.2 }, ember: { strength: 11, reach: 7, soft: 1.2 }, ray: { strength: 8, reach: 6, soft: 1.2 } };
const FULL: Shine = { strength: 10, reach: 8.5, soft: 0.8 };
/** How small a charged Bolt gets in a hand that is busy with a roll or a slide. */
const TUCKED = 0.4;
const GOLDEN: Shine = { strength: 17, reach: 11, soft: 0.8 };
/** Fire lights up what is around it a little more golden than it is, or blue stone would look pink. */
const FIRELIGHT = 0xffa83f;

const mix = (a: Shine, b: Shine, t: number): Shine => ({ strength: lerp(a.strength, b.strength, t), reach: lerp(a.reach, b.reach, t), soft: lerp(a.soft ?? 0.35, b.soft ?? 0.35, t) });
/** How many of something to add this frame, for so many a second. */
const often = (rate: number, dt: number) => Math.floor(rate * dt + Math.random());

const _a = new Vector3();
const _b = new Vector3();
const _c = new Color();
const UP = new Vector3(0, 1, 0);
const _m = new Matrix4();

/** Where a shot left her hand, where it really was then, and how long the hand still holds it. */
interface Launch {
  hand: Vector3;
  start: Vector3;
  held: number;
}

/**
 * Everything that can be seen of her spells: the one in her hand, the light that streams into it for a charge, and the shots and what they
 * leave behind. Aimed or cast quickly makes no difference. All of it is the magic of Peak Fowler, see the files next to this one.
 * It only reads the game.
 */
export class HerSpells {
  readonly object = new Group();
  private readonly held = new Held();
  private readonly conjured = new Conjured();
  private readonly bolts = new Bolts(JOINS);
  private readonly fireballs = new Fireballs(C.aim.emberGravity, JOINS);
  private readonly beams = [new Beam(), new Beam()];
  private readonly splashes: Splashes;
  private readonly eruptions: Eruptions;
  private readonly launches = new Map<Shot, Launch>();
  /** Where magic gathers in her hand. */
  private readonly focus = new Vector3();
  /** How a Bolt lies on the bone of that hand. */
  private readonly lie: Quaternion;
  private readonly gleam: Required<Shine> = { strength: 0, reach: 6, soft: 1.2 };
  private clock = 0;

  constructor(
    private readonly battle: Battle,
    private readonly animator: Animator,
    private readonly lights: SpellLights,
    private readonly sparks: Sparks,
    private readonly flashes: Flashes,
    private readonly shimmer: Shimmer,
  ) {
    this.lie = animator.aimBody.lie;
    this.splashes = new Splashes(battle.world);
    this.eruptions = new Eruptions(battle.world);
    this.object.add(this.held.group, this.conjured.mesh, this.bolts.mesh, this.fireballs.mesh, ...this.beams.map((b) => b.mesh), this.splashes.group, this.eruptions.group);
  }

  clear(): void {
    this.launches.clear();
    this.bolts.clear();
    this.fireballs.clear();
  }

  /** The one in her hand. */
  private get spell(): SpellKind {
    const { aiming, cast, spell } = this.battle.player.fight;
    return aiming.on || !cast ? spell : cast.spell;
  }

  /** The hand as it is drawn. */
  private hand(): Vector3 {
    const { rig, sk, aimBody, aims } = this.animator;
    const bone = rig.bones[sk.b.hand_l];
    bone.updateWorldMatrix(true, false);
    return this.focus.copy(aims ? aimBody.focus : aimBody.heart(this.spell, _b)).applyMatrix4(bone.matrixWorld);
  }

  /** The rules let go at once. The picture waits until the hand is out there. */
  launch(shot: Shot): void {
    const { charge, gold, aimed } = shot.magic!;
    const force = forceOf(charge, gold);
    this.launches.set(shot, { hand: this.hand().clone(), start: shot.pos.clone(), held: !aimed ? 0 : shot.kind === 'ember' ? LOB.release : force === 'quick' ? 0 : releaseOf(force) });
  }

  /** A place next to one that was struck, for a light that must not sit in the stone. */
  private clearOf(at: Vector3, from: Vector3): Vector3 {
    return at.clone().addScaledVector(faceNear(at, this.battle.world)?.normal ?? UP, 0.45).add(_b.subVectors(from, at).setLength(0.35));
  }

  land(shot: Shot): void {
    const { charge, gold } = shot.magic!;
    const { pos } = shot;
    this.launches.delete(shot);
    if (shot.kind === 'ember') {
      this.eruptions.burst(pos, shot.blast);
      this.shimmer.blast(pos, shot.blast * 1.2, 0.4);
      this.flashes.add(pos, COLOURS.ember, shot.blast * 1.3, 0.3, 0);
      this.lights.flash(this.clearOf(pos, _a.copy(pos).add(UP)), 0xff7a2c, LANDED.ember);
      return;
    }
    // One that only got too far fades without a mark.
    if (shot.travelled > shot.range) return;
    const body = shot.struck !== null;
    const from = _a.copy(shot.vel).normalize().multiplyScalar(-2).add(pos).clone();
    const color = gold ? OVERCHARGED : COLOURS.bolt;
    const { strength, reach } = gold ? LANDED.gold : mix(LANDED.quick, LANDED.full, charge);
    this.bolts.land(pos);
    this.lights.flash(body ? pos : this.clearOf(pos, from), color, { strength: strength * (body ? 0.5 : 1), reach, seconds: 0.26 + 0.22 * (gold ? 1.3 : charge) });
    if (!charge) {
      this.splashes.burst(pos, from, body ? SPLASH.struck : SPLASH.quick, color, body, { quick: true });
      this.sparks.spray(pos, UP, { count: 3, speed: 0, spread: 2.4, color, size: 0.06, life: 0.4, gravity: 3, drag: 1 });
      return;
    }
    this.splashes.burst(pos, from, gold ? SPLASH.gold : lerp(SPLASH.least, SPLASH.full, charge), color, body);
    if (gold) {
      this.sparks.spray(pos, UP, { count: 45, speed: 0, spread: 9, color, size: 0.13, life: 0.6, gravity: 5, drag: 1, radius: 0.2 });
      this.flashes.add(pos, OVERCHARGED, 2.4, 0.3, 0);
    } else this.sparks.spray(pos, UP, { count: Math.round(6 + 16 * charge), speed: 0, spread: 3 + 3 * charge, color, size: 0.09, life: 0.75, gravity: 3, drag: 1 });
  }

  /** A ray is there at once. */
  strike(start: Vector3, to: Vector3, body: boolean, wall: boolean): void {
    const from = this.hand().clone();
    const mark = body || wall ? this.clearOf(to, start) : to;
    this.lights.flash(from, COLOURS.ray, RAY.beam, mark);
    this.beams.reduce((a, b) => (b.idle > a.idle ? b : a)).show(from, to);
    if (!body && !wall) return;
    this.lights.flash(mark, COLOURS.ray, RAY.mark);
    this.splashes.burst(to, from, SPLASH.ray, COLOURS.ray, body, { spills: false });
    this.sparks.spray(to, _a.subVectors(from, to).normalize(), { count: 12, speed: 1.5, spread: 4.5, color: COLOURS.ray, size: 0.08, life: 0.4, gravity: 2, drag: 1 });
  }

  /** Call after everybody has been posed and the camera is in place. */
  update(camera: PerspectiveCamera, alpha: number, dt: number): void {
    this.clock += dt;
    this.inHand(camera, dt);
    this.fly(alpha, dt);
    for (const b of this.beams) b.update(dt);
    this.splashes.update(dt);
    this.eruptions.update(dt);
    this.eruptions.waver(this.shimmer);
    this.fireballs.waver(this.shimmer);
  }

  private inHand(camera: PerspectiveCamera, dt: number): void {
    const { aimBody, aims } = this.animator;
    const { aiming, cast } = this.battle.player.fight;
    const { spell, held, conjured } = this;
    const quick = !aiming.on && cast?.released === false;
    const on = aiming.on || quick || aiming.carries || (aims && spell === 'ember' && aimBody.lobbing);
    const at = this.hand();
    const bolt = spell === 'bolt';
    const { charge, over } = bolt ? aimBody.palm.load : aiming;
    if (bolt) {
      const { rig, sk } = this.animator;
      conjured.mesh.position.copy(at);
      conjured.mesh.quaternion.setFromRotationMatrix(_m.extractRotation(rig.bones[sk.b.hand_l].matrixWorld)).multiply(this.lie);
    }
    const { palm } = aimBody;
    // The light of one that was only tapped stays until the hand has let go of all of it.
    conjured.update({ held: bolt && (on || (!aims && (palm.star > 0.02 || palm.closing > 0))), quick, ...palm.load, closing: palm.closing, star: palm.star, gilt: palm.gilt, recoil: palm.recoil }, dt);
    // While a roll or a slide needs that hand, what she has charged waits small in her palm.
    const size = bolt && aiming.carries ? lerp(TUCKED, 1, this.animator.fighter.lifted) : 1;
    conjured.mesh.scale.multiplyScalar(size);
    conjured.glow *= size;
    if (!bolt) {
      held.group.position.copy(at);
      const span = 2 * Math.tan((camera.fov * DEG) / 2) * camera.position.distanceTo(at);
      const ready = spell === 'ray' && !quick ? clamp(1 - aiming.cooldown / Math.max(C.aim.rayEvery, 1e-3), 0, 1) : 1;
      held.update(on, { spell, ready, lit: aims && spell === 'ember' ? aimBody.held : 1, span, quick }, dt);
      if (on) held.flame.waver(this.shimmer);
    } else held.group.visible = false;

    // A little light while it waits there, and much more as it is charged.
    const { gleam } = this;
    const goal = over >= 1 ? GOLDEN : charge > 0 ? mix(WAITING[spell], FULL, charge) : WAITING[spell];
    const soon = 1 - Math.exp(-dt * 14);
    gleam.strength += (goal.strength * (on ? Math.min(1.2, bolt ? conjured.glow : held.glow * 2.4) : 0) - gleam.strength) * soon;
    gleam.reach += (goal.reach - gleam.reach) * soon;
    gleam.soft += (goal.soft! - gleam.soft) * soon;
    if (gleam.strength < 0.1) return;
    const restless = spell === 'ember' ? 1 : charge;
    const alive = 1 + restless * (0.07 * Math.sin(this.clock * 19) + 0.05 * Math.sin(this.clock * 31)) + (1 - restless) * 0.05 * Math.sin(this.clock * 2.3);
    this.lights.shine(at, spell === 'ember' ? FIRELIGHT : _c.copy(bolt ? conjured.shine : held.shine), gleam, alive);
  }

  private fly(alpha: number, dt: number): void {
    for (const [shot, launch] of this.launches) {
      if (shot.dead) {
        this.launches.delete(shot);
        continue;
      }
      const place = new Vector3().lerpVectors(shot.prev, shot.pos, alpha);
      const holding = launch.held > 0;
      launch.held -= dt;
      if (holding) {
        launch.hand.copy(this.hand());
        launch.start.copy(place);
        if (launch.held > 0) continue;
      }
      const { charge, gold, size } = shot.magic!;
      const joined = Math.min(1, place.distanceTo(launch.start) / JOINS);
      // Her hand would be bleached by a spell that has only just left it.
      const much = 0.35 + 0.65 * Math.min(1, joined * 3);
      if (shot.kind === 'ember') {
        const speed = shot.vel.clone();
        speed.y += shot.gravity * TICK * (1 - alpha);
        const radius = 0.06 * (0.8 + (1.4 * size) / 0.12) * (0.45 + 0.55 * joined);
        this.lights.shine(this.fireballs.show(shot.id, { place, speed, start: launch.start, aside: launch.hand.clone().sub(launch.start), age: -launch.held, radius, heat: 0 }), COLOURS.ember, FLYING.ember, much);
        continue;
      }
      const seen = this.bolts.show(shot.id, { place, start: launch.start, hand: launch.hand, velocity: shot.vel, size: 0.6 + size * 7, charge, over: gold });
      if (gold && joined > 0.3) for (let i = often(240, dt); i > 0; i--) {
        _a.copy(shot.vel).multiplyScalar(-Math.random() * TICK).add(seen);
        this.sparks.emit(_a, _b.randomDirection().multiplyScalar(1.1), OVERCHARGED, 0.05, 0.45, 1);
      }
      this.lights.shine(seen, gold ? OVERCHARGED : COLOURS.bolt, gold ? FLYING.gold : mix(FLYING.quick, FLYING.full, charge), much);
    }
    this.bolts.update(dt);
    this.fireballs.fall = C.aim.emberGravity;
    this.fireballs.update(dt);
  }
}
