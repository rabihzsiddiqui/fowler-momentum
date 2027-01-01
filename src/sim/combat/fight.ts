import { Vector3 } from 'three';
import { C } from '../../config';
import { DEG, angleTo, yawOf } from '../../core/math';
import { RayHit } from '../../physics/colliders';
import type { Character } from '../character';
import { Aiming } from './aiming';
import type { Battle } from './battle';
import type { Foe } from './foe';
import { SPELLS, type SpellKind } from './shots';
import { type Arms, type Rush, type Series, type Strike, following, makeHeavy, makeRush, makeStrike, rushNumbers } from './strikes';

/** `lock`: daggers or sword, guard and heavies, and locked on to somebody she circles them. `light`: bare hands and feet, where the way she moves decides the attack and her speed how hard it hits. */
export type Style = 'light' | 'lock';

export type WeaponKind = Exclude<Arms, 'hands'>;

export interface Blow {
  damage: number;
  knock: number;
  /** Where it came from. */
  from: Vector3;
  at: Vector3;
}

export type Direction = 'none' | 'forward' | 'back' | 'left' | 'right';

const _to = new Vector3();
const _eye = new Vector3();
const _hit = new RayHit();
/** While she aims, an opponent this far away counts as much as one that is a radian further from the crosshair (m). */
const FAR = 200;
/** Her hands are free for a spell. */
const CASTS: ReadonlySet<string> = new Set(['ground', 'squat', 'air']);
const SAFE_STATES = new Set(['down', 'rise']);
/** She changes weapons as soon as these are over. */
const COMMITTED = new Set(['strike', 'rush', 'charge', 'dive']);

/** Everything about fighting that outlives a single state. */
export class Fight {
  style: Style = 'lock';
  /** What she draws in the `lock` style. */
  weapon: WeaponKind = 'daggers';
  /** Asked for in the middle of something. */
  private wanted: Arms | null = null;
  target: Foe | null = null;

  /** The strike being made while the state is `strike`. */
  strike: Strike | null = null;
  readonly struckIds = new Set<number>();
  /** Series the stick asked for when the last strike began. */
  private asked: Series | null = null;
  /** Who the current attack is meant for. */
  mark: Foe | null = null;
  attackBuffer = 0;
  /** Seconds attack has been held. */
  held = 0;
  charge = 0;

  /** An attack out of a movement: where it goes, how fast, who it bends towards, and seconds since it landed or -1. */
  readonly rush = { yaw: 0, speed: 0, foe: null as Foe | null, hit: -1 };
  /** The last one, and how long the next may still answer to it. */
  private readonly streak = { kind: null as Rush | null, left: 0 };
  /** One flying kick per jump, until it lands on somebody. */
  flown = false;
  /** What her speed did to the last blow. */
  blow: { speed: number; times: number; damage: number } | null = null;

  spell: SpellKind = 'bolt';
  cast: { spell: SpellKind; time: number; released: boolean; target: Foe | null } | null = null;
  /** The cast button held on: she aims by hand. */
  readonly aiming: Aiming;
  private castBuffer = 0;
  private airCast = false;

  /** Damage the ward can still take. */
  guard = C.guard.strength;
  sinceBlock = 99;
  /** Side of the current dodge: 1 left, -1 right, 0 back. */
  dodge: 1 | -1 | 0 = 0;
  readonly dodgeDir = new Vector3();
  /** Seconds since a dive touched down, or -1 while it is in the air. */
  landed = -1;
  /** Out of balance after the ward broke. Lasts longer than a normal hit. */
  staggered = false;

  health = C.kestrel.health;
  sinceHurt = 99;
  mercy = 0;
  beaten = false;
  /** Seconds in which nobody attacks, after she was beaten. */
  truce = 0;
  /** Seconds since she last did anything hostile. */
  sinceFight = 99;

  constructor(private readonly battle: Battle | null) {
    this.aiming = new Aiming(battle);
  }

  /** What is in her hands. */
  get arms(): Arms {
    return this.style === 'lock' ? this.weapon : 'hands';
  }

  get foes(): readonly Foe[] {
    return this.battle?.foes ?? [];
  }

