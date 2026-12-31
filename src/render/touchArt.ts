import type { Action } from '../core/actions';
import type { Tool } from '../core/touch';
import type { SpellKind } from '../sim/combat/shots';
import { WEAPONS } from './hud/weapons';
import { n } from './svg';

// What the buttons on the glass look like. They are drawn in a square from -50 to 50, and belong to the
// same set as Kestrel's phone controls in Peak Fowler: gilded settings around enamel in the colour of
// what the button does.

/** Parts from back to front: which paint, and the outline. */
export type Art = readonly (readonly [paint: string, d: string])[];

export interface Look {
  /** Drawn on both sides, mirrored, behind the rest. */
  sides?: Art;
  body: Art;
  /** Colour of the enamel. */
  tint: string;
  /** The outline that fills up around it, starting at the top. */
  ring?: string;
}

const circle = (r: number) => `M0${-r}A${r} ${r} 0 1 1 0 ${r}A${r} ${r} 0 1 1 0${-r}Z`;
const diamond = (r: number) => `M0${-r}L${r} 0 0 ${r}-${r} 0Z`;
/** Six sides, with a point at the top. */
const cut = (r: number) => `M${[0, 60, 120, 180, 240, 300].map((a) => `${n(Math.sin((a * Math.PI) / 180) * r)} ${n(-Math.cos((a * Math.PI) / 180) * r)}`).join('L')}Z`;
/** A smaller round stone in a plain setting. */
export const GEM: Art = [['gold', circle(48)], ['dark', circle(42.5)], ['enamel', circle(37)]];

/** Two slender blades that chase each other around the spell button, as in Peak Fowler. */
const CHASE = [0, 180].map((turn) => {
  const [from, to] = [turn + 8, turn + 128];
  const at = (degrees: number, out: number) => `${n(Math.cos((degrees * Math.PI) / 180) * (43 + out))} ${n(Math.sin((degrees * Math.PI) / 180) * (43 + out))}`;
  const steps = Array.from({ length: 13 }, (_, i) => i / 12);
  const edge = (side: number) => steps.map((t) => at(from + (to - from) * t, side * (0.5 + t * 4.5)));
  return `M${[...edge(1), at(to, 13), at(to + 38, 0), at(to, -12), ...edge(-1).reverse()].join('L')}Z`;
}).join('');

/** A frame for one of the weapons, as on the HUD of a computer. */
const frame: Look = { body: [['plate', diamond(50)], ['well', diamond(43)]], tint: '#10142a' };

/** Fire and the spell button take the colour of the spell they are about. */
export const SPELL_NAMES: Readonly<Record<SpellKind, string>> = { bolt: 'Bolt', ember: 'Ember', ray: 'Ray' };
export const SPELL_TINTS: Readonly<Record<SpellKind, string>> = { bolt: '#2c5fd0', ember: '#b8601a', ray: '#2d8fb5' };

export const LOOKS: Readonly<Record<Exclude<Action, 'sprint' | 'cast' | SpellKind | 'nextSpell' | 'lastSpell' | 'weapon' | 'style'>, Look>> = {
  // A shield that points up, with wings.
  jump: {
    sides: [
      ['plume', 'M24 6C38 8 50-2 55-22C46-13 36-14 26-12Z'],
      ['plume', 'M23 17C35 19 45 13 50 2C42 7 33 5 24 3Z'],
      ['plume', 'M19 27C29 30 38 26 43 17C35 20 28 18 21 14Z'],
    ],
    body: [
      ['gold', 'M0-49L31-16C31 12 21 33 0 47C-21 33-31 12-31-16Z'],
      ['enamel', 'M0-41L25-13.500C25 10 16 28 0 39C-16 28-25 10-25-13.500Z'],
    ],
    tint: '#3380cc',
  },
  // A garnet with six sides, between two curved blades.
  strike: {
    sides: [
      ['steel', 'M30-39C48-31 57-14 54 6C52 20 45 31 35 38C43 24 45 10 42-4C40-17 36-28 30-39Z'],
    ],
    body: [['gold', cut(48)], ['dark', cut(42)], ['enamel', cut(34)], ['facet', 'M0-34L29.440-17 0 0-29.440-17Z']],
    ring: cut(38),
    tint: '#8c2436',
  },
  // A large round gem, held by two feathers: the button to cast with in Peak Fowler.
  fire: {
    sides: [
      ['gold', 'M17 47C35 43 48 29 52 8C55 24 50 39 38 47C31 51 23 51 17 47Z'],
      ['gold', 'M38-36C46-31 52-22 53-10C49-19 43-26 34-31Z'],
    ],
    body: [['gold', circle(45)], ['dark', circle(40.5)], ['enamel', circle(33)]],
    ring: circle(36.8),
    tint: SPELL_TINTS.bolt,
  },
  // A lens with four points.
  aim: {
    sides: [['gold', 'M44-9L57 0 44 9Z']],
    body: [['gold', 'M-9-43L0-57 9-43ZM-9 43L0 57 9 43Z'], ['gold', circle(47)], ['dark', circle(41)], ['enamel', circle(36)], ['facet', 'M0-36A36 36 0 0 1 36 0H-36A36 36 0 0 1 0-36Z']],
    tint: '#46557f',
  },
  // The next spell, with two blades turning around it.
  spell: { body: [['dark', circle(35)], ['enamel', circle(30)], ['gold', CHASE]], tint: SPELL_TINTS.ember },
  // A cut stone that lies flat.
  slide: {
    body: [
      ['gold', 'M-50 0L-27-37H27L50 0 27 37H-27Z'],
      ['enamel', 'M-41 0L-22-30H22L41 0 22 30H-22Z'],
      ['facet', 'M-41 0L-22-30H22L41 0Z'],
    ],
    tint: '#5b35a8',
  },
  guard: {
    sides: [['gold', 'M44-9L55 0 44 9Z']],
    body: GEM,
    tint: '#1f7f8f',
  },
  lock: {
    body: [['gold', diamond(50)], ['enamel', diamond(41)], ['facet', 'M0-41L41 0H-41Z']],
    tint: '#9a6a1c',
  },
  hands: frame,
  daggers: frame,
  sword: frame,
};
export type Button = keyof typeof LOOKS;

