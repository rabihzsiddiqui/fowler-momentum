import { Quaternion, Vector3 } from 'three';
import type { Arms, Rush } from '../../sim/combat/strikes';
import { type Key, bodyTurn } from '../poser';
import { type StrikePose, pose } from './stance';

/**
 * Knives and sword out of a roll, a slide and a wall run. The roll or the slide goes on underneath until the blow
 * takes over (`outOf`), so the first keys only say where the blades gather.
 * Knives are written for the left side in front, or a wall on her right. The sword stays in her right hand.
 */

type V3 = readonly [number, number, number];
const _q = new Quaternion();
const _v = new Vector3();

/** Where a blade points in the world, for one that points to her `left`, `up` and `forward` when her hips are turned like this. */
function at(turn: V3, left: number, up: number, forward: number): V3 {
  bodyTurn(turn[0], turn[1], turn[2], _q);
  _v.set(left, up, forward).normalize().applyQuaternion(_q);
  return [_v.x, _v.y, _v.z];
}
/** The same key with both blades drawn as if she stood straight. */
const held = (k: Key & { turn: V3 }, l: V3, r: V3): Key => ({ ...k, bladeL: at(k.turn, ...l), bladeR: at(k.turn, ...r) });
const sword = (k: Key & { turn: V3 }, r: V3): Key => ({ ...k, bladeR: at(k.turn, ...r) });

/** The game freezes on the picture of the hit, so the blade has to be at the target at 1. `meets` is where it is in the keys. */
const meeting = (meets: number, keys: readonly Key[]): Key[] => keys.map((k) => ({ ...k, t: k.t < meets ? k.t / meets : k.t < 2 ? 1 + (k.t - meets) / (2 - meets) : k.t }));

/** On into the run, a full turn later: the left foot has pushed off, the right one reaches for the ground. */
const after = (turns: number): Key[] => {
  const turn = [16 + 360 * turns, 6, 0] as const;
  const arms = { armL: [30, 14, 0, 80, 0], armR: [-26, 18, 0, 60, 0], bladeL: [0, 0, 0], bladeR: [0, 0, 0] } as const;
  return [
    { t: 3, pelvis: [0, 0.92, 0], turn, spine: [6, -6, 0], head: [-16, 0, 0], ...arms, legL: [-16, 3, 0, 40, 36], legR: [56, 3, 0, 62, 0] },
    { t: 3.35, pelvis: [0, 0.92, 0], turn, spine: [6, -6, 0], head: [-16, 0, 0], ...arms, legL: [-6, 3, 0, 86, 30], legR: [38, 3, 0, 24, -8] },
  ];
};

/** Knives, out of a roll: tucked in crossed, then both rip up and open while her legs throw her out of the ball. */
const RIP: Key[] = [
  held({ t: 0, pelvis: [0, 0.42, 0.02], turn: [330, 4, 0], spine: [44, 0, 0], head: [6, 0, 0], armL: [44, -14, -30, 84, 0], armR: [48, -12, -30, 92, 0], legL: [96, 8, 0, 126, 18], legR: [84, 5, 0, 104, 8] }, [-0.5, -0.5, 0.6], [0.5, -0.5, 0.6]),
  held({ t: 0.7, pelvis: [0, 0.5, 0.04], turn: [366, 10, 0], spine: [40, 12, 0], head: [-20, -8, 0], armL: [38, -24, -40, 70, 0], armR: [40, -20, -40, 78, 0], legL: [92, 6, 0, 112, 6], legR: [40, 6, 0, 92, 30] }, [-0.7, -0.45, 0.5], [0.7, -0.45, 0.5]),
  held({ t: 1, pelvis: [0, 0.7, 0.1], turn: [374, 6, 0], spine: [24, 8, 0], head: [-26, -6, 0], armL: [62, -6, -30, 40, 0], armR: [62, -6, -30, 44, 0], legL: [72, 5, 0, 74, 4], legR: [4, 5, 0, 50, 36] }, [-0.2, 0, 1], [0.2, 0, 1]),
  held({ t: 1.5, pelvis: [0, 0.94, 0.16], turn: [364, -4, 0], spine: [-10, -4, 0], head: [-4, 4, 0], armL: [112, 46, 0, 14, 0], armR: [118, 40, 0, 14, 0], legL: [44, 5, 0, 26, 10], legR: [-26, 6, 0, 24, 44] }, [0.5, 0.7, 0.5], [-0.5, 0.75, 0.45]),
  held({ t: 2, pelvis: [0, 0.98, 0.1], turn: [362, -10, 0], spine: [-14, -6, 0], head: [0, 8, 0], armL: [84, 86, 0, 18, 0], armR: [96, 82, 0, 16, 0], legL: [14, 5, 0, 16, 24], legR: [2, 6, 0, 84, 40] }, [0.95, 0.3, -0.05], [-0.95, 0.35, -0.05]),
  held({ t: 2.4, pelvis: [0, 0.92, 0.04], turn: [370, -4, 0], spine: [0, -4, 0], head: [-10, 4, 0], armL: [10, 60, 0, 36, 0], armR: [10, 58, 0, 34, 0], legL: [-14, 4, 0, 14, 40], legR: [48, 4, 0, 100, 14] }, [0.8, -0.2, 0.3], [-0.8, -0.2, 0.3]),
  ...after(1),
];

