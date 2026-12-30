import type { Series, Strike } from '../../sim/combat/strikes';
import { HANDS } from './hands';
import { HEAVY } from './heavy';
import { SWEEPS } from './sideways';
import type { StrikePose, StrikeSet } from './stance';
import { THRUSTS } from './thrusts';
import { CHOPS } from './verticals';

/** Two sets of three per series. `left` uses the poses of `right`, mirrored. */
const SETS: Record<Series, readonly [StrikeSet, StrikeSet]> = {
  thrust: [THRUSTS, THRUSTS],
  chop: [CHOPS, CHOPS],
  right: [SWEEPS, SWEEPS],
  left: [SWEEPS, SWEEPS],
  light: [HANDS, HANDS],
};

export const strikePose = (s: Strike): StrikePose => (s.series === 'heavy' ? HEAVY : SETS[s.series][s.set][s.step]);
export type { StrikePose };
