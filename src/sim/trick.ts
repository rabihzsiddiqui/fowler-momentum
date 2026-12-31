import { Vector3 } from 'three';
import { clamp } from '../core/math';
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
  /** When she is right above what she vaults (s). Without it she ends on top. */
  above?: number;
}

/** Her hips over her feet, on the ground and with her legs drawn up right above the obstacle (m). */
export const HIPS = { stand: 0.9, vault: 0.4, kong: 0.48 } as const;

/** How far her legs are drawn up in a vault, 0 to 1. Her feet follow the same curve over the obstacle, so her hips do too, only flatter. */
export function drawnUp(t: Trick, time: number): number {
  if (t.above === undefined) return 0;
  const u = clamp(time < t.above ? time / t.above : (t.duration - time) / (t.duration - t.above), 0, 1);
  return u * u * (3 - 2 * u);
}

/** How much more her feet have risen than her hips (m). The camera follows her hips. */
export const tuck = (t: Trick, time: number) => (t.kind === 'vault' || t.kind === 'kong' ? (HIPS.stand - HIPS[t.kind]) * drawnUp(t, time) : 0);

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
