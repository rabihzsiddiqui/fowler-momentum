import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { clamp, lerp, smoothstep, yawOf } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { Character } from '../sim/character';
import { braked } from '../sim/states/roll';
import type { View } from '../sim/view';
import type { Low } from './low';
import type { Hold } from './lowMoves';
import { BALL } from './feet';
import type { Plants } from './plants';
import { type Poser, newChannels } from './poser';
import { ModelSpace, type Pose, type Skeleton } from './skeleton';

const UP = new Vector3(0, 1, 0);
/** A foot that was in the air when a roll began comes down for its push in this part of it. */
const LATE = { from: 0.08, to: 0.2 } as const;
const SAMPLES = 5;
/** Way she can go over a foot that stands (m). */
const SPAN = 0.95;
/** The foot she runs on lets go when it is this far behind her (m). */
const BEHIND = 0.6;
/** Her back keeps this far away from a wall in front of her (m). */
const ROOM = 0.45;

const _hit = new RayHit();
const _p = new Vector3();
const _f = new Vector3();
const _q = new Quaternion();

interface Spot {
  point: Vector3;
  normal: Vector3;
  along: Vector3;
  from: number;
  to: number;
  /** When it was picked. She begins to reach for it then. */
  found: number;
  fist: boolean;
  rolls: boolean;
}

/**
 * Hands and feet that hold on to the ground in a roll. Shortly before one comes down, the place where it will be on
 * average while it carries her is worked out from the way ahead, and put on whatever ground is there. From then on it
 * stays on that spot, and the drawn roll only bends around it.
 */
export class RollHolds {
  private readonly spots = new Map<Hold, Spot | null>();
  private readonly model: ModelSpace;
  private readonly keys = newChannels();
  /** Where the balls of her feet stood when the roll began. */
  private readonly stood: [Vector3 | null, Vector3 | null] = [null, null];

  constructor(
    private readonly sk: Skeleton,
    private readonly poser: Poser,
    private readonly plants: Plants,
    private readonly scratch: Pose,
  ) {
    this.model = new ModelSpace(sk);
  }

  /** `stood` has the balls of the feet that are on the ground right now, left and right. */
  start(stood: readonly [Vector3 | null, Vector3 | null]): void {
    this.spots.clear();
    this.stood[0] = stood[0];
    this.stood[1] = stood[1];
  }

  /**
   * Call once a picture during a roll. `side` is -1 for a roll that is drawn mirrored. An attack out of a roll goes on
   * with it for a while: then `after` is how long ago the attack began and `share` how much of the roll is left.
   */
  update(c: Character, view: View, low: Low, side: 1 | -1, world: CollisionWorld, after = 0, share = 1): void {
    const lead = C.low.ease;
    const now = low.through * C.roll.time + after;
    for (const hold of low.holds()) {
      const drawn = hold.limb.endsWith('L') ? 0 : 1;
      const k = (side === 1 ? drawn : 1 - drawn) as 0 | 1;
      const hand = hold.limb.startsWith('hand');
      let spot = this.spots.get(hold);
      if (spot === undefined) {
        if (now < hold.from * C.roll.time - lead) continue;
        spot = this.find(hold, k, hand, now, after, c, view, low, side, world);
        this.spots.set(hold, spot);
      }
      if (!spot) continue;
      const weight = (spot.from <= spot.found ? 1 : smoothstep(Math.max(spot.found, spot.from - lead), spot.from, now)) * (1 - smoothstep(spot.to, spot.to + lead * 0.75, now));
      if (weight <= 0) continue;
      const limb = (hand ? this.plants.hands : this.plants.feet)[k];
      limb.passing = true;
      limb.set(spot, weight * share * C.low.hold);
    }
  }

