import { PerspectiveCamera, Vector3 } from 'three';
import { C } from '../config';
import type { Input } from '../core/input';
import { DEG, Spring, Spring3, angleTo, clamp, damp, dampTo, invLerp, lerp, smoothstep, yawOf } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';

const _pivot = new Vector3();
const _focus = new Vector3();
const _dir = new Vector3();
const _back = new Vector3();
const _right = new Vector3();
const UP = new Vector3(0, 1, 0);
/** Height above her feet that is free even while she slides. */
const LOW = 0.5;
/** Below this she has fallen off the island (m). */
const LOST = -2.5;
/** Looks this far ahead of her for something low (s). While she stands only right here, or every roof edge would count. */
const AHEAD = { low: [0, 0.08, 0.16], up: [0] } as const;
/** Moments at which it checks what the view will run into, as shares of `C.camera.foresee`. */
const SOON = [0.15, 0.3, 0.45, 0.6, 0.8, 1] as const;
const _hit = new RayHit();
const _touch = new RayHit();
const _spot = new Vector3();
const _next = new Vector3();
const _way = new Vector3();
const _q = new Vector3();
const _n = new Vector3();
const _along = new Vector3();
/** Free space it keeps around itself (m). With less, the picture cuts into the wall. */
const GIRTH = 0.2;
/** It needs this long to get going when it has to come closer (s). */
const LAG = 0.06;
/** It slides along walls in steps of this (m). */
const STRIDE = 0.3;

/** Walls to run on are smooth enough for the camera to slide along. */
const slides = (hit: RayHit) => !!hit.collider?.surface.wallRun && Math.abs(hit.normal.y) < 0.3;

/** It touched a wide face of that wall and not its narrow end. */
function broad(hit: RayHit): boolean {
  const { normal: n, point } = hit;
  return [-1, 1].some((s) => hit.collider!.closest(_next.set(point.x - n.x * 0.05 + n.z * s, point.y, point.z - n.z * 0.05 - n.x * s), _q, _n) < 0);
}

export interface CameraSubject {
  /** Interpolated feet position. */
  pos: Vector3;
  vel: Vector3;
  speed: number;
  grounded: boolean;
  /** Sliding or rolling. */
  low: boolean;
  /** Extra roll in radians, for wall runs. */
  roll: number;
  /** The wall she runs along: the way along it, and its normal. Null when there is none. */
  wall?: { along: Vector3; normal: Vector3 } | null;
  /** How much she has pulled her feet up (m), over a vault. Her body rises that much less than they do. */
  tucked?: number;
  /** Normal of the wall she jumped off last while she is still in the air, or null. */
  bounce: Vector3 | null;
  /** Feet of the locked opponent, or null. */
  target: Vector3 | null;
  /** 0 to 1 while she winds up something heavy: the camera backs off a little. */
  heavy: number;
  /** She aims by hand: it comes in close and looks past her right shoulder. */
  aiming: boolean;
  /** How far her bolt is charged, 0 to 1. */
  charge: number;
}

/** Orbit camera that follows softly, widens with speed and never clips into walls. */
/**
 * Where the camera has to look so that the middle of the picture is on `to`. `pivot` is the point beside her shoulder that it looks past now.
 * Both are counted from her feet. The shoulder moves as the view turns, so this gets there over a few frames.
 */
export function lineTo(to: Vector3, pivot: Vector3): { yaw: number; pitch: number } {
  // Somebody who stands right in front of her is on neither side of her shoulder.
  const past = smoothstep(0.9, 1.6, Math.hypot(to.x, to.z));
  const x = to.x - pivot.x * past;
  const z = to.z - pivot.z * past;
  return { yaw: yawOf(x, z), pitch: -Math.atan2(to.y - pivot.y, Math.max(0.5, Math.hypot(x, z))) };
}

