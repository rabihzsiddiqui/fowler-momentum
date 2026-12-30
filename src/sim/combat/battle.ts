import { Vector3 } from 'three';
import { C } from '../../config';
import { DEG, angleTo, clamp, lerp, yawOf } from '../../core/math';
import { RayHit } from '../../physics/colliders';
import type { CollisionWorld } from '../../physics/world';
import { Character } from '../character';
import type { HitWeight, SimEvent } from '../events';
import { Foe, type FoeKind } from './foe';
import { Shot, type SpellKind, lob, spellStats } from './shots';
import { type Strike, diveReach, impact } from './strikes';

const _to = new Vector3();
const _at = new Vector3();
const _p = new Vector3();
const _hit = new RayHit();

/** A round open space that foes never leave. */
export interface Ring {
  x: number;
  y: number;
  z: number;
  radius: number;
}

/** Where a spell leaves her right hand: left, up, forward. */
const HAND = new Vector3(-0.2, 1.22, 0.55);

/** Kestrel, her opponents and everything that flies between them. */
export class Battle {
  readonly player: Character;
  readonly foes: Foe[] = [];
  readonly shots: Shot[] = [];
  /** Everything that happened, hers and theirs, in order. */
  readonly events: SimEvent[];
  /** Seconds of hitstop that were asked for. Whoever runs the clock takes it from here. */
  stop = 0;
  private ring: Ring | null = null;

  constructor(readonly world: CollisionWorld) {
    this.player = new Character(world, this);
    this.events = this.player.events;
  }

  /** Puts the opponents into a ring: dummies in a row to one side, the brute and the caster at the far end. */
  fill(ring: Ring): void {
    this.ring = ring;
    this.foes.length = 0;
    this.shots.length = 0;
    this.player.fight.target = null;
    const add = (kind: FoeKind, x: number, z: number, yaw: number) => this.foes.push(new Foe(kind, new Vector3(ring.x + x, ring.y, ring.z + z), yaw * DEG));
    const n = Math.round(C.dummy.count);
    for (let i = 0; i < n; i++) add('dummy', ring.radius * 0.52, (i - (n - 1) / 2) * 2.8 - 2, 270);
    if (C.brute.active) add('brute', -ring.radius * 0.42, ring.radius * 0.62, 180);
    if (C.caster.active) add('caster', ring.radius * 0.45, ring.radius * 0.66, 180);
  }

  tick(dt: number): void {
    this.player.tick(dt);
    for (const f of this.foes) f.tick(this, dt);
    this.separate(dt);
    this.fly(dt);
  }

  keepInside(foe: Foe): void {
    const r = this.ring;
    if (!r) return;
    const x = foe.pos.x - r.x;
    const z = foe.pos.z - r.z;
    const d = Math.hypot(x, z);
    const max = r.radius - foe.radius - 0.3;
    if (d <= max) return;
    foe.pos.x = r.x + (x / d) * max;
    foe.pos.z = r.z + (z / d) * max;
    const out = (foe.vel.x * x + foe.vel.z * z) / d;
    if (out > 0) {
      foe.vel.x -= (x / d) * out;
      foe.vel.z -= (z / d) * out;
    }
  }

  /** Only one of them attacks at a time, so she can always read who is next. */
  mayAttack(foe: Foe): boolean {
    return this.player.fight.truce <= 0 && !this.foes.some((f) => f !== foe && (f.state === 'windup' || f.state === 'strike'));
  }

  /** Nobody stands inside of anybody else. A body that gets up pushes gently, so nobody jumps aside. */
  private separate(dt: number): void {
    const c = this.player;
    const gentle = 4 * dt;
    let moved = false;
    for (const f of this.foes) {
      if (f.state === 'down' || c.state === 'trick' || c.state === 'hang') continue;
      if (c.pos.y > f.pos.y + f.height || c.pos.y + c.height < f.pos.y) continue;
      const x = c.pos.x - f.pos.x;
      const z = c.pos.z - f.pos.z;
      const d = Math.hypot(x, z);
      const over = Math.min(f.radius + C.body.radius - d, f.state === 'rise' ? gentle : Infinity);
      if (over <= 0) continue;
      const k = d > 1e-4 ? 1 / d : 0;
      const nx = d > 1e-4 ? x * k : 1;
      const nz = z * k;
      c.pos.x += nx * over;
      c.pos.z += nz * over;
      const into = c.vel.x * nx + c.vel.z * nz;
      if (into < 0) {
        c.vel.x -= nx * into;
        c.vel.z -= nz * into;
      }
      moved = true;
    }
    if (moved) c.depenetrate();
    for (let i = 0; i < this.foes.length; i++) {
      for (let j = i + 1; j < this.foes.length; j++) {
        const a = this.foes[i];
        const b = this.foes[j];
        if (a.state === 'down' || b.state === 'down') continue;
        const x = b.pos.x - a.pos.x;
        const z = b.pos.z - a.pos.z;
        const d = Math.max(1e-4, Math.hypot(x, z));
        const over = Math.min((a.radius + b.radius + 0.1 - d) / 2, a.state === 'rise' || b.state === 'rise' ? gentle : Infinity);
        if (over <= 0) continue;
        a.pos.x -= (x / d) * over;
        a.pos.z -= (z / d) * over;
        b.pos.x += (x / d) * over;
        b.pos.z += (z / d) * over;
      }
    }
  }

