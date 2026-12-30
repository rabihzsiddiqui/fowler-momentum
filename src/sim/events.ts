import type { Vector3 } from 'three';
import type { TrickKind } from './trick';

/** One-off things that happened during a tick. Camera and animation react to these. */
export type SimEvent =
  /** `wall` is the side of the wall she kicked off from: 1 left, -1 right, 0 none. */
  | { type: 'jump'; air: boolean; speed: number; wall: number }
  | { type: 'wall'; run: boolean; side: 1 | -1; speed: number }
  | { type: 'land'; impact: number; fall: number; kind: LandingKind }
  | { type: 'pivot' }
  | { type: 'trick'; kind: TrickKind }
  | { type: 'grab'; speed: number }
  | { type: 'respawn'; at: Vector3 };

export type LandingKind = 'soft' | 'hard' | 'roll' | 'crash';
