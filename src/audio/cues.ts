import type { Vector3 } from 'three';
import { C } from '../config';
import { clamp } from '../core/math';
import type { FoeKind } from '../sim/combat/foe';
import type { SimEvent } from '../sim/events';
import type { SoundName } from './samples';
import type { Line } from './voice';

/** Which volume in the tuning panel a sound follows. */
export type Mix = 'spells' | 'blades' | 'hits' | 'hurt' | 'foes' | 'moves' | 'steps';

/** One recording to play. */
export interface Cue {
  name: SoundName;
  mix: Mix;
  /** Where it comes from. Without one it is right here. */
  at?: Vector3;
  volume?: number;
  /** Lower is deeper and slower. */
  pitch?: number;
  /** Seconds. */
  delay?: number;
  /** Fades out this far into the recording (s). */
  until?: number;
}

/** What the recordings need to know beyond the event itself. */
export interface Scene {
  /** She has no health left. */
  beaten: boolean;
  /** She holds the daggers or the sword. */
  armed: boolean;
  /** How far the last heavy strike was charged, 0 to 1. */
  charge: number;
  /** The shot that ends now hit a body, which has a sound of its own. */
  direct: boolean;
}

/** A heavy strike sounds charged from here. */
const CHARGED = 0.5;
/** Landings slower than this are steps (m/s). A full jump lands at about 11. */
const STEP = 2.5;

/** The recording of a bird taking wing starts with one clear beat: when it is loudest and when it is over (s). */
const BEAT = { peak: 0.035, end: 0.13 };
/** Her wings are far bigger than the bird's. */
const SPAN = 0.55;
/** The beat of her wings moves fastest this far through. */
const FASTEST = 0.2;

/** How each opponent sounds when it is hit: boulders around a fire are deeper than wood and cloth. */
const BODY: Record<FoeKind, number> = { dummy: 1.12, brute: 0.8, caster: 1 };

/** Both heels come down, one just before the other. */
const heels = (volume: number): Cue[] => [0, 0.04].map((delay) => ({ name: 'step', mix: 'steps', volume, delay }));

