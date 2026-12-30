import { Vector3 } from 'three';
import { C } from '../../config';
import { Spring, UP, angleTo, approach, clamp, lerp, yawOf } from '../../core/math';
import { RayHit } from '../../physics/colliders';
import type { Battle } from './battle';

export type FoeKind = 'dummy' | 'brute' | 'caster';
export type FoeState = 'idle' | 'move' | 'windup' | 'strike' | 'recover' | 'stun' | 'down' | 'rise';

const SIZE: Record<FoeKind, { radius: number; height: number }> = {
  dummy: { radius: 0.34, height: 1.75 },
  brute: { radius: 0.52, height: 2.3 },
  caster: { radius: 0.34, height: 1.85 },
};

const _to = new Vector3();
const _o = new Vector3();
const _hit = new RayHit();
let count = 0;

/** One opponent. Every attack has a wind-up long enough to be read. */
export class Foe {
  readonly id = ++count;
  readonly radius: number;
  readonly height: number;
  readonly pos = new Vector3();
  readonly prevPos = new Vector3();
  readonly vel = new Vector3();
  prevYaw = 0;
  private readonly facing = new Spring();
  state: FoeState = 'idle';
  time = 0;
  health = 1;
  max = 1;
  /** Seconds until the next attack may start. */
  wait = 0;
  /** Where the current attack will land. */
  readonly aim = new Vector3();
  /** Last hit it took, for the animation: direction of the push and a counter. */
  readonly hit = { dir: new Vector3(0, 0, 1), at: new Vector3(), power: 0, count: 0 };
  private around: 1 | -1 = 1;
  private seed: number;
  private quiet = 0;

  constructor(
    readonly kind: FoeKind,
    readonly home: Vector3,
    readonly homeYaw: number,
  ) {
    this.radius = SIZE[kind].radius;
    this.height = SIZE[kind].height;
    this.seed = 97 + this.id * 7919;
    this.reset();
  }

