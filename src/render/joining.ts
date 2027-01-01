import { Vector3 } from 'three';
import { type Fusion, MEET } from '../anim/fusion';
import { BLUE, GOLD, PALE } from './colors';
import type { Sparks } from './sparks';
import type { SpellLights } from './spellLight';
import type { Flashes } from './spells';
import type { Weapon } from './weapon';

const _a = new Vector3();
const _b = new Vector3();
const _v = new Vector3();

/** The light in which two daggers become a sword and part again. */
export class Joining {
  private before = 0;
  private due = 0;

  constructor(
    private readonly daggers: readonly [Weapon, Weapon],
    private readonly sword: Weapon,
    private readonly sparks: Sparks,
    private readonly flashes: Flashes,
    private readonly lights: SpellLights,
  ) {}

  /** `alone`: her left hand is casting, so there is only the blade in her right one. `vel` is how fast she moves, the light goes with her. */
  update(fusion: Fusion, alone: boolean, vel: Vector3, dt: number): void {
    const { at, way, light } = fusion;
    const met = this.before < MEET !== at < MEET && Math.abs(at - this.before) < 0.5;
    this.before = at;
    if (met) this.meet(alone, vel);
    if (way === 0 || dt <= 0) return;
    const blade = fusion.one ? this.sword : this.daggers[1];
    if (!blade.object.visible) return;
    this.lights.shine(blade.tip, BLUE, { strength: 7, reach: 6, soft: 0.8 }, light);

    this.due += dt * 150 * light;
    for (; this.due >= 1; this.due--) {
      const gold = Math.random() < 0.35;
      if (fusion.one || alone) {
        // Off the point that runs outwards, or back in
        _v.randomDirection().multiplyScalar(0.7).addScaledVector(vel, 0.8);
        this.sparks.emit(blade.tip, _v, gold ? GOLD : BLUE, 0.045, 0.3, 1.5, 1.5);
      } else {
        // From one blade to the other
        const k = Math.random() < 0.5 ? 0 : 1;
        const u = Math.random();
        _a.lerpVectors(this.daggers[k].base, this.daggers[k].tip, u);
        _b.lerpVectors(this.daggers[1 - k].base, this.daggers[1 - k].tip, u);
        this.sparks.emit(_a, _v.subVectors(_b, _a).multiplyScalar(way * 5).add(vel), gold ? GOLD : BLUE, 0.04, 0.18);
      }
    }
  }

  private meet(alone: boolean, vel: Vector3): void {
    const [left, right] = this.daggers;
    const { base, tip } = right;
    const other = alone ? right : left;
    // Between the two blades
    _a.copy(base).add(tip).add(other.base).add(other.tip).multiplyScalar(0.25);
    this.flashes.add(_a, PALE, 0.8, 0.16, 1, vel);
    this.flashes.add(_a, BLUE, 1.2, 0.26, 0, vel);
    this.lights.flash(_a, BLUE, { strength: 14, reach: 9, seconds: 0.35, soft: 0.8 });
    for (let i = 0; i < 34; i++) {
      const from = i % 2 ? right : other;
      _a.lerpVectors(from.base, from.tip, Math.random() * 1.1);
      _v.randomDirection().multiplyScalar(0.6 + 1.8 * Math.random()).add(vel);
      this.sparks.emit(_a, _v, i % 3 ? BLUE : GOLD, 0.03 + 0.04 * Math.random(), 0.25 + 0.25 * Math.random(), 2.5, 2);
    }
  }
}