export class FollowCamera {
  readonly camera = new PerspectiveCamera(62, 1, 0.1, 1500);
  private readonly follow = new Vector3();
  private readonly ahead = new Vector3();
  private readonly dip = new Spring();
  private readonly roll = new Spring();
  private readonly shake = new Spring3();
  private readonly shaken = new Vector3();
  private pull = 0;
  /** 0 to 1: how far it has gone over to framing two fighters. */
  private readonly lock = new Spring();
  private readonly backOff = new Spring();
  /** 0 to 1: how far it has come in to aim with her, and how much closer it goes with a charge. */
  private readonly aim = new Spring();
  private readonly lean = new Spring();
  /** Point between the fighters, seen from her. */
  private readonly between = new Vector3();
  private apart = 0;
  /** Which of her shoulders it looks past: 1 or -1. */
  private side: 1 | -1 = 1;
  /** The point it looks past, counted from her feet. The line of the crosshair goes through it. */
  readonly pivot = new Vector3();
  /** Keeps swinging to a new target even while the player still moves the camera. */
  private eager = 0;
  /** Share of the arm that fits between the walls. */
  private room = 1;
  private arm = 5;
  /** How long it would be without anything in its way. */
  private want = 5;
  /** How fast it changes (m/s). */
  private reel = 0;
  /** Length of the arm up to the first thing in the way, from the last `walk`. */
  private straight = 0;
  /** 0 to 1: how far it slides along walls. */
  private readonly glide = new Spring();
  /** How far it stands away from the wall she runs on. */
  private readonly aside = new Spring3();
  private readonly shifted = new Vector3();
  /** Where it was seen from its pivot, how fast that changed (m/s), and what is left of a jump past the end of a wall. */
  private readonly was = new Vector3();
  private readonly swing = new Vector3();
  private readonly slip = new Vector3();
  /** Direction of the wall in the last frame, or null, how fast it turns (rad/s), and the turn that the view still has to make. */
  private wallYaw: number | null = null;
  private bend = 0;
  private owed = 0;
  /** Share of the way to that point that is free. */
  private leading = 1;
  /** Room above her, up to the height it normally looks at. */
  private head = 1;
  /** 0 to 1: under something low. */
  private tight = 0;
  /** Seconds it stays down after the last low thing, so it can pass underneath as well, and the longest it waits for that. */
  private under = 0;
  private longest = 0;
  private lowest = 1;
  /** Yaw along the two walls she jumps between, or null. */
  private lane: number | null = null;
  /** Seconds it has been turning that way. */
  private laneTime = 0;
  private fov = 62;
  /** Wider than that for a moment, when something throws her. */
  private readonly punch = new Spring();
  /** The view of the last frame, and how fast it turns (rad/s). */
  private yaw = 0;
  private pitch = 0;
  private turning = 0;
  private tilting = 0;
  /** Her velocity, without its sudden changes. */
  private readonly drift = new Vector3();
  /** What it looks at. */
  private readonly gaze = new Vector3();

  /** A new target was picked. */
  acquire(): void {
    this.eager = 0.45;
  }

  /** Short jolt along a blow. */
  jolt(dir: Vector3, metres: number): void {
    this.shake.x.v += dir.x * metres * 75;
    this.shake.y.v += dir.y * metres * 75;
    this.shake.z.v += dir.z * metres * 75;
  }

  snap(pos: Vector3): void {
    this.follow.copy(pos);
    this.ahead.set(0, 0, 0);
    this.arm = this.want = C.camera.distance;
    this.reel = this.bend = this.owed = 0;
    this.wallYaw = null;
    this.glide.set(0);
    this.aside.set(this.slip.set(0, 0, 0));
    this.was.set(0, 0, 0);
    this.lock.set(0);
    this.aim.set(0);
    this.between.set(0, 0, 0);
    this.apart = 0;
    this.room = this.leading = 1;
    this.turning = this.tilting = 0;
    this.drift.set(0, 0, 0);
    this.head = C.camera.height - LOW;
    this.tight = this.under = this.longest = 0;
  }

  kick(impact: number): void {
    this.dip.v -= impact * C.camera.landDip * 14;
  }