export const RING: Look = {
  sides: [['gold', 'M41-7L53 0 41 7 45 0Z']],
  body: [['rim', circle(47)], ['gold', 'M0-53L7-41 0-45-7-41ZM0 53L7 41 0 45-7 41Z']],
  tint: '#2447d8',
};
export const KNOB: Look = {
  body: [['gold', circle(48)], ['enamel', circle(39)], ['facet', 'M0-39A39 39 0 0 1 39 0H-39A39 39 0 0 1 0-39Z']],
  tint: '#2140bd',
};

/** Signs in one colour, in a square from -12 to 12. Holes follow the even-odd rule. */
export const SIGNS: Readonly<Record<Exclude<Button, 'strike' | 'fire' | 'spell'> | SpellKind | Tool | 'hop', string>> = {
  // Two arrows that point up.
  jump: 'M0-12.500C2.300-7 5.500-3.700 9.700-1.400C6-1.900 2.800-3.200 0-5.600C-2.800-3.200-6-1.900-9.700-1.400C-5.500-3.700-2.300-7 0-12.500ZM0-3.200C2.300 1.900 5.500 5.100 9.300 6.900C6 6.500 2.800 5.600 0 3.200C-2.800 5.600-6 6.500-9.300 6.900C-5.500 5.100-2.300 1.900 0-3.200Z',
  // Somebody low on the ground, feet first, and the wind behind.
  slide: 'M-5.600-7.400A2.600 2.600 0 1 1-5.600-2.200A2.600 2.600 0 1 1-5.600-7.400ZM-7.200-1.200C-5.800-1.900-4.200-1.500-3.200-.3L-.8 2.400 3.600.8C4.500.5 5.400.7 6 1.300L11.600 6.200C12.600 7.200 11.400 8.700 10.200 8L4.800 4.500-.6 7.400C-1.700 8-3 7.800-3.800 6.900L-8 2.200C-9 1.100-8.600-.5-7.200-1.200ZM-12-3.600H-9.600V-2H-12ZM-12.600.6H-10V2.200H-12.600ZM-11 4.800H-7.600V6.400H-11Z',
  // Quick feet to the side, for when she is locked on.
  hop: 'M-11.500 4.500C-9.500-4-3-8 4.200-5.600L5.500-9.500 12-2.500 3.200 1.200 4.400-2.300C-1-4-6-1.500-8 4.500ZM-6 7H6V9H-6Z',
  guard: 'M0-11L9.500-7.500V-.5C9.500 5.300 5.600 9.200 0 11.500C-5.600 9.200-9.500 5.300-9.500-.5V-7.500ZM0-7.600L-6.500-5.200V-.5C-6.500 3.600-4 6.400 0 8.200C4 6.400 6.500 3.600 6.500-.5V-5.200ZM0-4L3.600.5 0 5-3.600.5Z',
  // The mark over whoever she has locked on to.
  lock: 'M0-13L13 0 0 13-13 0ZM0-9.500L-9.500 0 0 9.500 9.500 0ZM0-5.500L5.500 0 0 5.500-5.500 0Z',
  // The crosshair.
  aim: 'M0-9.500A9.500 9.500 0 1 1 0 9.500A9.500 9.500 0 1 1 0-9.500ZM0-7A7 7 0 1 0 0 7A7 7 0 1 0 0-7ZM0-13L1.500-8.500H-1.500ZM0 13L1.500 8.500H-1.500ZM-13 0L-8.500-1.500V1.500ZM13 0L8.500-1.500V1.500ZM0-3.200L3.200 0 0 3.200-3.200 0Z',
  // The three spells have the signs they have in Peak Fowler.
  bolt: 'M0-6.3C1.9-8.2 4.6-8.1 6.3-6.3C8.1-4.6 8.2-1.9 6.3 0C3.2 3.2-1.3 3.9-9.8 9.8C-3.9 1.3-3.2-3.2 0-6.3ZM-13 .9C-8.8-5-5.3-8.8-1.6-10.8C2.9-13.3 7.2-12.7 10-10C12.7-7.2 13.3-2.9 10.8 1.6C8.8 5.3 5 8.8-.9 13C3.5 7.8 6.2 4.2 7.9 1C10-2.7 9.9-6 7.9-7.9C6-9.9 2.7-10-1-7.9C-4.2-6.2-7.8-3.5-13 .9Z',
  ember: 'M1.4-12C2.6-7 9-3.6 8.6 3.6C8.3 8.6 4.4 11.8 0 11.8C-4.6 11.8-8.4 8.6-8.6 3.8C-8.7.6-6.8-1.6-5.4-4.4C-4.6-2.8-3.6-2-2.6-1.6C-2.4-5.6-1.2-9.4 1.4-12ZM.8 0C.2 2.4-3.4 3.8-3.2 7C-3 9-1.6 10 .2 10C2.2 10 3.8 8.8 3.8 6.6C3.8 4 1.6 2.8.8 0Z',
  ray: 'M11.6-11.6L2.6 2.2-11.6 11.6-2.2-2.6ZM-6.4-10.4L-5-6.8-1.4-5.4-5-4-6.4-.4-7.8-4-11.4-5.4-7.8-6.8ZM6.4 1.6L7.5 4.5 10.4 5.6 7.5 6.7 6.4 9.6 5.3 6.7 2.4 5.6 5.3 4.5Z',
  // Two curved blades that cross.
  daggers: 'M-11-11.500C-4.500-10.500 1.500-6 4.900 1.300L6.900.1 8.300 2.300 5.900 3.800 9.600 9.400 7.400 10.900 3.700 5.300 1.300 6.800-.1 4.600 2 3.300C-3 .5-8.500-4-11-11.500ZM11-11.500C8.900-5.100 4.700-1 .6 1.700L-1.400-1C1.500-6.200 5.500-10.500 11-11.500ZM-4.600 1.700L-2.900 4.100-3.700 5.300-1.300 6.800-1.900 7.700-4.500 6.300-7.400 10.900-9.600 9.400-6.700 5-8.700 3.700-7.700 2.300Z',
  // One long curved blade.
  sword: 'M12-12C11.500-3.500 6 3-2.600 6.200L-1.300 8.300-3.300 9.600-5.200 6.900-9.300 11.700C-10.600 13-12.800 10.800-11.500 9.500L-6.900 5.200-9.600 3.300-8.300 1.300-6.200 2.600C-3.500-4.500 3.500-10.500 12-12Z',
  // A fist from the front: four fingers, the thumb across them, the wrist.
  hands: 'M-9.400-1V-6.200A2.100 2.100 0 0 1-5.200-6.200V-1ZM-4.500-1V-7.700A2.100 2.100 0 0 1-.3-7.700V-1ZM.4-1V-7.500A2.100 2.100 0 0 1 4.600-7.500V-1ZM5.300-1V-5.800A2.100 2.100 0 0 1 9.500-5.800V-1ZM-7 0H1.500A2.300 2.300 0 0 1 1.500 4.600H-7A2.300 2.300 0 0 1-7 0ZM5 0H9.500V3.500C9.500 6 8.200 7.600 6 8.600V11.500H-5.500V8.600C-7 7.900-8.200 6.900-8.800 5.500H1.800C4 5.500 5.400 4 5.400 2.300C5.400 1.400 5.300.7 5 0Z',
  // An arch, and the way back to it.
  gate: 'M-9 11V-1.500C-9-7.500-5-11.500 0-11.500C5-11.500 9-7.500 9-1.500V11H5.500V-1.500C5.500-5.500 3-8 0-8C-3-8-5.500-5.500-5.500-1.500V11ZM0-4.500L4 .5H1.500V9.500H-1.500V.5H-4Z',
  tuning: 'M-11-7.500H-1.500V-10H2.500V-7.500H11V-5H2.500V-2.500H-1.500V-5H-11ZM-11 5H3V2.500H7V5H11V7.500H7V10H3V7.500H-11Z',
  full: 'M-10-10H-3V-7.500H-7.500V-3H-10ZM10-10V-3H7.500V-7.500H3V-10ZM-10 10V3H-7.500V7.500H-3V10ZM10 10H3V7.500H7.500V3H10Z',
};

export const NAMES: Readonly<Record<Button | Tool, string>> = {
  jump: 'Jump',
  strike: 'Strike',
  fire: 'Fire',
  aim: 'Aim',
  spell: 'Spell',
  slide: 'Slide',
  guard: 'Guard',
  lock: 'Lock on',
  hands: WEAPONS.hands.name,
  daggers: WEAPONS.daggers.name,
  sword: WEAPONS.sword.name,
  gate: 'Last gate',
  tuning: 'Tuning',
  full: 'Full screen',
};