/** Sword, out of a roll: the roll carries the blade over her head, and her whole weight comes down with it. */
const CLEAVE: Key[] = [
  sword({ t: 0, pelvis: [0, 0.42, 0.02], turn: [320, 0, 0], spine: [40, 0, 0], head: [6, 0, 0], armL: [90, 10, 0, 70, 0], armR: [110, 6, 0, 70, 0], legL: [96, 8, 0, 126, 18], legR: [84, 5, 0, 104, 8] }, [0, 0.9, -0.3]),
  sword({ t: 0.72, pelvis: [0, 0.74, 0], turn: [354, -14, 0], spine: [6, -14, 2], head: [-10, 22, 0], armL: [140, -4, 0, 70, 0], armR: [160, 8, 0, 72, 0], legL: [76, 5, 0, 96, 0], legR: [12, 5, 0, 60, 34] }, [0.15, 0.1, -1]),
  sword({ t: 1, pelvis: [0, 0.92, 0.06], turn: [360, -10, 0], spine: [-10, -10, 0], head: [-4, 16, 0], armL: [150, 0, 0, 50, 0], armR: [164, 4, 0, 44, 0], legL: [66, 5, 0, 66, -8], legR: [-18, 5, 0, 24, 40] }, [0.1, 1, -0.3]),
  sword({ t: 1.45, pelvis: [0, 0.8, 0.2], turn: [384, 6, 0], spine: [20, 6, 0], head: [-32, -8, 0], armL: [80, -6, 0, 30, 0], armR: [90, -6, 0, 14, 0], legL: [60, 5, 0, 36, -6], legR: [-20, 5, 0, 24, 44] }, [0.1, -0.1, 1]),
  sword({ t: 1.8, pelvis: [0, 0.66, 0.2], turn: [394, 16, 0], spine: [30, 12, 0], head: [-46, -18, 0], armL: [40, -10, 0, 40, 0], armR: [44, -10, 0, 16, 0], legL: [66, 5, 0, 60, -8], legR: [0, 5, 0, 60, 44] }, [0.55, -0.1, 0.8]),
  sword({ t: 2.05, pelvis: [0, 0.66, 0.16], turn: [396, 20, 0], spine: [30, 16, 0], head: [-46, -22, 0], armL: [20, 10, 0, 50, 0], armR: [40, -24, -10, 20, 0], legL: [46, 4, 0, 58, 6], legR: [36, 4, 0, 98, 30] }, [0.85, -0.2, 0.3]),
  sword({ t: 2.45, pelvis: [0, 0.82, 0.06], turn: [384, 10, 0], spine: [18, 6, 0], head: [-26, -10, 0], armL: [24, 20, 0, 70, 0], armR: [20, 8, -10, 40, 0], legL: [0, 4, 0, 14, 36], legR: [74, 4, 0, 100, 6] }, [0.3, -0.3, 0.8]),
  ...after(1),
];

