import { Vector3 } from 'three';
import { clamp, hermite, lerp, smooth } from '../core/math';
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
  /** When she is right above the obstacle's edge (s), and how high she started. Only for tricks that she does in full run. */
  above?: number;
  base?: number;
}

/** Her hips over her feet, on the ground and with her legs drawn up right above the obstacle (m). */
const HIPS = { stand: 0.9, vault: 0.4, kong: 0.48, hop: 0.4 } as const;

/**
 * Her hips over her feet, which are at `feet` now. Her legs are drawn up quickly to get over the edge,
 * while her hips fly in one calm curve: a flat arc over a fence, and one long rise onto a block.
 */
export function hipsOver(t: Trick, time: number, feet: number): number {
  if (t.above === undefined || t.kind === 'mantle') return HIPS.stand;
  const [T, over] = [t.duration, t.above];
  if (t.kind !== 'hop') {
    const u = clamp(time < over ? time / over : (T - time) / (T - over), 0, 1);
    return lerp(HIPS.stand, HIPS[t.kind], smooth(u));
  }
  // As much of the rise is done at the edge as she needs to have room for her legs.
  const p = Math.max(0.5, 1 - (HIPS.stand - HIPS.hop) / Math.max(t.height, 0.1));
  const [first, then] = [p / over, (1 - p) / (T - over)];
  const v = (3 * first * then) / (first + then);
  const done = time < over ? hermite(0, 0, p, v, over, clamp(time / over, 0, 1)) : hermite(p, v, 1, 0, T - over, clamp((time - over) / (T - over), 0, 1));
  return Math.max(0.3, t.base! + HIPS.stand + t.height * done - feet);
}

/** How much more her feet have risen than her hips (m). The camera follows her hips. */
export const tuck = (t: Trick, time: number, feet: number) => HIPS.stand - hipsOver(t, time, feet);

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
