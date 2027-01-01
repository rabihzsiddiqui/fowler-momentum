import { Vector3 } from 'three';
import { C } from '../../config';
import { DEG, angleTo, clamp, lerp, yawOf } from '../../core/math';
import { RayHit } from '../../physics/colliders';
import type { CollisionWorld } from '../../physics/world';
import { Character } from '../character';
import type { HitWeight, SimEvent } from '../events';
import { Foe, type FoeKind } from './foe';
import { first } from './aiming';
import { type Body, Shot, type SpellKind, lob } from './shots';
import { type Strike, diveReach, impact } from './strikes';

const _to = new Vector3();
const _at = new Vector3();
const _p = new Vector3();
const _dir = new Vector3();
const _hit = new RayHit();

/** Radius of a bolt: quick, with a full charge, and gold. And of an ember (m). */
const THIN = 0.05;
const CHARGED = 0.3;
const GOLD = 0.6;
const EMBER = 0.12;
/** Quick casts are easier to hit with, because nobody aims them. They look as thin as the others (m). */
const QUICK = { bolt: 0.16, ember: 0.18, ray: 0.08 };
/** A gold bolt lets go of somebody further to the side than this (rad). */
const GIVE_UP = 0.35;
/** What an ember can throw her out of. */
const THROWN: ReadonlySet<string> = new Set(['ground', 'squat', 'air', 'slide', 'roll']);

/** A round open space that foes never leave. */
export interface Ring {
  x: number;
  y: number;
  z: number;
  radius: number;
  /** The way she comes in (degrees), and how far to the side the dummies stand, as a share of the radius. */
  facing?: number;
  row?: number;
  /** One more dummy for blows out of a wall run, beside the wall: metres to her left, and ahead of the middle. */
  byWall?: { left: number; ahead: number };
}