/** Knives, in a slide: once around on her hip like a skater, both blades and one long leg just above the stone. */
const spin = (t: number, yaw: number, k: Omit<Key, 't' | 'turn'>, l: V3, r: V3, lean = 4): Key => held({ t, pelvis: [0, 0.6, 0], turn: [-26, yaw, lean], ...k }, l, r);
const SIT: Pick<Key, 'legL' | 'legR'> = { legL: [68, 52, 54, 134, 14], legR: [56, 12, 0, 8, 26] };
const WIDE: Omit<Key, 't' | 'turn'> = { ...SIT, armL: [24, 62, 0, 12, 0], armR: [24, 62, 0, 12, 0] };
/** Both blades out to the sides, along her arms and a little ahead of them. */
const OUT: [V3, V3] = [[0.88, 0.06, 0.48], [-0.88, 0.06, 0.48]];
const RING: Key[] = [
  spin(0, -26, { ...SIT, spine: [20, -10, 0], head: [6, 10, 0], armL: [50, -10, 0, 70, 0], armR: [0, 40, 0, 50, 0] }, [-0.6, 0.3, 0.6], [-0.7, 0.3, 0.5]),
  spin(0.42, -44, { ...SIT, spine: [24, -26, 0], head: [6, 44, 0], armL: [74, -18, -20, 60, 0], armR: [0, 56, 0, 40, 0] }, [-0.8, 0.3, 0.5], [-0.9, 0.25, 0]),
  spin(1, 14, { ...WIDE, spine: [24, 0, 0], head: [4, 0, 0] }, ...OUT),
  spin(1.35, 116, { ...WIDE, spine: [22, 14, 0], head: [4, 24, 0] }, ...OUT),
  spin(1.7, 222, { ...WIDE, spine: [22, 16, 0], head: [4, 34, 0] }, ...OUT),
  spin(2, 292, { ...WIDE, spine: [22, 14, 0], head: [6, 34, 0], armL: [14, 58, 0, 22, 0], armR: [26, 58, 0, 22, 0] }, ...OUT),
  spin(2.5, 330, { ...SIT, spine: [20, 4, 0], head: [10, 16, 0], armL: [-14, 46, 0, 34, 0], armR: [34, 36, 0, 34, 0] }, [0.9, 0.3, 0.2], [-0.8, 0.3, 0.5]),
  spin(3, 336, { ...SIT, spine: [18, 6, 0], head: [12, 10, 0], armL: [-50, 32, 0, 36, 0], armR: [28, 18, 0, 24, 0] }, [0.9, 0.35, 0.25], [-0.3, 0.3, 0.9]),
];

/** Sword, out of a slide: the point trails behind her along the stone, then she comes up under it in one long rising cut. */
const REAP: Key[] = [
  sword({ t: 0, pelvis: [0, 0.44, 0], turn: [6, -30, 0], spine: [22, -16, 0], head: [-6, 30, 0], armL: [40, 20, 0, 50, 0], armR: [-30, 24, 0, 20, 0], legL: [80, 20, 20, 126, 20], legR: [64, 6, 0, 50, 0] }, [-0.3, -0.12, -0.9]),
  sword({ t: 0.7, pelvis: [0, 0.5, 0.02], turn: [22, -36, 0], spine: [24, -24, 0], head: [-14, 58, 0], armL: [56, 14, 0, 50, 0], armR: [-52, 26, 0, 10, 0], legL: [54, 10, 0, 112, 30], legR: [86, 6, 0, 84, 0] }, [-0.2, 0, -1]),
  { t: 0.84, bladeR: at([22, -26, 0], -0.92, 0.1, 0.1) },
  sword({ t: 1, pelvis: [0, 0.7, 0.06], turn: [22, -14, 0], spine: [18, -6, 0], head: [-20, 18, 0], armL: [30, 34, 0, 50, 0], armR: [20, 14, 0, 6, 0], legL: [36, 6, 0, 96, 34], legR: [62, 6, 0, 62, 4] }, [-0.15, 0, 1]),
  sword({ t: 1.45, pelvis: [0, 0.84, 0.06], turn: [4, 12, 0], spine: [-8, 14, 0], head: [-6, -18, 0], armL: [-24, 46, 0, 40, 0], armR: [116, 0, 0, 10, 0], legL: [70, 5, 0, 96, 20], legR: [-10, 5, 0, 16, 34] }, [0.2, 0.75, 0.65]),
  sword({ t: 2, pelvis: [0, 0.89, 0.05], turn: [-4, 20, 0], spine: [-16, 18, 0], head: [6, -20, 0], armL: [-40, 44, 0, 36, 0], armR: [168, -8, 0, 24, 0], legL: [50, 5, 0, 30, 6], legR: [-22, 5, 0, 40, 44] }, [0.35, 0.9, -0.2]),
  sword({ t: 2.45, pelvis: [0, 0.91, 0.03], turn: [8, 12, 0], spine: [0, 6, 0], head: [-8, -12, 0], armL: [-10, 26, 0, 60, 0], armR: [100, 34, 0, 50, 0], legL: [8, 4, 0, 14, 26], legR: [40, 4, 0, 98, 24] }, [-0.2, 0.9, 0.2]),
  ...after(0),
];