/** The recordings that belong to a moment. What has no recording is made in `sound.ts`. */
export function cues(e: SimEvent, scene: Scene): Cue[] {
  switch (e.type) {
    case 'shot': {
      // Aimed ones are heard as they are fired.
      if (e.shot.aimed) return [];
      const at = e.shot.pos;
      if (e.shot.kind === 'orb') return [{ name: 'ember', mix: 'foes', at, pitch: 0.82, volume: 1.5 }];
      return [{ name: e.shot.kind, mix: 'spells', at }];
    }
    case 'burst': {
      // It faded away in the distance.
      if (e.shot.travelled > e.shot.range) return [];
      const at = e.shot.pos;
      if (e.shot.kind === 'orb') return [{ name: 'blast', mix: 'foes', at, pitch: 1.12 }];
      const { aimed } = e.shot;
      if (aimed && e.shot.blast === 0) {
        // Quick ones come so fast that only the hits count.
        if (aimed.charge < CHARGED) return [];
        const blow: Cue[] = scene.direct ? [{ name: 'slam', mix: 'hits', at }] : [];
        return [{ name: aimed.gold ? 'burst' : 'bolt-land', mix: 'spells', at }, ...blow];
      }
      if (e.shot.blast > 0) return [{ name: 'blast', mix: 'spells', at, volume: 1.3 }];
      return scene.direct ? [] : [{ name: 'chip', mix: 'spells', at }];
    }
    case 'fire': {
      const { spell, charge, gold } = e;
      if (gold) return [{ name: 'bolt-release', mix: 'spells' }];
      if (charge >= CHARGED) return [{ name: 'bolt-full', mix: 'spells' }];
      return [{ name: spell, mix: 'spells', pitch: 1 - 0.4 * charge }];
    }
    case 'hit': {
      const { at } = e;
      const pitch = BODY[e.foe.kind];
      const out: Cue[] = [];
      // Nothing here rings. She hits all the time, and a bright note on every blow sounds like tapping a glass.
      if (e.weight === 'heavy' && e.drive === 0) {
        out.push({ name: 'slam', mix: 'hits', at, pitch });
        if (scene.charge >= 1) out.push({ name: 'burst', mix: 'hits', at, volume: 0.6 });
        else if (scene.charge >= CHARGED) out.push({ name: 'bolt-land', mix: 'hits', at, volume: 0.6 });
      } else if (e.drive > 0) {
        // Her whole body runs into somebody. The faster, the deeper.
        out.push({ name: 'thud', mix: 'hits', at, pitch: pitch * (1.2 - 0.25 * e.drive), volume: 0.7 + 0.5 * e.drive });
        if (scene.armed) out.push({ name: 'hit', mix: 'hits', at, pitch: pitch * 0.88, volume: 1.2 });
      } else {
        out.push({ name: 'hit', mix: 'hits', at, pitch: e.weight === 'finisher' ? pitch * 0.88 : pitch, volume: e.weight === 'finisher' ? 1.2 : 1 });
        if (e.weight === 'finisher') out.push({ name: 'slam', mix: 'hits', at, pitch, volume: 0.6 });
      }
      return out;
    }
    case 'swing': {
      const { arms, charge, finisher, series } = e.strike;
      if (arms === 'hands') return [];
      // Plain air: the blades themselves make no sound.
      const big = finisher || series === 'heavy';
      const out: Cue[] = [{ name: arms === 'sword' ? 'swing-sword' : 'swing', mix: 'blades', pitch: big ? 0.8 : 1, volume: big ? 1.3 : 1 }];
      if (series === 'heavy' && charge >= CHARGED) out.push({ name: charge >= 1 ? 'bolt-release' : 'bolt-full', mix: 'spells' });
      return out;
    }
    case 'strike':
      // The start of a ram is a rush of air and pounding feet.
      return e.strike.rush === 'ram' ? [{ name: 'ram', mix: 'moves', pitch: 1.15 }] : [];
    case 'hurt':
      return scene.beaten ? [{ name: 'hurt', mix: 'hurt' }, { name: 'takedown', mix: 'hurt' }] : [{ name: 'hurt', mix: 'hurt', pitch: e.down ? 0.9 : 1 }];
    case 'guard':
      // A broken ward splits open and hisses away.
      return e.what === 'break' ? [{ name: 'bolt-land', mix: 'hurt' }] : e.what === 'hit' ? [{ name: 'chip', mix: 'hurt', at: e.at, pitch: 0.8 }] : [];
    case 'foe': {
      const { kind, pos: at } = e.foe;
      if (e.what === 'down') return [{ name: 'thud', mix: 'foes', at, pitch: BODY[kind], volume: kind === 'brute' ? 0.9 : 0.5, delay: 0.25 }];
      if (e.what !== 'die') return [];
      // Dummies fall all the time, so only a real opponent gets the sound of a takedown.
      if (kind === 'dummy') return [{ name: 'thud', mix: 'foes', at, pitch: 1.15, volume: 0.6, delay: 0.25 }];
      return [{ name: 'takedown', mix: 'foes', at }];
    }
    case 'slam':
      return [{ name: 'shock', mix: 'foes', at: e.at, volume: 1.5 }];
    case 'dive':
      return e.landed ? [{ name: 'shock', mix: 'hits', pitch: 1.2, volume: 0.75 }] : [];
    case 'jump': {
      if (e.wings) {
        // Her cape opens with a rustle, then the wings come down.
        const w = C.wings;
        const down = w.open + w.beat * FASTEST;
        return [
          { name: 'jump', mix: 'moves', pitch: 0.8, volume: 1.2, delay: w.open * 0.5 },
          { name: 'bird', mix: 'moves', pitch: SPAN, volume: 1.8, delay: Math.max(0, down - BEAT.peak / SPAN), until: BEAT.end },
        ];
      }
      if (!e.wall) return [{ name: 'jump', mix: 'moves' }];
      // Her foot pushes off the wall.
      return [{ name: 'jump', mix: 'moves', volume: 1.3 }, { name: 'land', mix: 'moves', pitch: 1.1 }];
    }
    case 'beat':
      // The air under her wings takes the blow that throws her up.
      return [{ name: 'flap', mix: 'moves' }];
    case 'land': {
      if (e.impact < STEP) return [];
      const k = clamp((e.impact - STEP) / 10, 0, 1.5);
      if (e.kind === 'crash') return [{ name: 'thud', mix: 'moves' }];
      if (e.kind === 'hard') return [{ name: 'land', mix: 'moves', pitch: 0.82, volume: 1.5 }, { name: 'thud', mix: 'moves', volume: 0.3 }, ...heels(1.5)];
      // Cloth sweeps over the stone as she rolls on.
      if (e.kind === 'roll') return [{ name: 'land', mix: 'moves', pitch: 0.9, volume: 1.3 }, { name: 'jump', mix: 'moves', pitch: 0.75, volume: 1.4, delay: 0.09 }, ...heels(1.1)];
      return [{ name: 'land', mix: 'moves', pitch: 1.08 - 0.12 * k, volume: 0.45 + 0.6 * k }, ...heels(0.7 + 0.5 * k)];
    }
    case 'wall':
      return [{ name: 'land', mix: 'moves', pitch: 1.2, volume: e.run ? 0.7 : 1.1 }, { name: 'step', mix: 'steps' }];
    case 'grab':
      return [{ name: 'land', mix: 'moves', pitch: 1.25, volume: clamp(0.5 + e.speed * 0.06, 0.5, 1.1) }];
    case 'trick':
      // Hands on stone, and her clothes going over it.
      return [{ name: 'land', mix: 'moves', pitch: 1.3, volume: 0.6 }, { name: 'jump', mix: 'moves', pitch: 0.9, volume: 0.9 }];
    case 'dodge':
      return [{ name: 'jump', mix: 'moves', pitch: 0.85, volume: 1.8 }];
    case 'pivot':
      // Her foot slips a little before it holds.
      return [{ name: 'skid', mix: 'moves', volume: 0.65 }];
    case 'style':
      // Drawn: the same click as putting them away, and the blade through the air. From one weapon to the other they fuse, which `sound.ts` times.
      if (e.arms !== 'hands' && e.from !== 'hands') return [];
      return [{ name: 'switch', mix: 'moves', volume: 1.5 }, ...(e.arms === 'hands' ? [] : [{ name: e.arms === 'sword' ? 'swing-sword' : 'swing', mix: 'blades', pitch: 1.15, volume: 0.8 } as const])];
    default:
      return [];
  }
}

