import { Vector3 } from 'three';
import { C } from '../config';
import { DEG, Spring, approach, angleTo, clamp, lerp, saturate, yawOf } from '../core/math';
import { type Collider, RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { Battle } from './combat/battle';
import { Fight } from './combat/fight';
import { staysLow } from './combat/strikes';
import type { LandingKind, SimEvent } from './events';
import { Intent } from './intent';
import { type Lift, jumpSpeed } from './jump';
import { air } from './states/air';
import { down, hurt, rise } from './states/down';
import { ground } from './states/ground';
import { hang } from './states/hang';
import { roll } from './states/roll';
import { rush } from './states/rush';
import { slide } from './states/slide';
import { squat } from './states/squat';
import { charge, dive, dodge, guard, strike } from './states/strike';
import { trick } from './states/tricks';
import { type Wall, wall } from './states/wall';
import type { Hang, Trick } from './trick';

export interface State {
  enter?(c: Character, from: StateId): void;
  tick(c: Character, dt: number): void;
  exit?(c: Character, to: StateId): void;
}

export interface LastWall {
  collider: Collider;
  normal: Vector3;
  side: 1 | -1;
  /** A wall she only touched can still be used later. */
  how: 'touched' | 'dropped' | 'jumped';
  /** The key she jumped with still points at it. It does not count until the player lets it go. */
  held: boolean;
}

const STATES = {
  ground, squat, air, slide, roll, trick, hang, wall,
  strike, rush, charge, guard, dodge, dive, hurt, down, rise,
} satisfies Record<string, State>;
export type StateId = keyof typeof STATES;

const _o = new Vector3();
const _push = new Vector3();
const _hit = new RayHit();
const RING = 8;
const LOW: ReadonlySet<StateId> = new Set<StateId>(['slide', 'roll', 'down']);

/**
 * Kestrel's body: position, velocity, contact with the world and the movement state.
 * It never touches the rig. The animation layer reads these fields and poses her.
 */
export class Character {
  readonly world: CollisionWorld;
  readonly intent = new Intent();
  readonly events: SimEvent[] = [];
  readonly fight: Fight;

  /** Point on the ground between her feet. */
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  readonly prevPos = new Vector3();
  prevYaw = 0;

  state: StateId = 'air';
  lastState: StateId = 'air';
  /** Seconds in the current state. */
  time = 0;
  clock = 0;

  readonly ground = { on: false, y: 0, normal: new Vector3(0, 1, 0), collider: null as Collider | null };
  private readonly facing = new Spring();

  /** Seconds since she last stood on something. */
  offGround = 0;
  jumpBuffer = 0;
  crouchBuffer = 0;
  /** How long the button of that press has been down (s). */
  private crouchAge = 0;
  /** Speed she went into her roll with (m/s). */
  rolling = 0;
  /** Speed of the roll without the ground braking her (m/s). */
  pace = 0;
  /** Seconds until she may grab a ledge again. */
  noGrab = 0;
  /** The current trick while the state is `trick`, and the ledge while it is `hang`. */
  trick: Trick | null = null;
  hang: Hang | null = null;
  wall: Wall | null = null;
  /** The wall she left last. It cannot be used again before she touches something else. */
  lastWall: LastWall | null = null;
  /** Seconds in which a wall jump still works after leaving the wall. */
  wallGrace = 0;
  /** Seconds until air steering is back in full after a wall jump. */
  steerLock = 0;
  /** Hand and foot that lead next: 1 left, -1 right. Alternates. */
  lead: 1 | -1 = 1;
  airJumps = 0;
  /** True while the current air time came from a jump, which is what earns the apex hang. */
  jumped = false;
  /** That jump was a beat of her wings. */
  winged = false;
  /** The button was held for all of it: this second jump goes to its full height, with a somersault. */
  full = false;
  /** The button came up before that: only a small hop on small wings. */
  light = false;
  /** Seconds until her open wings beat. They hold her in the air until then. */
  gather = 0;
  cutDone = false;
  /** Highest point since leaving the ground. */
  peakY = 0;
  pivoting = false;
  sprinting = false;
  readonly landing = { kind: 'soft' as LandingKind, impact: 0, fall: 0, since: 99 };

  readonly spawn = new Vector3();
  spawnYaw = 0;

  constructor(world: CollisionWorld, battle: Battle | null = null) {
    this.world = world;
    this.fight = new Fight(battle);
  }

  get yaw(): number {
    return this.facing.x;
  }
  get speed(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }
  get lift(): Lift {
    return !this.jumped ? 'none' : this.winged ? 'wings' : 'jump';
  }
  /** The button is down, and not long enough to be a hold. */
  private get undecided(): boolean {
    return this.crouchBuffer > 0 && this.intent.crouchHeld && this.crouchAge < C.roll.tap;
  }
  /** Rolling takes a run. Standing or walking there is nothing to roll out of. */
  get canRoll(): boolean {
    return this.speed >= C.roll.minSpeed;
  }
  /** What the slide button asks for: a tap is a roll, a hold is a slide. Both take some speed. */
  get low(): 'slide' | 'roll' | 'wait' | null {
    if (this.crouchBuffer <= 0) return null;
    if (this.speed <= Math.min(C.slide.minSpeed, C.roll.minSpeed)) return null;
    if (this.undecided) return 'wait';
    if (this.intent.crouchHeld) return this.speed > C.slide.minSpeed ? 'slide' : null;
    return this.canRoll ? 'roll' : null;
  }
  /** Goes into the slide or the roll that was asked for. Returns true once she is on her way. */
  goLow(): boolean {
    const { low } = this;
    if (!low || low === 'wait') return false;
    this.go(low);
    return true;
  }
  /** Current capsule height. Low states shrink it. */
  get height(): number {
    const low = LOW.has(this.state) || (this.state === 'ground' && this.low === 'wait') || (this.state === 'rush' && staysLow(this.fight.strike));
    return low ? C.body.crouchHeight : C.body.height;
  }

  teleport(at: Vector3, yaw: number): void {
    this.pos.copy(at);
    this.prevPos.copy(at);
    this.vel.set(0, 0, 0);
    this.facing.set(yaw);
    this.prevYaw = yaw;
    this.peakY = at.y;
    this.jumped = false;
    this.landing.since = 99;
    this.jumpBuffer = 0;
    this.crouchBuffer = this.wallGrace = this.steerLock = this.noGrab = 0;
    this.lastWall = null;
    this.fight.reset();
    // Or she would raise her hand for a moment where she comes back.
    this.intent.aimHeld = false;
    this.go('air');
    this.events.push({ type: 'respawn', at: at.clone() });
  }

  respawn(): void {
    this.teleport(this.spawn, this.spawnYaw);
  }

  tick(dt: number): void {
    this.prevPos.copy(this.pos);
    this.prevYaw = this.yaw;
    this.clock += dt;
    this.time += dt;
    this.landing.since += dt;
    this.offGround = this.ground.on ? 0 : this.offGround + dt;
    this.jumpBuffer = this.intent.jump ? Math.max(C.jump.buffer, dt) : Math.max(0, this.jumpBuffer - dt);
    if (this.intent.crouch) {
      this.crouchBuffer = Math.max(C.roll.buffer, dt * 1.5);
      this.crouchAge = 0;
    } else {
      // The press waits while nobody can tell yet whether it is a tap or a hold.
      if (!this.undecided) this.crouchBuffer = Math.max(0, this.crouchBuffer - dt);
      this.crouchAge += dt;
    }
    this.noGrab = Math.max(0, this.noGrab - dt);
    this.wallGrace = Math.max(0, this.wallGrace - dt);
    this.steerLock = Math.max(0, this.steerLock - dt);
    if (this.ground.on || this.state === 'hang') this.lastWall = null;
    this.fight.tick(this, dt);
    (STATES[this.state] as State).tick(this, dt);
    // The moment an attack grows out of her run still takes her further, or her whole body would hang for it.
    if (this.state === 'rush' && this.time === 0 && this.pos.equals(this.prevPos)) {
      this.time = dt;
      rush.tick(this, dt);
    }
    this.intent.clearPresses();
    if (this.pos.y < -30) this.respawn();
  }

  go(next: StateId): void {
    const from = this.state;
    (STATES[from] as State).exit?.(this, next);
    this.lastState = from;
    this.state = next;
    this.time = 0;
    this.gather = 0;
    (STATES[next] as State).enter?.(this, from);
  }

  // Steering

  /** Turns and speeds up or slows the flat velocity towards the wish direction. */
  steer(dt: number, top: number, turnRate: number, accel: number, decel: number): void {
    const wish = this.intent.move;
    const want = Math.min(1, wish.length());
    let speed = this.speed;
    let heading = speed > 0.05 ? yawOf(this.vel.x, this.vel.z) : this.yaw;

    if (want < 0.05) {
      this.pivoting = false;
      speed = approach(speed, 0, decel * dt);
    } else {
      const wishYaw = yawOf(wish.x, wish.z);
      const off = angleTo(heading, wishYaw);
      if (speed < 0.6) {
        heading = wishYaw;
        this.pivoting = false;
      } else if (!this.pivoting && Math.abs(off) > C.run.pivotAngle * DEG && speed > 3 && this.ground.on) {
        this.pivoting = true;
        this.events.push({ type: 'pivot' });
      }
      if (this.pivoting && Math.abs(off) < 70 * DEG) this.pivoting = false;

      if (this.pivoting) {
        speed = approach(speed, 0, C.run.pivotBrake * dt);
      } else {
        const turn = clamp(off, -turnRate * DEG * dt, turnRate * DEG * dt);
        heading += turn;
        speed *= 1 - C.run.turnLoss * Math.min(1, Math.abs(turn) / (90 * DEG));
        const target = top * want;
        if (speed < target) speed = Math.min(target, speed + accel * dt);
        else speed = approach(speed, target, (speed > C.run.speed ? C.sprint.overspeedDecay : decel) * dt);
      }
    }
    this.vel.x = Math.sin(heading) * speed;
    this.vel.z = Math.cos(heading) * speed;
  }

  /** In the air she can bend her path and brake, and keeps any speed she took off with. */
  steerAir(dt: number): void {
    const wish = this.intent.move;
    const last = this.lastWall;
    if (last?.held) {
      if (wish.dot(last.normal) < -0.1) return;
      last.held = false;
    }
    const want = Math.min(1, wish.length());
    // Right after a wall jump the push decides, then control fades back in.
    dt *= (1 - this.steerLock / Math.max(C.wallJump.steerLock, 1e-3)) ** 2;
    let speed = this.speed;
    let heading = speed > 0.05 ? yawOf(this.vel.x, this.vel.z) : this.yaw;
    if (want < 0.05) {
      speed = approach(speed, 0, C.jump.airDrag * dt);
    } else {
      let off = angleTo(heading, yawOf(wish.x, wish.z));
      if (speed < 0.8) {
        heading += off;
        off = 0;
      } else if (Math.abs(off) > 105 * DEG) speed = approach(speed, 0, C.jump.airAccel * dt);
      else heading += clamp(off, -C.jump.airTurnRate * DEG * dt, C.jump.airTurnRate * DEG * dt);
      const top = C.run.speed * want;
      if (Math.abs(off) < 105 * DEG && speed < top) speed = Math.min(top, speed + C.jump.airAccel * dt);
    }
    this.vel.x = Math.sin(heading) * speed;
    this.vel.z = Math.cos(heading) * speed;
  }

  /** Springs her facing towards `yaw`. */
  face(yaw: number, dt: number, halflife = C.run.facingHalflife): void {
    this.facing.update(this.yaw + angleTo(this.yaw, yaw), halflife, dt);
  }

  setFacing(yaw: number): void {
    this.facing.set(this.yaw + angleTo(this.yaw, yaw));
  }

  // Contact with the world

  /** Rise over run of the ground along the direction of travel. Positive is uphill. */
  grade(): number {
    const s = this.speed;
    const n = this.ground.normal;
    if (s < 0.1 || n.y < 0.2) return 0;
    return -(n.x * this.vel.x + n.z * this.vel.z) / (s * n.y);
  }

  /** Looks for footing between `above` and `below` her feet. Rays keep step edges sharp and predictable. */
  probeGround(above: number, below: number): boolean {
    const limit = Math.cos(C.body.slopeLimit * DEG);
    const g = this.ground;
    const reach = above + below;
    let found = false;
    _o.set(this.pos.x, this.pos.y + above, this.pos.z);
    if (this.world.down(_o, reach, _hit) && _hit.normal.y >= limit) {
      g.y = _hit.point.y;
      g.normal.copy(_hit.normal);
      g.collider = _hit.collider;
      return true;
    }
    const r = C.body.radius * 0.8;
    let best = -Infinity;
    for (let i = 0; i < RING; i++) {
      const a = (i / RING) * Math.PI * 2;
      _o.set(this.pos.x + Math.sin(a) * r, this.pos.y + above, this.pos.z + Math.cos(a) * r);
      if (this.world.down(_o, reach, _hit) && _hit.normal.y >= limit && _hit.point.y > best) {
        best = _hit.point.y;
        g.y = best;
        g.normal.copy(_hit.normal);
        g.collider = _hit.collider;
        found = true;
      }
    }
    return found;
  }

  /**
   * Moves by velocity and slides along whatever is in the way. The capsule floats a
   * step above her feet, so stairs and kerbs never catch it.
   */
  move(dt: number, scale = 1): void {
    const r = C.body.radius;
    const dist = this.vel.length() * dt * scale;
    const steps = Math.max(1, Math.ceil(dist / (r * 0.5)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.pos.x += this.vel.x * h * scale;
      this.pos.z += this.vel.z * h * scale;
      if (!this.ground.on) this.pos.y += this.vel.y * h;
      this.depenetrate();
    }
  }

  depenetrate(): void {
    const lift = Math.min(C.body.step, this.height * 0.5);
    for (let pass = 0; pass < 4; pass++) {
      let deepest = 0;
      _o.set(this.pos.x, this.pos.y + lift, this.pos.z);
      const grounded = this.ground.on;
      this.world.capsuleContacts(_o, this.height - lift, C.body.radius, (c) => {
        if (c.depth <= deepest) return;
        deepest = c.depth;
        _push.copy(c.normal);
        if (grounded) {
          // On her feet the ground decides her height, so walls only push sideways.
          _push.y = 0;
          const flat = _push.length();
          if (flat < 0.05) _push.set(-this.vel.x, 0, -this.vel.z).normalize();
          else _push.multiplyScalar(1 / flat);
        }
        _push.multiplyScalar(c.depth);
      });
      if (deepest < 1e-4) break;
      this.pos.add(_push);
      _push.multiplyScalar(1 / deepest);
      const into = this.vel.dot(_push);
      if (into < 0) this.vel.addScaledVector(_push, -into);
    }
  }

  // Jumping and landing, shared by several states

  launch(height: number, isAir: boolean, wall = 0): void {
    const grade = this.ground.on ? this.grade() : 0;
    this.events.push({ type: 'jump', air: isAir, speed: this.speed, wall, wings: false });
    this.rise(jumpSpeed(height) + Math.max(0, grade) * this.speed * C.jump.slopeBoost, false);
  }

  /** The second jump begins: her cape turns into wings that catch the air and stop her fall. */
  spread(): void {
    this.airJumps--;
    this.jumpBuffer = 0;
    this.events.push({ type: 'jump', air: true, speed: this.speed, wall: 0, wings: true });
    this.gather = Math.max(C.wings.open, 1e-3);
    this.light = false;
  }

  /** Then they beat, and that is what throws her up. */
  beat(): void {
    // It also lets her change direction, but not back to the wall she just left.
    const { move } = this.intent;
    if (move.lengthSq() > 0.05 && !this.lastWall?.held) {
      const speed = Math.max(this.speed, C.run.speed * 0.6);
      this.vel.x = move.x * speed;
      this.vel.z = move.z * speed;
    }
    this.rise(jumpSpeed(C.jump.airJumpHeight, 'wings'), true);
    this.events.push({ type: 'beat', speed: this.vel.y, light: this.light });
  }

  private rise(speed: number, winged: boolean): void {
    this.vel.y = speed;
    this.ground.on = false;
    this.jumped = true;
    this.winged = winged;
    this.full = false;
    this.cutDone = false;
    this.jumpBuffer = 0;
    this.peakY = this.pos.y;
    this.go('air');
  }

  /** Something bursts next to her and throws her. A jump into it counts, a fall does not take anything away. */
  hurl(push: Vector3): void {
    this.vel.x += push.x;
    this.vel.z += push.z;
    this.vel.y = Math.max(0, this.vel.y) * 0.5 + push.y;
    if (this.ground.on && this.vel.y < 1) {
      this.vel.y = 0;
      return;
    }
    this.ground.on = this.jumped = this.winged = false;
    this.cutDone = true;
    this.peakY = this.pos.y;
    if (this.state !== 'air') this.go('air');
  }

  land(): void {
    const impact = -this.vel.y;
    const fall = Math.max(0, this.peakY - this.ground.y);
    const asked = this.crouchBuffer > 0;
    // The height her own wings gave her does not make it a hard one, so she keeps her speed after a second jump.
    const soft = C.land.softHeight + (this.lift === 'wings' ? C.jump.airJumpHeight : 0);
    let kind: LandingKind = fall < soft ? 'soft' : 'hard';
    // A hold slides out of a smaller drop, a tap rolls. While it is neither yet, she lands softly and the ground decides.
    // From high up she always rolls.
    const open = this.low === 'slide' || this.low === 'wait';
    if (open && fall <= C.land.rollHeight) kind = 'soft';
    else if (fall > C.land.rollHeight || (asked && fall > C.roll.minFall)) kind = 'roll';
    if (fall > C.land.ragdollHeight && !asked) kind = 'crash';
    this.pos.y = this.ground.y;
    this.vel.y = 0;
    this.ground.on = true;
    this.landing.kind = kind;
    this.landing.impact = impact;
    this.landing.fall = fall;
    this.landing.since = 0;
    const keep = kind === 'soft' ? 1 : kind === 'roll' ? C.roll.keep : kind === 'hard' ? C.land.hardKeep : 0.2;
    this.vel.x *= keep;
    this.vel.z *= keep;
    this.events.push({ type: 'land', impact, fall, kind });
    if (kind === 'crash') this.go('down');
    else if (kind === 'roll') this.go('roll');
    else if (kind === 'soft' && this.intent.crouchHeld && this.speed > C.slide.minSpeed && !this.undecided) this.go('slide');
    else this.go('ground');
  }

  /** 0 right after a hard landing, 1 once she has recovered. */
  recovery(): number {
    if (this.landing.kind === 'soft' || this.landing.kind === 'roll') return 1;
    return saturate(this.landing.since / Math.max(C.land.hardTime, 1e-3));
  }

  topSpeed(): number {
    let top = this.sprinting ? C.sprint.speed : C.run.speed;
    const g = this.grade();
    if (g > 0) top *= 1 - C.run.slopeUphill * Math.min(1, g);
    else top *= 1 + C.run.slopeDownhill * Math.min(1, -g);
    return top * lerp(0.45, 1, this.recovery());
  }
}
