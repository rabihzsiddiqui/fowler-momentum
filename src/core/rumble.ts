import { C } from '../config';
import type { SimEvent } from '../sim/events';
import { lerp, saturate } from './math';

/** How something feels in the hands: the heavy motor and the fine one, 0 to 1, for how long, and how long it takes to die away after that (s). */
export type Pulse = readonly [heavy: number, fine: number, seconds: number, fades?: number];

/** Falls slower than this are not worth a shake (m/s). A full jump lands at about 11. */
const SOFT = 9;

/** The bolt in her hand is felt from this much charge, and as often as this (s). */
const GATHERS = 0.15;
export const HUM = 0.045;

/**
 * A charge heaves in the hands twice a second, harder the fuller it is. It stays light, so that gold can be felt: past full it
 * climbs, and a gold one shakes hard without a pause, with a quick flutter on top. `over` is how far past full it is, 1 is gold.
 * Each pulse outlasts the pause to the next one, so they run together.
 */
export function hum(charge: number, over: number, time: number): Pulse | null {
  if (charge <= GATHERS) return null;
  const { chargeRumble, goldRumble } = C.pad;
  const heave = Math.sin(time * Math.PI * 4);
  const blue = chargeRumble * (charge * (0.7 + 0.3 * heave)) ** 1.8;
  const climbs = over < 1 ? 0.55 * over * over : 1;
  const heavy = goldRumble * (0.92 + 0.08 * heave);
  const fine = goldRumble * (0.8 + 0.2 * Math.sin(time * Math.PI * 13));
  return [lerp(0.6 * blue, heavy, climbs), lerp(blue, fine, climbs), 0.15];
}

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
    case 'fire':
      // Letting go is harder than anything felt while she held it: a blow with everything there is, which then dies away. Quick bolts are only a tick.
      if (e.spell === 'ray') return [0.6, 0.8, 0.18];
      if (e.spell === 'ember') return [0.3, 0.3, 0.14];
      if (e.gold) return [C.pad.burstRumble, C.pad.burstRumble, 0.15, 0.5];
      return e.charge > 0 ? [C.pad.burstRumble * lerp(0.45, 0.8, e.charge), C.pad.burstRumble * lerp(0.35, 0.65, e.charge), 0.07 + 0.04 * e.charge, 0.1 + 0.2 * e.charge] : [0, 0.22, 0.04];
    case 'gold':
      // It turns with a jolt, and stays stronger from there.
      return [Math.min(1, C.pad.goldRumble * 1.5), Math.min(1, C.pad.goldRumble * 1.5), 0.12];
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