  reset(): void {
    this.target = this.strike = this.cast = this.asked = this.mark = null;
    this.attackBuffer = this.held = this.charge = this.castBuffer = this.mercy = this.truce = 0;
    this.sinceFight = this.sinceHurt = this.sinceBlock = 99;
    this.landed = -1;
    this.airCast = this.beaten = this.staggered = this.flown = false;
    this.wanted = null;
    this.streak.left = 0;
    this.aiming.reset();
    this.health = C.kestrel.health;
    this.guard = C.guard.strength;
  }

  tick(c: Character, dt: number): void {
    const { intent } = c;
    this.sinceFight += dt;
    this.sinceHurt += dt;
    this.sinceBlock += dt;
    this.mercy = Math.max(0, this.mercy - dt);
    this.truce = Math.max(0, this.truce - dt);
    this.attackBuffer = intent.attack ? Math.max(C.combo.buffer, dt) : Math.max(0, this.attackBuffer - dt);
    this.held = intent.attackHeld ? this.held + dt : 0;
    const { spell } = this;
    if (intent.spell) this.spell = SPELLS[intent.spell - 1];
    if (intent.turnSpell) this.spell = SPELLS[(SPELLS.indexOf(this.spell) + intent.turnSpell + SPELLS.length) % SPELLS.length];
    if (spell !== this.spell) this.aiming.change();
    this.castBuffer = intent.cast || intent.fire ? 0.2 : Math.max(0, this.castBuffer - dt);
    this.aiming.tick(c, CASTS.has(c.state) && !this.beaten, this.castBuffer > 0 || this.cast?.released === false, dt);
    if (this.aiming.on) {
      // The buttons belong to her hand now, and what she had begun to throw stays in it.
      this.cast = null;
      this.attackBuffer = this.castBuffer = 0;
    }
    // Her hand is full.
    if (this.aiming.carries) this.castBuffer = 0;
    if (this.aiming.on || this.aiming.stale) this.held = 0;
    if (c.ground.on) this.airCast = this.flown = false;
    if (c.state !== 'rush') this.streak.left = Math.max(0, this.streak.left - dt);
    if (c.state !== 'strike' && this.asked && this.sinceFight > C.combo.forget) this.asked = null;

    this.health = Math.min(C.kestrel.health, this.health);
    if (!this.beaten && this.sinceHurt > C.kestrel.regenDelay) this.health = Math.min(C.kestrel.health, this.health + C.kestrel.regen * dt);
    this.guard = Math.min(C.guard.strength, this.guard);
    if (this.sinceBlock > C.guard.delay && c.state !== 'guard') this.guard = Math.min(C.guard.strength, this.guard + C.guard.recover * dt);

    // Daggers for the sword and back. With bare hands she draws the weapon she had last.
    if (intent.weapon) this.wanted = this.style === 'light' ? this.weapon : this.weapon === 'daggers' ? 'sword' : 'daggers';
    if (intent.arms) this.wanted = intent.arms;
    if (this.wanted && !COMMITTED.has(c.state)) this.take(c, this.wanted);
    if (intent.style) this.take(c, this.style === 'lock' ? 'hands' : this.weapon);
    this.watch(c);
    this.casting(c, dt);
  }

  private take(c: Character, arms: Arms): void {
    const from = this.arms;
    this.wanted = null;
    if (arms === from) return;
    if (arms !== 'hands') this.weapon = arms;
    this.style = arms === 'hands' ? 'light' : 'lock';
    this.asked = null;
    if (!COMMITTED.has(c.state)) this.strike = null;
    if (arms === 'hands' && (c.state === 'guard' || c.state === 'charge')) {
      this.charge = 0;
      c.go('ground');
    }
    c.events.push({ type: 'style', arms, from });
  }

  // Lock-on

  private watch(c: Character): void {
    const { intent } = c;
    if (this.target) {
      const gone = !this.target.up && this.target.dead;
      const far = Math.hypot(this.target.pos.x - c.pos.x, this.target.pos.z - c.pos.z) > C.lock.breakRange;
      const released = C.lock.hold ? !intent.lockHeld : intent.lock;
      if (gone || far || released) this.unlock(c);
      // While she aims, the same movement only takes the crosshair off the middle of them.
      else if (intent.flick && !this.aiming.on) this.switchTarget(c, intent.flick);
    } else if (intent.lock) {
      this.target = this.choice(c);
      if (this.target) c.events.push({ type: 'lock', on: true });
    }
  }