  // Kestrel's attacks

  /** Hits everyone in the sweep of a strike who was not hit by it yet. */
  sweep(s: Strike, already: Set<number>): void {
    const c = this.player;
    for (const f of this.foes) {
      if (!f.up || already.has(f.id)) continue;
      _to.subVectors(f.pos, c.pos);
      if (Math.abs(_to.y) > (c.ground.on ? 1.5 : 1.1)) continue;
      const d = Math.hypot(_to.x, _to.z);
      if (d - f.radius > s.reach) continue;
      if (s.arc < 360 && d > f.radius) {
        // The width of the body counts, so a graze still hits.
        const slack = Math.asin(clamp(f.radius / d, 0, 1));
        if (Math.abs(angleTo(c.yaw, yawOf(_to.x, _to.z))) - slack > (s.arc / 2) * DEG) continue;
      }
      already.add(f.id);
      if (s.series === 'rush') this.crashInto(f, Math.max(c.vel.length(), c.fight.rush.speed), s.damage, s.knock);
      else this.hurt(f, s.damage, s.knock, s.series === 'heavy' ? 'heavy' : s.finisher ? 'finisher' : 'light');
    }
  }

  /** A blow that is as heavy as she is fast. */
  private crashInto(f: Foe, speed: number, damage: number, knock: number): void {
    const hit = impact(speed, damage, knock);
    this.player.fight.blow = { speed, times: hit.damage / Math.max(1e-3, damage), damage: hit.damage };
    this.hurt(f, hit.damage, hit.knock, hit.power > 0.7 ? 'heavy' : hit.power > 0.3 ? 'finisher' : 'light', this.player.pos, undefined, hit.power);
  }

  /** The landing of a dive, after falling this fast. */
  crash(fall: number): void {
    const c = this.player;
    const reach = diveReach(c.fight.arms);
    for (const f of this.foes) {
      if (!f.up || Math.abs(f.pos.y - c.pos.y) > 1.2) continue;
      if (Math.hypot(f.pos.x - c.pos.x, f.pos.z - c.pos.z) - f.radius > reach) continue;
      if (c.fight.arms === 'hands') this.crashInto(f, fall * C.heelDrop.weigh, C.heelDrop.damage, C.heelDrop.knock);
      else this.hurt(f, C.dive.damage, C.dive.knock, 'heavy');
    }
  }

  private hurt(f: Foe, damage: number, knock: number, weight: HitWeight, from: Vector3 = this.player.pos, at?: Vector3, drive = 0): void {
    const dir = new Vector3().subVectors(f.pos, from).setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(Math.sin(this.player.yaw), 0, Math.cos(this.player.yaw));
    dir.normalize();
    const point = at?.clone() ?? f.pos.clone().addScaledVector(dir, -f.radius * 0.8).setY(Math.max(f.pos.y + 0.3, Math.min(f.pos.y + f.height * 0.9, this.player.pos.y + 1.15)));
    f.take(this, damage, dir, knock, point, weight === 'finisher' || weight === 'heavy');
    this.events.push({ type: 'hit', foe: f, at: point, dir, power: knock, weight, drive });
    if (weight !== 'spell') {
      const i = C.impact;
      this.stop = Math.max(this.stop, weight === 'heavy' ? i.stopHeavy : weight === 'finisher' ? i.stopFinisher : i.stop, lerp(i.stop, i.stopHeavy, drive));
      this.player.fight.sinceFight = 0;
    }
    if (f === this.player.fight.target && f.dead) this.player.fight.unlock(this.player);
  }

