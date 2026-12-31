import { C } from '../../config';
import type { Fight } from '../../sim/combat/fight';
import type { SpellKind } from '../../sim/combat/shots';

/** What the spells of the HUD show: the chosen one, and what she is doing with it. */
export interface SpellState {
  spell: SpellKind;
  aiming: boolean;
  /** 0 as one leaves her hand, 1 when the next one is ready. */
  ready: number;
  /** She used up the one cast of this jump. */
  spent: boolean;
  /** How far the bolt in her hand is charged, and how far past that. At 1 it is gold. */
  charge: number;
  over: number;
  /** She needs that hand for a moment, so the charge does not grow. */
  waits: boolean;
}

/** `spent`: she cast in the air and has not landed since. */
export function stateOf({ aiming, cast, spell }: Fight, spent: boolean): SpellState {
  const { on, waits } = aiming;
  const bolt = spell === 'bolt';
  // The light stays whole until it leaves her hand.
  const thrown = cast?.released ? (cast.time - C.cast.release) / Math.max(C.cast.time - C.cast.release, 1e-3) : 1;
  const next = aiming.cooldown > 0 ? 1 - aiming.cooldown / Math.max(aiming.pause, 1e-3) : 1;
  return {
    spell, aiming: on, waits, spent: spent && !cast && !on,
    ready: Math.min(1, Math.max(0, on ? next : Math.min(thrown, next))),
    charge: bolt ? aiming.charge : 0, over: bolt ? aiming.over : 0,
  };
}

/** The line below the name: which keys do what now, or what is going on. */
export function lineOf({ spell, aiming, charge, over, waits }: SpellState): readonly { key: 'cast' | 'fire' | 'loose'; text: string }[] {
  const key = aiming ? 'fire' : 'loose';
  if (charge > 0) return [{ key, text: over >= 1 ? 'Gold, let go' : waits ? 'On hold' : 'Charging' }];
  const fire = { key, text: spell === 'bolt' ? 'Fire, hold to charge' : 'Fire' } as const;
  return aiming ? [fire] : [{ key: 'cast', text: 'Aim' }, fire];
}
