import { Quaternion, Vector3 } from 'three';
import { C } from '../config';
import { lerp, smoothstep, yawOf } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { Character } from '../sim/character';
import type { Strike } from '../sim/combat/strikes';
import type { View } from '../sim/view';
import { type Fighter, momentOf } from './fighter';
import type { Plants } from './plants';
import type { ModelSpace, Skeleton } from './skeleton';
import { strikePose } from './strikes';

const UP = new Vector3(0, 1, 0);
const SAMPLES = 4;
/** They reach ahead of the contact (s). */
const LEAD = 0.045;

const _hit = new RayHit();
const _p = new Vector3();
const _q = new Quaternion();

interface Spot {
  point: Vector3;
  normal: Vector3;
  along: Vector3;
}

/**
 * Hands that carry her in an attack, like in the handspring. Just before they come down, the place where they will be
 * on average while she goes over them is worked out from the blow and the way ahead, and put on whatever ground is
 * there. Until she is past it the palms stay on that spot.
 */
export class StrikeHolds {
  private readonly spots: [Spot | null, Spot | null] = [null, null];
  private found = false;

  constructor(
    private readonly sk: Skeleton,
    private readonly fighter: Fighter,
    private readonly plants: Plants,
  ) {}

  start(): void {
    this.found = false;
    this.spots[0] = this.spots[1] = null;
  }

  update(s: Strike, c: Character, view: View, world: CollisionWorld): void {
    const window = strikePose(s).palms;
    if (!window) return;
    const [from, to] = [momentOf(s, window[0]), momentOf(s, window[1])];
    const lead = LEAD;
    const t = view.time;
    if (t < from - lead || t > to + lead) return;
    if (!this.found) {
      this.found = true;
      this.find(s, c, view, world, from, to);
    }
    const weight = smoothstep(from - lead, from, t) * (1 - smoothstep(to, to + lead * 0.75, t)) * C.low.hold;
    for (const k of [0, 1] as const) {
      const spot = this.spots[k];
      if (!spot || weight <= 0) continue;
      const hand = this.plants.hands[k];
      hand.passing = true;
      hand.set(spot, weight);
    }
  }

  private find(s: Strike, c: Character, view: View, world: CollisionWorld, from: number, to: number): void {
    const { b } = this.sk;
    const heading = view.speed > 0.5 ? yawOf(view.vel.x, view.vel.z) : view.yaw;
    const ahead = new Vector3(Math.sin(heading), 0, Math.cos(heading));
    const turn = _q.setFromAxisAngle(UP, heading);
    const grade = c.grade();
    const pace = view.speed / Math.sqrt(1 + grade * grade);
    const middle = [new Vector3(), new Vector3()] as const;
    for (let i = 0; i < SAMPLES; i++) {
      const t = lerp(from, to, i / (SAMPLES - 1));
      const model: ModelSpace = this.fighter.foresee(s, t);
      for (const k of [0, 1] as const) {
        const hand = k === 0 ? b.hand_l : b.hand_r;
        _p.copy(this.plants.palms[k].center).applyQuaternion(model.rot[hand]).add(model.pos[hand]).applyQuaternion(turn);
        middle[k].addScaledVector(_p.addScaledVector(ahead, (t - view.time) * pace), 1 / SAMPLES);
      }
    }
    for (const k of [0, 1] as const) {
      const way = middle[k].dot(ahead);
      _p.copy(middle[k]).add(view.pos).setY(view.pos.y + way * grade + 0.6);
      if (!world.down(_p, 1.3, _hit) || _hit.normal.y < 0.6) continue;
      this.spots[k] = { point: _hit.point.clone(), normal: _hit.normal.clone(), along: ahead.clone() };
    }
  }
}