  /** Her body goes ahead of her place in a dive, but not into a wall. */
  clear(keys: Float32Array, view: View, world: CollisionWorld): void {
    const ahead = keys[2];
    if (ahead <= 0) return;
    _p.set(Math.sin(view.yaw), 0, Math.cos(view.yaw));
    _f.copy(view.pos).setY(view.pos.y + 0.6);
    if (world.raycast(_f, _p, ahead + ROOM, _hit) && _hit.normal.y < 0.6) keys[2] = Math.max(0, _hit.distance - ROOM);
  }

  private find(hold: Hold, k: 0 | 1, hand: boolean, now: number, after: number, c: Character, view: View, low: Low, side: 1 | -1, world: CollisionWorld): Spot | null {
    const unit = C.roll.time;
    let { from, to } = hold;
    const heading = view.speed > 0.5 ? yawOf(view.vel.x, view.vel.z) : view.yaw;
    const ahead = new Vector3(Math.sin(heading), 0, Math.cos(heading));
    const spot: Spot = { point: new Vector3(), normal: new Vector3(0, 1, 0), along: ahead.clone(), from: 0, to: 0, found: now, fist: false, rolls: !hand };
    const stood = from === 0 ? this.stood[k] : null;
    if (stood) {
      spot.point.copy(stood);
      const behind = _p.subVectors(view.pos, stood).dot(ahead);
      to = Math.min(to, Math.max(0, BEHIND - behind) / (view.speed * unit));
    } else {
      if (from === 0) {
        // Already in the air. If the other foot steps down for this roll, that one is enough.
        if (low.holds().some((h) => h.limb.startsWith('foot') && h.from > 0 && h.from < LATE.to)) return null;
        ({ from, to } = LATE);
      }
      const { b } = this.sk;
      const drawn = hold.limb.endsWith('L') ? 0 : 1;
      const bone = hand ? (drawn === 0 ? b.hand_l : b.hand_r) : drawn === 0 ? b.foot_l : b.foot_r;
      const palm = this.plants.palms[drawn];
      const grade = c.grade();
      const flat = 1 / Math.sqrt(1 + grade * grade);
      // An attack doesn't brake with the roll.
      const brake = (u: number) => (after > 0 ? 1 : braked(u));
      const pace = view.speed / brake(now / unit);
      // The faster she is, the sooner she is past what a leg can span.
      if (!hand) to = Math.min(to, from + SPAN / (pace * brake((from + to) / 2) * unit));
      const turn = _q.setFromAxisAngle(UP, heading);
      const fingers = new Vector3();
      let [way, at] = [0, now];
      for (let i = 0; i < SAMPLES; i++) {
        const t = Math.max(now, lerp(from, to, i / (SAMPLES - 1)) * unit);
        way += (t - at) * pace * brake((t + at) / 2 / unit) * flat;
        at = t;
        low.ahead(t - now + after, this.keys);
        this.poser.write(this.keys, this.scratch);
        this.model.solve(this.scratch);
        _p.copy(hand ? palm.center : BALL).applyQuaternion(this.model.rot[bone]).add(this.model.pos[bone]);
        _f.copy(palm.fingers).applyQuaternion(this.model.rot[bone]);
        _p.x *= side;
        _f.x *= side;
        fingers.add(_f);
        spot.point.add(_p.applyQuaternion(turn).addScaledVector(ahead, way));
      }
      spot.point.divideScalar(SAMPLES).add(view.pos);
      spot.point.y = view.pos.y + clamp(way * grade, -1, 1) + 0.9;
      if (!world.down(spot.point, 1.8, _hit) || _hit.normal.y < 0.6) return null;
      spot.point.copy(_hit.point);
      spot.normal.copy(_hit.normal);
      if (hand) {
        spot.along.addScaledVector(fingers.applyQuaternion(turn).setY(0), 1 / SAMPLES).normalize();
        spot.fist = c.fight.arms === 'daggers' || (c.fight.arms === 'sword' && k === 1);
      }
    }
    spot.from = from * unit;
    spot.to = to * unit;
    return spot;
  }
}