/** Knives, off a wall on her right: she leans out of it and whirls once around, both blades a ring about her. */
const LONG: Omit<Key, 't' | 'turn'> = { armL: [70, 84, 0, 10, 0], armR: [50, 84, 0, 10, 0], legL: [-16, 10, 0, 28, 40], legR: [16, 20, 0, 60, 40] };
const WHIRL: Key[] = [
  held({ t: 0, pelvis: [0, 0.92, 0], turn: [8, 4, 12], spine: [10, 0, 0], head: [-10, 0, 0], armL: [20, 30, 0, 70, 0], armR: [30, 30, 0, 70, 0], legL: [70, 8, 0, 96, 16], legR: [-10, 14, 0, 30, 34] }, [0, 0.4, 0.8], [0, 0.4, 0.8]),
  held({ t: 0.46, pelvis: [0, 0.96, 0], turn: [16, -30, 14], spine: [16, -26, 0], head: [-10, 44, 0], armL: [80, -16, -20, 76, 0], armR: [0, 60, 0, 60, 0], legL: [76, 10, 0, 108, 24], legR: [30, 14, 0, 84, 34] }, [-0.8, 0.2, 0.5], [-0.8, 0.2, -0.3]),
  held({ t: 1, pelvis: [0, 0.98, 0.05], turn: [20, 40, 18], spine: [4, 6, 0], head: [-10, -10, 0], ...LONG }, ...OUT),
  held({ t: 1.35, pelvis: [0, 0.98, 0.1], turn: [18, 146, 22], spine: [-6, 18, 0], head: [0, 20, 0], ...LONG }, ...OUT),
  held({ t: 1.7, pelvis: [0, 0.98, 0.1], turn: [12, 250, 18], spine: [-8, 18, 0], head: [0, 34, 0], ...LONG }, ...OUT),
  held({ t: 2, pelvis: [0, 0.96, 0.05], turn: [8, 322, 8], spine: [-4, 12, 0], head: [-4, 26, 0], armL: [50, 74, 0, 24, 0], armR: [60, 74, 0, 24, 0], legL: [6, 8, 0, 40, 36], legR: [36, 12, 0, 70, 26] }, ...OUT),
  held({ t: 2.42, pelvis: [0, 0.95, 0.02], turn: [10, 354, 2], spine: [4, 4, 0], head: [-8, 8, 0], armL: [-12, 50, 0, 34, 0], armR: [44, 46, 0, 40, 0], legL: [58, 8, 0, 88, 24], legR: [-12, 10, 0, 34, 36] }, [0.6, -0.1, 0.5], [-0.5, 0.1, 0.8]),
  held({ t: 3, pelvis: [0, 0.94, 0], turn: [8, 360, 0], spine: [8, 0, 0], head: [-10, 0, 0], armL: [24, 40, 0, 50, 0], armR: [10, 44, 0, 48, 0], legL: [44, 8, 0, 50, 10], legR: [24, 8, 0, 76, 24] }, [0.4, 0.1, 0.8], [-0.4, 0.1, 0.8]),
];

