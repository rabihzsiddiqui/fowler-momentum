import { Vector3 } from 'three';
import { C } from '../config';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { RayHit } from '../physics/colliders';
import type { CollisionWorld } from '../physics/world';
import type { View } from '../sim/view';

/** Heights are taken this far apart, up to so far in front of her and behind her (m). */
const GAP = 1 / 8;
const REACH = 0.5;
const COUNT = Math.ceil((2 * REACH) / GAP) + 1;
/** Half of her width when she rolls (m), on both sides. */
const BESIDE = [-0.2, 0.2];
/** Below this speed she counts as standing (m/s). */
const STANDING = 0.4;

const _v = new Vector3();
const _hit = new RayHit();

/**
 * How high her body rides over uneven ground. The simulation climbs a step in one tick. Her body follows the slope
 * that the steps make, seen over a metre along her way, so that she neither sinks into a flight of stairs nor jumps
 * with each step. When she stands she belongs to the step below her.
 */
export class Climb {
  /** Height of her body over the simulated feet. */
  offset = 0;
  /** How steep the steps are along her way. */
  private slope = 0;
  private readonly way = new Vector3(0, 0, 1);
  private readonly last = new Vector3();
  /** Way she has gone. Samples stay where they are in the world while she passes them, so nothing jitters. */
  private gone = 0;
  private speed = 0;
  private walking = 1;
  private low = 0;
  private inAir = false;
  private readonly heights = new Float32Array(COUNT);
  private readonly places = new Float32Array(COUNT);

  reset(at: Vector3): void {
    this.offset = this.speed = this.gone = this.low = 0;
    this.walking = 1;
    this.last.copy(at);
    this.slope = 0;
  }

  /** `flat` is true while she rolls or slides: then she lies on the edges of the steps, because she cannot sink in between. */
  update(view: View, grounded: boolean, flat: boolean, world: CollisionWorld, dt: number): void {
    const { pos, vel, speed } = view;
    // The last bit of a fall is no step.
    if (grounded && this.inAir) this.last.y = pos.y;
    this.inAir = !grounded;
    const was = this.last.y + this.offset;
    if (speed > STANDING) this.way.set(vel.x / speed, 0, vel.z / speed);
    this.gone += _v.subVectors(pos, this.last).dot(this.way);
    this.last.copy(pos);
    this.low = lerp(this.low, flat && grounded ? 1 : 0, damp(0.03, dt));
    if (!grounded) {
      this.offset *= 1 - damp(C.feet.stepSmooth, dt);
      this.speed = this.walking = 0;
      this.slope = 0;
      return;
    }
    // Right after a landing only the step she landed on counts, and it does again some time after she stopped.
    this.walking = clamp(this.walking + (speed > STANDING || flat ? dt / 0.12 : -dt / 0.4), 0, 1);
    let goal = pos.y;
    let rising = 0;
    const share = Math.max(smoothstep(0, 1, this.walking), this.low);
    if (share > 0) {
      this.slope = this.look(pos, world);
      goal = lerp(goal, lerp(this.middle, this.edges, this.low), share);
      rising = this.slope * vel.dot(this.way) * share;
    } else this.slope = 0;

    // What is left of a jump in height dies away. The slope itself is followed without any delay.
    const w = (2 * Math.LN2) / Math.max(C.feet.stepSmooth, 1e-3);
    const e = Math.exp(-w * dt);
    const off = was - (goal - rising * dt);
    const j = this.speed - rising + w * off;
    this.offset = clamp(goal + (off + j * dt) * e - pos.y, -0.6, 0.6);
    this.speed = rising + (this.speed - rising - w * j * dt) * e;
  }

  /** Up from the ground she lies on. `normal` is that of the one step below her, and along her way the slope of all of them counts. */
  lie(normal: Vector3, out: Vector3): Vector3 {
    const x = -normal.x / normal.y;
    const z = -normal.z / normal.y;
    const more = this.slope - x * this.way.x - z * this.way.z;
    return out.set(-x - more * this.way.x, 1, -z - more * this.way.z).normalize();
  }

  /** Results of `look`: the slope of the ground at her place, and the same laid over the edges of the steps. */
  private middle = 0;
  private edges = 0;

  /** Reads the ground along her way and returns how steep it is. */
  private look(pos: Vector3, world: CollisionWorld): number {
    const { heights, places, way } = this;
    const mid = COUNT >> 1;
    const first = -(this.gone - Math.floor(this.gone / GAP) * GAP);
    for (const side of [1, -1]) {
      let y = side > 0 ? pos.y : heights[mid];
      for (let i = side > 0 ? mid : mid - 1; i >= 0 && i < COUNT; i += side) {
        places[i] = first + (i - mid) * GAP;
        _v.copy(pos).addScaledVector(way, places[i]).setY(pos.y + 0.8);
        // A wall or a drop is no step. The ground goes on as it was.
        if (world.down(_v, 1.6, _hit) && _hit.normal.y > 0.6 && Math.abs(_hit.point.y - y) < C.body.step + 0.02) y = _hit.point.y;
        heights[i] = y;
      }
    }
    let sum = 0;
    let at = 0;
    let y = 0;
    for (let i = 0; i < COUNT; i++) {
      const w = weight(places[i]);
      sum += w;
      at += w * places[i];
      y += w * heights[i];
    }
    at /= sum;
    y /= sum;
    let rise = 0;
    let run = 0;
    for (let i = 0; i < COUNT; i++) {
      const d = places[i] - at;
      const w = weight(places[i]);
      rise += w * d * (heights[i] - y);
      run += w * d * d;
    }
    const slope = rise / run;
    this.middle = y - slope * at;
    let over = 0;
    for (let i = 0; i < COUNT; i++) {
      over = Math.max(over, (heights[i] - this.middle - slope * places[i]) * (1 - smoothstep(REACH * 0.5, REACH, Math.abs(places[i]))));
    }
    // Steps that run along beside her count as well when she lies.
    for (const side of this.low > 0.01 ? BESIDE : []) {
      _v.set(way.z, 0, -way.x).multiplyScalar(side).add(pos).setY(pos.y + 0.8);
      if (world.down(_v, 1.6, _hit) && _hit.normal.y > 0.99 && Math.abs(_hit.point.y - pos.y) < C.body.step + 0.02) over = Math.max(over, _hit.point.y - this.middle);
    }
    this.edges = this.middle + over;
    return slope;
  }
}

/** Ground close to her counts most, and it fades in and out at the ends. */
function weight(d: number): number {
  const u = 1 - (d * d) / (REACH * REACH);
  return u > 0 ? u * u : 0;
}
