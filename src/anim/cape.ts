import { type Object3D, Quaternion, type SkinnedMesh, Vector3 } from 'three';
import { C } from '../config';
import { TAU, UP, clamp, damp, lerp, quatExp, quatLog, saturate, smoothstep } from '../core/math';
import type { Collider } from '../physics/colliders';
import { CapeBody, SkirtShape, TOP } from './capeBody';
import { COLS, type Cut, HALF, PARTS, type Patch, ROWS, SEWN, full, patchAt, readCut, sew } from './capeCut';
import { GroundSheet } from './groundSheet';
import type { ModelSpace, Pose, Skeleton } from './skeleton';

/** Fixed step of the cloth (s). The picture shows a blend of the last two, so the picture rate changes nothing. */
const H = 1 / 240;
/** Most steps for one picture. Slower pictures show a slower cape. */
const MOST = 14;
/** The cloth looks around for obstacles again after this many steps. */
const LOOK = 4;
const N = HALF * 2;
/** Thickness of the cloth and its folds, kept free around everything solid (m). */
const GAP = 0.014;
const FLOOR_GAP = 0.02;
/** The sheet over steps and kerbs is for things up to this height. Off a higher edge the cape hangs down (m). */
const KERB = 0.42;
/** Walls closer than this are looked at more closely (m). */
const NEAR = 0.25;
/** Nothing moves faster than this next to her (m/s). */
const FASTEST = 13;
/** Furthest that something pushes the cloth in one step (m), on top of its own movement. More would tear it. */
const PUSH = 0.015;
/** The skirt can jump out further than that in one picture. Up to `LOST` the cape is lifted along with it (m). */
const SKIRT_PUSH = 0.05;
const LOST = 0.4;
/** Longest that a thread may get between obstacles, as a share of its length. */
const SLACK = 1.2;
/** Walls let go of it when a thread is this many times too long. */
const SLIP = 1.4;
/** Planes a particle can touch at the same time. */
const PLANES = 2;
/** Half-life of everything that she does to the cloth all of a sudden (s): turns, and changes of speed. */
const SOFT = 0.025;
const PAY = damp(SOFT, H);
/** Hardest push from a change of her speed (m/s²). */
const JOLT = 160;
/**
 * While she is upright the cape flies no higher than a plane from her shoulders. For each metre behind her it goes down
 * this much when she runs, so that her back stays covered, and up this much when she falls.
 */
const SINK = 0.35;
const RISE = 0.12;
const OVER = 0.05;
/** Closest that a place on the left tail comes to its twin on the right one, as a share of how far out it is cut. */
const APART = 0.85;
/** How fast it leaves places where it must not be: a share of the way, per second. */
const LEAVE = 12;

export interface CapeInput {
  pose: Pose;
  model: ModelSpace;
  /** World placement of the space the model transforms are in. */
  position: Vector3;
  rotation: Quaternion;
  velocity: Vector3;
  /** Change of velocity in this picture. */
  velocityStep: Vector3;
  /** How far she has turned around herself in a twirl (rad). The cloth is calculated without it. */
  twist: number;
  /** Where she stands. */
  feet: Vector3;
  /** Rolling, falling over or getting up. */
  tumbling: boolean;
  /** Everything solid close to her. */
  solids: readonly Collider[];
}

/** A thread between two particles. */
interface Threads {
  a: Uint16Array;
  b: Uint16Array;
  /** Length as cut, and as it is with the length and width of the sliders. */
  cut: Float64Array;
  rest: Float64Array;
  /** Share of the length that comes from the length of the cape. The rest comes from its width. */
  lengthwise: Float64Array;
  /** How much of a difference one step takes back when the thread is too long and when it is too short. */
  pull: Float64Array;
  push: Float64Array;
  /** Threads that only resist folding. */
  bend: Uint8Array;
}

/** What she does during a picture, handed to the steps of the cloth bit by bit. The rest waits for the next picture. */
class Share {
  readonly all = new Vector3();
  private readonly rest = new Vector3();

  /** Adds the part of the time from `from` to `to`, both 0 to 1. */
  give(from: number, to: number, out: Vector3): void {
    out.addScaledVector(this.all, to - from);
    if (from === 0) out.add(this.rest);
  }
  /** Ends a picture whose last step was at `at`. */
  keep(at: number): void {
    if (at > 0) this.rest.set(0, 0, 0);
    this.rest.addScaledVector(this.all, 1 - at);
  }
  clear(): void {
    this.all.set(0, 0, 0);
    this.rest.set(0, 0, 0);
  }
}

/** Half-life of the hem catching up with her shoulders in a twirl (s). */
const TRAIL = 0.05;
/** Less than that is no turn at all, but not over yet (rad). */
const TINY = 1e-9;

const _still = new Quaternion();
const _v = new Vector3();
const _w = new Vector3();
const _n = new Vector3();
const _q = new Quaternion();
const _inv = new Quaternion();
const _chest = new Quaternion();

/**
 * Her cape as real cloth: two grids of particles, sewn to her suit along the collar and joined down to the
 * shoulder blades, held together by threads that do not stretch. It hangs, trails, flutters in the air she runs
 * through and slides over her body, her skirt, the ground and walls.
 *
 * Everything is calculated relative to the place where she stands, without her rotation. Her speed is felt as
 * wind and as a push when it changes, so running, dashes and teleports cannot tear it.
 */
export class Cape {
  readonly cut: Cut = readCut();
  /** What the picture shows, three numbers for each particle, relative to `CapeInput.position` in world directions. */
  readonly shown = new Float64Array(N * 3);
  readonly threads: Threads;
  readonly body: CapeBody;
  readonly skirt: SkirtShape;
  /** 1 for cloth that slipped under the skirt. */
  private readonly under = new Uint8Array(N);
  readonly sheet = new GroundSheet();
  private fresh = true;
  /** How far the picture is turned against the cloth in a twirl: in all, and for each row (rad). */
  private swirl = 0;
  private readonly swirls = new Float64Array(ROWS);
  private readonly sk: Skeleton;
  private readonly patches: Patch[];

