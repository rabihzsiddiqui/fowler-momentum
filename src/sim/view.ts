import { Vector3 } from 'three';
import { lerp } from '../core/math';
import type { Character } from './character';

/** Her body between two ticks. Everything that draws reads this instead of the raw tick. */
export class View {
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  yaw = 0;
  speed = 0;

  update(c: Character, alpha: number): void {
    this.pos.lerpVectors(c.prevPos, c.pos, alpha);
    this.vel.copy(c.vel);
    this.yaw = lerp(c.prevYaw, c.yaw, alpha);
    this.speed = c.speed;
  }
}