/** Sword, off a wall: over it goes with her, one wheel head over heels that ends in the cut. */
const WHEEL_OVER: Key[] = [
  sword({ t: 0, pelvis: [0, 0.94, 0], turn: [10, 0, 0], spine: [12, 0, 0], head: [-10, 0, 0], armL: [60, 24, 0, 50, 0], armR: [70, 20, 0, 50, 0], legL: [60, 6, 0, 90, 16], legR: [-14, 8, 0, 30, 34] }, [0, 0.8, 0.5]),
  sword({ t: 0.36, pelvis: [0, 1, 0], turn: [66, 0, 0], spine: [34, 0, 0], head: [20, 0, 0], armL: [110, 24, 0, 40, 0], armR: [150, 16, 0, 30, 0], legL: [70, 6, 0, 100, 26], legR: [30, 8, 0, 70, 40] }, [0, 1, 0]),
  sword({ t: 0.7, pelvis: [0, 1.04, 0], turn: [190, 0, 0], spine: [40, 0, 0], head: [30, 0, 0], armL: [110, 24, 0, 50, 0], armR: [170, 14, 0, 40, 0], legL: [96, 8, 0, 116, 30], legR: [84, 8, 0, 110, 34] }, [0, 1, -0.4]),
  sword({ t: 1, pelvis: [0, 1, 0], turn: [318, -8, 0], spine: [6, -8, 0], head: [4, 10, 0], armL: [130, 26, 0, 30, 0], armR: [176, 12, 0, 40, 0], legL: [70, 8, 0, 70, 20], legR: [30, 8, 0, 50, 40] }, [0, 0.9, -0.5]),
  sword({ t: 1.5, pelvis: [0, 0.96, 0.1], turn: [378, 6, 0], spine: [18, 8, 0], head: [-26, -10, 0], armL: [30, 50, 0, 36, 0], armR: [96, 0, 0, 8, 0], legL: [30, 6, 0, 30, 30], legR: [-20, 8, 0, 30, 44] }, [0.1, 0, 1]),
  sword({ t: 2, pelvis: [0, 0.92, 0.1], turn: [388, 18, 0], spine: [28, 14, 0], head: [-36, -20, 0], armL: [-30, 50, 0, 40, 0], armR: [44, -14, 0, 16, 0], legL: [50, 6, 0, 50, 20], legR: [-10, 8, 0, 50, 44] }, [0.4, -0.7, 0.4]),
  sword({ t: 2.45, pelvis: [0, 0.93, 0.04], turn: [378, 8, 0], spine: [16, 4, 0], head: [-24, -8, 0], armL: [-6, 44, 0, 50, 0], armR: [22, 16, 0, 30, 0], legL: [26, 7, 0, 60, 30], legR: [38, 8, 0, 90, 26] }, [0.1, -0.5, 0.8]),
  sword({ t: 3, pelvis: [0, 0.94, 0], turn: [370, 0, 0], spine: [10, 0, 0], head: [-14, 0, 0], armL: [24, 40, 0, 54, 0], armR: [16, 30, 0, 44, 0], legL: [14, 8, 0, 70, 28], legR: [58, 8, 0, 60, 8] }, [0, -0.2, 0.9]),
];

/** Feet that never stand, and legs that follow their angles all the way through. */
const LOOSE: Pick<StrikePose, 'steps' | 'free' | 'clip' | 'at'> = {
  steps: { l: [[-1, 4]], r: [[-1, 4]] },
  free: { l: [-2, 6], r: [-2, 6] },
  clip: 'Cast_Bolt_Quick',
  at: 0.1,
};

export const MOVING: Record<Exclude<Arms, 'hands'>, Partial<Record<Rush, StrikePose>>> = {
  daggers: {
    spring: pose(meeting(1.32, RIP), { ...LOOSE, lands: { foot: 0, at: 0.96 }, hand: 'both', spins: true, outOf: { arms: [0.1, 0.8], legs: [0.4, 0.85] } }),
    slide: pose(meeting(1.2, RING), { ...LOOSE, hand: 'both', spins: true, low: true, outOf: { arms: [0, 0.6], legs: [0, 0.6] } }),
    wall: pose(meeting(1.18, WHIRL), { ...LOOSE, hand: 'both', spins: true }),
  },
  sword: {
    spring: pose(meeting(1.33, CLEAVE), { ...LOOSE, lands: { foot: 0, at: 0.96 }, grip: [0.3, 1.8], hand: 'r', spins: true, outOf: { arms: [0.05, 0.75], legs: [0.4, 0.85] } }),
    slide: pose(meeting(1.3, REAP), { ...LOOSE, lands: { foot: 1, at: 0.9 }, hand: 'r', spins: true, outOf: { arms: [0, 0.6], legs: [0.1, 0.8] } }),
    wall: pose(meeting(1.36, WHEEL_OVER), { ...LOOSE, grip: [0.1, 1.8], hand: 'r', spins: true }),
  },
};