  /** Now, one step ago, and where the current step started without what obstacles added. */
  readonly x = new Float64Array(N * 3);
  private readonly last = new Float64Array(N * 3);
  private readonly from = new Float64Array(N * 3);
  readonly v = new Float64Array(N * 3);
  /** 0 for sewn particles, 1 for free ones. */
  private readonly free = new Float64Array(N);
  /** Sewn particles in this picture and the last one. */
  private readonly pins: Float64Array;
  private readonly pinsBefore: Float64Array;
  /** Longest way from the last sewn row down to a particle. */
  private readonly tether = new Float64Array(N);
  /** What a particle touches: a direction out of it, and how fast it moves. */
  private readonly touch = new Float64Array(N * 6);
  private readonly touching = new Uint8Array(N);
  private readonly close = new Uint32Array(N);
  private readonly planes = new Float64Array(N * PLANES * 4);
  private readonly planeCount = new Uint8Array(N);

  private bank = 0;
  private readonly wind = new Vector3();
  private readonly speed = new Vector3();
  private readonly windBefore = new Vector3();
  /** Changes of her speed that the cloth has not felt yet (m/s), and turns that it has not made yet. */
  private readonly jolt = new Vector3();
  private readonly owed = new Vector3();
  private readonly jolts = new Share();
  private readonly turns = new Share();
  /** How far it goes along with her chest. */
  private readonly shifts = new Share();
  private readonly shift = new Vector3();
  private readonly kick = new Vector3();
  private readonly turn = new Quaternion();
  /** How fast her chest turns around the vertical (rad/s). */
  private spin = 0;
  private readonly lastChest = new Quaternion();
  private readonly chestAt = new Vector3();
  private readonly chestBefore = new Vector3();
  /** Height of the ground she stands on. */
  private feet = 0;
  private readonly origin = new Vector3();
  private readonly originBefore = new Vector3();
  private clock = 0;
  private waves = 0;
  private heading = 0;
  /** To her left and to her front, level with the ground. Shorter when she lies down. */
  private readonly side = new Vector3(1, 0, 0);
  private readonly front = new Vector3(0, 0, 1);
  /** To the left of her chest, whichever way she lies. */
  private readonly across = new Vector3(1, 0, 0);
  /** Out of the plane that the cape stays under, and how much that counts: 1 upright, 0 lying or upside down. */
  private readonly over = new Vector3(0, 1, 0);
  private upright = 1;
  /** 1 while she tumbles. Goes back to 0 slowly, while the cape finds its way back. */
  private messy = 0;
  /** 1 while she tumbles, when she shelters it from the wind. */
  private shelter = 0;
  /** How upright her chest is: 1 standing, 0 lying, -1 upside down. */
  private tall = 1;
  private made = { length: 0, width: 0, stiffness: -1 };
  /** The cape at rest on her back, seen from her chest. It saves most of the work after a respawn. */
  private readonly hanging = new Float64Array(N * 3);
  private known = false;
  private settling = false;

  constructor(sk: Skeleton, scene: Object3D) {
    const suit = scene.getObjectByName('Bodice') as SkinnedMesh;
    this.sk = sk;
    this.body = new CapeBody(sk);
    this.skirt = new SkirtShape(sk, scene);
    const sewn: Vector3[] = [];
    for (const s of [1, -1]) for (let i = 0; i < SEWN * COLS; i++) sewn.push(this.cut.rest[i].clone().setX(this.cut.rest[i].x * s));
    this.patches = sew(sewn, suit, sk);
    this.pins = new Float64Array(sewn.length * 3);
    this.pinsBefore = new Float64Array(sewn.length * 3);
    for (let i = 0; i < N; i++) this.free[i] = i % HALF < SEWN * COLS ? 0 : 1;
    this.threads = this.weave();
  }

  reset(): void {
    this.fresh = true;
    this.swirl = 0;
    this.swirls.fill(0);
  }

  private weave(): Threads {
    const list: { a: number; b: number; cut: number; lengthwise: number; pull: number; push: number; bend: number }[] = [];
    const { rest } = this.cut;
    const link = (side: number, r0: number, c0: number, r1: number, c1: number, lengthwise: number, pull: number, push: number, bend = 0) => {
      if (r0 < SEWN && r1 < SEWN) return;
      const [p, q] = [rest[r0 * COLS + c0], rest[r1 * COLS + c1]];
      const wide = r0 === r1 ? full(r0) : 1;
      const sideways = p.distanceTo(q) * wide;
      let length = sideways;
      if (r0 !== r1 && c0 !== c1) {
        // Slanted threads belong to a flat piece of cloth with these sides.
        const down = p.distanceTo(rest[r1 * COLS + c0]);
        const slant = q.clone().sub(rest[r1 * COLS + c0]).dot(_v.subVectors(rest[r1 * COLS + c0], p).normalize());
        const over = rest[r1 * COLS + c0].distanceTo(q) * full(r1);
        length = Math.hypot(down + slant * full(r1), Math.sqrt(Math.max(0, over * over - (slant * full(r1)) ** 2)));
      }
      list.push({ a: side * HALF + r0 * COLS + c0, b: side * HALF + r1 * COLS + c1, cut: length, lengthwise, pull, push, bend });
    };
    // From the seam down, so that one pass carries the pull of her shoulders all the way to the hem.
    for (let r = SEWN; r < ROWS; r++) {
      for (const s of [0, 1]) {
        for (let c = 0; c < COLS; c++) link(s, r - 1, c, r, c, 1, 1, 0.3);
        for (let c = 0; c + 1 < COLS; c++) link(s, r, c, r, c + 1, 0, 0.8, 0.12);
        for (let c = 0; c + 1 < COLS; c++) {
          link(s, r - 1, c, r, c + 1, 0.5, 0.35, 0.06);
          link(s, r - 1, c + 1, r, c, 0.5, 0.35, 0.06);
        }
        for (let c = 0; c < COLS; c++) link(s, r - 2, c, r, c, 1, 0, 1, 1);
        for (let c = 0; c + 2 < COLS; c++) link(s, r, c, r, c + 2, 0, 0, 1, 1);
      }
    }
    return {
      a: Uint16Array.from(list, (l) => l.a),
      b: Uint16Array.from(list, (l) => l.b),
      cut: Float64Array.from(list, (l) => l.cut),
      rest: new Float64Array(list.length),
      lengthwise: Float64Array.from(list, (l) => l.lengthwise),
      pull: Float64Array.from(list, (l) => l.pull),
      push: Float64Array.from(list, (l) => l.push),
      bend: Uint8Array.from(list, (l) => l.bend),
    };
  }

