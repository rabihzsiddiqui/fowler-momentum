import type { Series, Strike } from '../../sim/combat/strikes';
import { HANDS } from './hands';
import { HEAVY } from './heavy';
import { CUTS, SWEEPS } from './sideways';
import { RUSHES } from './rush';
import { MOVING } from './moving';
import { type StrikePose, type StrikeSet, isLimb, strikingBone } from './stance';
import { SWORD_HEAVY } from './sword/heavy';
import { SWORD_LEFTS, SWORD_LEFTS_2 } from './sword/left';
import { SWORD_RIGHTS, SWORD_RIGHTS_2 } from './sword/right';
import { SWORD_STABS, SWORD_THRUSTS } from './sword/thrusts';
import { SWORD_CHOPS, SWORD_RISES } from './sword/verticals';
import { STABS, THRUSTS } from './thrusts';
import { CHOPS, RISES } from './verticals';

/** Two sets of three per series. */
type Sets = Record<Series, readonly [StrikeSet, StrikeSet]>;

/** `left` uses the poses of `right`, mirrored. */
const DAGGERS: Sets = {
  thrust: [THRUSTS, STABS],
  chop: [CHOPS, RISES],
  right: [SWEEPS, CUTS],
  left: [SWEEPS, CUTS],
  light: [HANDS, HANDS],
};

/** The sword never changes hands, so both sides have cuts of their own. */
const SWORD: Sets = {
  thrust: [SWORD_THRUSTS, SWORD_STABS],
  chop: [SWORD_CHOPS, SWORD_RISES],
  right: [SWORD_RIGHTS, SWORD_RIGHTS_2],
  left: [SWORD_LEFTS, SWORD_LEFTS_2],
  light: [HANDS, HANDS],
};

export function strikePose(s: Strike): StrikePose {
  const sword = s.arms === 'sword';
  if (s.series === 'heavy') return sword ? SWORD_HEAVY : HEAVY;
  if (s.series === 'rush') return (s.arms === 'hands' ? null : MOVING[s.arms][s.rush!]) ?? RUSHES[s.rush!];
  return (sword ? SWORD : DAGGERS)[s.series][s.set][s.step];
}
export { isLimb, strikingBone };
export type { StrikePose };
