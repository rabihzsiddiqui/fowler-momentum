import { C } from '../../config';
import { lerp } from '../../core/math';

/** `light` is the bare-handed style. The others belong to the dagger style and follow the held direction. */
export type Series = 'thrust' | 'chop' | 'right' | 'left' | 'light';

export interface Strike {
  series: Series | 'heavy';
  /** Every dagger series has two sets of three strikes. */
  set: 0 | 1;
  /** 0, 1 and the finisher 2. */
  step: number;
  finisher: boolean;
  /** Mirrored strikes: 1 as written, -1 with left and right swapped. */
  side: 1 | -1;
  /** Seconds. */
  startup: number;
  active: number;
  recovery: number;
  /** The next strike may start this long into the recovery. */
  chain: number;
  damage: number;
  knock: number;
  reach: number;
  /** Full width in degrees. */
  arc: number;
  /** Metres sideways during the strike, positive to her left. */
  travel: number;
  /** 0 to 1 for heavies. */
  charge: number;
}

const FRAME = 1 / 60;

/** The strike after `last` when attack keeps being pressed: on through the set, then into the other set of the same series. */
export function following(last: Strike & { series: Series }): Strike {
  if (!last.finisher) return makeStrike(last.series, last.step + 1, last.set);
  return makeStrike(last.series, 0, last.series === 'light' || last.set === 1 ? 0 : 1);
}

export function makeStrike(series: Series, step: number, set: 0 | 1 = 0): Strike {
  const cfg = series === 'thrust' ? C.thrust : series === 'chop' ? C.chop : series === 'light' ? C.light : C.sweep;
  const finisher = step === 2;
  const recovery = (finisher ? cfg.endRecovery : cfg.recovery) * FRAME;
  return {
    series,
    set,
    step,
    finisher,
    // Right is the written side. Thrusts, chops and punches change hands instead of being mirrored as a whole.
    side: series === 'left' ? -1 : 1,
    startup: (finisher ? cfg.endStartup : cfg.startup) * FRAME,
    active: cfg.active * FRAME,
    recovery,
    // A finisher commits her for longer before the next series can start.
    chain: Math.min(recovery, C.combo.chain * FRAME * (finisher ? 2.5 : 1)),
    damage: finisher ? cfg.endDamage : cfg.damage,
    knock: finisher ? cfg.endKnock : cfg.knock,
    reach: cfg.reach,
    arc: series === 'right' || series === 'left' ? (finisher ? 360 : cfg.arc) : cfg.arc,
    travel: series === 'left' ? C.sweep.travel : series === 'right' ? -C.sweep.travel : 0,
    charge: 0,
  };
}

/** Crossed slash with both daggers. */
export function makeHeavy(charge: number): Strike {
  const h = C.heavy;
  return {
    series: 'heavy',
    set: 0,
    step: 0,
    finisher: true,
    side: 1,
    startup: h.startup * FRAME,
    active: h.active * FRAME,
    recovery: h.recovery * FRAME,
    chain: h.recovery * FRAME * 0.7,
    damage: lerp(h.damage, h.fullDamage, charge),
    knock: h.knock * lerp(0.6, 1, charge),
    reach: h.reach,
    arc: h.arc,
    travel: 0,
    charge,
  };
}

export const strikeTime = (s: Strike) => s.startup + s.active + s.recovery;