/** Where a spell leaves her left hand: left, up, forward. */
const HAND = new Vector3(0.05, 1.22, 0.64);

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
    const { facing = 0, row = 0.52, byWall } = ring;
    const [s, c] = [Math.sin(facing * DEG), Math.cos(facing * DEG)];
    // `x` is to her left as she comes in and `z` ahead.
    const add = (kind: FoeKind, x: number, z: number, yaw: number) => this.foes.push(new Foe(kind, new Vector3(ring.x + x * c + z * s, ring.y, ring.z - x * s + z * c), (yaw + facing) * DEG));
    const n = Math.round(C.dummy.count);
    for (let i = 0; i < n; i++) add('dummy', ring.radius * row, (i - (n - 1) / 2) * 2.8 - 2, 270);
    if (n > 0 && byWall) add('dummy', byWall.left, byWall.ahead, 270);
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

  /** Where a spell that she has not aimed starts. Writes where it goes into `_at`: to `target`, or else straight ahead of her. */
  private line(kind: SpellKind, target: Foe | null): Vector3 {
    const c = this.player;
    const from = _p.copy(HAND);
    if (kind === 'ember') from.y -= 0.3;
    from.set(from.x * Math.cos(c.yaw) + from.z * Math.sin(c.yaw), from.y, -from.x * Math.sin(c.yaw) + from.z * Math.cos(c.yaw)).add(c.pos);
    this.inFront(c.pos, from);
    if (target) {
      // Leads a moving target a little. A ray is there at once.
      const eta = kind === 'ray' ? 0 : from.distanceTo(target.pos) / (kind === 'ember' ? C.aim.emberSpeed : C.aim.boltSpeed);
      _at.copy(target.pos).addScaledVector(target.vel, eta * 0.8).setY(target.pos.y + target.height * 0.6);
    } else {
      _at.copy(from).add(_to.set(Math.sin(c.yaw) * 9, kind === 'ember' ? -1 : 0, Math.cos(c.yaw) * 9));
    }
    return from;
  }

  /** A bolt that she has charged without aiming. */
  loose(target: Foe | null, charge: number, gold: boolean): void {
    const from = this.line('bolt', target);
    this.bolt(from, new Vector3().subVectors(_at, from).normalize(), charge, gold, gold ? target : null);
  }

  /** A quick cast leaves her hand. It flies and looks like an aimed one and does less. */
  cast(kind: SpellKind, target: Foe | null): void {
    const { boltSpeed, emberSpeed, emberGravity, emberBlast } = C.aim;
    const { range, boltDamage, boltKnock, emberDamage, emberKnock, rayDamage, rayKnock } = C.cast;
    const vel = new Vector3();
    const from = this.line(kind, target);
    this.events.push({ type: 'fire', spell: kind, charge: 0, gold: false, aimed: false });
    if (kind === 'ember') {
      lob(from, _at, emberSpeed, emberGravity, vel);
      this.launch(new Shot('ember', from.clone(), vel, emberGravity, emberDamage, emberKnock, QUICK.ember, emberBlast, range, { aimed: false, charge: 0, gold: false, size: EMBER, prey: null }));
      return;
    }
    vel.subVectors(_at, from).normalize();
    if (kind === 'ray') return this.beam(from, vel, range, QUICK.ray, rayDamage, rayKnock);
    this.launch(new Shot('bolt', from.clone(), vel.multiplyScalar(boltSpeed), 0, boltDamage, boltKnock, QUICK.bolt, 0, range, { aimed: false, charge: 0, gold: false, size: 0, prey: null }));
  }

  /** A hand that would be on the far side of a wall stays on this side, so nothing starts behind it. */
  inFront(feet: Vector3, hand: Vector3): void {
    _at.set(feet.x, hand.y, feet.z);
    const reach = _to.subVectors(hand, _at).length();
    if (this.world.raycast(_at, _to.multiplyScalar(1 / Math.max(reach, 1e-6)), reach, _hit)) hand.copy(_hit.point).addScaledVector(_to, -0.05);
  }

  private launch(shot: Shot): void {
    this.shots.push(shot);
    this.events.push({ type: 'shot', shot });
  }

  // Her aimed spells, with the numbers of Peak Fowler. `dir` has a length of 1.

  bolt(from: Vector3, dir: Vector3, charge: number, gold: boolean, prey: Foe | null): void {
    const a = C.aim;
    const damage = gold ? a.goldDamage : lerp(a.boltDamage, a.chargeDamage, charge);
    const knock = gold ? a.goldKnock : lerp(a.boltKnock, a.chargeKnock, charge);
    const size = gold ? GOLD : CHARGED * charge;
    this.launch(new Shot('bolt', from.clone(), dir.clone().multiplyScalar(a.boltSpeed), 0, damage, knock, Math.max(THIN, size), 0, a.range, { aimed: true, charge, gold, size, prey }));
  }

  ember(from: Vector3, vel: Vector3): void {
    const a = C.aim;
    this.launch(new Shot('ember', from.clone(), vel.clone(), a.emberGravity, a.emberDamage, a.emberKnock, EMBER, a.emberBlast, Infinity, { aimed: true, charge: 0, gold: false, size: EMBER, prey: null }));
  }

  ray(from: Vector3, dir: Vector3): void {
    const a = C.aim;
    this.beam(from, dir, a.range, 0, a.rayDamage, a.rayKnock);
  }

  /** A line of light that is there at once, and ends at the first thing within `size` of it. */
  private beam(from: Vector3, dir: Vector3, range: number, size: number, damage: number, knock: number): void {
    const { far, foe } = first(this.world, this.foes, from, dir, range, size);
    const to = from.clone().addScaledVector(dir, far);
    this.events.push({ type: 'ray', from: from.clone(), to, foe, wall: !foe && far < range });
    if (foe) this.hurt(foe, damage, knock, 'spell', from, to);
  }

  /** Turns a gold bolt a little towards its prey. It gives up once they are well to the side or behind something. */
  private pull(s: Shot, dt: number): void {
    const prey = s.magic?.prey;
    if (!prey?.up) return;
    const speed = s.vel.length();
    _dir.copy(s.vel).multiplyScalar(1 / speed);
    _at.copy(prey.pos).setY(prey.pos.y + clamp(s.pos.y - prey.pos.y, prey.height * 0.25, prey.height * 0.85));
    const away = _to.subVectors(_at, s.pos).length();
    // Somebody who runs may already be about to run into it.
    _at.addScaledVector(prey.vel, away / speed).sub(s.pos);
    if (_at.cross(_dir).length() < (prey.radius + s.radius) * 0.9) return;
    _to.multiplyScalar(1 / Math.max(away, 1e-6));
    const off = _to.angleTo(_dir);
    if (off < 1e-4 || off > GIVE_UP || this.world.raycast(s.pos, _to, away, _hit)) return;
    s.vel.copy(_dir.lerp(_to, Math.min(1, (C.aim.goldTurn * dt) / off)).setLength(speed));
  }

  /** An aimed ember bursts: weaker towards the edge, not through walls, and it throws her as well. */
  private burst(s: Shot, direct: Foe | null): void {
    const share = (gap: number) => 1 - 0.6 * (gap / s.blast);
    for (const f of this.foes) {
      if (!f.up || f === direct) continue;
      const gap = this.gap(s.pos, f, s.blast);
      if (gap < s.blast) this.hurt(f, s.damage * share(gap), s.knock * share(gap), 'spell', s.pos, s.pos);
    }
    const c = this.player;
    const gap = this.gap(s.pos, { pos: c.pos, radius: C.body.radius, height: c.height }, s.blast);
    if (gap >= s.blast || c.fight.beaten || !THROWN.has(c.state)) return;
    c.fight.scorch(C.aim.emberSelf * share(gap));
    // Straight away from it, on top of the way she was already going.
    _to.copy(c.pos).setY(c.pos.y + c.height * 0.5).sub(s.pos);
    const push = (C.aim.emberLaunch * (1 - 0.4 * (gap / s.blast))) / Math.max(_to.length(), 0.4);
    c.hurl(_to.multiplyScalar(push));
  }

  /** How far a body is from a blast, or endlessly far behind something solid. */
  private gap(at: Vector3, b: Body, reach: number): number {
    let least = Infinity;
    for (const up of [0.15, 0.5, 0.85]) {
      _p.copy(b.pos).setY(b.pos.y + b.height * up);
      const d = _to.subVectors(_p, at).length();
      const gap = Math.max(0, d - Math.max(b.radius, b.height * 0.17));
      if (gap >= Math.min(least, reach)) continue;
      if (d < 0.05 || !this.world.raycast(at, _to.multiplyScalar(1 / d), d, _hit)) least = gap;
    }
    return least;
  }

  // Their attacks

  throwOrb(f: Foe): void {
    const s = Math.sin(f.yaw);
    const k = Math.cos(f.yaw);
    const from = new Vector3(f.pos.x + s * 0.6 - k * 0.25, f.pos.y + 1.6, f.pos.z + k * 0.6 + s * 0.25);
    this.inFront(f.pos, from);
    const cfg = C.caster;
    const vel = lob(from, f.aim, cfg.orbSpeed, cfg.orbGravity, new Vector3());
    this.launch(new Shot('orb', from, vel, cfg.orbGravity, cfg.damage, cfg.orbKnock, 0.2, cfg.orbRadius));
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
      this.pull(s, dt);
      let landed = s.fly(this.world, dt);
      if (s.mine) {
        const f = this.foes.find((f) => f.up && s.touches(f));
        if (f) {
          this.hurt(f, s.damage, s.knock, 'spell', s.prev.clone().addScaledVector(s.vel, -0.1), s.pos);
          landed = true;
          s.struck = f;
        } else if (s.magic?.aimed && s.blast > 0 && s.age > C.aim.emberLife) landed = true;
        if (landed && s.blast > 0) {
          if (s.magic?.aimed) this.burst(s, f ?? null);
          else this.blast(s, f ?? null);
        }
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
      if (landed || s.travelled > s.range || s.age > 6) {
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
