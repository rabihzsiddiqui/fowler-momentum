import { Vector3 } from 'three';
import { C } from '../../config';
import { clamp } from '../../core/math';
import { RayHit } from '../../physics/colliders';
import type { CollisionWorld } from '../../physics/world';
import type { Foe } from './foe';

export type SpellKind = 'bolt' | 'ember' | 'ray';
export type ShotKind = SpellKind | 'orb';
export const SPELLS: readonly SpellKind[] = ['bolt', 'ember', 'ray'];

/** Something solid enough to be hit by a shot. */
export interface Body {
  pos: Vector3;
  radius: number;
  height: number;
}

/** What an aimed spell has on top of the others. */
export interface Aimed {
  /** 0 for a quick bolt. */
  charge: number;
  gold: boolean;
  /** Radius of the light (m). */
  size: number;
  /** A gold bolt bends towards them. */
  prey: Foe | null;
}

let count = 0;
const _dir = new Vector3();
const _hit = new RayHit();

/** A spell in flight. It takes time to arrive, nothing hits at once. */
export class Shot {
  readonly id = ++count;
  readonly prev = new Vector3();
  age = 0;
  travelled = 0;
  dead = false;
  /** Who it ended on. */
  struck: Body | null = null;

  constructor(
    readonly kind: ShotKind,
    /** True for Kestrel's own spells. */
    readonly mine: boolean,
    readonly pos: Vector3,
    readonly vel: Vector3,
    readonly gravity: number,
    readonly damage: number,
    readonly knock: number,
    readonly radius: number,
    /** Hits everything within this distance of where it lands, 0 for a direct hit only. */
    readonly blast: number,
    /** Fades after so many metres. */
    readonly range = C.cast.range,
    /** Only when she aimed it. */
    readonly aimed: Aimed | null = null,
  ) {
    this.prev.copy(pos);
  }

  /** Moves for one tick. Returns true when it met something solid. */
  fly(world: CollisionWorld, dt: number): boolean {
    this.prev.copy(this.pos);
    this.age += dt;
    this.vel.y -= this.gravity * dt * 0.5;
    this.pos.addScaledVector(this.vel, dt);
    this.vel.y -= this.gravity * dt * 0.5;
    const step = _dir.subVectors(this.pos, this.prev).length();
    this.travelled += step;
    if (step < 1e-6) return false;
    _dir.multiplyScalar(1 / step);
    if (world.raycast(this.prev, _dir, step + this.radius * 0.5, _hit)) {
      this.pos.copy(_hit.point).addScaledVector(_hit.normal, 0.03);
      return true;
    }
    return false;
  }

  /** True when this tick's path touched an upright body. */
  touches(b: Body): boolean {
    const r = this.radius + b.radius;
    const dx = this.pos.x - this.prev.x;
    const dz = this.pos.z - this.prev.z;
    const len = dx * dx + dz * dz;
    const t = len < 1e-9 ? 0 : clamp(((b.pos.x - this.prev.x) * dx + (b.pos.z - this.prev.z) * dz) / len, 0, 1);
    if (Math.hypot(this.prev.x + dx * t - b.pos.x, this.prev.z + dz * t - b.pos.z) > r) return false;
    const y = this.prev.y + (this.pos.y - this.prev.y) * t - b.pos.y;
    return y > -this.radius && y < b.height + this.radius;
  }
}

/** Velocity that lands a lobbed shot on `to` after flying the flat distance at `speed`. */
export function lob(from: Vector3, to: Vector3, speed: number, gravity: number, out: Vector3): Vector3 {
  out.subVectors(to, from);
  const flat = Math.hypot(out.x, out.z);
  const t = Math.max(0.12, flat / speed);
  return out.set(out.x / t, out.y / t + (gravity * t) / 2, out.z / t);
}

/** Shot settings for each of Kestrel's spells. */
export function spellStats(kind: SpellKind): { speed: number; damage: number; knock: number; radius: number; blast: number } {
  const c = C.cast;
  if (kind === 'bolt') return { speed: c.boltSpeed, damage: c.boltDamage, knock: c.boltKnock, radius: 0.16, blast: 0 };
  if (kind === 'ember') return { speed: c.emberSpeed, damage: c.emberDamage, knock: c.emberKnock, radius: 0.18, blast: c.emberBlast };
  return { speed: c.raySpeed, damage: c.rayDamage, knock: c.rayKnock, radius: 0.08, blast: 0 };
}