  unlock(c: Character): void {
    if (!this.target) return;
    this.target = null;
    c.events.push({ type: 'lock', on: false });
  }

  /** Whether she could lock on to them now. */
  targetable(c: Character, f: Foe): boolean {
    return f.up && Math.hypot(f.pos.x - c.pos.x, f.pos.z - c.pos.z) <= C.lock.range && Math.abs(f.pos.y - c.pos.y) <= 6 && this.sees(c, f);
  }

  /** Who the lock button takes now: somebody near who is in view. While she aims, whoever is closest to the crosshair. */
  choice(c: Character): Foe | null {
    if (!this.aiming.on) return this.nearest(c, C.lock.range, c.intent.lookYaw, 180, 1.1);
    const { from, look } = this.aiming;
    let best: Foe | null = null;
    let least = Infinity;
    for (const f of this.foes) {
      const away = _to.copy(f.pos).setY(f.pos.y + f.height * 0.6).sub(from).length();
      const score = _to.angleTo(look) + away / FAR;
      if (score >= least || !this.targetable(c, f)) continue;
      least = score;
      best = f;
    }
    return best;
  }

  /** Closest opponent, counting those away from `yaw` as further off. */
  nearest(c: Character, range: number, yaw: number, cone: number, bias: number): Foe | null {
    let best: Foe | null = null;
    let least = Infinity;
    for (const f of this.foes) {
      if (!f.up) continue;
      _to.subVectors(f.pos, c.pos);
      const d = Math.hypot(_to.x, _to.z);
      if (d > range || Math.abs(_to.y) > 6) continue;
      const off = Math.abs(angleTo(yaw, yawOf(_to.x, _to.z)));
      if (off > cone * DEG) continue;
      const score = d * (1 + (bias * off) / Math.PI);
      if (score >= least || !this.sees(c, f)) continue;
      least = score;
      best = f;
    }
    return best;
  }

  private sees(c: Character, f: Foe): boolean {
    _eye.copy(c.pos).setY(c.pos.y + 1.4);
    _to.copy(f.pos).setY(f.pos.y + f.height * 0.8).sub(_eye);
    const d = _to.length();
    return d < 0.01 || !c.world.raycast(_eye, _to.multiplyScalar(1 / d), d, _hit);
  }

  /** The next opponent on the side of the flick, seen from her. */
  private switchTarget(c: Character, side: number): void {
    const from = this.bearing(c, this.target!);
    let best: Foe | null = null;
    let least = Infinity;
    for (const f of this.foes) {
      if (f === this.target || !f.up || Math.hypot(f.pos.x - c.pos.x, f.pos.z - c.pos.z) > C.lock.range) continue;
      const off = angleTo(from, this.bearing(c, f)) * side;
      if (off > 0.02 && off < least && this.sees(c, f)) {
        least = off;
        best = f;
      }
    }
    if (!best) return;
    this.target = best;
    c.events.push({ type: 'lock', on: true });
  }

  bearing(c: Character, f: Foe): number {
    return yawOf(f.pos.x - c.pos.x, f.pos.z - c.pos.z);
  }

  /** Locked on and not running off. Decides whether she strafes. With bare hands she never does, because there her run is the attack. */
  engaged(c: Character): Foe | null {
    return this.style === 'lock' && this.target && !this.aiming.on && !(c.intent.sprint && c.intent.move.lengthSq() > 0.25) ? this.target : null;
  }

  /** Who a strike or spell is meant for: the locked target, else whoever is in front of where she is heading. */
  aim(c: Character, range: number, cone = 75): Foe | null {
    if (this.target) return this.target;
    const { move } = c.intent;
    return this.nearest(c, range, move.lengthSq() > 0.05 ? yawOf(move.x, move.z) : c.yaw, cone, 2.2);
  }

  /** Who she keeps in front of her while guarding or charging without a lock. */
  threat(c: Character): Foe | null {
    return this.target ?? this.nearest(c, 9, c.yaw, 180, 0.6);
  }