/** `peak` is how many seconds from now it should be loudest. */
export interface Shout {
  line: Line;
  /** Share of cases. */
  chance: number;
  peak?: number;
}

/** What Kestrel has to say about it. */
export function herLine(e: SimEvent, scene: Scene): Shout | null {
  const s = C.sound;
  switch (e.type) {
    case 'jump':
      return e.air ? { line: 'leap', chance: s.leapCalls } : { line: 'jump', chance: s.jumpCalls };
    case 'strike': {
      // She draws her breath with the wind-up, and is loudest as the blow falls.
      const { arms, charge, finisher, rush, series, startup: peak } = e.strike;
      if (series === 'heavy' && charge >= CHARGED) return null;
      if (rush && arms === 'hands' && rush !== 'knee' && rush !== 'ram') return { line: 'kick', chance: s.kickCalls, peak };
      return finisher || rush === 'ram' || (rush && arms !== 'hands') ? { line: 'power', chance: s.strikeCalls, peak } : { line: 'quick', chance: s.quickCalls, peak };
    }
    case 'swing':
      if (e.strike.series !== 'heavy' || e.strike.charge < CHARGED) return null;
      return { line: e.strike.charge >= 1 ? 'overcast' : 'cast', chance: 1 };
    case 'fire':
      return e.charge < CHARGED ? null : { line: e.gold ? 'overcast' : 'cast', chance: 1 };
    case 'dive':
      return e.landed ? null : { line: scene.armed ? 'power' : 'kick', chance: scene.armed ? s.strikeCalls : s.kickCalls };
    case 'hurt':
      return { line: scene.beaten ? 'death' : e.down ? 'heavy' : 'light', chance: 1 };
    case 'trick':
      return e.kind === 'hop' ? null : { line: e.kind === 'mantle' ? 'climb' : 'vault', chance: s.climbCalls };
    case 'land':
      if (e.kind === 'crash') return { line: 'heavy', chance: 1 };
      // Coming down from her own two jumps is nothing to her.
      return e.fall > C.jump.height + C.jump.airJumpHeight + 0.2 ? { line: 'land', chance: s.landCalls } : null;
    default:
      return null;
  }
}

/** Tusk's voice has these lines. */
type Growl = 'strain' | 'cast' | 'light' | 'heavy' | 'death';

/** What the brute growls. The caster is an empty robe and the dummies are wood, so they have no voice. */
export function bruteLine(e: SimEvent): Growl | null {
  if (e.type === 'foe' && e.foe.kind === 'brute') return e.what === 'windup' ? 'strain' : e.what === 'strike' ? 'cast' : e.what === 'die' ? 'death' : null;
  if (e.type !== 'hit' || e.foe.kind !== 'brute' || e.foe.dead) return null;
  // It shrugs off light blows once its slam is under way, and the growl that warns her goes on.
  if (e.foe.state === 'windup' || e.foe.state === 'strike') return null;
  return e.weight === 'light' || e.weight === 'spell' ? 'light' : 'heavy';
}