  /** Cuts the cloth to the length and width of the sliders. The part on her shoulders always stays the same. */
  private tailor(): void {
    const { length, width, stiffness } = C.cape;
    if (this.made.length === length && this.made.width === width && this.made.stiffness === stiffness) return;
    this.made = { length, width, stiffness };
    this.known = false;
    const t = this.threads;
    const [long, wide] = [length / this.cut.length, width / this.cut.width];
    for (let i = 0; i < t.a.length; i++) {
      const row = Math.floor((t.b[i] % HALF) / COLS);
      const w = 1 + (wide - 1) * smoothstep(1, 6, row);
      t.rest[i] = t.cut[i] * (long * t.lengthwise[i] + w * (1 - t.lengthwise[i]));
      if (t.bend[i]) {
        // Two threads in a row may fold up to this share of their length without any effort.
        t.rest[i] *= 0.97;
        t.push[i] = 0.004 + 0.16 * stiffness * stiffness;
      }
    }
    for (let i = 0; i < N; i++) this.tether[i] = 0;
    for (let i = 0; i < t.a.length; i++) if (t.b[i] - t.a[i] === COLS && !t.bend[i]) this.tether[t.b[i]] = this.tether[t.a[i]] + t.rest[i];
  }

  /** Moves the cloth on by one picture. */
  update(input: CapeInput, dt: number): void {
    const { twist } = input;
    if (twist === 0 && this.swirl === 0) return this.simulate(input, input.rotation, dt);
    // A twirl in the wind would wrap her up. The cloth hangs as if she did not turn, and the picture of it goes around
    // with her: first at her shoulders, last at the hem.
    this.simulate(input, _still.setFromAxisAngle(UP, -twist).premultiply(input.rotation), dt);
    this.turnAlong(input.rotation, twist, dt);
  }

  private turnAlong(rotation: Quaternion, twist: number, dt: number): void {
    const { shown, swirls } = this;
    // It came to the end of a whole turn.
    if (twist === 0) {
      const whole = Math.round(this.swirl / TAU) * TAU;
      for (let r = 0; r < ROWS; r++) swirls[r] -= whole;
    }
    this.swirl = twist;
    let left = 0;
    for (let r = 0; r < ROWS; r++) {
      const s = Math.max(0, r - SEWN + 1) / (ROWS - SEWN);
      swirls[r] += (twist - swirls[r]) * damp(TRAIL * s, dt);
      left = Math.max(left, Math.abs(twist - swirls[r]));
      _q.setFromAxisAngle(_n.set(0, 1, 0).applyQuaternion(rotation), swirls[r]);
      for (const k of [0, HALF]) {
        for (let c = 0; c < COLS; c++) {
          const o = (k + r * COLS + c) * 3;
          _v.fromArray(shown, o).applyQuaternion(_q).toArray(shown, o);
        }
      }
    }
    // The hem still comes round after her.
    if (twist === 0 && left > 0.002) this.swirl = TINY;
  }

  private simulate(input: CapeInput, rotation: Quaternion, dt: number): void {
    const { pose, model, position } = input;
    const cfg = C.cape;
    this.tailor();
    this.body.update(model, rotation);
    this.skirt.update(pose, model, rotation);
    this.pinsBefore.set(this.pins);
    for (let i = 0; i < this.patches.length; i++) patchAt(this.patches[i], model, _v).applyQuaternion(rotation).toArray(this.pins, i * 3);
    this.originBefore.copy(this.origin);
    this.origin.copy(position);
    const chest = this.sk.b.spine_03;
    _chest.multiplyQuaternions(rotation, model.rot[chest]);
    this.chestBefore.copy(this.chestAt);
    this.chestAt.copy(model.pos[chest]).applyQuaternion(rotation);
    this.clock += dt;
    this.feet = input.feet.y;
    if (this.fresh) {
      this.start(input, rotation);
      return;
    }
    if (dt <= 0) return;
    this.ground(input.solids);

    // Wind: the air she runs through, and a light breeze that always comes from about the front, so it never wraps her up.
    this.windBefore.copy(this.wind);
    this.speed.lerp(input.velocity, damp(0.04, dt));
    this.shelter += ((input.tumbling ? 1 : 0) - this.shelter) * damp(0.05, dt);
    this.blow(rotation, dt);

    // Her own motion. Where she stands gets faster or slower, the cloth only follows with a part of that.
    const { tumbling } = input;
    this.messy = tumbling ? 1 : this.messy * (1 - damp(0.4, dt));
    const jolt = this.jolts.all.copy(input.velocityStep).multiplyScalar(tumbling ? 0 : cfg.follow - 1);
    // Falling with her it would weigh nothing, and cover her head.
    if (input.velocityStep.y < 0) jolt.y *= 0.5;
    // Her chest also moves on its own: it drops when her knees give way, bobs and leans. The cloth is moved along with
    // that rather than pushed. A push would go on when her chest stops, and throw it over her head.
    const shift = this.shifts.all.subVectors(this.chestAt, this.chestBefore).multiplyScalar(tumbling ? 1 : lerp(cfg.follow, 1, 0.5));
    // Upwards it is lifted by its seam, so it hangs down again when she comes up.
    if (shift.y > 0) shift.y *= tumbling ? 0 : 0.3;

    // In spins it has to come along, or it would wind up around her. When she rolls or falls over it goes over with her as well.
    _q.multiplyQuaternions(_chest, _inv.copy(this.lastChest).invert());
    quatLog(_q, _v);
    this.lastChest.copy(_chest);
    this.spin += (_v.y / dt - this.spin) * damp(0.05, dt);
    const along = Math.max(cfg.follow * 0.6, 0.9 * smoothstep(5, 14, Math.abs(this.spin)));
    this.turns.all.set(0, _v.y * along, 0);
    const lower = this.tall;
    this.tall = _n.set(0, 1, 0).applyQuaternion(_chest).y;
    if (tumbling) {
      // Not when she comes up again. There it stays behind and hangs down, instead of bunching up at her neck.
      this.turns.all.copy(_v).multiplyScalar(this.tall > lower ? 1 - 0.85 * smoothstep(-0.3, 0.2, this.tall) : 1);
    }

    const steps = Math.min(MOST, Math.floor((this.bank + dt) / H + 1e-6));
    const first = steps === MOST ? dt / MOST : H - this.bank;
    const next = steps === MOST ? dt / MOST : H;
    let was = 0;
    for (let k = 0; k < steps; k++) {
      if (k % LOOK === 0) this.survey(input.solids);
      const at = saturate((first + next * k) / dt);
      this.advance(was, at, 1 / dt);
      was = at;
    }
    for (const s of [this.jolts, this.turns, this.shifts]) s.keep(was);
    this.bank = clamp(this.bank + dt - steps * H, 0, H * 0.999);
    this.show();
  }