  /** The held direction as seen by the fighters: towards the target, away from it, or to one side. */
  heading(c: Character, towards: number): Direction {
    const { move } = c.intent;
    if (move.lengthSq() < 0.09) return 'none';
    const off = angleTo(towards, yawOf(move.x, move.z)) / DEG;
    // Circling a target turns the view under a held stick, so a sideways series does not let go easily.
    const loose = this.asked === 'left' || this.asked === 'right' ? 22 : 0;
    if (Math.abs(off) < 50 - loose) return 'forward';
    if (Math.abs(off) > 130 + loose) return 'back';
    return off > 0 ? 'left' : 'right';
  }

  // Strikes

  /** The attack button on her feet. */
  attack(c: Character): void {
    const kind = this.style === 'light' ? this.onTheMove(c) : null;
    if (kind) this.startRush(c, kind);
    else this.startStrike(c);
  }

  /** What her run turns into: a knee, a ram at sprint, a wheel kick in a hard turn or as the second in a row. */
  private onTheMove(c: Character): Rush | null {
    const m = C.momentum;
    if (c.speed < m.walk) return null;
    const { move } = c.intent;
    const off = move.lengthSq() > 0.09 ? Math.abs(angleTo(yawOf(c.vel.x, c.vel.z), yawOf(move.x, move.z))) : 0;
    if (c.pivoting || off > m.sharp * DEG) return 'wheel';
    if (this.streak.left > 0 && (this.streak.kind === 'knee' || this.streak.kind === 'ram')) return 'wheel';
    return c.sprinting || c.speed > C.run.speed + 1 ? 'ram' : 'knee';
  }

  /** The attack button in the air: at sprint speed a flying kick, slower than that the slam. Weapons always dive. */
  airAttack(c: Character): void {
    if (this.style === 'light' && !this.flown && c.speed >= C.momentum.fly && c.speed > -c.vel.y * 0.8) {
      this.flown = true;
      this.startRush(c, 'fly');
    } else c.go('dive');
  }

  /** The blow comes no sooner than after `least` seconds. */
  startRush(c: Character, kind: Rush, least = 0): void {
    const m = C.momentum;
    const r = this.rush;
    const { arms } = this;
    const s = makeRush(kind, arms);
    s.startup = Math.max(s.startup, least);
    const { move } = c.intent;
    const air = kind === 'fly' || kind === 'wall';
    r.yaw = kind === 'wheel' && move.lengthSq() > 0.05 ? yawOf(move.x, move.z) : c.speed > 0.5 ? yawOf(c.vel.x, c.vel.z) : c.yaw;
    // Only a target pulls her on. Kicking at nothing never makes her faster than running.
    const fast = Math.max(c.speed, Math.min(m.top, c.speed + rushNumbers(kind, arms).boost));
    // A foot stays out until it meets somebody. A blade goes past once, so it has to wait for the right moment.
    const long = arms === 'hands' && (air || kind === 'slide');
    const wait = air ? m.airWait : m.wait;
    const range = long ? m.airAim : Math.min(air ? m.airAim : m.aim, fast * (s.startup + wait + s.active) + s.reach);
    r.foe = this.nearest(c, range, r.yaw, m.cone, 2.2);
    r.speed = r.foe ? fast : c.speed;
    this.mark = r.foe;
    if (r.foe && !long) {
      // The blow waits until she is there.
      const gap = Math.hypot(r.foe.pos.x - c.pos.x, r.foe.pos.z - c.pos.z) - r.foe.radius - s.reach * 0.7;
      const soonest = arms === 'hands' ? s.startup : Math.max(least, s.startup * (air ? (1 + m.quick) / 2 : m.quick));
      s.startup = Math.max(soonest, Math.min(gap / fast, s.startup + wait));
    }
    r.hit = -1;
    this.attackBuffer = this.sinceFight = 0;
    this.asked = null;
    this.strike = s;
    this.struckIds.clear();
    this.streak.kind = kind;
    this.streak.left = m.streak;
    c.events.push({ type: 'strike', strike: s });
    c.go('rush');
  }

