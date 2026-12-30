import type { Vector3 } from 'three';
import type { TrickKind } from './trick';

/** One-off things that happened during a tick. Camera and animation react to these. */
export type SimEvent =
  | { type: 'jump'; air: boolean; speed: number }
  | { type: 'land'; impact: number; fall: number; kind: LandingKind }
  | { type: 'pivot' }
  | { type: 'trick'; kind: TrickKind }
  | { type: 'grab'; speed: number }
  | { type: 'respawn'; at: Vector3 };

export type LandingKind = 'soft' | 'hard' | 'roll' | 'crash';
