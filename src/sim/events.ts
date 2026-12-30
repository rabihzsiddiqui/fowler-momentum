import type { Vector3 } from 'three';
import type { Style } from './combat/fight';
import type { Foe } from './combat/foe';
import type { Shot, SpellKind } from './combat/shots';
import type { Strike } from './combat/strikes';
import type { TrickKind } from './trick';

/** One-off things that happened during a tick. Camera, animation, effects and sound react to these. */
export type SimEvent =
  /** `wall` is the side of the wall she kicked off from: 1 left, -1 right, 0 none. */
  | { type: 'jump'; air: boolean; speed: number; wall: number }
  | { type: 'wall'; run: boolean; side: 1 | -1; speed: number }
  | { type: 'land'; impact: number; fall: number; kind: LandingKind }
  | { type: 'pivot' }
  | { type: 'trick'; kind: TrickKind }
  | { type: 'grab'; speed: number }
  | { type: 'respawn'; at: Vector3 }
  // Fight
  | { type: 'style'; style: Style }
  | { type: 'lock'; on: boolean }
  /** The wind-up begins. */
  | { type: 'strike'; strike: Strike }
  /** The blades are out. */
  | { type: 'swing'; strike: Strike }
  | { type: 'hit'; foe: Foe; at: Vector3; dir: Vector3; power: number; weight: HitWeight }
  | { type: 'charge' }
  | { type: 'charged' }
  | { type: 'cast'; spell: SpellKind }
  | { type: 'shot'; shot: Shot }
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