  /** Hits whoever a movement attack meets. Returns whether somebody new was hit. She goes on, a little slower. */
  reachOut(c: Character): boolean {
    const n = this.struckIds.size;
    this.sweep();
    if (this.struckIds.size === n) return false;
    const r = this.rush;
    const last = r.foe;
    if (c.speed > 0.5) r.yaw = yawOf(c.vel.x, c.vel.z);
    // The brute stands like a wall unless the blow takes it off its feet.
    r.speed *= last?.kind === 'brute' && last.up && this.struckIds.has(last.id) ? 0.35 : C.momentum.keep;
    r.foe = null;
    if (c.ground.on) {
      c.vel.x = Math.sin(r.yaw) * r.speed;
      c.vel.z = Math.cos(r.yaw) * r.speed;
    }
    return true;
  }

  /** Picks the next strike of the combo and starts it. */
  startStrike(c: Character): void {
    const foe = this.style === 'light' ? this.aim(c, C.light.magnet) : this.aim(c, C.lock.assist);
    const towards = foe ? this.bearing(c, foe) : c.intent.move.lengthSq() > 0.05 ? yawOf(c.intent.move.x, c.intent.move.z) : c.yaw;
    const d = this.heading(c, towards);
    const asked: Series = this.style === 'light' ? 'light' : d === 'forward' ? 'chop' : d === 'left' ? 'left' : d === 'right' ? 'right' : 'thrust';

    const last = this.strike;
    // The same direction goes on with the series, any other one starts its own.
    const on = last && this.asked === asked && last.series === asked;
    this.asked = asked;
    this.begin(c, on ? following({ ...last, series: asked }) : makeStrike(asked, 0, 0, this.arms), foe);
  }

  startHeavy(c: Character): void {
    const foe = this.aim(c, C.lock.assist);
    const s = makeHeavy(this.charge, this.arms);
    this.charge = 0;
    this.asked = null;
    this.begin(c, s, foe);
  }

  /** How far from the target her blows end. */
  get spacing(): number {
    const { arms } = this;
    return arms === 'sword' ? C.combo.swordSpacing : arms === 'hands' ? C.combo.handSpacing : C.combo.spacing;
  }

  /** What `strike` moves along. */
  readonly path = { from: new Vector3(), to: new Vector3(), speed: new Vector3(), time: 0.1, yaw: 0 };

  private begin(c: Character, s: Strike, foe: Foe | null): void {
    this.attackBuffer = 0;
    this.sinceFight = 0;
    this.strike = s;
    this.mark = foe;
    this.struckIds.clear();
    const p = this.path;
    p.from.copy(c.pos);
    p.speed.copy(c.vel).setY(0);
    if (foe) {
      // Closes in, then moves around the target, so sideways cuts circle it.
      _to.subVectors(c.pos, foe.pos).setY(0);
      const d = Math.max(1e-3, _to.length());
      const want = foe.radius + this.spacing;
      const most = s.series === 'light' ? C.light.magnet : C.combo.lunge;
      const forward = Math.min(most, Math.max(-0.2, d - want));
      const around = s.travel / Math.max(d - forward, 0.6);
      _to.multiplyScalar((d - forward) / d);
      // Her left is towards smaller angles around the target.
      const cs = Math.cos(-around);
      const sn = Math.sin(-around);
      p.to.set(foe.pos.x + _to.x * cs + _to.z * sn, c.pos.y, foe.pos.z - _to.x * sn + _to.z * cs);
      p.yaw = yawOf(foe.pos.x - p.to.x, foe.pos.z - p.to.z);
    } else {
      const yaw = c.intent.move.lengthSq() > 0.05 ? yawOf(c.intent.move.x, c.intent.move.z) : c.yaw;
      const step = C.combo.step + c.speed * C.combo.carry;
      p.to.set(c.pos.x + Math.sin(yaw) * step + Math.cos(yaw) * s.travel, c.pos.y, c.pos.z + Math.cos(yaw) * step - Math.sin(yaw) * s.travel);
      p.yaw = yaw;
    }
    // Long steps take the time they need, so she never flashes across the floor.
    const far = Math.hypot(p.to.x - p.from.x, p.to.z - p.from.z);
    s.startup = Math.max(s.startup, far / C.combo.dash - s.active * 0.5);
    p.time = s.startup + s.active * 0.5;
    c.events.push({ type: 'strike', strike: s });
    c.go('strike');
  }

