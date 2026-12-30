import { Vector3 } from 'three';
import { TICK } from '../src/core/loop';
import { buildPlayground } from '../src/level/playground';
import { BoxCollider } from '../src/physics/colliders';
import { CollisionWorld } from '../src/physics/world';
import { Character } from '../src/sim/character';
import type { SimEvent } from '../src/sim/events';
import { Quaternion } from 'three';

/** A character without any rendering, driven by script. */
export class Sim {
  readonly c: Character;
  readonly log: SimEvent[] = [];
  t = 0;

  constructor(readonly world: CollisionWorld) {
    this.c = new Character(world);
  }

  static flat(...boxes: { at: [number, number, number]; size: [number, number, number]; yaw?: number }[]): Sim {
    const w = new CollisionWorld();
    w.add(new BoxCollider(new Vector3(0, -1, 0), new Vector3(400, 2, 400), new Quaternion()));
    for (const b of boxes) {
      const [x, y, z] = b.at;
      const [sx, sy, sz] = b.size;
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ((b.yaw ?? 0) * Math.PI) / 180);
      w.add(new BoxCollider(new Vector3(x, y + sy / 2, z), new Vector3(sx, sy, sz), q, { climb: true, wallRun: true }));
    }
    return new Sim(w);
  }

  static playground(): Sim {
    const w = new CollisionWorld();
    for (const c of buildPlayground().colliders) w.add(c);
    return new Sim(w);
  }

  place(x: number, y: number, z: number, yawDeg = 0): this {
    this.c.teleport(new Vector3(x, y, z), (yawDeg * Math.PI) / 180);
    this.step(0.1);
    return this;
  }

  move(yawDeg: number | null, sprint = false): this {
    const a = ((yawDeg ?? 0) * Math.PI) / 180;
    this.c.intent.move.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(yawDeg === null ? 0 : 1);
    this.c.intent.sprint = sprint;
    return this;
  }

  jump(hold = true): this {
    this.c.intent.jump = true;
    this.c.intent.jumpHeld = hold;
    return this;
  }

  step(seconds: number, each?: (c: Character) => void): this {
    const n = Math.round(seconds / TICK);
    for (let i = 0; i < n; i++) {
      this.c.tick(TICK);
      this.t += TICK;
      this.log.push(...this.c.events);
      this.c.events.length = 0;
      each?.(this.c);
    }
    return this;
  }

  until(done: (c: Character) => boolean, limit = 10): number {
    const from = this.t;
    while (this.t - from < limit) {
      this.step(TICK);
      if (done(this.c)) return this.t - from;
    }
    throw new Error(`gave up after ${limit}s in ${this.c.state} at ${this.c.pos.toArray().map((v) => v.toFixed(2))}`);
  }
}
