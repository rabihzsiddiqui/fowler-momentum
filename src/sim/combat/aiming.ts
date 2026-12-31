import { Vector3 } from 'three';
import { C } from '../../config';
import { RayHit } from '../../physics/colliders';
import type { CollisionWorld } from '../../physics/world';
import type { Character } from '../character';
import type { Battle } from './battle';
import type { Foe } from './foe';
import type { SpellKind } from './shots';

/** A bolt is let go charged from here. Less than that is still the tap of a quick one. */
const LEAST = 0.25;
/** Another spell is ready this long after she changed to it (s). */
const CHANGE = 0.15;
/** Her hand while she aims: to her right, up, forward. */
const HAND = { right: 0.16, up: 1.42, forward: 0.62 };
/** The line of the camera counts from this far past her, so nothing behind her or next to her is aimed at (m). */
export const PAST = 0.45;
/** Steps in which the way of an ember is followed (s). */
const STEP = 1 / 60;

const _hit = new RayHit();
const _a = new Vector3();
const _b = new Vector3();
const _hand = new Vector3();
const UP = new Vector3(0, 1, 0);

/**
 * The aim mode: she raises her hand and fires the spells of Peak Fowler with its numbers. Bolts come as fast as the
 * button, or charge while it is held and turn to gold. Embers burst, and throw her when they burst next to her.
 * The ray is there at once.
 *
 * The rules are those of `useSpell` in Peak Fowler. There the player looks out of her eyes and here over her shoulder, so every
 * spell flies from her hand to what the crosshair is on.
 */
export class Aiming {
  on = false;
  /** Seconds since she raised her hand. */
  time = 0;
  /** Seconds the cast button has been down. */
  pressed = 0;
  /** 0 to 1, and how far she has gone past that. At 1 the bolt is gold. */
  charge = 0;
  over = 0;
  /** Seconds until the next one. */
  cooldown = 0;
  /** The whole of it, to show how much is left. */
  pause = 1;
  /** What the crosshair is on. */
  foe: Foe | null = null;
  readonly point = new Vector3();
  /** Where the line of the camera begins to count, and its direction. */
  readonly from = new Vector3();
  readonly look = new Vector3(0, 0, 1);
  private queued = false;
  /** The attack button is still down from aiming. It must not start a heavy strike then. */
  stale = false;

  constructor(private readonly battle: Battle | null) {}

  reset(): void {
    this.on = this.stale = false;
    this.pressed = this.cooldown = 0;
    this.lower();
  }

  private lower(): void {
    this.on = this.queued = false;
    this.charge = this.over = this.time = 0;
    this.foe = null;
  }

  /** The button is down and may still become a hold, so a quick cast has to wait. */
  get undecided(): boolean {
    return this.pressed > 0 && this.pressed < C.aim.hold;
  }