  /** Her wings threw her up: she shoots out of the picture for a moment before it follows. */
  surge(much: number): void {
    // With these speeds the springs reach just that far.
    this.dip.v -= C.camera.beatDip * 42 * much;
    this.punch.v += C.camera.beatFov * 47 * much;
  }

  update(subject: CameraSubject, input: Input, world: CollisionWorld, dt: number): void {
    const cfg = C.camera;
    if (subject.pos.y < LOST) {
      // It stays up at the edge and watches her fall, instead of following her into the rock.
      this.camera.lookAt(this.gaze.lerp(subject.pos, damp(0.09, dt)));
      return;
    }
    // While she aims she keeps her place in the picture, however she moves.
    const trail = lerp(cfg.followXZ, C.aimCamera.follow, clamp(this.aim.x, 0, 1));
    this.follow.x = dampTo(this.follow.x, subject.pos.x, trail, dt);
    this.follow.z = dampTo(this.follow.z, subject.pos.z, trail, dt);
    const feet = subject.pos.y - (subject.tucked ?? 0);
    this.follow.y = dampTo(this.follow.y, feet, subject.grounded ? cfg.followY : cfg.followY * 0.7, dt);
    this.follow.y = clamp(this.follow.y, feet - 1.2, feet + 1.2);
    this.ahead.lerp(_pivot.copy(subject.vel).setY(0).multiplyScalar(cfg.lookAhead), damp(0.25, dt));

    this.frame(subject, input, dt);
    const close = C.aimCamera;
    this.aim.update(subject.aiming ? 1 : 0, subject.aiming ? close.halflife : close.out, dt);
    this.lean.update(subject.charge, 0.09, dt);
    const aim = clamp(this.aim.x, 0, 1);

    if (!subject.bounce || subject.aiming) this.lane = null;
    else this.lane ??= this.alongWalls(subject.pos, subject.bounce, input.yaw, world);
    this.laneTime = this.lane === null || input.lookIdle <= cfg.wallWait ? 0 : this.laneTime + dt;
    const { align, wait } = input.trailing ?? { align: cfg.autoAlign, wait: cfg.autoWait };
    const wall = subject.target || subject.aiming || align <= 0 ? null : (subject.wall ?? null);
    this.turnWith(wall, input, Math.min(wait, cfg.wallSoon), dt);
    if (!subject.target && !subject.aiming && align > 0 && !wall) {
      if (this.lane !== null) {
        // Between two walls it looks along them. Both stay in the picture and the keys keep their direction.
        input.yaw += angleTo(input.yaw, this.lane) * damp(cfg.wallAlign, dt) * smoothstep(0, 0.4, this.laneTime);
      } else if (!subject.bounce && subject.speed > 2 && input.lookIdle > wait) {
        // Swings behind her when she steers sideways and the player leaves the camera alone.
        const off = angleTo(input.yaw, yawOf(subject.vel.x, subject.vel.z));
        const share = Math.min(1, subject.speed / 8) * smoothstep(wait, wait + 0.8, input.lookIdle);
        if (Math.abs(off) < 150 * DEG) input.yaw += off * damp(align, dt) * share;
      }
    }

    const fast = invLerp(C.run.speed * 0.95, C.sprint.speed, subject.speed);
    this.fov = dampTo(this.fov, cfg.fov + cfg.sprintFov * fast, cfg.fovHalflife, dt);
    this.pull = dampTo(this.pull, cfg.sprintPull * fast, 0.3, dt);
    this.dip.update(0, 0.09, dt);
    this.punch.update(0, 0.08, dt);
    this.roll.update(subject.roll, 0.12, dt);
    this.shake.update(_dir.set(0, 0, 0), 0.05, dt, this.shaken);
    // A crosshair that jumps with every hit is no help.
    this.shaken.multiplyScalar(1 - 0.7 * aim);
    const lock = clamp(this.lock.x, 0, 1);

    // Under beams and in tunnels it comes down to her and looks along the ground.
    const high = lerp(lerp(cfg.height, C.lockCamera.height, lock), close.height, aim) - LOW;
    let roof = high;
    for (const t of subject.low ? AHEAD.low : AHEAD.up) {
      _focus.copy(subject.pos).addScaledVector(subject.vel, t);
      _focus.y += LOW;
      if (world.sphereCast(_focus, UP, 0.2, high, _hit)) roof = Math.min(roof, Math.max(0, _hit.distance - 0.1));
    }
    if (roof < high * 0.6) {
      this.lowest = this.under > 0 ? Math.min(this.lowest, roof) : roof;
      this.under = 0.35;
      this.longest = 1.2;
    } else if (this.under > 0) {
      this.under -= dt;
      this.longest -= dt;
      // She is out, but from further up the thing she went under would be in the way: it follows her through first.
      if (this.under <= 0 && this.longest > 0 && this.blocked(high, input, world)) this.under = dt;
    }
    if (this.under > 0) roof = this.lowest;
    this.head = dampTo(this.head, roof, roof < this.head ? 0.035 : 0.14, dt);
    this.tight = dampTo(this.tight, this.under > 0 ? 1 : 0, this.under > 0 ? 0.05 : 0.18, dt);

    const pitch = lerp(input.pitch, Math.min(input.pitch, 0), this.tight);
    const cp = Math.cos(pitch);
    _back.set(-Math.sin(input.yaw) * cp, Math.sin(pitch), -Math.cos(input.yaw) * cp);
    _right.set(-Math.cos(input.yaw), 0, Math.sin(input.yaw));
    _pivot.copy(this.follow).addScaledVector(this.ahead, (1 - lock) * (1 - aim));
    _pivot.y += LOW + this.head + this.dip.x * (1 - this.tight);
    _pivot.addScaledVector(_right, lerp(cfg.shoulder * (1 - lock), close.shoulder, aim));
    if (wall) _along.copy(wall.normal).multiplyScalar(cfg.wallAside);
    else _along.set(0, 0, 0);
    this.aside.update(_along, wall ? 0.14 : 0.2, dt, this.shifted);
    _pivot.addScaledVector(this.shifted, 1 - aim);
    // The point it looks at leads her, but stays on her side of every wall.
    _focus.set(subject.pos.x, _pivot.y, subject.pos.z);
    _dir.subVectors(_pivot, _focus);
    const lead = _dir.length();
    let free = 1;
    if (lead > 1e-3 && world.sphereCast(_focus, _dir.multiplyScalar(1 / lead), 0.26, lead, _hit)) free = _hit.distance / lead;
    // Once the wall is out of the way it takes the lead again softly.
    this.leading = Math.min(free, dampTo(this.leading, free, 0.08, dt));
    if (this.leading < 0.999) _pivot.lerp(_focus, 1 - this.leading);
    // The point it looks at slides towards the target, but never through a wall. It is back with her as soon as the camera has come in to
    // aim, or that would end up in front of her.
    _dir.copy(this.between).multiplyScalar(lock * this.room * (1 - aim));
    const slide = _dir.length();
    if (slide > 1e-3) {
      _dir.multiplyScalar(1 / slide);
      _pivot.addScaledVector(_dir, world.sphereCast(_pivot, _dir, 0.2, slide, _hit) ? _hit.distance : slide);
    }

    const wide = lerp(cfg.distance + this.pull, C.lockCamera.distance + this.apart * C.lockCamera.spread, lock) + this.backOff.x * C.lockCamera.heavyPull;
    const want = lerp(wide, Math.max(0.5, close.distance - close.chargeIn * this.lean.x), aim);
    const girth = lerp(GIRTH, 0.14, this.tight);
    // In the air and on walls it slides along a wall that is in its way, so she stays in the picture. On the ground it comes closer.
    this.glide.update(!subject.grounded && !subject.target && !subject.aiming ? cfg.wallGlide : 0, subject.grounded ? 0.2 : 0.08, dt);
    if (wall) _along.copy(wall.along);
    else _along.set(0, 0, 0);
    if (world.distance(_pivot, girth + 0.02, _hit) < girth) _pivot.addScaledVector(_hit.normal, girth + 0.02 - _hit.distance);
    const arm = Math.max(0.12, this.reach(_pivot, _back, girth, want, world));
    const soon = Math.min(arm, this.foresee(subject.vel, input.yaw, pitch, girth, want, world, dt));
    // With a wall at her back it looks at her instead of the middle, so she stays in the picture.
    this.room = dampTo(this.room, clamp((arm / want) * 1.6 - 0.6, 0, 1), 0.12, dt);
    // When it goes further away on purpose, as after an aim, it keeps up with that, because the point it looks at moves off her at the same time.
    this.arm = Math.min(this.arm + Math.max(0, want - this.want), Math.max(soon, this.arm));
    this.want = want;
    // In quickly when something is about to be in the way, out slowly afterwards, and both without a jerk.
    const off = soon - this.arm;
    const pace = off < 0 ? Math.max(off / 0.03, -cfg.comeIn * 1.35) : off / 0.23;
    this.reel += (pace - this.reel) * damp(0.02, dt);
    const next = this.arm + this.reel * dt;
    if (next > arm) this.reel = Math.min(this.reel, 0);
    this.arm = Math.min(next, arm);

    this.pivot.subVectors(_pivot, subject.pos);
    const cam = this.camera;
    this.walk(_pivot, _back, girth, this.arm, world);
    if (this.glide.x > 0.05) {
      // The wall holds it back, so the view stops turning there too. Then the mouse does not have to come back first.
      _dir.subVectors(_pivot, _spot);
      const flat = Math.hypot(_dir.x, _dir.z);
      const held = angleTo(input.yaw, yawOf(_dir.x, _dir.z));
      if (flat > 0.6 && Math.abs(held) > 0.5 * DEG) input.yaw += held * damp(0.12, dt) * clamp(this.glide.x, 0, 1);
    }
    this.easeIn(_pivot, dt, world);
    cam.position.copy(_spot);
    cam.position.add(this.shaken);
    cam.up.set(0, 1, 0).addScaledVector(_right, this.roll.x);
    cam.lookAt(this.gaze.copy(_pivot).addScaledVector(this.shaken, 0.4));
    const fov = lerp(this.fov, close.fov, aim) + this.punch.x;
    if (Math.abs(cam.fov - fov) > 1e-3) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  /** On a wall it turns the way the wall does, and swings behind her soon. */
  private turnWith(wall: { along: Vector3; normal: Vector3 } | null, input: Input, wait: number, dt: number): void {
    const cfg = C.camera;
    const now = wall ? yawOf(wall.along.x, wall.along.z) : null;
    const turned = now === null || this.wallYaw === null ? 0 : angleTo(this.wallYaw, now);
    // A corner, or the next wall, is no bend.
    const bent = Math.abs(turned) < 12 * DEG ? turned : 0;
    this.wallYaw = now;
    this.owed += bent * cfg.wallTurn;
    this.bend = dampTo(this.bend, bent / Math.max(dt, 1e-3), 0.12, dt);
    const step = this.owed * damp(0.03, dt);
    this.owed -= step;
    input.yaw += step;
    if (now === null) return;
    const share = lerp(cfg.wallHand, 1, smoothstep(wait, wait + 0.25, input.lookIdle));
    const off = angleTo(input.yaw, now + this.bend * cfg.wallLead);
    if (Math.abs(off) < 150 * DEG) input.yaw += off * damp(cfg.wallBehind, dt) * share;
  }

  /** How long the arm can be, `want` at most. */
  private reach(from: Vector3, dir: Vector3, girth: number, want: number, world: CollisionWorld): number {
    const all = this.walk(from, dir, girth, want, world);
    return lerp(this.straight, all, clamp(this.glide.x, 0, 1));
  }

  /**
   * Goes `length` along `dir`, and from the first wall for running on along that wall. Leaves the place in `_spot`
   * and returns how much of the length it could go.
   */
  private walk(from: Vector3, dir: Vector3, girth: number, length: number, world: CollisionWorld): number {
    _spot.copy(from);
    const met = world.sphereCast(from, dir, girth, length, _touch);
    let gone = met ? _touch.distance : length;
    this.straight = gone;
    _spot.addScaledVector(dir, gone);
    if (!met || this.glide.x < 0.01 || !slides(_touch) || !broad(_touch)) return gone;
    const n = _touch.normal;
    // Straight away from the wall there is no way along it. Then it stays behind her.
    _way.copy(dir).addScaledVector(n, -dir.dot(n));
    _way.addScaledVector(_along, -0.7 * (1 - Math.hypot(_way.x, _way.z)));
    const pace = _way.length();
    let stride = STRIDE;
    while (gone < length - 1e-4 && stride > 0.02) {
      const s = Math.min(stride, length - gone);
      _next.copy(_spot).addScaledVector(_way, s);
      let free = true;
      for (let i = 0; i < 4 && world.distance(_next, girth, _touch) < girth - 1e-3; i++) {
        free = i < 3 && slides(_touch);
        if (!free) break;
        _next.addScaledVector(n, girth - _touch.distance);
      }
      if (!free) {
        stride /= 2;
        continue;
      }
      // A bent wall takes it along.
      const into = _way.dot(n);
      if (into < 0) _way.addScaledVector(n, -into).setLength(pace);
      _spot.copy(_next);
      gone += s;
    }
    return gone;
  }

  /** Where a wall starts or ends the way along it changes all at once. The camera carries on as it moved and gets there softly. */
  private easeIn(pivot: Vector3, dt: number, world: CollisionWorld): void {
    _next.subVectors(_spot, pivot);
    this.slip.multiplyScalar(1 - damp(0.06, dt));
    if (this.glide.x > 0.05 && this.was.lengthSq() > 0) {
      _way.copy(this.was).addScaledVector(this.swing, dt).sub(_next);
      const jump = _way.length();
      // It may stop at a wall, that is no jump.
      const fair = 0.08 + this.swing.length() * dt;
      if (jump > fair) this.slip.addScaledVector(_way, (jump - 0.08) / jump);
      else this.swing.copy(_next).sub(this.was).multiplyScalar(1 / Math.max(dt, 1e-3));
    } else this.swing.copy(_next).sub(this.was).multiplyScalar(1 / Math.max(dt, 1e-3));
    this.was.copy(_next);
    // Not through a wall, though.
    for (let i = 0; i < 4 && this.slip.lengthSq() > 1e-6; i++) {
      _next.copy(_spot).add(this.slip);
      const far = _way.subVectors(_next, pivot).length();
      if (world.distance(_next, GIRTH, _touch) > GIRTH - 0.02 && !world.raycast(pivot, _way.multiplyScalar(1 / far), far, _touch)) {
        _spot.copy(_next);
        return;
      }
      this.slip.multiplyScalar(i < 2 ? 0.5 : 0);
    }
  }

  /** Whether something cuts off the view from its normal height. */
  private blocked(high: number, input: Input, world: CollisionWorld): boolean {
    _pivot.copy(this.follow).setY(this.follow.y + LOW + high);
    const c = Math.cos(input.pitch);
    _dir.set(-Math.sin(input.yaw) * c, Math.sin(input.pitch), -Math.cos(input.yaw) * c);
    return world.sphereCast(_pivot, _dir, 0.2, C.camera.distance, _hit) && _hit.distance < this.arm - 0.4;
  }

  /**
   * How long the arm may be now, so that it is short enough when something gets in its way, because
   * the view turns on or she moves on. It comes closer at a steady speed instead of all at once.
   */
  private foresee(vel: Vector3, yaw: number, pitch: number, girth: number, want: number, world: CollisionWorld, dt: number): number {
    const { foresee, comeIn } = C.camera;
    const k = damp(0.03, dt);
    this.turning += (clamp(angleTo(this.yaw, yaw) / Math.max(dt, 1e-3), -12, 12) - this.turning) * k;
    this.tilting += (clamp((pitch - this.pitch) / Math.max(dt, 1e-3), -8, 8) - this.tilting) * k;
    this.yaw = yaw;
    this.pitch = pitch;
    this.drift.lerp(vel, damp(0.05, dt));
    // She stops at walls and on the ground, so the point it looks at does too.
    const speed = this.drift.length();
    let path = speed * foresee;
    if (speed > 0.1 && world.sphereCast(_pivot, _dir.copy(this.drift).multiplyScalar(1 / speed), 0.25, path, _hit)) path = _hit.distance;
    const free = (t: number) => {
      const a = yaw + this.turning * t;
      const b = clamp(pitch + this.tilting * t, -1.1, 1.35);
      _dir.set(-Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b));
      return this.reach(_focus.copy(_pivot).addScaledVector(this.drift, speed > 0.1 ? Math.min(t, path / speed) : 0), _dir, girth, want, world);
    };
    let soon = want;
    let before = want;
    let from = 0;
    for (const share of SOON) {
      let at = share * foresee;
      const room = free(at);
      const next = at;
      if (room < before - 0.3) {
        // The moment it gets in the way, not just the check that found it.
        for (let i = 0; i < 4; i++) {
          const mid = (from + at) / 2;
          if (free(mid) < (room + before) / 2) at = mid;
          else from = mid;
        }
      }
      soon = Math.min(soon, room + comeIn * Math.max(0, at - LAG));
      before = room;
      from = next;
    }
    return Math.max(0.12, soon);
  }

