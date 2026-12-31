import { Vector3 } from 'three';
import { TICK } from '../src/core/loop';
import type { LevelBuilder } from '../src/level/builder';
import { buildPeak } from '../src/level/peakRuins';
import { buildPlayground } from '../src/level/playground';
import { BoxCollider } from '../src/physics/colliders';
import { CollisionWorld } from '../src/physics/world';
import type { Character } from '../src/sim/character';
import { Battle } from '../src/sim/combat/battle';
import { Foe, type FoeKind } from '../src/sim/combat/foe';
import type { SimEvent } from '../src/sim/events';
import { Quaternion } from 'three';

/** A character without any rendering, driven by script. */
export class Sim {
  readonly c: Character;
  readonly battle: Battle;
  readonly log: SimEvent[] = [];
  t = 0;

  constructor(readonly world: CollisionWorld) {
    this.battle = new Battle(world);
    this.c = this.battle.player;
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

  static level(level: LevelBuilder): Sim {
    const w = new CollisionWorld();
    for (const c of level.colliders) w.add(c);
    return new Sim(w);
  }

  static playground(): Sim {
    return Sim.level(buildPlayground());
  }

  static peak(): Sim {
    return Sim.level(buildPeak());
  }

  place(x: number, y: number, z: number, yawDeg = 0): this {
    this.c.teleport(new Vector3(x, y, z), (yawDeg * Math.PI) / 180);
    this.step(0.1);
    return this;
  }

  foe(kind: FoeKind, x: number, z: number, yawDeg = 180): Foe {
    const f = new Foe(kind, new Vector3(x, 0, z), (yawDeg * Math.PI) / 180);
    this.battle.foes.push(f);
    return f;
  }

  /** Taps attack every time the current strike allows the next one. */
  attack(): this {
    this.c.intent.attack = true;
    return this;
  }

  lock(): this {
    this.c.intent.lock = true;
    return this.step(TICK);
  }

  /** Events of one type so far. */
  all<T extends SimEvent['type']>(type: T): Extract<SimEvent, { type: T }>[] {
    return this.log.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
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
      this.battle.tick(TICK);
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