  sweep(): void {
    this.battle?.sweep(this.strike!, this.struckIds);
  }

  crash(fall: number): void {
    this.battle?.crash(fall);
  }

  /** Dodging and letting go start the combo over. */
  dropCombo(): void {
    this.asked = null;
    this.strike = null;
  }

  // Spells

  private casting(c: Character, dt: number): void {
    const free = CASTS.has(c.state);
    const { prey } = this.aiming;
    // Standing still, she turns to whoever the bolt in her hand is for.
    if (prey && c.state === 'ground' && c.speed < 1) c.face(this.bearing(c, prey), dt, 0.06);
    if (this.cast) {
      this.cast.time += dt;
      const t = this.cast.target;
      if (!this.cast.released) {
        if (!free) this.cast = null;
        else {
          // She turns into the throw when she is not running anywhere else.
          if (t && (c.speed < 1 || !c.ground.on)) c.face(this.bearing(c, t), dt, 0.03);
          if (this.cast.time >= C.cast.release && !this.aiming.undecided) {
            this.cast.released = true;
            this.sinceFight = 0;
            this.battle?.cast(this.cast.spell, t && t.up ? t : null);
          }
        }
      } else if (this.cast.time >= C.cast.time) this.cast = null;
    }
    if (this.aiming.on || this.cast || this.castBuffer <= 0 || !free || (!c.ground.on && this.airCast)) return;
    this.castBuffer = 0;
    this.airCast = !c.ground.on;
    this.cast = { spell: this.spell, time: 0, released: false, target: this.aim(c, C.cast.range, 50) };
    c.events.push({ type: 'cast', spell: this.spell });
  }

  // Taking hits

  /** True while nothing can touch her. */
  safe(c: Character): boolean {
    if (this.mercy > 0 || this.beaten || SAFE_STATES.has(c.state)) return true;
    if (c.state === 'dodge' || c.state === 'roll') return c.time >= C.dodge.safeFrom && c.time <= C.dodge.safeFrom + C.dodge.safeFor;
    return false;
  }

  struck(c: Character, b: Blow): 'safe' | 'blocked' | 'broken' | 'hurt' {
    if (this.safe(c)) return 'safe';
    const dir = new Vector3().subVectors(c.pos, b.from).setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw));
    dir.normalize();
    const frontal = Math.abs(angleTo(c.yaw, yawOf(-dir.x, -dir.z))) <= (C.guard.arc / 2) * DEG;
    if (c.state === 'guard' && frontal) {
      this.sinceBlock = this.sinceFight = 0;
      this.guard -= b.damage;
      this.health = Math.max(1, this.health - b.damage * C.guard.chip);
      this.sinceHurt = 0;
      c.vel.addScaledVector(dir, b.knock * 0.45);
      if (this.guard > 0) {
        c.events.push({ type: 'guard', what: 'hit', at: b.at });
        return 'blocked';
      }
      this.guard = 0;
      this.staggered = true;
      c.vel.addScaledVector(dir, b.knock * 0.3);
      c.events.push({ type: 'guard', what: 'break', at: b.at });
      c.go('hurt');
      return 'broken';
    }

    this.health = Math.max(0, this.health - b.damage);
    this.sinceHurt = this.sinceFight = 0;
    this.mercy = C.kestrel.mercy;
    this.cast = null;
    this.charge = 0;
    this.dropCombo();
    this.beaten = this.health <= 0;
    const down = this.beaten || b.knock >= C.enemy.knockdown || !c.ground.on;
    c.vel.set(dir.x * b.knock, 0, dir.z * b.knock);
    c.events.push({ type: 'hurt', at: b.at, dir, power: b.knock, down });
    if (down) c.vel.y = 2.2 + b.knock * 0.12;
    c.go(down ? 'down' : 'hurt');
    return 'hurt';
  }

  /** Her own fire. It hurts, but it never beats her. */
  scorch(damage: number): void {
    this.health = Math.max(1, this.health - damage);
    this.sinceHurt = 0;
  }

  /** Back on her feet after she was beaten, with everything restored. */
  recover(): void {
    if (!this.beaten) return;
    this.beaten = false;
    this.health = C.kestrel.health;
    this.guard = C.guard.strength;
    this.truce = 3;
  }
}