  get yaw(): number {
    return this.facing.x;
  }
  get dead(): boolean {
    return this.health <= 0;
  }
  /** Can be hit and locked on to. */
  get up(): boolean {
    return !this.dead && this.state !== 'down';
  }
  get speed(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  reset(): void {
    this.pos.copy(this.home);
    this.prevPos.copy(this.home);
    this.vel.set(0, 0, 0);
    this.facing.set(this.homeYaw);
    this.prevYaw = this.homeYaw;
    this.heal();
    this.wait = 1;
    this.go('idle');
  }

  private heal(): void {
    this.max = this.kind === 'dummy' ? C.dummy.health : this.kind === 'brute' ? C.brute.health : C.caster.health;
    this.health = this.max;
  }

  /** Same numbers on every run, so tests can rely on them. */
  private random(): number {
    this.seed = (this.seed * 48271) % 2147483647;
    return this.seed / 2147483647;
  }

  go(next: FoeState): void {
    this.state = next;
    this.time = 0;
  }

  /** Takes a blow. `dir` is flat and points away from the attacker. */
  take(battle: Battle, damage: number, dir: Vector3, knock: number, at: Vector3, breaks: boolean): void {
    this.health = Math.max(0, this.health - damage);
    this.hit.dir.copy(dir);
    this.hit.at.copy(at);
    this.hit.power = knock;
    this.hit.count++;
    this.quiet = 0;
    const down = this.dead || knock >= C.enemy.knockdown;
    // The brute shrugs off quick strikes once its slam is under way. Finishers and heavies still stop it.
    const braced = this.kind === 'brute' && (this.state === 'windup' || this.state === 'strike') && !breaks;
    if (braced && !down) return;
    this.vel.addScaledVector(dir, knock).clampLength(0, 16);
    if (down) {
      this.go('down');
      battle.events.push({ type: 'foe', foe: this, what: this.dead ? 'die' : 'down' });
    } else {
      this.go('stun');
    }
  }

  face(yaw: number, halflife: number, dt: number): void {
    this.facing.update(this.yaw + angleTo(this.yaw, yaw), halflife, dt);
  }

  tick(battle: Battle, dt: number): void {
    this.prevPos.copy(this.pos);
    this.prevYaw = this.yaw;
    this.time += dt;
    this.quiet += dt;
    const her = battle.player;
    _to.subVectors(her.pos, this.pos).setY(0);
    const far = _to.length();
    const towards = yawOf(_to.x, _to.z);
    const awake = this.kind !== 'dummy' && !her.fight.beaten && Math.abs(her.pos.y - this.pos.y) < 2.5 && far < (this.kind === 'brute' ? C.brute.sight : C.caster.sight);
    if (this.state !== 'windup' && this.state !== 'strike') this.wait = Math.max(0, this.wait - dt);

    switch (this.state) {
      case 'idle':
      case 'move':
        if (this.kind === 'dummy') this.standBack(dt);
        else if (awake) this.approach(battle, far, towards, dt);
        else this.walkHome(dt);
        break;
      case 'windup': {
        const cfg = this.kind === 'brute' ? C.brute : C.caster;
        this.brake(dt, 14);
        const u = this.time / cfg.windup;
        // Follows her at first, then commits to a spot. That is the moment to move.
        if (u < 0.62) {
          this.face(towards, 0.09, dt);
          this.markTarget(battle);
        } else {
          this.face(this.yaw, 0.09, dt);
        }
        if (u >= 1) {
          this.go('strike');
          battle.events.push({ type: 'foe', foe: this, what: 'strike' });
        }
        break;
      }
      case 'strike':
        this.brake(dt, 20);
        if (this.kind === 'caster') {
          battle.throwOrb(this);
          this.go('recover');
        } else if (this.time >= C.brute.strike) {
          battle.slam(this);
          this.go('recover');
        }
        break;
      case 'recover': {
        const cfg = this.kind === 'brute' ? C.brute : C.caster;
        this.brake(dt, 20);
        if (this.time >= cfg.recovery) this.rest();
        break;
      }
      case 'stun':
        this.brake(dt, C.enemy.friction);
        this.face(towards, 0.16, dt);
        if (this.time >= C.enemy.stun && this.speed < 0.4) this.rest();
        break;
      case 'down':
        this.brake(dt, C.enemy.friction * 0.55);
        if (this.dead) {
          if (this.time >= (this.kind === 'dummy' ? C.dummy.reset : C.enemy.respawn)) {
            this.heal();
            if (this.kind !== 'dummy') {
              this.reset();
              battle.events.push({ type: 'foe', foe: this, what: 'return' });
            } else this.go('rise');
          }
        } else if (this.time >= C.enemy.down) this.go('rise');
        break;
      case 'rise':
        this.brake(dt, 30);
        if (this.time >= C.enemy.rise) this.rest();
        break;
    }
    this.step(battle, dt);
  }

  private rest(): void {
    const aggression = this.kind === 'brute' ? C.brute.aggression : C.caster.aggression;
    this.wait = lerp(C.enemy.patient, C.enemy.eager, aggression) * lerp(0.75, 1.25, this.random());
    this.around = this.random() < 0.5 ? 1 : -1;
    this.go('idle');
  }

  /** The spot where she will be, as far as the attacker can tell. */
  private markTarget(battle: Battle): void {
    const her = battle.player;
    if (this.kind === 'brute') {
      const reach = Math.min(C.brute.range, Math.max(this.radius + 0.7, _to.length()));
      this.aim.copy(this.pos).addScaledVector(_o.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), reach);
      this.aim.y = this.pos.y;
    } else {
      this.aim.copy(her.pos).addScaledVector(her.vel, 0.12);
      this.aim.y = her.pos.y + 0.5;
    }
  }