  /** Lets it fall into place in no time, for the first picture after a respawn. */
  private start(input: CapeInput, rotation: Quaternion): void {
    this.fresh = false;
    const { rest } = this.cut;
    const { hanging, x, chestAt } = this;
    _v.set(0, 0, 1).applyQuaternion(_chest);
    const yaw = Math.atan2(_v.x, _v.z);
    _q.setFromAxisAngle(_n.set(0, 1, 0), yaw);
    if (!this.known) {
      // Spread out behind her chest as it is at rest, which is the sum of the bones below it
      _w.set(0, 0, 0);
      for (let i: number = this.sk.b.spine_03; i >= 0; i = this.sk.parents[i]) _w.add(this.sk.restPos[i]);
      const long = C.cape.length / this.cut.length;
      for (let i = 0; i < N; i++) {
        const p = rest[i % HALF];
        _v.set(p.x * (i < HALF ? 1 : -1), p.y, p.z).sub(_w);
        if (_v.y < 0) _v.y *= Math.min(1, long);
        _v.toArray(hanging, i * 3);
      }
    }
    for (let o = 0; o < N * 3; o += 3) _v.fromArray(hanging, o).applyQuaternion(_q).add(chestAt).toArray(x, o);
    this.v.fill(0);
    this.last.set(x);
    this.pinsBefore.set(this.pins);
    this.body.before.set(this.body.now);
    this.originBefore.copy(this.origin);
    this.chestBefore.copy(chestAt);
    this.lastChest.copy(_chest);
    this.speed.copy(input.velocity);
    for (const s of [this.jolts, this.turns, this.shifts]) s.clear();
    this.jolt.set(0, 0, 0);
    this.owed.set(0, 0, 0);
    this.spin = this.messy = this.shelter = 0;
    this.tall = 1;
    this.heading = yaw;
    this.bank = 0;
    this.blow(rotation, 0);
    this.windBefore.copy(this.wind);
    this.ground(input.solids);
    this.settling = true;
    for (let k = 0; k < (this.known ? 1 : 8); k++) {
      this.survey(input.solids);
      for (let j = 0; j < 18; j++) this.advance(1, 1, 0);
    }
    this.settling = false;
    if (!this.known) {
      _q.invert();
      for (let o = 0; o < N * 3; o += 3) _v.fromArray(x, o).sub(chestAt).applyQuaternion(_q).toArray(hanging, o);
      this.known = true;
    }
    this.v.fill(0);
    this.last.set(x);
    this.show();
  }

  /** Looks at the ground around the middle of the cape. In a fall her body can be far from where she stands. */
  private ground(solids: readonly Collider[]): void {
    const { x, chestAt, origin } = this;
    _v.set(0, 0, 0);
    for (let c = 0; c < COLS; c++) for (const s of [1, 2]) _v.add(_w.fromArray(x, (s * HALF - COLS + c) * 3));
    _v.divideScalar(COLS * 2).add(chestAt).multiplyScalar(0.5).add(origin);
    this.sheet.update(_v.setY(this.feet), solids);
  }

  private blow(rotation: Quaternion, dt: number): void {
    const { breeze } = C.cape;
    _v.set(0, 0, 1).applyQuaternion(rotation);
    const yaw = Math.atan2(_v.x, _v.z);
    this.side.set(1, 0, 0).applyQuaternion(_chest).setY(0);
    this.front.set(0, 0, 1).applyQuaternion(_chest).setY(0);
    this.across.set(1, 0, 0).applyQuaternion(_chest);
    this.upright = smoothstep(0.1, 0.6, _n.set(0, 1, 0).applyQuaternion(_chest).y);
    let turn = yaw - this.heading;
    turn -= Math.round(turn / TAU) * TAU;
    this.heading += turn * damp(0.5, dt);
    const t = this.clock;
    const from = this.heading + 0.55 * Math.sin(t * 0.37) + 0.3 * Math.sin(t * 0.83 + 1);
    const force = breeze * (0.75 + 0.35 * Math.sin(t * 0.9) + 0.25 * Math.sin(t * 2.1 + 2));
    // Rolling on the ground she shelters it. The wind would blow it past her head there.
    this.wind.copy(this.speed).multiplyScalar(0.85 * this.shelter - 1);
    this.wind.y = clamp(this.wind.y, -4, 9) * 0.8;
    // The plane leans with where she faces, not with how far she bends over.
    this.over.set(0, 1, 0).addScaledVector(this.front, lerp(-SINK, RISE, smoothstep(2, 7, this.wind.y))).normalize();
    // In a fall the air comes around her, so it gets under the cape and lifts it off her back.
    this.wind.addScaledVector(this.front, -0.5 * Math.max(0, this.wind.y));
    // Wind in her back is weaker, or the cape would hide her when she runs backwards.
    const behind = this.wind.x * Math.sin(yaw) + this.wind.z * Math.cos(yaw);
    if (behind > 0) this.wind.addScaledVector(_v.setY(0).normalize(), -behind * 0.75);
    this.wind.x -= Math.sin(from) * force;
    this.wind.z -= Math.cos(from) * force;
    this.wind.y += 0.12 * force;
    // Waves run down the cloth, faster with more wind.
    this.waves += dt * TAU * (0.55 + 0.24 * this.wind.length());
  }

