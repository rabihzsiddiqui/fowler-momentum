import type { Vector3 } from 'three';
import type { Foe } from './combat/foe';
import type { Shot, SpellKind } from './combat/shots';
import type { Arms, Strike } from './combat/strikes';
import type { TrickKind } from './trick';

/** One-off things that happened during a tick. Camera, animation, effects and sound react to these. */
export type SimEvent =
  /** `wall` is the side of the wall she kicked off from: 1 left, -1 right, 0 none. `wings` for the second jump: they open now, and `beat` follows. */
  | { type: 'jump'; air: boolean; speed: number; wall: number; wings: boolean }
  /** The beat of her wings that throws her up, `C.wings.open` after the press. `light` when the button is already up again. */
  | { type: 'beat'; speed: number; light: boolean }
  /** The button is still down: this second jump goes all the way up. */
  | { type: 'full' }
  | { type: 'wall'; run: boolean; side: 1 | -1; speed: number }
  | { type: 'land'; impact: number; fall: number; kind: LandingKind }
  | { type: 'pivot' }
  | { type: 'trick'; kind: TrickKind }
  | { type: 'grab'; speed: number }
  | { type: 'respawn'; at: Vector3 }
  // Fight
  /** Another weapon, or none. */
  | { type: 'style'; arms: Arms; from: Arms }
  | { type: 'lock'; on: boolean }
  /** The wind-up begins. */
  | { type: 'strike'; strike: Strike }
  /** The blades are out. */
  | { type: 'swing'; strike: Strike }
  /** `drive` is how much her speed added to the blow, 0 to 1. */
  | { type: 'hit'; foe: Foe; at: Vector3; dir: Vector3; power: number; weight: HitWeight; drive: number }
  | { type: 'charge' }
  | { type: 'charged' }
  | { type: 'cast'; spell: SpellKind }
  | { type: 'shot'; shot: Shot }
  /** She raises her hand to aim, or lowers it. */
  | { type: 'aim'; on: boolean }
  /** An aimed spell leaves her hand. A `shot` or a `ray` follows. `charge` is 0 for a quick one. */
  | { type: 'fire'; spell: SpellKind; charge: number; gold: boolean; aimed: boolean }
  /** The bolt she charges turned to gold. */
  | { type: 'gold' }
  /** The aimed ray. It is there at once. */
  | { type: 'ray'; from: Vector3; to: Vector3; foe: Foe | null; wall: boolean }
  | { type: 'burst'; shot: Shot }
  /** `side` is 1 left, -1 right, 0 backwards. */
  | { type: 'dodge'; side: 1 | -1 | 0 }
  | { type: 'dive'; landed: boolean }
  | { type: 'guard'; what: 'up' | 'hit' | 'break'; at: Vector3 }
  | { type: 'hurt'; at: Vector3; dir: Vector3; power: number; down: boolean }
  | { type: 'rise' }
  | { type: 'foe'; foe: Foe; what: 'windup' | 'strike' | 'down' | 'die' | 'return' }
  | { type: 'slam'; at: Vector3; radius: number };

export type LandingKind = 'soft' | 'hard' | 'roll' | 'crash';
export type HitWeight = 'spell' | 'light' | 'finisher' | 'heavy';