  private approach(battle: Battle, far: number, towards: number, dt: number): void {
    const out = _o.set(Math.sin(towards), 0, Math.cos(towards));
    if (this.kind === 'brute') {
      this.face(towards, 0.14, dt);
      if (far > C.brute.range * 0.92) this.drive(out, C.brute.speed, 12, dt);
      else {
        this.drive(out, 0, 16, dt);
        if (this.wait <= 0 && battle.mayAttack(this)) return this.attack(battle);
      }
    } else {
      this.face(towards, 0.1, dt);
      const cfg = C.caster;
      let push = 0;
      if (far < cfg.near) push = -1;
      else if (far > cfg.far) push = 1;
      // Circles while it waits, so it is never a standing target for long.
      const side = this.wait > 0.35 && push === 0 ? 0.55 * this.around : 0;
      out.set(out.x * push + out.z * side, 0, out.z * push - out.x * side);
      const len = out.length();
      if (len > 0) out.multiplyScalar(1 / len);
      this.drive(out, cfg.speed * Math.min(1, len), 14, dt);
      if (this.wait <= 0 && far > cfg.near * 0.55 && battle.mayAttack(this)) return this.attack(battle);
    }
    this.state = this.speed > 0.25 ? 'move' : 'idle';
  }

  private attack(battle: Battle): void {
    this.go('windup');
    this.markTarget(battle);
    battle.events.push({ type: 'foe', foe: this, what: 'windup' });
  }

  private walkHome(dt: number): void {
    _o.subVectors(this.home, this.pos).setY(0);
    const d = _o.length();
    if (d < 0.4) {
      this.drive(_o, 0, 12, dt);
      this.face(this.homeYaw, 0.2, dt);
    } else {
      _o.multiplyScalar(1 / d);
      this.face(yawOf(_o.x, _o.z), 0.16, dt);
      this.drive(_o, this.kind === 'brute' ? C.brute.speed : C.caster.speed * 0.7, 10, dt);
    }
    this.state = this.speed > 0.25 ? 'move' : 'idle';
  }

  /** A dummy glides back onto its mark once nobody has touched it for a while. */
  private standBack(dt: number): void {
    _o.subVectors(this.home, this.pos).setY(0);
    const d = _o.length();
    if (this.quiet < 3 || d < 0.02) this.drive(_o, 0, C.enemy.friction, dt);
    else this.drive(_o.multiplyScalar(1 / d), Math.min(1.1, d * 3), 4, dt);
    this.face(this.homeYaw, 0.35, dt);
  }

  private drive(dir: Vector3, speed: number, accel: number, dt: number): void {
    const dx = dir.x * speed - this.vel.x;
    const dz = dir.z * speed - this.vel.z;
    const d = Math.hypot(dx, dz);
    const k = d < 1e-6 ? 0 : Math.min(1, (accel * dt) / d);
    this.vel.x += dx * k;
    this.vel.z += dz * k;
  }

  /** Knocked bodies slide and come to rest, they never jump to a new place. */
  private brake(dt: number, friction: number): void {
    const s = this.speed;
    if (s < 1e-6) return;
    const k = approach(s, 0, friction * dt) / s;
    this.vel.x *= k;
    this.vel.z *= k;
  }

  private step(battle: Battle, dt: number): void {
    this.pos.addScaledVector(this.vel, dt);
    battle.keepInside(this);
    _o.copy(this.pos).addScaledVector(UP, 0.4);
    for (let i = 0; i < 3; i++) {
      let moved = false;
      battle.world.capsuleContacts(_o, this.height - 0.4, this.radius, (c) => {
        _to.copy(c.normal).setY(0);
        const flat = _to.length();
        if (flat < 0.05) return;
        _to.multiplyScalar(1 / flat);
        this.pos.addScaledVector(_to, c.depth);
        const into = this.vel.dot(_to);
        if (into < 0) this.vel.addScaledVector(_to, -into);
        moved = true;
      });
      if (!moved) break;
      _o.copy(this.pos).addScaledVector(UP, 0.4);
    }
    _o.copy(this.pos).addScaledVector(UP, 0.6);
    if (battle.world.down(_o, 3, _hit)) this.pos.y = _hit.point.y;
  }

  /** 0 to 1 through the current wind-up. */
  get warning(): number {
    if (this.state !== 'windup') return this.state === 'strike' ? 1 : 0;
    return clamp(this.time / (this.kind === 'brute' ? C.brute.windup : C.caster.windup), 0, 1);
  }
}