  /** Looks around: which parts of her and which walls every particle can reach before the next look. */
  private survey(solids: readonly Collider[]): void {
    const { x, body, close, planes, planeCount, origin } = this;
    const { now, before, radius } = body;
    for (let i = SEWN * COLS; i < N; i++) {
      if (!this.free[i]) continue;
      const px = x[i * 3];
      const py = x[i * 3 + 1];
      const pz = x[i * 3 + 2];
      let mask = 0;
      for (let k = 0; k < body.count; k++) {
        const o = k * 6;
        const reach = radius[k] + 0.16 + Math.abs(now[o] - before[o]) + Math.abs(now[o + 1] - before[o + 1]) + Math.abs(now[o + 2] - before[o + 2]);
        if (segmentSq(px, py, pz, now, o) < reach * reach) mask |= 1 << k;
      }
      close[i] = mask;

      planeCount[i] = 0;
      // What a wall or a rail holds back this hard slips off it, or it would tear.
      const u = (i - COLS) * 3;
      const long = (this.tether[i] - this.tether[i - COLS]) * SLIP;
      if ((px - x[u]) ** 2 + (py - x[u + 1]) ** 2 + (pz - x[u + 2]) ** 2 > long * long) continue;
      _v.set(px + origin.x, py + origin.y, pz + origin.z);
      let deepest = NEAR;
      for (const s of solids) {
        const b = s.aabb;
        if (_v.x < b.min.x - NEAR || _v.x > b.max.x + NEAR || _v.y < b.min.y - NEAR || _v.y > b.max.y + NEAR || _v.z < b.min.z - NEAR || _v.z > b.max.z + NEAR) continue;
        const d = s.closest(_v, _w, _n);
        // Undersides do not count. A tail that hangs over a rail would get caught below it.
        if (d > NEAR || _n.y < -0.6) continue;
        // The closest one comes first, the second place goes to the next.
        let slot = planeCount[i];
        if (d < deepest) {
          if (slot > 0) for (let j = 0; j < 4; j++) planes[(i * PLANES + 1) * 4 + j] = planes[i * PLANES * 4 + j];
          slot = 0;
          deepest = d;
        } else if (slot >= PLANES) continue;
        planeCount[i] = Math.min(PLANES, planeCount[i] + 1);
        const o = (i * PLANES + slot) * 4;
        planes[o] = _n.x;
        planes[o + 1] = _n.y;
        planes[o + 2] = _n.z;
        planes[o + 3] = _n.dot(_w);
      }
    }
  }