  /** She jumped off a wall with normal `n`. When there is another one across: the yaw along the two that is closer to the view, or has more room behind it. */
  private alongWalls(pos: Vector3, n: Vector3, yaw: number, world: CollisionWorld): number | null {
    _focus.copy(pos).setY(pos.y + 1);
    if (!world.sphereCast(_focus, n, 0.2, 9, _hit) || !_hit.collider?.surface.wallRun) return null;
    const cost = (s: number) => {
      _dir.set(n.z * s, 0, -n.x * s);
      const room = world.sphereCast(_focus, _dir, 0.2, 12, _hit) ? _hit.distance : 12;
      return Math.abs(angleTo(yaw, yawOf(-_dir.x, -_dir.z))) - room * 0.08;
    };
    const s = cost(1) < cost(-1) ? 1 : -1;
    return yawOf(-n.z * s, n.x * s);
  }

  /** Turns towards the locked opponent, past the shoulder that is nearer to the current view. */
  private frame(subject: CameraSubject, input: Input, dt: number): void {
    const cfg = C.lockCamera;
    const { target } = subject;
    this.eager = Math.max(0, this.eager - dt);
    this.lock.update(target ? 1 : 0, target ? cfg.halflife : 0.2, dt);
    this.backOff.update(subject.heavy, 0.1, dt);
    if (!target) return;
    _dir.subVectors(target, subject.pos);
    const flat = Math.hypot(_dir.x, _dir.z);
    this.apart = dampTo(this.apart, flat, cfg.halflife, dt);
    _dir.setY(clamp(_dir.y, -2, 2)).multiplyScalar(cfg.middle);
    this.between.lerp(_dir, damp(cfg.halflife * 0.7, dt));
    if (flat < 0.4) return;

    const bearing = yawOf(_dir.x, _dir.z);
    const off = angleTo(bearing, input.yaw);
    // Changes shoulders only when the view is clearly on the other side.
    if (off * this.side < -cfg.side * DEG * 0.6) this.side = this.side === 1 ? -1 : 1;
    if (input.lookIdle < cfg.returnDelay && this.eager <= 0) return;
    const soft = this.eager > 0 ? 1 : clamp((input.lookIdle - cfg.returnDelay) / 0.3, 0, 1);
    // Looks more along the line between them the further they are apart.
    const past = this.side * cfg.side * DEG * clamp(4 / Math.max(flat, 1), 0.45, 1.7);
    const k = damp(cfg.halflife, dt) * soft;
    input.yaw += angleTo(input.yaw, bearing + past) * k;
    input.pitch += (cfg.pitch - input.pitch) * k;
  }
}
