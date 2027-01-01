import { type Object3D, Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { clamp, damp, saturate, smoothstep } from '../core/math';
import type { Collider } from '../physics/colliders';
import { GroundSheet } from './groundSheet';
import type { GarmentBone, ModelSpace, Pose, Skeleton } from './skeleton';
import { type ClothPoints, FOOT_RADIUS, type LegShape, SLICES, readClothPoints, readLegs, readToes } from './skirtMesh';

/** What cloth needs to know about her and about the world. */
export interface GarmentInput {
  pose: Pose;
  model: ModelSpace;
  /** World placement of the space the model transforms are in. */
  position: Vector3;
  rotation: Quaternion;
  velocity: Vector3;
  /** Change of velocity this frame that the clips know nothing about. */
  velocityStep: Vector3;
  /** Everything solid close to her. Cloth stays outside of it. */
  solids: readonly Collider[];
  /** 1 lets cloth hang freely, 0 glues it to her, for tight spins. */
  loose: number;
  /** Multiplies how far cloth trails behind, 1 is normal. */
  whip: number;
}

/** One bone of the skirt, a knot of the net that carries the cloth. */
interface Knot extends GarmentBone {
  /** Neighbours in the net, or -1. */
  over: number;
  under: number;
  next: number;
  before: number;
  /** Outward direction, seen from above. */
  out: Vector3;
  /** Share that belongs to the left leg. */
  left: number;
  /** How easily it is pushed. The seam hardly gives. */
  give: number;
  /** Trailing behind turns and speed changes. */
  offset: Vector3;
  speed: Vector3;
  /** How far it went along with a leg, seen from the hips. */
  follow: Vector3;
  /** Where the clip has it, and where it would hang with nothing in the way. */
  held: Vector3;
  heldRot: Quaternion;
  want: Vector3;
  /** What legs, ground and walls made of that, seen from the hips, and how fast it changes. */
  bent: Vector3;
  bending: Vector3;
  /** Where it would be now if nothing pushed it in this picture, and where it is. */
  free: Vector3;
  at: Vector3;
  rot: Quaternion;
}

/**
 * A piece of a leg or a foot in the world, as plain numbers: joint, direction, length, two directions across,
 * where the left-right and back-front directions of her hips point after swinging along with this piece, and
 * how strictly the cloth has to stay on its outer side.
 */
const ROD = 20;
const RODS = 6;

/** Points of the drawn cloth that are kept out of things, and how often per picture. */
const POINTS = 420;
const ROUNDS = 5;
/** Rounds that also spread each push over the cloth around it. The last ones only keep the cloth out. */
const EVEN = 2;
/** After a hard landing the cloth is deep in things at once. Then it goes on until no push is longer than this (m). */
const DONE = 0.02;
const MOST = 14;
/** Points further than this from everything are left alone (m). */
const CLOSE = 0.05;
/** Keeps points that hang on the seam alone from tearing it off. */
const STIFF = 0.05;
/** Legs push the cloth no faster than this (m/s), and slower when she lies. A trick can move a leg across her in one picture. */
const FASTEST = [18, 4.5];
/** When she lies, the ground is at most this far below her hips (m). */
const LYING = 0.3;
/** The belt end may give by the first (m), and the cloth below it by the second for every metre of the way down. */
const SEAM = [0.03, 0.8];
const IDENTITY = new Quaternion();
const ZERO = new Vector3();
const _v = new Vector3();
const _w = new Vector3();
const _d = new Vector3();
const _p = new Vector3();
const _n = new Vector3();
const _out = new Vector3();
const _q = new Quaternion();
const _r = new Quaternion();
const _inv = new Quaternion();
const _upright = new Quaternion();

/**
 * The skirt. The clips already move it, and this keeps that movement. On top it adds what the clips cannot know:
 * trailing behind turns and speed changes, hanging down when she tilts, following legs that IK or a trick has moved.
 *
 * Then it makes sure that the cloth as it is drawn lies on top of legs, ground and walls. Bones are far apart, so
 * this looks at points spread over the mesh, skins them like the graphics card does, and hands every push to the
 * bones that carry the point. Whatever is pushed swings back later.
 */
export class Skirt {
  private readonly sk: Skeleton;
  private readonly knots: Knot[] = [];
  private readonly points: ClothPoints;
  /** For each point and bone: how a move of that bone, and of the one its direction depends on, moves the point. */
  private readonly pull: Float32Array;
  private readonly pullOf: Int16Array;
  private readonly legs: LegShape[];
  private readonly toes: [Vector3, Vector3];
  private readonly rods = new Float32Array(RODS * ROD);
  private readonly sheet = new GroundSheet();
  /** Bone matrices, three rows of four for each bone in use. */
  private readonly bones: Float32Array;
  private readonly body: number[];
  /** Pushes of this round and how easily each bone gives. */
  private readonly moves: Float32Array;
  private readonly folds: Float32Array;
  private readonly gives: Float32Array;
  private readonly close = new Int16Array(POINTS);
  private closeCount = 0;
  /** Free space around the point that was looked at last. */
  private space = 0;

  private readonly before = new Quaternion();
  private readonly turn = new Quaternion();
  private readonly hipRot = new Quaternion();
  private readonly hipInv = new Quaternion();
  private readonly hips = new Vector3();
  private readonly legTurn: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  private readonly legMove: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private fresh = true;
  private loose = 1;
  private lie = 0;

  constructor(sk: Skeleton, scene: Object3D) {
    this.sk = sk;
    const bones = sk.garment.filter((g) => g.kind === 'skirt');
    const id = new Map(bones.map((g, i) => [g.index, i]));
    const columns = [...new Set(bones.map((g) => g.column))].sort((a, b) => a - b);
    for (const g of bones) {
      // Columns run around her from the back, over her left, to the front.
      const angle = ((g.column - 1) / 24) * Math.PI * 2;
      const out = new Vector3(Math.sin(angle), 0, -Math.cos(angle));
      const beside = (step: number) => {
        const column = columns[(columns.indexOf(g.column) + step + columns.length) % columns.length];
        return bones.findIndex((o) => o.column === column && Math.abs(o.along - g.along) < 1e-3);
      };
      this.knots.push({
        ...g,
        over: g.above < 0 ? -1 : id.get(g.above)!,
        under: bones.findIndex((o) => o.above === g.index),
        next: beside(1),
        before: beside(-1),
        out,
        left: saturate(0.5 + out.x * 1.6),
        give: 0.06 + 0.94 * smoothstep(0, 0.6, g.along),
        offset: new Vector3(),
        speed: new Vector3(),
        follow: new Vector3(),
        held: new Vector3(),
        heldRot: new Quaternion(),
        want: new Vector3(),
        bent: new Vector3(),
        bending: new Vector3(),
        free: new Vector3(),
        at: new Vector3(),
        rot: new Quaternion(),
      });
    }
    this.legs = readLegs(scene, sk);
    this.toes = readToes(scene, sk);

    this.points = readClothPoints(scene, sk, POINTS);
    const { bone, count, weight, local } = this.points;
    // From here on bones are knots, and after those the few body bones that also carry cloth.
    this.body = [...new Set(bone)].filter((b) => b < sk.bodyCount);
    this.bones = new Float32Array((this.knots.length + this.body.length) * 12);
    this.moves = new Float32Array(this.knots.length * 3);
    this.folds = new Float32Array(this.knots.length * 3);
    this.gives = Float32Array.from(this.knots, (k) => k.give);
    this.pull = new Float32Array(count * 8);
    this.pullOf = new Int16Array(count * 8).fill(-1);
    for (let n = 0; n < count * 4; n++) {
      const knot = id.get(bone[n]);
      if (knot === undefined) {
        bone[n] = this.knots.length + this.body.indexOf(bone[n]);
        continue;
      }
      bone[n] = knot;
      const k = this.knots[knot];
      // A bone points at the one below it, so a point further down follows that one.
      const [from, to] = k.under >= 0 ? [knot, k.under] : [k.over, knot];
      this.pullOf[n * 2] = from;
      this.pullOf[n * 2 + 1] = to;
      const [a, b] = [this.knots[from], this.knots[to]];
      _v.subVectors(sk.restPos[b.index], sk.restPos[a.index]);
      const length = _v.length();
      _v.applyQuaternion(_q.copy(sk.restRot[k.index]).invert()).divideScalar(length * length);
      const share = k.above < 0 ? 0 : clamp(_v.dot(_w.fromArray(local, n * 3)) + (k.under < 0 ? 1 : 0), -0.4, 1.4);
      this.pull[n * 2] = weight[n] * (1 - share);
      this.pull[n * 2 + 1] = weight[n] * share;
    }
  }

  reset(): void {
    this.fresh = true;
  }

  update(input: GarmentInput, dt: number, lying: boolean): void {
    const { pose, model, position, rotation } = input;
    const cfg = C.cloth;
    const pelvis = this.sk.b.pelvis;
    this.hipRot.multiplyQuaternions(rotation, model.rot[pelvis]);
    this.hipInv.copy(this.hipRot).invert();
    this.hips.copy(model.pos[pelvis]).applyQuaternion(rotation).add(position);
    // How far she is turned from the orientation the cloth was made for.
    this.turn.copy(this.hipRot).multiply(_inv.copy(pose.clothFrame[0]).invert());
    if (this.fresh) {
      this.before.copy(this.turn);
      for (const k of this.knots) for (const v of [k.offset, k.speed, k.follow, k.bent, k.bending]) v.set(0, 0, 0);
    }
    this.placeLegs(input);
    this.hang(input, dt, lying);
    this.before.copy(this.turn);

    _v.copy(this.hips).setY(position.y);
    this.sheet.update(_v, input.solids);
    for (let i = 0; i < this.body.length; i++) {
      _q.multiplyQuaternions(rotation, model.rot[this.body[i]]);
      this.setBone(this.knots.length + i, _q, _v.copy(model.pos[this.body[i]]).applyQuaternion(rotation).add(position));
    }

    // Bends swing back by themselves.
    for (const k of this.knots) {
      settle(k.bent, k.bending, ZERO, cfg.halflife * (0.4 + 0.6 * k.along) * cfg.fall, cfg.bounce, dt);
    }
    this.unfold(damp(cfg.unfold, dt));
    for (const k of this.knots) {
      k.free.copy(k.bent).applyQuaternion(this.hipRot).add(k.want);
      k.at.copy(k.free);
    }
    let push = 0;
    for (let round = 0; round < ROUNDS || (push > DONE && round < MOST); round++) {
      this.link();
      this.aim();
      // Spreading and long pushes swing cloth into things it was nowhere near before. After those every point is looked at.
      push = this.keepOut(input.solids, true, round <= EVEN || push > CLOSE);
      if (round < EVEN) this.even();
    }
    if (!this.fresh && this.slow(this.fastest * dt)) {
      push = Infinity;
      for (let round = 0; push > DONE && round < MOST; round++) {
        this.aim();
        push = this.keepOut(input.solids, false, true);
      }
    }
    this.aim();
    const thrown = damp(cfg.throw, dt);
    for (const k of this.knots) {
      _v.subVectors(k.at, k.want).applyQuaternion(this.hipInv);
      // Cloth that was pushed takes on that speed, so a knee throws it. Not at once, because the shorter
      // a picture is, the faster a small push looks.
      _w.subVectors(_v, k.bent);
      if (_w.lengthSq() > 1e-8) k.bending.addScaledVector(_w, thrown / Math.max(dt, 1e-3)).clampLength(0, 2.5);
      k.bent.copy(_v);
      if (this.fresh) k.bending.set(0, 0, 0);
      pose.pos[k.index].subVectors(k.at, this.hips).applyQuaternion(this.hipInv);
      pose.rot[k.index].copy(this.hipInv).multiply(k.rot).normalize();
    }
    this.fresh = false;
  }

  private get fastest(): number {
    return FASTEST[0] + (FASTEST[1] - FASTEST[0]) * this.lie;
  }

  private placeLegs({ pose, model, position, rotation }: GarmentInput): void {
    const { b } = this.sk;
    const { rods } = this;
    const place = (bone: number, out: Vector3) => out.copy(model.pos[bone]).applyQuaternion(rotation).add(position);
    for (let i = 0; i < RODS; i++) {
      const shape = this.legs[i];
      const bone = shape ? shape.from : i === 4 ? b.foot_l : b.foot_r;
      const o = i * ROD;
      place(bone, _p).toArray(rods, o);
      _q.multiplyQuaternions(rotation, model.rot[bone]);
      if (shape) {
        place(shape.to, _d).sub(_p);
        _v.copy(shape.side).applyQuaternion(_q).toArray(rods, o + 7);
        _v.copy(shape.front).applyQuaternion(_q).toArray(rods, o + 10);
      } else _d.copy(this.toes[i - 4]).applyQuaternion(_q);
      rods[o + 6] = _d.length();
      _d.normalize().toArray(rods, o + 3);
      _d.applyQuaternion(this.hipInv);
      // A leg that a trick throws far to the side or across the other one goes through the slits instead.
      const aside = (i === 5 || i >> 1 === 1 ? -1 : 1) * _d.x;
      rods[o + 19] = 1 - smoothstep(0.5, 0.8, aside) - smoothstep(0.5, 0.75, -aside);
      swing(_d, _q).premultiply(this.hipRot);
      _v.set(1, 0, 0).applyQuaternion(_q).toArray(rods, o + 13);
      _v.set(0, 0, 1).applyQuaternion(_q).toArray(rods, o + 16);
    }
    for (const k of [0, 1] as const) {
      // How the thigh swung away from where the cloth expects it. Its twist does not move the cloth.
      _v.set(0, -1, 0).applyQuaternion(pose.clothLeg[k]);
      _w.set(0, -1, 0).applyQuaternion(_q.multiplyQuaternions(rotation, model.rot[k === 0 ? b.thigh_l : b.thigh_r]).premultiply(this.hipInv));
      this.legMove[k].subVectors(_w, _v);
      swing(_v, _r);
      swing(_w, this.legTurn[k]).multiply(_r.invert()).premultiply(this.hipRot).multiply(this.hipInv);
    }
  }

  /** Where the cloth hangs as long as nothing is in its way. */
  private hang(input: GarmentInput, dt: number, lying: boolean): void {
    const { pose, whip } = input;
    const cfg = C.cloth;
    const loose = (this.loose += (input.loose - this.loose) * (this.fresh ? 1 : damp(0.05, dt)));
    this.lie += ((lying ? 1 : 0) - this.lie) * (this.fresh ? 1 : damp(0.05, dt));
    const giving = damp(cfg.push, dt);
    yawOnly(this.turn, _r);
    const upright = _upright.copy(this.turn).invert().premultiply(_r);
    let seam = this.knots[0];
    for (const k of this.knots) {
      if (k.over < 0) seam = k;
      const flex = k.along;
      k.held.copy(pose.pos[k.index]).applyQuaternion(this.hipRot).add(this.hips);
      k.heldRot.multiplyQuaternions(this.hipRot, pose.rot[k.index]);
      k.want.copy(k.held);
      if (cfg.legs > 0) {
        this.followLegs(k, cfg.legs);
        _v.subVectors(k.want, k.held).applyQuaternion(this.hipInv).sub(k.follow).multiplyScalar(this.fresh ? 1 : giving);
        k.follow.add(this.fresh ? _v : _v.clampLength(0, this.fastest * dt));
        k.want.copy(k.follow).applyQuaternion(this.hipRot).add(k.held);
      }
      if (flex <= 0) continue;
      // Hang: undo part of the tilt around the seam.
      _q.copy(IDENTITY).slerp(upright, cfg.hang * loose * (1 - this.lie) * smoothstep(0, 0.9, flex));
      k.want.sub(seam.want).applyQuaternion(_q).add(seam.want);

      // Trail: points keep part of where they were before she turned.
      _v.copy(pose.pos[k.index]).applyQuaternion(pose.clothFrame[0]);
      _w.copy(_v).applyQuaternion(this.before).sub(_v.applyQuaternion(this.turn));
      k.offset.addScaledVector(_w, cfg.turnLag * whip * flex * (1 - 0.7 * this.lie));
      k.speed.addScaledVector(input.velocityStep, -cfg.accelLag * whip * flex);
      const fall = Math.min(0, input.velocity.y + 7);
      _w.set(0, -fall * cfg.airflow * flex * loose, 0);
      settle(k.offset, k.speed, _w, cfg.halflife * (0.45 + 0.55 * flex), cfg.bounce, dt);
      k.offset.clampLength(0, 0.1 + 0.55 * flex);
      k.want.add(k.offset);
      if (this.lie > 0.01) this.settleDown(k);
    }
  }

  /** On the floor nothing holds the cloth up. It sinks onto her legs, and what would hang into the ground spreads around her. */
  private settleDown(k: Knot): void {
    const { gap, sag } = C.cloth;
    // Next to a wall or a block the sheet has holes. There it lies as high as below her hips.
    let ground = this.sheet.height(k.want.x, k.want.z);
    if (ground === -Infinity) ground = this.sheet.height(this.hips.x, this.hips.z);
    const low = Math.max(ground, this.hips.y - LYING) + gap;
    const deep = Math.max(0, low - k.want.y) * this.lie;
    _v.copy(k.out).applyQuaternion(this.hipRot);
    k.want.x += _v.x * deep;
    k.want.z += _v.z * deep;
    k.want.y += (Math.max(low, k.want.y - sag * k.along) - k.want.y) * this.lie;
  }

  /** A leg that swings towards a panel carries it along. One that swings away leaves it hanging. */
  private followLegs(p: Knot, strength: number): void {
    const row = smoothstep(0, 0.3, p.along);
    if (row <= 0) return;
    for (let k = 0; k < 2; k++) {
      const mine = k === 0 ? p.left : 1 - p.left;
      if (mine < 0.05) continue;
      const amount = this.legMove[k].length();
      if (amount < 1e-4) continue;
      const towards = saturate((this.legMove[k].x * p.out.x + this.legMove[k].z * p.out.z) / amount + 0.15);
      const hip = _d.fromArray(this.rods, k * 2 * ROD);
      _r.copy(IDENTITY).slerp(this.legTurn[k], strength * row * mine * towards);
      p.want.sub(hip).applyQuaternion(_r).add(hip);
    }
  }

  /** Cloth does not stretch, it takes the cloth next to it along, and it bends in wide curves instead of sharp folds. */
  private link(): void {
    const { knots } = this;
    for (const k of knots) {
      if (k.along < 0.3) this.hold(k, SEAM[0] + SEAM[1] * k.along);
      if (k.along > 0.15) this.tie(k, knots[k.next], 0.5, 1.25);
      if (k.under < 0) continue;
      const under = knots[k.under];
      this.tie(k, under, 0.84, 1.04);
      if (under.under >= 0) this.tie(k, knots[under.under], 0.85, 1.1);
    }
  }

  /** The upper end is sewn to her belt. A thigh that comes up high slides under it instead of tearing it off. */
  private hold(k: Knot, most: number): void {
    _d.subVectors(k.at, k.want);
    if (_d.lengthSq() > most * most) k.at.addVectors(k.want, _d.setLength(most));
  }

  private tie(a: Knot, b: Knot, least: number, most: number): void {
    const length = a.held.distanceTo(b.held);
    _d.subVectors(b.at, a.at);
    const now = _d.length();
    const right = clamp(now, length * least, length * most);
    if (right === now || now < 1e-5) return;
    _d.multiplyScalar((right - now) / (now * (a.give + b.give)));
    a.at.addScaledVector(_d, -a.give);
    b.at.addScaledVector(_d, b.give);
  }

  /**
   * A leg that a trick moves in one picture does not take the cloth along that fast.
   * Returns true if anything was held back. Then it has to come out of the ground once more.
   */
  private slow(most: number): boolean {
    let any = false;
    for (const k of this.knots) {
      _w.subVectors(k.at, k.want).applyQuaternion(this.hipInv).sub(k.bent);
      if (_w.lengthSq() < most * most) continue;
      k.at.copy(k.bent).add(_w.setLength(most)).applyQuaternion(this.hipRot).add(k.want);
      any = true;
    }
    return any;
  }

  /** Every bone points along the cloth below it, because that is the cloth it carries. The seam stays as it is. */
  private aim(): void {
    for (let i = 0; i < this.knots.length; i++) {
      const k = this.knots[i];
      if (k.over < 0) k.rot.copy(k.heldRot);
      else {
        const a = k.under >= 0 ? k : this.knots[k.over];
        const b = k.under >= 0 ? this.knots[k.under] : k;
        _d.subVectors(b.held, a.held).normalize();
        _v.subVectors(b.at, a.at).normalize();
        k.rot.setFromUnitVectors(_d, _v);
        // It rolls with the cloth beside it, so that a panel turns as a whole and does not break at every bone.
        const next = this.knots[k.next];
        const before = this.knots[k.before];
        _w.subVectors(next.held, before.held).cross(_d).applyQuaternion(k.rot);
        _p.subVectors(next.at, before.at).cross(_v);
        const size = Math.sqrt(_w.lengthSq() * _p.lengthSq());
        // The sine instead of the angle, because that has no jump when cloth is folded all the way over.
        if (size > 1e-8) k.rot.premultiply(_q.setFromAxisAngle(_v, _w.cross(_p).dot(_v) / size));
        k.rot.multiply(k.heldRot);
      }
      this.setBone(i, k.rot, k.at);
    }
  }

  private setBone(i: number, q: Quaternion, p: Vector3): void {
    const { x, y, z, w } = q;
    const m = this.bones;
    const o = i * 12;
    m[o] = 1 - 2 * (y * y + z * z);
    m[o + 1] = 2 * (x * y - z * w);
    m[o + 2] = 2 * (x * z + y * w);
    m[o + 3] = p.x;
    m[o + 4] = 2 * (x * y + z * w);
    m[o + 5] = 1 - 2 * (x * x + z * z);
    m[o + 6] = 2 * (y * z - x * w);
    m[o + 7] = p.y;
    m[o + 8] = 2 * (x * z - y * w);
    m[o + 9] = 2 * (y * z + x * w);
    m[o + 10] = 1 - 2 * (x * x + y * y);
    m[o + 11] = p.z;
  }

  /** Finds every point of the cloth that is inside of something and moves the bones that carry it. Returns the longest push. */
  private keepOut(solids: readonly Collider[], legs: boolean, all: boolean): number {
    const { bone, weight, local, outX, outZ } = this.points;
    const { bones, knots, moves, gives, pull, pullOf, sheet, close } = this;
    const { gap, splay } = C.cloth;
    // Left and forward of her hips
    const left = _out.set(1, 0, 0).applyQuaternion(this.hipRot);
    const ahead = _d.set(0, 0, 1).applyQuaternion(this.hipRot);
    moves.fill(0);
    let longest = 0;
    if (all) {
      this.closeCount = 0;
      for (let i = 0; i < POINTS; i++) close[i] = i;
    }
    const n = all ? POINTS : this.closeCount;
    for (let c = 0; c < n; c++) {
      const i = close[c];
      let x = 0;
      let y = 0;
      let z = 0;
      for (let j = i * 4; j < i * 4 + 4; j++) {
        const w = weight[j];
        if (w < 1e-3) continue;
        const o = bone[j] * 12;
        const l = j * 3;
        const a = local[l];
        const b = local[l + 1];
        const d = local[l + 2];
        x += w * (bones[o] * a + bones[o + 1] * b + bones[o + 2] * d + bones[o + 3]);
        y += w * (bones[o + 4] * a + bones[o + 5] * b + bones[o + 6] * d + bones[o + 7]);
        z += w * (bones[o + 8] * a + bones[o + 9] * b + bones[o + 10] * d + bones[o + 11]);
      }
      // What other points already did in this round
      let sum = 0;
      for (let j = i * 8; j < i * 8 + 8; j++) {
        const k = pullOf[j];
        if (k < 0) continue;
        const f = pull[j];
        x += moves[k * 3] * f;
        y += moves[k * 3 + 1] * f;
        z += moves[k * 3 + 2] * f;
        sum += f * f * gives[k];
      }
      _p.set(x, y, z);
      this.space = Infinity;
      if (legs) this.offLegs(_p, i);
      const up = _p.y < sheet.highest + gap + CLOSE ? sheet.height(_p.x, _p.z) + gap - _p.y : -Infinity;
      if (-up < this.space) this.space = -up;
      if (up > 0 && up < Math.max(0.45, this.hips.y + 0.1 - _p.y)) {
        // Cloth that meets the ground slides outwards instead of folding up under her.
        _p.y += up;
        _p.x += (left.x * outX[i] + ahead.x * outZ[i]) * up * splay;
        _p.z += (left.z * outX[i] + ahead.z * outZ[i]) * up * splay;
      }
      const reach = gap + CLOSE;
      for (const s of solids) {
        const { min, max } = s.aabb;
        if (_p.x < min.x - reach || _p.x > max.x + reach || _p.y < min.y - reach || _p.y > max.y + reach || _p.z < min.z - reach || _p.z > max.z + reach) continue;
        const d = s.closest(_p, _v, _n);
        if (d - gap < this.space) this.space = d - gap;
        if (d < gap) _p.copy(_v).addScaledVector(_n, gap);
      }
      // Points with nothing near them are left out of the next rounds.
      if (all && this.space < CLOSE) close[this.closeCount++] = i;
      const dx = _p.x - x;
      const dy = _p.y - y;
      const dz = _p.z - z;
      const push = dx * dx + dy * dy + dz * dz;
      if (push < 1e-10 || sum < 1e-3) continue;
      if (push > longest) longest = push;
      for (let j = i * 8; j < i * 8 + 8; j++) {
        const k = pullOf[j];
        if (k < 0) continue;
        const f = (pull[j] * gives[k]) / (sum + STIFF);
        moves[k * 3] += dx * f;
        moves[k * 3 + 1] += dy * f;
        moves[k * 3 + 2] += dz * f;
      }
    }
    for (let n = 0; n < knots.length; n++) knots[n].at.add(_v.fromArray(moves, n * 3));
    return Math.sqrt(longest);
  }

  /**
   * Spreads what a leg or a step did to one place over the cloth around it, so that panels bend instead of crumpling.
   * Only what was done in this picture: spreading older bends again and again would lift the whole skirt, and
   * faster at higher picture rates.
   */
  private even(): void {
    const { moves, knots } = this;
    for (let n = 0; n < knots.length; n++) _v.subVectors(knots[n].at, knots[n].free).toArray(moves, n * 3);
    for (let n = 0; n < knots.length; n++) {
      const k = knots[n];
      if (k.over < 0) continue;
      const under = k.under < 0 ? k.over : k.under;
      for (let c = 0; c < 3; c++) {
        const mean = (moves[k.over * 3 + c] + moves[under * 3 + c] + 2 * (moves[k.next * 3 + c] + moves[k.before * 3 + c])) / 6;
        _v.setComponent(c, moves[n * 3 + c] + (mean - moves[n * 3 + c]) / 2);
      }
      k.at.addVectors(k.free, _v);
    }
  }

  /**
   * Cloth does not like sharp folds. This takes the ones out that older pushes left behind and leaves everything
   * alone that is bent evenly, so a panel that lies on a step or a thigh swings back as a whole.
   */
  private unfold(share: number): void {
    const { knots, moves, folds } = this;
    for (let n = 0; n < knots.length; n++) knots[n].bent.toArray(moves, n * 3);
    this.sharp(moves, folds);
    this.sharp(folds, moves);
    for (let n = 0; n < knots.length; n++) {
      const { bent, give } = knots[n];
      if (give < 0.1) continue;
      bent.x -= moves[n * 3] * share;
      bent.y -= moves[n * 3 + 1] * share;
      bent.z -= moves[n * 3 + 2] * share;
    }
  }

  /** How far each bone is away from the middle between its neighbours. The hem may swing freely against the row above. */
  private sharp(from: Float32Array, to: Float32Array): void {
    const { knots } = this;
    for (let n = 0; n < knots.length; n++) {
      const k = knots[n];
      for (let c = 0; c < 3; c++) {
        const here = from[n * 3 + c];
        const beside = (from[k.next * 3 + c] + from[k.before * 3 + c]) / 2;
        const along = k.over < 0 || k.under < 0 ? here : (from[k.over * 3 + c] + from[k.under * 3 + c]) / 2;
        to[n * 3 + c] = here - (beside + along) / 2;
      }
    }
  }

  /**
   * Puts a point of the cloth on the outer side of her legs, also when a leg went right through it.
   * `i` is the point, which knows where outwards is, seen from the hips.
   */
  private offLegs(p: Vector3, i: number): void {
    const { rods, legs } = this;
    const ox = this.points.outX[i];
    const oz = this.points.outZ[i];
    const gap = C.cloth.legGap;
    for (let leg = 0; leg < RODS; leg++) {
      const o = leg * ROD;
      const ax = rods[o + 3];
      const ay = rods[o + 4];
      const az = rods[o + 5];
      const length = rods[o + 6];
      let x = p.x - rods[o];
      let y = p.y - rods[o + 1];
      let z = p.z - rods[o + 2];
      const t = x * ax + y * ay + z * az;
      if (t < -0.12 || t > length + 0.12 || x * x + y * y + z * z - t * t > 0.12) continue;
      // Middle and thickness of the leg at this height
      const u = t < 0 ? 0 : t > length ? 1 : t / length;
      let r = FOOT_RADIUS;
      const shape = legs[leg];
      const along = u * length;
      x -= along * ax;
      y -= along * ay;
      z -= along * az;
      if (shape) {
        const { slices } = shape;
        const s = Math.min(SLICES - 2, Math.floor(u * (SLICES - 1)));
        const f = u * (SLICES - 1) - s;
        const n = s * 3;
        const a = slices[n] + (slices[n + 3] - slices[n]) * f;
        const b = slices[n + 1] + (slices[n + 4] - slices[n + 1]) * f;
        x -= a * rods[o + 7] + b * rods[o + 10];
        y -= a * rods[o + 8] + b * rods[o + 11];
        z -= a * rods[o + 9] + b * rods[o + 12];
        r = slices[n + 2] + (slices[n + 5] - slices[n + 2]) * f;
      }
      r += gap;
      // The side of the leg that faced this piece of cloth when she stood straight
      const ex = ox * rods[o + 13] + oz * rods[o + 16];
      const ey = ox * rods[o + 14] + oz * rods[o + 17];
      const ez = ox * rods[o + 15] + oz * rods[o + 18];
      const deep = x * ex + y * ey + z * ez;
      const past = t - along;
      const side = Math.sqrt(Math.max(0, x * x + y * y + z * z - deep * deep - past * past));
      if (side < r && deep > -0.3 && deep < r) {
        const missing = Math.sqrt(r * r - side * side) - deep;
        // Panels in front hang from her thighs. A calf that swings back leaves them alone.
        const over = rods[o + 19] * (leg === 0 || leg === 2 ? 1 : 1 - smoothstep(0, 0.4, oz));
        if (missing > 0 && over > 0) {
          this.space = 0;
          const near = smoothstep(0, r, t) * smoothstep(-r, r, length - t) * smoothstep(-0.3, -0.15, deep);
          const push = missing * over * near * smoothstep(0.2, 0.7, 1 - side / r);
          x += ex * push;
          y += ey * push;
          z += ez * push;
          p.x += ex * push;
          p.y += ey * push;
          p.z += ez * push;
        }
      }
      const d = Math.sqrt(x * x + y * y + z * z);
      if (d - r < this.space) this.space = d - r;
      if (d < r && d > 1e-5) {
        const f = (r - d) / d;
        p.x += x * f;
        p.y += y * f;
        p.z += z * f;
      }
    }
  }
}

/**
 * Turns a leg that hangs down into a direction seen from the hips: forward or back first, then sideways, as a hip does.
 * A leg far out to the side has no forward or back any more, so there only the way to the side is left. Without that
 * the cloth would whirl around her when a fall throws a leg over.
 */
function swing(to: Vector3, out: Quaternion): Quaternion {
  const aside = to.x * to.x;
  const bend = Math.atan2(to.z, 2 * aside * aside - to.y);
  out.setFromUnitVectors(_n.set(0, -Math.cos(bend), Math.sin(bend)), to);
  return out.multiply(_inv.set(-Math.sin(bend / 2), 0, 0, Math.cos(bend / 2)));
}

/** The part of a rotation that turns around the vertical. */
export function yawOnly(q: Quaternion, out: Quaternion): Quaternion {
  const len = Math.hypot(q.y, q.w);
  if (len < 1e-5) return out.identity();
  return out.set(0, q.y / len, 0, q.w / len);
}

/** Damped spring towards `target`, exact for any step. */
export function settle(x: Vector3, v: Vector3, target: Vector3, halflife: number, bounce: number, dt: number): void {
  const d = 0.6931471805599453 / Math.max(halflife, 1e-3);
  const zeta = clamp(1 - bounce, 0.05, 0.999);
  const w = (d / zeta) * Math.sqrt(1 - zeta * zeta);
  const e = Math.exp(-d * dt);
  const c = Math.cos(w * dt);
  const s = Math.sin(w * dt);
  // Written out, because this runs for every bone in every picture.
  let j = x.x - target.x;
  let b = (v.x + d * j) / w;
  x.x = target.x + e * (j * c + b * s);
  v.x = e * ((b * w - d * j) * c - (j * w + d * b) * s);
  j = x.y - target.y;
  b = (v.y + d * j) / w;
  x.y = target.y + e * (j * c + b * s);
  v.y = e * ((b * w - d * j) * c - (j * w + d * b) * s);
  j = x.z - target.z;
  b = (v.z + d * j) / w;
  x.z = target.z + e * (j * c + b * s);
  v.z = e * ((b * w - d * j) * c - (j * w + d * b) * s);
}