  /** One fixed step. `was` and `at` say how far the last step and this one are from the last picture to this one, 0 to 1. */
  private advance(was: number, at: number, rate: number): void {
    const { x, v, last, from, free, pins, pinsBefore } = this;
    const cfg = C.cape;
    last.set(x);

    // Along with her turn and with her chest. A blow or a fall does both in no time, so turns are spread a little.
    const { shift, owed, kick, jolt } = this;
    this.shifts.give(was, at, shift.set(0, 0, 0));
    this.turns.give(was, at, owed);
    quatExp(_v.copy(owed).multiplyScalar(PAY), this.turn);
    owed.multiplyScalar(1 - PAY);
    {
      const { x: qx, y: qy, z: qz, w: qw } = this.turn;
      const { x: cx, y: cy, z: cz } = _v.lerpVectors(this.chestBefore, this.chestAt, at);
      const [a, b, c] = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)];
      const [d, e, f] = [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)];
      const [g, h, k] = [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)];
      for (let o = 0; o < N * 3; o += 3) {
        const px = x[o] + shift.x - cx;
        const py = x[o + 1] + shift.y - cy;
        const pz = x[o + 2] + shift.z - cz;
        x[o] = cx + a * px + b * py + c * pz;
        x[o + 1] = cy + d * px + e * py + f * pz;
        x[o + 2] = cz + g * px + h * py + k * pz;
        const vx = v[o];
        const vy = v[o + 1];
        const vz = v[o + 2];
        v[o] = a * vx + b * vy + c * vz;
        v[o + 1] = d * vx + e * vy + f * vz;
        v[o + 2] = g * vx + h * vy + k * vz;
      }
    }
    this.jolts.give(was, at, jolt);
    kick.copy(jolt).multiplyScalar(PAY).clampLength(0, JOLT * H);
    jolt.sub(kick);

    // Weight, air and her own changes of speed
    const { side, front, across, over, chestAt } = this;
    const wind = _w.lerpVectors(this.windBefore, this.wind, at);
    const leave = LEAVE * this.upright;
    const calm = Math.exp(-(this.settling ? 6 : 0.4 + 1.6 * cfg.damping) * H);
    const even = 1 - Math.exp(-(this.settling ? 40 : 24 * cfg.damping) * H);
    const drop = cfg.weight * H;
    const gust = cfg.flutter * 1.6 * wind.length();
    // The tails spread wider the faster she is, and find back to their own sides when she gets up from a fall.
    const spread = cfg.spread * (32 + 5 * Math.hypot(wind.x, wind.z) + 80 * this.messy * this.upright) * H;
    const { rest } = this.cut;
    for (let i = 0; i < N; i++) {
      const o = i * 3;
      from[o] = x[o];
      from[o + 1] = x[o + 1];
      from[o + 2] = x[o + 2];
      if (!free[i]) continue;
      const c = i % COLS;
      const r = Math.floor((i % HALF) / COLS);
      const l = (c ? i - 1 : i) * 3;
      const k = (c < COLS - 1 ? i + 1 : i) * 3;
      const u = (i - COLS) * 3;
      const w = (r < ROWS - 1 ? i + COLS : i) * 3;
      // Out of the cloth, from its neighbours
      const ax = x[k] - x[l];
      const ay = x[k + 1] - x[l + 1];
      const az = x[k + 2] - x[l + 2];
      const bx = x[w] - x[u];
      const by = x[w + 1] - x[u + 1];
      const bz = x[w + 2] - x[u + 2];
      let nx = ay * bz - az * by;
      let ny = az * bx - ax * bz;
      let nz = ax * by - ay * bx;
      const size = Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-9;
      nx /= size;
      ny /= size;
      nz /= size;
      const rx = wind.x - v[o];
      const ry = wind.y - v[o + 1];
      const rz = wind.z - v[o + 2];
      const flow = Math.sqrt(rx * rx + ry * ry + rz * rz);
      const down = (r - 1) / (ROWS - 2);
      const own = i < HALF ? 0 : 1.7;
      const wave = Math.sin(this.waves - down * 8.5 + c * 0.35 + own) + 0.6 * Math.sin(this.waves * 1.63 - down * 13 - c * 0.5 + own * 2);
      const across = rx * nx + ry * ny + rz * nz + gust * wave * down;
      // Most of the air pushes against the cloth, the rest drags along it. That keeps the tails stretched out.
      const grip = cfg.air * 0.5 * flow * H;
      const push = (across * grip * 0.65) / (1 + grip);
      const drag = (grip * 0.35) / (1 + grip);
      // Neighbours even out their speeds, that is what makes it heavy.
      const mx = (v[u] + v[w] + v[l] + v[k]) * 0.25;
      const my = (v[u + 1] + v[w + 1] + v[l + 1] + v[k + 1]) * 0.25;
      const mz = (v[u + 2] + v[w + 2] + v[l + 2] + v[k + 2]) * 0.25;
      // The cut of the tails holds them apart, like wings.
      const s = i < HALF ? 1 : -1;
      const out = ((x[o] - chestAt.x) * side.x + (x[o + 2] - chestAt.z) * side.z) * s;
      const wing = Math.max(0, rest[i % HALF].x - out) * spread * Math.min(1, (r - 2) / 6) * s;
      // It belongs on her back. What gets past her shoulders slides back over them.
      const ahead = (x[o] - chestAt.x) * front.x + (x[o + 2] - chestAt.z) * front.z;
      const back = ahead > 0 ? Math.min(0.25, ahead) * 140 * H : 0;
      v[o] = (v[o] + (mx - v[o]) * even + nx * push + rx * drag) * calm + kick.x + side.x * wing - front.x * back;
      v[o + 1] = (v[o + 1] + (my - v[o + 1]) * even + ny * push + ry * drag) * calm + kick.y - drop;
      v[o + 2] = (v[o + 2] + (mz - v[o + 2]) * even + nz * push + rz * drag) * calm + kick.z + side.z * wing - front.z * back;

      // Wind and jumps lift it behind her, but not over her head: it turns back at a plane from her shoulders.
      const p = (i - (i % HALF) + (SEWN - 1) * COLS + c) * 3;
      const high = (x[o] - x[p]) * over.x + (x[o + 1] - x[p + 1]) * over.y + (x[o + 2] - x[p + 2]) * over.z - OVER;
      if (high > 0 && leave > 0) {
        const up = v[o] * over.x + v[o + 1] * over.y + v[o + 2] * over.z + high * leave;
        if (up > 0) {
          v[o] -= over.x * up;
          v[o + 1] -= over.y * up;
          v[o + 2] -= over.z * up;
        }
      }
    }
    // The tails never swap sides or lie across each other: each place on the left one stays left of its twin on the right.
    for (let i = PARTS * COLS; i < HALF; i++) {
      const p = i * 3;
      const q = p + HALF * 3;
      const apart = (x[p] - x[q]) * across.x + (x[p + 1] - x[q + 1]) * across.y + (x[p + 2] - x[q + 2]) * across.z;
      const missing = rest[i].x * APART - apart;
      if (missing <= 0) continue;
      const speed = (v[p] - v[q]) * across.x + (v[p + 1] - v[q + 1]) * across.y + (v[p + 2] - v[q + 2]) * across.z;
      const d = (Math.min(2, missing * LEAVE) - speed) / 2;
      if (d <= 0) continue;
      v[p] += across.x * d;
      v[p + 1] += across.y * d;
      v[p + 2] += across.z * d;
      v[q] -= across.x * d;
      v[q + 1] -= across.y * d;
      v[q + 2] -= across.z * d;
    }
    for (let i = 0; i < N; i++) {
      const o = i * 3;
      if (free[i]) {
        x[o] += v[o] * H;
        x[o + 1] += v[o + 1] * H;
        x[o + 2] += v[o + 2] * H;
        continue;
      }
      const p = (i < HALF ? i : i - HALF + SEWN * COLS) * 3;
      for (let j = 0; j < 3; j++) x[o + j] = pinsBefore[p + j] + (pins[p + j] - pinsBefore[p + j]) * at;
    }

    this.hold();
    this.touching.fill(0);
    this.collide(x, from, at, rate);
    this.mend();

    // What is left of the way is the new speed. Obstacles stop it, but never throw it.
    const { touch, touching } = this;
    for (let i = 0; i < N; i++) {
      const o = i * 3;
      if (!free[i]) {
        v[o] = (x[o] - last[o]) / H;
        v[o + 1] = (x[o + 1] - last[o + 1]) / H;
        v[o + 2] = (x[o + 2] - last[o + 2]) / H;
        continue;
      }
      let vx = (x[o] - from[o]) / H;
      let vy = (x[o + 1] - from[o + 1]) / H;
      let vz = (x[o + 2] - from[o + 2]) / H;
      if (touching[i]) {
        const t = i * 6;
        const nx = touch[t];
        const ny = touch[t + 1];
        const nz = touch[t + 2];
        const most = 4 / Math.max(4, Math.hypot(touch[t + 3], touch[t + 4], touch[t + 5]));
        const ux = touch[t + 3] * most;
        const uy = touch[t + 4] * most;
        const uz = touch[t + 5] * most;
        const into = Math.min(0, (vx - ux) * nx + (vy - uy) * ny + (vz - uz) * nz);
        vx -= nx * into;
        vy -= ny * into;
        vz -= nz * into;
        const rub = touching[i] === 1 ? 0.03 : 0.12;
        vx += (ux - vx) * rub;
        vy += (uy - vy) * rub;
        vz += (uz - vz) * rub;
      }
      const fast = FASTEST / Math.max(FASTEST, Math.sqrt(vx * vx + vy * vy + vz * vz));
      v[o] = vx * fast;
      v[o + 1] = vy * fast;
      v[o + 2] = vz * fast;
    }
  }

  /** The threads. */
  private hold(): void {
    const { x, free, tether } = this;
    const { a, b, rest, pull, push, bend } = this.threads;
    // Down and back up again, so that the hem holds together as well.
    const n = a.length;
    for (let j = 0; j < n * 2; j++) {
      const i = j < n ? j : n * 2 - 1 - j;
      if (j >= n && bend[i]) continue;
      const p = a[i] * 3;
      const q = b[i] * 3;
      const dx = x[q] - x[p];
      const dy = x[q + 1] - x[p + 1];
      const dz = x[q + 2] - x[p + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9;
      const off = d - rest[i];
      const firm = off > 0 ? pull[i] : push[i];
      if (firm === 0) continue;
      const wa = free[a[i]];
      const k = (off * firm) / (d * (wa + 1));
      x[p] += dx * k * wa;
      x[p + 1] += dy * k * wa;
      x[p + 2] += dz * k * wa;
      x[q] -= dx * k;
      x[q + 1] -= dy * k;
      x[q + 2] -= dz * k;
    }
    // Both halves are one piece between her shoulder blades.
    for (let r = SEWN; r < PARTS; r++) {
      const p = r * COLS * 3;
      const q = p + HALF * 3;
      for (let j = 0; j < 3; j++) x[p + j] = x[q + j] = (x[p + j] + x[q + j]) / 2;
    }
    // Nothing gets further from the seam than the cloth is long, and no thread stretches for real.
    for (let i = 0; i < N; i++) {
      if (!free[i]) continue;
      const q = i * 3;
      const p = (i - (i % HALF) + (SEWN - 1) * COLS + (i % COLS)) * 3;
      let dx = x[q] - x[p];
      let dy = x[q + 1] - x[p + 1];
      let dz = x[q + 2] - x[p + 2];
      let d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > tether[i]) {
        const k = 1 - tether[i] / d;
        x[q] -= dx * k;
        x[q + 1] -= dy * k;
        x[q + 2] -= dz * k;
      }
      const u = q - COLS * 3;
      const most = (tether[i] - tether[i - COLS]) * 1.03;
      dx = x[q] - x[u];
      dy = x[q + 1] - x[u + 1];
      dz = x[q + 2] - x[u + 2];
      d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > most) {
        const k = 1 - most / d;
        x[q] -= dx * k;
        x[q + 1] -= dy * k;
        x[q + 2] -= dz * k;
      }
    }
  }

  /** Obstacles must not tear it either: threads that got far too long give in to each other. */
  private mend(): void {
    const { x, free } = this;
    const { a, b, rest, bend } = this.threads;
    for (let i = 0; i < a.length; i++) {
      if (bend[i]) continue;
      const p = a[i] * 3;
      const q = b[i] * 3;
      const dx = x[q] - x[p];
      const dy = x[q + 1] - x[p + 1];
      const dz = x[q + 2] - x[p + 2];
      const most = rest[i] * SLACK;
      const sq = dx * dx + dy * dy + dz * dz;
      if (sq <= most * most) continue;
      const wa = free[a[i]];
      const k = (1 - most / Math.sqrt(sq)) / (wa + 1);
      x[p] += dx * k * wa;
      x[p + 1] += dy * k * wa;
      x[p + 2] += dz * k * wa;
      x[q] -= dx * k;
      x[q + 1] -= dy * k;
      x[q + 2] -= dz * k;
    }
  }

  /** Moves particles out of her body, her skirt, walls and the ground, in this order. `from` moves along, so nothing gains speed. */
  private collide(x: Float64Array, from: Float64Array | null, at: number, rate: number): void {
    const { free, close, body, skirt, planes, planeCount, sheet } = this;
    const { now, before, radius } = body;
    const { o: waist, down, left, back } = skirt;
    const ox = this.originBefore.x + (this.origin.x - this.originBefore.x) * at;
    const oy = this.originBefore.y + (this.origin.y - this.originBefore.y) * at;
    const oz = this.originBefore.z + (this.origin.z - this.originBefore.z) * at;
    const past = 1 - at;
    for (let i = 0; i < N; i++) {
      if (!free[i]) continue;
      const q = i * 3;
      let px = x[q];
      let py = x[q + 1];
      let pz = x[q + 2];
      for (let mask = close[i]; mask; mask &= mask - 1) {
        const k = 31 - Math.clz32(mask & -mask);
        const o = k * 6;
        const ax = now[o] * at + before[o] * past;
        const ay = now[o + 1] * at + before[o + 1] * past;
        const az = now[o + 2] * at + before[o + 2] * past;
        const dx = now[o + 3] * at + before[o + 3] * past - ax;
        const dy = now[o + 4] * at + before[o + 4] * past - ay;
        const dz = now[o + 5] * at + before[o + 5] * past - az;
        let t = ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / (dx * dx + dy * dy + dz * dz + 1e-9);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const nx = px - ax - dx * t;
        const ny = py - ay - dy * t;
        const nz = pz - az - dz * t;
        const r = radius[k] + GAP;
        const sq = nx * nx + ny * ny + nz * nz;
        if (sq >= r * r || sq < 1e-10) continue;
        const d = Math.sqrt(sq);
        // How fast this place of her body moves
        const s = 1 - t;
        const ux = ((now[o] - before[o]) * s + (now[o + 3] - before[o + 3]) * t) * rate;
        const uy = ((now[o + 1] - before[o + 1]) * s + (now[o + 4] - before[o + 4]) * t) * rate;
        const uz = ((now[o + 2] - before[o + 2]) * s + (now[o + 5] - before[o + 5]) * t) * rate;
        const out = Math.min(r - d, PUSH + Math.max(0, ux * nx + uy * ny + uz * nz) * (H / d)) / d;
        px += nx * out;
        py += ny * out;
        pz += nz * out;
        if (from) this.note(i, 1, nx / d, ny / d, nz / d, ux, uy, uz);
      }

      const sx = px - waist.x;
      const sy = py - waist.y;
      const sz = pz - waist.z;
      const h = sx * down.x + sy * down.y + sz * down.z;
      if (h > -TOP) {
        const lx = sx * left.x + sy * left.y + sz * left.z;
        const lz = sx * back.x + sy * back.y + sz * back.z;
        const reach = Math.sqrt(lx * lx + lz * lz) + 1e-6;
        // It takes over from her hips over a few centimetres. The hem moves most, so the cape stays further off there.
        const deep = (skirt.at(h, Math.atan2(lx, lz)) + GAP + 0.015 + 0.08 * Math.max(0, h) - reach) * smoothstep(-TOP, -TOP + 0.06, h);
        // Cloth that is far inside went under the skirt on its own, and stays there until it comes out.
        if (from) this.under[i] = deep > LOST || (this.under[i] && deep > 0) ? 1 : 0;
        const most = this.under[i] ? 0.2 : LOST;
        if (deep > 0 && deep < most) {
          const out = Math.min(this.under[i] ? PUSH * 2 : from ? SKIRT_PUSH : SKIRT_PUSH * 2, deep) * Math.min(1, (most - deep) / 0.08);
          const nx = (left.x * lx + back.x * lz) / reach;
          const ny = (left.y * lx + back.y * lz) / reach;
          const nz = (left.z * lx + back.z * lz) / reach;
          px += nx * out;
          py += ny * out;
          pz += nz * out;
          if (from) this.note(i, 1, nx, ny, nz, 0, 0, 0);
        }
      }

      for (let k = 0; k < planeCount[i]; k++) {
        const o = (i * PLANES + k) * 4;
        const nx = planes[o];
        const ny = planes[o + 1];
        const nz = planes[o + 2];
        let deep = planes[o + 3] + GAP - (nx * (px + ox) + ny * (py + oy) + nz * (pz + oz));
        // Cloth that a corner has caught is pulled through it rather than torn.
        if (deep <= 0 || deep > 0.18) continue;
        deep = Math.min(deep, PUSH - Math.min(0, this.speed.x * nx + this.speed.y * ny + this.speed.z * nz) * H);
        px += nx * deep;
        py += ny * deep;
        pz += nz * deep;
        if (from) this.note(i, 2, nx, ny, nz, -this.speed.x, -this.speed.y, -this.speed.z);
      }
      const slope = sheet.height(px + ox, pz + oz);
      if (py + oy < slope + FLOOR_GAP) {
        const floor = sheet.floor(px + ox, pz + oz);
        // Lying next to a step, her shoulders are lower than the sheet over it.
        const shoulder = x[(i - (i % HALF) + (SEWN - 1) * COLS + (i % COLS)) * 3 + 1] + oy;
        const ground = Math.max(floor, Math.min(slope, shoulder));
        const deep = ground + FLOOR_GAP - py - oy;
        if (slope - floor < KERB && deep > 0) {
          // Up at once from ground that it falls onto. A rail that it gets dragged over counts as ground all of a sudden,
          // and lifts it bit by bit.
          const falls = Math.max(0, this.last[q + 1] - x[q + 1]) - Math.min(0, this.speed.y) * H;
          py += Math.min(deep, PUSH * 2 + falls);
          if (from) this.note(i, 2, 0, 1, 0, -this.speed.x, 0, -this.speed.z);
        }
      }
      if (from) {
        from[q] += px - x[q];
        from[q + 1] += py - x[q + 1];
        from[q + 2] += pz - x[q + 2];
      }
      x[q] = px;
      x[q + 1] = py;
      x[q + 2] = pz;
    }
  }

  private note(i: number, what: number, nx: number, ny: number, nz: number, ux: number, uy: number, uz: number): void {
    const { touch } = this;
    const t = i * 6;
    this.touching[i] = what;
    touch[t] = nx;
    touch[t + 1] = ny;
    touch[t + 2] = nz;
    touch[t + 3] = ux;
    touch[t + 4] = uy;
    touch[t + 5] = uz;
  }

  /** Blends the last two steps into the picture, and puts the seam exactly where the suit is in it. */
  private show(): void {
    const { shown, x, last, pins } = this;
    const t = this.bank / H;
    for (let o = 0; o < N * 3; o++) shown[o] = last[o] + (x[o] - last[o]) * t;
    for (let s = 0; s < 2; s++) {
      for (let c = 0; c < COLS; c++) {
        const seam = (s * HALF + (SEWN - 1) * COLS + c) * 3;
        const own = (s * SEWN * COLS + (SEWN - 1) * COLS + c) * 3;
        const dx = pins[own] - shown[seam];
        const dy = pins[own + 1] - shown[seam + 1];
        const dz = pins[own + 2] - shown[seam + 2];
        for (let r = 0; r < 9; r++) {
          const o = (s * HALF + r * COLS + c) * 3;
          if (r < SEWN) {
            const p = (s * SEWN * COLS + r * COLS + c) * 3;
            for (let j = 0; j < 3; j++) shown[o + j] = pins[p + j];
          } else {
            const k = 1 - (r - SEWN + 1) / 8;
            shown[o] += dx * k;
            shown[o + 1] += dy * k;
            shown[o + 2] += dz * k;
          }
        }
      }
    }
    this.collide(shown, null, 1, 0);
  }
}

/** Squared distance from a point to a stick of `ends`. */
function segmentSq(px: number, py: number, pz: number, ends: Float64Array, o: number): number {
  const dx = ends[o + 3] - ends[o];
  const dy = ends[o + 4] - ends[o + 1];
  const dz = ends[o + 5] - ends[o + 2];
  let t = ((px - ends[o]) * dx + (py - ends[o + 1]) * dy + (pz - ends[o + 2]) * dz) / (dx * dx + dy * dy + dz * dz + 1e-9);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = px - ends[o] - dx * t;
  const y = py - ends[o + 1] - dy * t;
  const z = pz - ends[o + 2] - dz * t;
  return x * x + y * y + z * z;
}
