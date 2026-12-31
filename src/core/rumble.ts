import type { SimEvent } from '../sim/events';
import { saturate } from './math';

/** How something feels in the hands: the heavy motor and the fine one, 0 to 1, and for how long (s). */
export type Pulse = readonly [heavy: number, fine: number, seconds: number];

/** Falls slower than this are not worth a shake (m/s). A full jump lands at about 11. */
const SOFT = 9;

/** What a moment does to the controller, or null when it is not felt. `away` is how far from her it happened (m). */
export function pulse(e: SimEvent, away = 0): Pulse | null {
  switch (e.type) {
    case 'hit': {
      const k = 1 + e.drive * 0.8;
      if (e.weight === 'heavy') return [saturate(0.75 * k), 0.7, 0.18];
      if (e.weight === 'finisher') return [saturate(0.55 * k), 0.6, 0.14];
      if (e.weight === 'light') return [saturate(0.28 * k), saturate(0.45 * k), 0.09];
      return [0, 0.3, 0.06];
    }
    case 'hurt':
      return [e.down ? 1 : 0.8, 0.8, e.down ? 0.32 : 0.2];
    case 'guard':
      return e.what === 'up' ? null : e.what === 'break' ? [1, 0.8, 0.3] : [0.45, 0.5, 0.12];
    case 'slam': {
      const k = saturate(7 / Math.max(5, away));
      return [k * 0.8, k * 0.2, 0.22];
    }
    case 'dive':
      return e.landed ? [0.7, 0.4, 0.16] : null;
    case 'charged':
      return [0, 0.45, 0.09];
    case 'land':
      if (e.kind === 'crash') return [1, 0.9, 0.35];
      if (e.kind === 'hard') return [0.6, 0.3, 0.14];
      if (e.kind === 'roll') return [0.35, 0.3, 0.16];
      return e.impact > SOFT ? [saturate((e.impact - SOFT) / 30), 0.22, 0.07] : null;
    case 'grab':
      return [0.25, 0.35, 0.09];
    case 'wall':
      return [0.1, 0.28, 0.07];
    case 'jump':
      return e.wall ? [0.22, 0.4, 0.09] : null;
    case 'beat':
      return e.light ? [0.15, 0.25, 0.06] : [0.5, 0.35, 0.1];
    case 'trick':
      return [0.12, 0.22, 0.07];
    default:
      return null;
  }
}