  /** `free`: her hands are. */
  tick(c: Character, free: boolean, dt: number): void {
    const { intent } = c;
    const was = this.on;
    this.pressed = intent.castHeld ? this.pressed + dt : 0;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!intent.attackHeld) this.stale = false;
    // The second button says it clearly, so nobody has to wait for the first one.
    this.on = free && this.pressed > 0 && (was || this.pressed >= C.aim.hold || intent.attack);
    if (this.on !== was) c.events.push({ type: 'aim', on: this.on });
    if (!this.on) {
      if (was) {
        this.stale = intent.attackHeld;
        this.lower();
      }
      return;
    }
    this.time += dt;
    this.sight(c);
    this.fire(c, dt);
  }

  /** She took another spell in her hand. */
  change(): void {
    this.charge = this.over = 0;
    this.queued = false;
    this.cooldown = Math.max(this.cooldown, CHANGE);
  }

  private fire(c: Character, dt: number): void {
    const a = C.aim;
    const { intent } = c;
    const { spell } = c.fight;
    const ready = this.cooldown <= 0;
    if (spell !== 'bolt') {
      if (!ready || !(intent.attackHeld || intent.attack)) return;
      this.release(c, spell, 0, false);
      return this.wait(spell === 'ember' ? a.emberEvery : a.rayEvery);
    }
    // A press always gives a quick one, even if it is over before the last one is done.
    if (intent.attack) this.queued = true;
    if (intent.attackHeld && !this.queued && ready) this.build(c, dt);
    let charge = 0;
    let gold = false;
    if (!intent.attackHeld) {
      if (this.charge >= LEAST) {
        charge = this.charge;
        gold = this.over >= 1;
      }
      this.charge = this.over = 0;
    }
    if (!ready || !(this.queued || charge > 0)) return;
    this.queued = false;
    this.release(c, 'bolt', charge, gold);
    this.wait(a.boltEvery);
  }

  private wait(seconds: number): void {
    this.cooldown = this.pause = seconds;
  }

  private build(c: Character, dt: number): void {
    const { charge, overcharge } = C.aim;
    if (this.charge >= 1 && this.over < 1) {
      this.over = Math.min(1, this.over + dt / Math.max(overcharge, 1e-3));
      if (this.over >= 1) c.events.push({ type: 'gold' });
    }
    this.charge = Math.min(1, this.charge + dt / Math.max(charge, 1e-3));
  }

  private release(c: Character, spell: SpellKind, charge: number, gold: boolean): void {
    c.fight.sinceFight = 0;
    c.events.push({ type: 'fire', spell, charge, gold });
    const { battle } = this;
    if (!battle) return;
    const hand = this.hand(c, _hand);
    battle.inFront(c.pos, hand);
    if (spell === 'bolt') battle.bolt(hand, this.way(hand, _a), charge, gold, gold ? this.prey(c) : null);
    else if (spell === 'ember') battle.ember(hand, this.lob(battle, hand, _a));
    else battle.ray(hand, this.way(hand, _a));
  }

  private hand(c: Character, out: Vector3): Vector3 {
    const s = Math.sin(c.yaw);
    const k = Math.cos(c.yaw);
    return out.set(s * HAND.forward - k * HAND.right, HAND.up, k * HAND.forward + s * HAND.right).add(c.pos);
  }

  /** From her hand to what the crosshair is on. Right in front of her face that would be sideways, so then it is just forward. */
  private way(hand: Vector3, out: Vector3): Vector3 {
    out.subVectors(this.point, hand);
    if (out.dot(this.look) < 0.5) out.copy(this.look);
    return out.normalize();
  }

  /** Follows the line of the camera to the first thing on it. */
  private sight(c: Character): void {
    const { from, look, point } = this;
    const { eye } = c.intent;
    if (c.intent.look.lengthSq() > 0.5) {
      look.copy(c.intent.look).normalize();
      from.copy(eye).addScaledVector(look, Math.max(0, _b.set(c.pos.x, c.pos.y + HAND.up, c.pos.z).sub(eye).dot(look)) + PAST);
    } else {
      look.set(Math.sin(c.intent.lookYaw), 0, Math.cos(c.intent.lookYaw));
      from.set(c.pos.x, c.pos.y + HAND.up, c.pos.z);
    }
    const { far, foe } = first(c.world, c.fight.foes, from, look, C.aim.range, 0);
    this.foe = foe;
    point.copy(from).addScaledVector(look, far);
  }

  /** How to throw an ember from her hand, so that it lands where one from her eyes would. That arc is the one of the crosshair. */
  private lob(battle: Battle, hand: Vector3, out: Vector3): Vector3 {
    const { emberSpeed, emberLift, emberGravity, emberLife } = C.aim;
    const at = this.from.clone();
    const vel = out.copy(this.look).multiplyScalar(emberSpeed);
    vel.y += emberLift;
    let time = 0;
    for (let done = false; !done && time < emberLife; ) {
      _b.copy(vel).addScaledVector(UP, -emberGravity * STEP * 0.5);
      const step = _b.length() * STEP;
      const { far, foe } = first(battle.world, battle.foes, at, _b.normalize(), step, 0.12);
      done = far < step || foe !== null;
      at.addScaledVector(_b, far);
      time += STEP * (far / step);
      vel.y -= emberGravity * STEP;
    }
    time = Math.max(time, 0.05);
    out.subVectors(at, hand).multiplyScalar(1 / time);
    out.y += (emberGravity * time) / 2;
    return out;
  }

  /** Whoever is closest to the line of aim, if anybody is near enough to it to draw a gold bolt. */
  private prey(c: Character): Foe | null {
    let best: Foe | null = null;
    let least: number = C.aim.goldCone;
    for (const f of c.fight.foes) {
      if (!f.up) continue;
      const away = _b.copy(f.pos).setY(f.pos.y + f.height * 0.6).sub(this.from).length();
      const off = _b.angleTo(this.look) - Math.asin(Math.min(1, f.radius / Math.max(away, 1e-3)));
      if (off >= least || away > C.aim.range || c.world.raycast(this.from, _b.multiplyScalar(1 / Math.max(away, 1e-6)), away, _hit)) continue;
      least = off;
      best = f;
    }
    return best;
  }
}

/** The first thing on a line of `max` metres: how far away it is, and who, if it is somebody. */
export function first(world: CollisionWorld, foes: readonly Foe[], from: Vector3, dir: Vector3, max: number, size: number): { far: number; foe: Foe | null } {
  let far = world.raycast(from, dir, max, _hit) ? _hit.distance : max;
  let foe: Foe | null = null;
  for (const f of foes) {
    if (!f.up) continue;
    const t = meets(from, dir, f, size);
    if (t === null || t >= far) continue;
    far = t;
    foe = f;
  }
  return { far, foe };
}

/** How far along a line it goes into an upright body, or null if it goes past. */
function meets(from: Vector3, dir: Vector3, f: Foe, size: number): number | null {
  const r = f.radius + size;
  const x = from.x - f.pos.x;
  const z = from.z - f.pos.z;
  const a = dir.x * dir.x + dir.z * dir.z;
  const b = x * dir.x + z * dir.z;
  const c = x * x + z * z - r * r;
  let near = -Infinity;
  let end = Infinity;
  if (a < 1e-9) {
    if (c > 0) return null;
  } else {
    const root = b * b - a * c;
    if (root < 0) return null;
    near = (-b - Math.sqrt(root)) / a;
    end = (-b + Math.sqrt(root)) / a;
  }
  // Between the ground and the top of the head.
  const low = f.pos.y - size - from.y;
  const high = f.pos.y + f.height + size - from.y;
  if (Math.abs(dir.y) < 1e-9) {
    if (low > 0 || high < 0) return null;
  } else {
    near = Math.max(near, Math.min(low / dir.y, high / dir.y));
    end = Math.min(end, Math.max(low / dir.y, high / dir.y));
  }
  return end < Math.max(near, 0) ? null : Math.max(near, 0);
}