  /** A spell leaves her hand. */
  cast(kind: SpellKind, target: Foe | null): void {
    const c = this.player;
    const { speed, damage, knock, radius, blast } = spellStats(kind);
    const from = _p.copy(HAND);
    if (kind === 'ember') from.y -= 0.3;
    from.set(from.x * Math.cos(c.yaw) + from.z * Math.sin(c.yaw), from.y, -from.x * Math.sin(c.yaw) + from.z * Math.cos(c.yaw)).add(c.pos);
    this.inFront(c.pos, from);
    const vel = new Vector3();
    if (target) {
      // Leads a moving target a little.
      const eta = from.distanceTo(target.pos) / speed;
      _at.copy(target.pos).addScaledVector(target.vel, eta * 0.8).setY(target.pos.y + target.height * 0.6);
    } else {
      _at.copy(from).add(_to.set(Math.sin(c.yaw) * 9, kind === 'ember' ? -1 : 0, Math.cos(c.yaw) * 9));
    }
    const gravity = kind === 'ember' ? C.cast.emberGravity : 0;
    if (gravity > 0) lob(from, _at, speed, gravity, vel);
    else vel.subVectors(_at, from).normalize().multiplyScalar(speed);
    this.launch(new Shot(kind, true, from.clone(), vel, gravity, damage, knock, radius, blast));
  }

  /** A hand that would be on the far side of a wall stays on this side, so nothing starts behind it. */
  private inFront(feet: Vector3, hand: Vector3): void {
    _at.set(feet.x, hand.y, feet.z);
    const reach = _to.subVectors(hand, _at).length();
    if (this.world.raycast(_at, _to.multiplyScalar(1 / Math.max(reach, 1e-6)), reach, _hit)) hand.copy(_hit.point).addScaledVector(_to, -0.05);
  }

  private launch(shot: Shot): void {
    this.shots.push(shot);
    this.events.push({ type: 'shot', shot });
  }

  // Their attacks

  throwOrb(f: Foe): void {
    const s = Math.sin(f.yaw);
    const k = Math.cos(f.yaw);
    const from = new Vector3(f.pos.x + s * 0.6 - k * 0.25, f.pos.y + 1.6, f.pos.z + k * 0.6 + s * 0.25);
    this.inFront(f.pos, from);
    const cfg = C.caster;
    const vel = lob(from, f.aim, cfg.orbSpeed, cfg.orbGravity, new Vector3());
    this.launch(new Shot('orb', false, from, vel, cfg.orbGravity, cfg.damage, cfg.orbKnock, 0.2, cfg.orbRadius));
  }

  slam(f: Foe): void {
    const at = f.aim.clone();
    this.events.push({ type: 'slam', at, radius: C.brute.radius });
    const c = this.player;
    // A jump clears it.
    if (Math.abs(c.pos.y - at.y) > 0.75) return;
    if (Math.hypot(c.pos.x - at.x, c.pos.z - at.z) > C.brute.radius + C.body.radius) return;
    c.fight.struck(c, { damage: C.brute.damage, knock: C.brute.knock, from: f.pos, at: at.clone().setY(at.y + 1) });
  }

  private fly(dt: number): void {
    const c = this.player;
    for (const s of this.shots) {
      let landed = s.fly(this.world, dt);
      if (s.mine) {
        const f = this.foes.find((f) => f.up && s.touches(f));
        if (f) {
          this.hurt(f, s.damage, s.knock, 'spell', s.prev.clone().addScaledVector(s.vel, -0.1), s.pos);
          landed = true;
          if (s.blast > 0) this.blast(s, f);
        } else if (landed && s.blast > 0) this.blast(s, null);
      } else {
        const body = { pos: c.pos, radius: C.body.radius, height: c.height };
        const direct = s.touches(body);
        const chest = _at.copy(c.pos).setY(c.pos.y + Math.min(0.9, c.height * 0.5));
        if (direct || (landed && s.pos.distanceTo(chest) < s.blast + C.body.radius)) {
          const from = direct ? s.prev.clone().addScaledVector(s.vel, -0.2) : s.pos;
          const result = c.fight.struck(c, { damage: s.damage, knock: s.knock, from, at: s.pos.clone() });
          // She slips through a shot that she dodged.
          landed ||= result !== 'safe';
        }
      }
      if (landed || s.travelled > C.cast.range || s.age > 6) {
        s.dead = true;
        this.events.push({ type: 'burst', shot: s });
      }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) if (this.shots[i].dead) this.shots.splice(i, 1);
  }

  private blast(s: Shot, direct: Foe | null): void {
    for (const f of this.foes) {
      if (!f.up || f === direct) continue;
      const near = Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z) - f.radius;
      if (near < s.blast && Math.abs(s.pos.y - f.pos.y) < f.height + s.blast) this.hurt(f, s.damage, s.knock, 'spell', s.pos, s.pos);
    }
  }
}
