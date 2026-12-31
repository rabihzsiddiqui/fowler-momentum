import { Matrix4, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { DEG, clamp, damp, lerp, saturate, smooth, smoothstep } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { ModelSpace, Skeleton } from './skeleton';

/** Where a feather sits. `at` runs along the wing: -1 is the middle of her back, 0 the shoulder, 1 the elbow, 2 the wrist, 3 the tip of the arm. */
interface Quill {
  side: 1 | -1;
  at: number;
  /** Its angle in the open wing, from straight back towards the tip. */
  turn: number;
  length: number;
  width: number;
  /** Rows lie over each other: 0 for the long feathers, then the shorter ones that cover their roots. */
  row: number;
  /** Its place in the row, from her back. */
  nth: number;
  /** When its turn comes, from 0 for the first to 1 for the last. */
  order: number;
  /** The piece of her cape that it is made of: from and to, outwards from the middle of her back, then down from the collar. 0 to 1. */
  piece: [number, number, number, number];
}

/** The last feather waits this long for the first, as a share of the time in which all of them change. */
const WAIT = 0.45;
/** Opening goes on after she takes off, so that the tips whip out of the cape while the beat begins. */
const LATE = 1.35;
/** Where the rows of feathers begin and end on her cape. Together they cover it down from the collar. */
const DOWN = [[0.3, 1], [0.2, 0.68], [0.1, 0.44], [0.035, 0.26]] as const;
/** Pieces reach under their neighbours by this share of their width, so that no line shows between them. */
const UNDER = 0.22;
/** Feathers of a wing that is larger than her arms are longer than in Peak Fowler. */
const LONG = 1.12;
const WIDE = 1.3;

/** The feathers her cape turns into in Peak Fowler, laid out the same way along longer arms. */
function quills(): Quill[] {
  const list: Quill[] = [];
  /** `close` above 1 puts more of them near her back. */
  const add = (row: number, count: number, from: number, to: number, close: number, shape: (t: number) => [turn: number, length: number, width: number]) => {
    for (let i = 0; i < count; i++) {
      const t = (i / (count - 1)) ** close;
      const at = lerp(from, to, t);
      const [turn, length, width] = shape(t);
      const order = saturate((at + 1) / 3.8 + row * 0.07);
      // One feather in every row lies over the place where the two wings meet.
      for (const side of at > -1 ? ([1, -1] as const) : ([1] as const)) {
        list.push({ side, at, turn: turn * DEG, length: length * LONG, width: width * WIDE, row, nth: i, order, piece: [0, 1, 0, 1] });
      }
    }
  };
  // The long feathers: a fan that opens from her spine to the arm and is short in the middle of her back, along the
  // arm, and the fingers of the wing.
  add(0, 11, -1, 0.85, 1, (t) => [lerp(0, 9, t), lerp(0.36, 0.65, smooth(Math.min(1, t * 1.25))), 0.15]);
  add(0, 6, 1.02, 1.95, 1, (t) => [lerp(11, 24, t), 0.65 + t * 0.04, 0.135]);
  add(0, 8, 2.1, 2.95, 1, (t) => [lerp(29, 80, t ** 1.1), 0.66 + Math.sin(t * Math.PI * 0.8) * 0.12, lerp(0.125, 0.095, t)]);
  // Two rows of shorter ones over their roots, and one of small ones along the front edge.
  add(1, 20, -1, 2.85, 1.2, (t) => [lerp(0, 62, t ** 2.2), lerp(0.24, 0.35, smooth(Math.min(1, t * 3.5))) - 0.02 * t, 0.115]);
  add(2, 19, -1, 2.75, 1.2, (t) => [lerp(0, 58, t ** 2.4), lerp(0.15, 0.2, Math.min(1, t * 3)), 0.095]);
  add(3, 18, -1, 2.8, 1.1, (t) => [lerp(0, 58, t ** 2.4), 0.1, 0.07]);
  // Every row takes the cape apart into strips from the middle of her back to the edge, in the order of its feathers.
  DOWN.forEach(([top, bottom], row) => {
    for (const side of [1, -1]) {
      const strips = list.filter((q) => q.row === row && q.side === side && q.at > -1).sort((a, b) => a.at - b.at);
      const n = strips.length;
      strips.forEach((q, i) => (q.piece = [Math.max(0, (i - UNDER) / n), Math.min(1, (i + 1 + UNDER) / n), top + (row === 0 ? 0.12 * (i / n) : 0), bottom]));
    }
    for (const q of list) if (q.row === row && q.at === -1) q.piece = [0, 1 / 12, top, bottom];
  });
  return list;
}

/** Shape of both wings at one moment. */
const [RAISE, SWEEP, PITCH, STRETCH, OPEN, SIZE] = [0, 3, 4, 5, 6, 7];
/** Hanging down her back, where the cape is. Three angles above the horizon come first: upper arm, forearm, hand. */
const HANG = -74;
const CLOSED = [HANG, HANG, HANG, 40, 8, 0.75, 0] as const;
/** The beat is this far down after a third of its time. It starts hard and runs out. */
const PUNCH = 0.62;
/** The small wings of a small jump: their size, and how much sooner they are a cape again. */
const SMALL = 0.42;
const SOON = 0.62;
/** They only reach out all the way in the beat, so that they can still stay small when the button comes up early. */
const FIRST = 0.62;
/** How far the wings sink while she shoots up between them (°). */
const SINK = 10;
/** How the arm of an open wing is bent: up from the shoulder, then level, then down a little. */
const ARCH = [13, 0, -11] as const;
/** Upper arm, forearm and hand (m). */
const BONES = [0.32, 0.4, 0.24] as const;
/** Where the wings grow from, at rest: on her spine, and behind her shoulder blade. For her left side. */
const SPINE = new Vector3(0, 1.335, -0.12);
const BLADE = new Vector3(0.13, 1.4, -0.135);
/** How far from her spine the feathers have turned from her back to the arm, along the wing. */
const FAN = 1.9;
/** The longest feathers reach past the tip of the arm (m). */
const BEYOND = 0.5;
/** The wing never gets smaller than this next to a wall. */
const TIGHT = 0.3;
/** Time between two moments that tell how fast a feather moves (s). */
const LATELY = 0.012;

/** Smooth curve through values at times, flat where it turns back. Never swings past them. */
export function track(times: readonly number[], values: readonly number[], t: number): number {
  const last = times.length - 1;
  if (t <= times[0]) return values[0];
  if (t >= times[last]) return values[last];
  let i = 0;
  while (t > times[i + 1]) i++;
  const h = Math.max(1e-4, times[i + 1] - times[i]);
  const slope = (k: number) => (k < 0 || k >= last ? 0 : (values[k + 1] - values[k]) / Math.max(1e-4, times[k + 1] - times[k]));
  const tangent = (a: number, b: number) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  const u = (t - times[i]) / h;
  const [u2, u3] = [u * u, u * u * u];
  const [m0, m1] = [tangent(slope(i - 1), slope(i)) * h, tangent(slope(i), slope(i + 1)) * h];
  return (2 * u3 - 3 * u2 + 1) * values[i] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * values[i + 1] + (u3 - u2) * m1;
}

/** A feather that came off, in the world. */
interface Loose {
  at: Vector3;
  velocity: Vector3;
  turn: Quaternion;
  axis: Vector3;
  spin: number;
  age: number;
  life: number;
  size: Vector3;
}
/** Most feathers that fly off at once. */
const LOOSE = 24;

interface Joints {
  /** Middle of her back, shoulder, elbow, wrist, tip. */
  now: Vector3[];
  before: Vector3[];
  /** How much of its size fits next to walls. */
  room: number;
}

const X = new Vector3(1, 0, 0);
const _v = new Vector3();
const _w = new Vector3();
const _q = new Quaternion();
const _turn = new Quaternion();
const _m = new Matrix4();
const _roll = new Matrix4();
const _hit = new RayHit();
const _down = new Vector3();
const _back = new Vector3();
const _root = new Vector3();
const _speed = new Vector3();
const _out = new Vector3();
const _trail = new Vector3();
const _way = new Vector3();
const _face = new Vector3();
const _hang = new Vector3();
const _across = new Vector3();
const _spine = new Vector3();
const _size = new Vector3();

/**
 * The wings of her double jump. Her cape comes apart into feathers that fan out into two wings, they beat once, sink
 * down and lie together again as the cape.
 *
 * Every feather is a piece of the cloth. `morph` says how far it is on its way: at 0 it lies in its place in the cape,
 * wherever the cloth hangs or flies at that moment, at 1 in its place in the wing. The cloth itself is calculated all
 * the time as if nothing happened, so the cape that comes back is the one that would have been there anyway.
 */
export class Wings {
  readonly quills = quills();
  /** Every feather and every loose one: where it is, seen from where she stands. */
  readonly places: Float32Array;
  /** For each of them: how much it bends, how much it glows, 1 with a golden rim, and how much of it is feather and not cape. */
  readonly looks: Float32Array;
  /** Feathers to draw, from the first. None while the wings are closed and nothing flies. */
  count = 0;
  /** 0 is a cape, 1 are wings. */
  open = 0;
  /** Which end of a feather goes first: 1 its root, as the cape comes apart, -1 its tip, so that the cape grows back from the roots down. */
  lead = 1;
  /** The cape is made of feathers right now. */
  get out(): boolean {
    return this.state !== 'closed';
  }
  readonly joints: readonly [Joints, Joints];

  private state: 'closed' | 'flap' | 'fold' = 'closed';
  private time = 0;
  /** Shape now, and the one it started from. */
  private readonly shape = new Float64Array(SIZE);
  private readonly shapeBefore = new Float64Array(SIZE);
  private readonly from = new Float64Array(CLOSED);
  /** How far every feather was when that began. */
  private readonly held: Float32Array;
  /** Only a small jump, and how far they are on their way to that size. */
  private light = false;
  private less = 0;
  /** How far they reach out, 1 is all the way. */
  private span = 1;
  /** She jumped again while the wings were out. */
  private again = false;
  /** How far the front edge of a wing is at its shoulder, elbow, wrist and tip, and how far it was at the start. */
  readonly edge = new Float32Array(4);
  private readonly edgeHeld = new Float32Array(4);
  private readonly loose: Loose[] = [];
  private readonly heart = new Vector3();
  private readonly chest: number;

  constructor(sk: Skeleton) {
    this.chest = sk.b.spine_03;
    for (let i = this.chest; i >= 0; i = sk.parents[i]) this.heart.add(sk.restPos[i]);
    const most = this.quills.length + LOOSE;
    this.places = new Float32Array(most * 16);
    this.looks = new Float32Array(most * 4);
    this.held = new Float32Array(this.quills.length);
    this.quills.forEach((q, i) => (this.looks[i * 4 + 2] = q.row === 1 ? smoothstep(-0.2, 1, q.at) : 0));
    const joints = (): Joints => ({ now: Array.from({ length: 5 }, () => new Vector3()), before: Array.from({ length: 5 }, () => new Vector3()), room: 1 });
    this.joints = [joints(), joints()];
    this.shape.set(CLOSED);
  }

  /** One flap. */
  flap(): void {
    this.again = this.state !== 'closed';
    this.keep();
    this.state = 'flap';
    this.time = this.less = 0;
    this.light = false;
    if (!this.again) for (const j of this.joints) j.room = 1;
  }

  /** It is only a small jump: small wings, one short flick, and back. */
  small(): void {
    if (this.state === 'flap' && this.time < C.wings.open + C.wings.beat) this.light = true;
  }

  /** Something else needs her now: the wings turn back at once. */
  fold(): void {
    if (this.state !== 'flap') return;
    const [, , , , end] = this.beats();
    if (end - this.time < C.wings.quick) return;
    this.keep();
    this.state = 'fold';
    this.time = 0;
  }

  reset(): void {
    this.state = 'closed';
    this.shape.set(CLOSED);
    this.loose.length = 0;
    this.open = this.count = 0;
    this.edge.fill(0);
  }

  /** What comes next begins where everything is now. */
  private keep(): void {
    this.from.set(this.shape);
    for (let i = 0; i < this.held.length; i++) this.held[i] = this.state === 'closed' ? 0 : this.looks[i * 4 + 3];
    this.edgeHeld.set(this.edge);
  }

  /** How far something is from the cape to the wing, when its turn comes at `order` and it began at `held`. Her back goes first, both ways. */
  morph(order: number, held: number): number {
    const { open, quick } = C.wings;
    const turn = (t: number, all: number) => smooth(saturate((t / Math.max(1e-3, all) - order * WAIT) / (1 - WAIT)));
    if (this.state === 'closed') return 0;
    if (this.state === 'fold') return held * (1 - turn(this.time, quick));
    const [, , , down, end] = this.beats();
    if (this.time > down) return 1 - turn(this.time - down, end - down);
    return lerp(held, 1, turn(this.time, open * LATE));
  }

  /** Seconds since the start at which the wings are open, down, begin to fold, and are gone. */
  private beats(): [number, number, number, number, number] {
    const { open, beat } = C.wings;
    const hold = this.light ? 0.01 : C.wings.hold;
    const fold = C.wings.fold * (this.light ? SOON : 1);
    return [0, open, open + beat, open + beat + hold, open + beat + hold + fold];
  }

  /** The shape at a time since it started to flap or fold. */
  private evaluate(t: number, out: Float64Array): void {
    const { from } = this;
    if (this.state === 'fold') {
      const w = smooth(saturate(t / Math.max(1e-3, C.wings.quick)));
      for (let i = 0; i < SIZE; i++) out[i] = lerp(from[i], CLOSED[i], w);
      return;
    }
    const { up, down, lag, twist } = C.wings;
    const T = this.beats();
    const [, a, b] = T;
    const S = [0, a, lerp(a, b, 1 / 3), b, T[3], T[4]];
    const raise = [HANG, up, lerp(up, -down, PUNCH), -down, -down - SINK, HANG];
    const open = track(T, [0, 1, 1, 1, 0], t);
    // The outer parts follow the shoulder, so the stroke runs through the wing like a whip.
    for (const k of [0, 1, 2]) out[RAISE + k] = track(S, raise, t - k * lag) + ARCH[k] * open;
    // After the beat they stay behind her, swept back by the air she shoots up through.
    out[SWEEP] = track(T, [CLOSED[SWEEP], 14, 18, 34, CLOSED[SWEEP]], t);
    // On the way down the front edge leads, and the wing pushes the air behind her.
    out[PITCH] = track(S, [CLOSED[PITCH], twist * 0.4, twist, twist * 0.7, twist * 0.5, CLOSED[PITCH]], t);
    out[STRETCH] = track(T, [CLOSED[STRETCH], 1, 1, 0.97, CLOSED[STRETCH]], t);
    out[OPEN] = open;
    if (!this.again) return;
    const w = smooth(saturate(t / Math.max(1e-3, C.wings.open)));
    for (let i = 0; i < SIZE; i++) out[i] = lerp(from[i], out[i], w);
  }

  update(input: { model: ModelSpace; position: Vector3; rotation: Quaternion; velocity: Vector3 }, world: CollisionWorld, dt: number): void {
    const { model, position, rotation } = input;
    let fresh = 0;
    if (this.state !== 'closed') {
      const was = this.time;
      this.time += dt;
      const T = this.beats();
      if (this.time >= (this.state === 'fold' ? C.wings.quick : T[4])) {
        this.state = 'closed';
        this.shape.set(CLOSED);
      } else {
        this.evaluate(this.time, this.shape);
        this.evaluate(Math.max(0, this.time - LATELY), this.shapeBefore);
        // They come off at the end of the beat. A small one costs her one or two.
        const off = T[2];
        if (this.state === 'flap' && was < off && this.time >= off) fresh = Math.min(LOOSE, Math.round(C.wings.loose * (this.light ? 0.2 : 1)));
        if (this.state === 'flap') {
          if (this.light) this.less += (1 - this.less) * damp(0.03, dt);
          this.span = lerp(lerp(FIRST, 1, smoothstep(T[1] * 0.5, lerp(T[1], T[2], 0.65), this.time)), SMALL, this.less);
        }
      }
    }
    const { shape } = this;
    this.open = this.state === 'closed' ? 0 : shape[OPEN];
    const closing = this.state === 'fold' || this.time > this.beats()[2];
    this.lead += ((closing ? -1 : 1) - this.lead) * (this.state === 'closed' ? 1 : damp(0.02, dt));
    this.count = 0;
    for (let i = 0; i < 4; i++) this.edge[i] = this.morph(i / 3, this.edgeHeld[i]);
    if (this.state !== 'closed') {
      for (const k of [0, 1] as const) {
        const side = k === 0 ? 1 : -1;
        this.solve(k, side, model, this.shapeBefore, this.joints[k].before);
        this.solve(k, side, model, shape, this.joints[k].now);
        this.fit(k, input, world, dt);
      }
      this.grow(model);
      if (fresh) this.shed(fresh, input);
    }
    this.fly(position, rotation, dt);
  }

  /** The joints of one wing. */
  private solve(k: 0 | 1, side: 1 | -1, model: ModelSpace, s: Float64Array, out: Vector3[]): void {
    const chest = model.rot[this.chest];
    const place = (p: Vector3, v: Vector3) => v.set(p.x * side, p.y, p.z).sub(this.heart).applyQuaternion(chest).add(model.pos[this.chest]);
    place(SPINE, out[0]);
    place(BLADE, out[1]);
    const long = C.wings.size * s[STRETCH] * this.joints[k].room * this.span;
    const sweep = s[SWEEP] * DEG;
    for (let i = 0; i < 3; i++) {
      const raise = s[RAISE + i] * DEG;
      _v.set(side * Math.cos(raise) * Math.cos(sweep), Math.sin(raise), -Math.cos(raise) * Math.sin(sweep)).applyQuaternion(chest);
      out[i + 2].copy(out[i + 1]).addScaledVector(_v, BONES[i] * long);
    }
  }

  /** Next to a wall or under a ceiling the wing is as long as the space it has. */
  private fit(k: 0 | 1, { position, rotation }: { position: Vector3; rotation: Quaternion }, world: CollisionWorld, dt: number): void {
    const j = this.joints[k];
    const [, shoulder, , wrist, tip] = j.now;
    const reach = (BONES[0] + BONES[1] + BONES[2] + BEYOND) * C.wings.size * this.shape[STRETCH] * this.span;
    _v.copy(shoulder).applyQuaternion(rotation).add(position);
    _w.addVectors(wrist, tip).multiplyScalar(0.5).sub(shoulder).applyQuaternion(rotation).normalize();
    const room = world.raycast(_v, _w, reach, _hit) ? clamp((_hit.distance - 0.04) / reach, TIGHT, 1) : 1;
    j.room += (room - j.room) * damp(room < j.room ? 0.012 : 0.05, dt);
  }

  /** Direction along the wing at a place, smooth over the joints. */
  private along(k: 0 | 1, at: number, out: Vector3): Vector3 {
    const { now } = this.joints[k];
    const i = clamp(Math.floor(at - 0.5), 0, 1);
    const t = saturate(at - 0.5 - i);
    _w.subVectors(now[i + 2], now[i + 1]).normalize();
    return out.subVectors(now[i + 3], now[i + 2]).normalize().lerp(_w, 1 - t).normalize();
  }

  /** Puts every feather in its place in the wing, and says how far it is on its way there. */
  private grow(model: ModelSpace): void {
    const { shape, quills, places, looks } = this;
    const chest = model.rot[this.chest];
    const pitch = shape[PITCH] * DEG;
    _down.set(0, -1, 0).applyQuaternion(chest);
    _back.set(0, 0, -1).applyQuaternion(chest);
    const flash = this.state === 'flap' ? 1 - smoothstep(C.wings.open * 0.4, C.wings.open + 0.06, this.time) : 0;
    quills.forEach(({ side, at, turn, length, width, row, order }, i) => {
      const k = side > 0 ? 0 : 1;
      const { now, before, room } = this.joints[k];
      const mine = this.morph(order, this.held[i]);
      // It swings a little past its place and settles.
      const swung = 1 + 2.4 * (mine - 1) ** 3 + 1.4 * (mine - 1) ** 2;
      const n = Math.min(3, Math.floor(at + 1));
      const t = at + 1 - n;
      _root.lerpVectors(now[n], now[n + 1], t);
      _speed.lerpVectors(before[n], before[n + 1], t).sub(_root).multiplyScalar(-1 / LATELY);
      this.along(k, at, _out);
      // Low at her back they hang down. In the open wing they stand at right angles to it.
      const raised = smoothstep(-66, -20, shape[RAISE + clamp(Math.floor(at), 0, 2)]);
      _trail.copy(_down).multiplyScalar(Math.cos(pitch)).addScaledVector(_back, Math.sin(pitch) + 0.1 * (1 - raised));
      _spine.copy(_trail).normalize();
      _trail.addScaledVector(_out, -_trail.dot(_out) * raised).normalize();
      // From her spine to the elbow they turn from one to the other step by step, so that the fan has no gap.
      const share = saturate((at + 1) / FAN);
      if (share < 1) {
        const angle = Math.acos(clamp(_spine.dot(_trail), -1, 1));
        if (angle > 1e-3) _trail.multiplyScalar(Math.sin(share * angle)).addScaledVector(_spine, Math.sin((1 - share) * angle)).normalize();
        if (at < 0.5) _out.lerp(_v.copy(X).multiplyScalar(side).applyQuaternion(chest), saturate(0.5 - at));
        _out.addScaledVector(_trail, -_out.dot(_trail)).normalize();
      }
      _way.copy(_trail).multiplyScalar(Math.cos(turn)).addScaledVector(_out, Math.sin(turn));
      // Before its turn it hangs where the cape did.
      _hang.copy(_down).addScaledVector(_back, 0.22).normalize();
      _way.lerp(_hang, 1 - swung).normalize();
      // The air holds the outer ones back, first the whole feather, then its end.
      const outer = smoothstep(-0.2, 3, at) * C.wings.flex;
      _face.crossVectors(_out, _way).multiplyScalar(side).normalize();
      const against = -_speed.dot(_face);
      _way.addScaledVector(_face, clamp(against * 0.028 * outer, -0.4, 0.4)).normalize();
      _face.crossVectors(_out, _way).multiplyScalar(side).normalize();
      _across.crossVectors(_way, _face);
      const size = C.wings.size * room * this.span;
      _root.addScaledVector(_face, (0.012 + row * 0.013 - (at + 1) * 0.004) * size);
      // The small ones start at the front of the arm and wrap around it.
      if (row > 1) _root.addScaledVector(_way, -0.02 * (row - 1) * size);
      _m.makeBasis(_across, _way, _face).multiply(_roll.makeRotationY(-side * 0.2 * smoothstep(-1, 0.6, at)));
      _size.set(width, length, length).multiplyScalar(size);
      _m.scale(_size).setPosition(_root).toArray(places, i * 16);
      looks[i * 4] = clamp(against * 0.045 * outer * (row === 0 ? 1 : 0.5), -0.35, 0.5);
      // On its way it shines.
      looks[i * 4 + 1] = Math.max(2.4 * mine * (1 - mine), flash * mine * (0.3 + 0.5 * order));
      looks[i * 4 + 3] = mine;
    });
    this.count = quills.length;
  }

  /** A few feathers come off in the beat. */
  private shed(count: number, { position, rotation, velocity }: { position: Vector3; rotation: Quaternion; velocity: Vector3 }): void {
    this.loose.length = 0;
    const long = this.quills.map((q, i) => (q.row === 0 && q.at > 0.2 ? i : -1)).filter((i) => i >= 0);
    for (let n = 0; n < count; n++) {
      const i = long[Math.floor(Math.random() * long.length)];
      const { side, at } = this.quills[i];
      _m.fromArray(this.places, i * 16);
      const f: Loose = { at: new Vector3(), velocity: new Vector3(), turn: new Quaternion(), axis: new Vector3().randomDirection(), spin: 3 + Math.random() * 7, age: 0, life: 0.55 + Math.random() * 0.5, size: new Vector3() };
      _m.decompose(f.at, f.turn, f.size);
      f.at.addScaledVector(_way.setFromMatrixColumn(_m, 1), 0.3 + Math.random() * 0.4).applyQuaternion(rotation).add(position);
      f.turn.premultiply(rotation);
      f.size.multiplyScalar(0.3 + Math.random() * 0.22);
      f.velocity.set(side * (0.6 + at * 0.5), -1.2 - Math.random() * 1.6, -0.8).applyQuaternion(rotation).addScaledVector(velocity, 0.35).add(_v.randomDirection().multiplyScalar(0.8));
      this.loose.push(f);
    }
  }

  /** The ones that came off sink and turn in the air, and shrink away. They are drawn after the others. */
  private fly(position: Vector3, rotation: Quaternion, dt: number): void {
    const { loose, places, looks } = this;
    if (!loose.length) return;
    const drag = damp(0.16, dt);
    _q.copy(rotation).invert();
    for (let n = loose.length - 1; n >= 0; n--) {
      const f = loose[n];
      f.age += dt;
      if (f.age >= f.life) {
        loose.splice(n, 1);
        continue;
      }
      f.velocity.lerp(_v.set(0, -0.9, 0), drag);
      f.at.addScaledVector(f.velocity, dt);
      f.turn.premultiply(_turn.setFromAxisAngle(f.axis, f.spin * dt));
      const left = 1 - smoothstep(0.45, 1, f.age / f.life);
      const i = this.count++;
      _m.compose(_v.subVectors(f.at, position).applyQuaternion(_q), _turn.multiplyQuaternions(_q, f.turn), _size.copy(f.size).multiplyScalar(left)).toArray(places, i * 16);
      looks[i * 4] = 0.15;
      looks[i * 4 + 1] = 0.35 * left;
      looks[i * 4 + 3] = 1;
    }
  }
}
