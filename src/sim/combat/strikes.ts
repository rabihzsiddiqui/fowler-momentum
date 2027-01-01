import { C } from '../../config';
import { lerp, saturate } from '../../core/math';

/** `light` is the bare-handed style. The others belong to daggers and sword and follow the held direction. */
export type Series = 'thrust' | 'chop' | 'right' | 'left' | 'light';
/**
 * Attacks that grow out of the way she moves: run, sprint, hard turn, roll, slide, jump, wall. Out of a fall comes
 * the heel drop, which is a dive. Bare hands have all of them, daggers and sword the ones out of a roll, a slide and a wall run.
 */
export type Rush = 'knee' | 'ram' | 'wheel' | 'spring' | 'slide' | 'fly' | 'wall';
/** What she fights with. */
export type Arms = 'daggers' | 'sword' | 'hands';

export interface Strike {
  series: Series | 'heavy' | 'rush';
  /** Which one, when the series is `rush`. */
  rush: Rush | null;
  arms: Arms;
  /** Every series of daggers and sword has two sets of three strikes. */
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
  if (!last.finisher) return makeStrike(last.series, last.step + 1, last.set, last.arms);
  return makeStrike(last.series, 0, last.series === 'light' || last.set === 1 ? 0 : 1, last.arms);
}

/** Frame data and hitbox of a series. */
function numbers(series: Series, arms: Arms) {
  if (series === 'light') return C.light;
  const sword = arms === 'sword';
  if (series === 'thrust') return sword ? C.swordThrust : C.thrust;
  if (series === 'chop') return sword ? C.swordChop : C.chop;
  return sword ? C.swordSweep : C.sweep;
}

export function makeStrike(series: Series, step: number, set: 0 | 1 = 0, arms: Arms = series === 'light' ? 'hands' : 'daggers'): Strike {
  const cfg = numbers(series, arms);
  const aside = 'travel' in cfg ? Number(cfg.travel) : 0;
  const finisher = step === 2;
  const recovery = (finisher ? cfg.endRecovery : cfg.recovery) * FRAME;
  return {
    series,
    rush: null,
    arms,
    set,
    step,
    finisher,
    // Right is the written side. Thrusts, chops and punches change hands instead of being mirrored as a whole,
    // and the sword stays in her right hand, so it has cuts of its own for both sides.
    side: series === 'left' && arms === 'daggers' ? -1 : 1,
    startup: (finisher ? cfg.endStartup : cfg.startup) * FRAME,
    active: cfg.active * FRAME,
    recovery,
    // A finisher commits her for longer before the next series can start.
    chain: Math.min(recovery, C.combo.chain * FRAME * (finisher ? 2.5 : 1)),
    damage: finisher ? cfg.endDamage : cfg.damage,
    knock: finisher ? cfg.endKnock : cfg.knock,
    reach: cfg.reach,
    arc: series === 'right' || series === 'left' ? (finisher ? 360 : cfg.arc) : cfg.arc,
    travel: series === 'left' ? aside : -aside,
    charge: 0,
  };
}

/** Crossed slash with both daggers, or a full turn with the sword. */
export function makeHeavy(charge: number, arms: Arms = 'daggers'): Strike {
  const h = arms === 'sword' ? C.swordHeavy : C.heavy;
  return {
    series: 'heavy',
    rush: null,
    arms,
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

/** Out of a roll, a slide and a wall run she strikes with whatever is in her hands. The rest belongs to bare hands. */
type Cut = Extract<Rush, 'spring' | 'slide' | 'wall'>;
const RUSH = { knee: 'knee', ram: 'ram', wheel: 'wheel', spring: 'spring', slide: 'slideKick', fly: 'flyKick', wall: 'wallKick' } as const satisfies Record<Rush, keyof typeof C>;
const CUTS = {
  daggers: { spring: 'rollCut', slide: 'slideCut', wall: 'wallCut' },
  sword: { spring: 'swordRollCut', slide: 'swordSlideCut', wall: 'swordWallCut' },
} as const satisfies Record<Exclude<Arms, 'hands'>, Record<Cut, keyof typeof C>>;
export const rushNumbers = (kind: Rush, arms: Arms = 'hands') => C[arms === 'hands' ? RUSH[kind] : CUTS[arms][kind as Cut]];
/** The sword comes up out of a slide. Feet and knives stay down in it. */
export const staysLow = (s: Strike | null) => s?.rush === 'slide' && s.arms !== 'sword';

/** Damage and knockback are what it does without any speed, see `impact`. */
export function makeRush(kind: Rush, arms: Arms = 'hands'): Strike {
  const n = rushNumbers(kind, arms);
  return {
    series: 'rush',
    rush: kind,
    arms,
    set: 0,
    step: 0,
    finisher: false,
    side: 1,
    startup: n.startup * FRAME,
    active: n.active * FRAME,
    recovery: n.recovery * FRAME,
    chain: Math.min(n.recovery, C.combo.chain) * FRAME,
    damage: n.damage,
    knock: n.knock,
    reach: n.reach,
    arc: n.arc,
    travel: 0,
    charge: 0,
  };
}

/** How heavy a blow gets at `speed` (m/s): 0 to 1, and what that makes of its damage and knockback. */
export function impact(speed: number, damage: number, knock: number) {
  const m = C.momentum;
  const power = saturate((speed - m.from) / Math.max(0.1, m.full - m.from));
  return { power, damage: damage * lerp(1, m.most, power), knock: knock + speed * m.push };
}

export const diveReach = (arms: Arms) => (arms === 'sword' ? C.dive.swordReach : arms === 'hands' ? C.heelDrop.reach : C.dive.reach);

export const strikeTime = (s: Strike) => s.startup + s.active + s.recovery;
