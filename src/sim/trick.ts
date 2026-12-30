import { Vector3 } from 'three';
import type { WarpPath } from './path';

/** A hand or foot on a surface for part of a trick. */
export interface Plant {
  point: Vector3;
  /** Out of the surface. */
  normal: Vector3;
  /** Where the fingers or toes point. */
  along: Vector3;
  /** Contact window in seconds since the trick began. */
  from: number;
  to: number;
}

export type TrickKind = 'vault' | 'kong' | 'mantle' | 'hop';

/** Everything the animation needs to know about the current trick. Left side first. */
export interface Trick {
  kind: TrickKind;
  path: WarpPath;
  duration: number;
  hands: [Plant | null, Plant | null];
  feet: [Plant | null, Plant | null];
  /** The hand that leads: 1 left, -1 right. */
  side: 1 | -1;
  /** Facing at the end. */
  yaw: number;
  exit: Vector3;
  /** Ends on her feet rather than in the air. */
  grounded: boolean;
  /** Height that was climbed or cleared. */
  height: number;
  /** The obstacle: its near edge, the way out of it and how deep the top is. Infinite when she ends on top. */
  over: { edge: Vector3; out: Vector3; depth: number };
}

export interface Hang {
  edge: Vector3;
  out: Vector3;
  /** Hand positions on the edge, left first. */
  hands: [Vector3, Vector3];
  /** Which hand moves next while shimmying. */
  step: number;
  /** From where she caught it into the hang. */
  path: WarpPath;
  /** Seconds the stick has pointed at the wall. */
  held: number;
}
