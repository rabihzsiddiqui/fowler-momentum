import type { Arms } from '../../sim/combat/strikes';
import { svg } from '../svg';

/** What the player reads. Janahayn is the two Janah fused into one, so the three stand in this order everywhere. */
export const WEAPONS: Readonly<Record<Arms, { name: string; kind: string }>> = {
  hands: { name: 'Unarmed', kind: 'Fists' },
  daggers: { name: 'Janah', kind: 'Knives' },
  sword: { name: 'Janahayn', kind: 'Sword' },
};
export const ORDER: readonly Arms[] = ['hands', 'daggers', 'sword'];

/** Parts from back to front: which paint (src/hud.css), and the outline. */
type Art = readonly (readonly [paint: string, d: string])[];

// Both weapons after Rabih's pictures. They point up, the middle of the guard is at 0 0.

const HILT: Art = [
  ['grip', 'M-2.2 4H2.2V17H-2.2Z'],
  ['wrap', 'M-2.2 7L2.2 9.500M-2.2 10.500L2.2 13M-2.2 14L2.2 16.500'],
  ['gilt', 'M0 14.500L4.600 19.500 0 24.500-4.600 19.500Z'],
  ['stone', 'M0 16.800L2.500 19.500 0 22.200-2.500 19.500Z'],
  ['gilt', 'M0-10Q1.800-2.500 10.500 0Q1.800 2.500 0 10Q-1.800 2.500-10.500 0Q-1.800-2.500 0-10Z'],
  ['ivory', 'M0-6.500Q1.300-1.700 6.800 0Q1.300 1.700 0 6.500Q-1.300 1.700-6.800 0Q-1.300-1.700 0-6.500Z'],
  ['stone', 'M0-3.200L2.700 0 0 3.200-2.700 0Z'],
];
const KNIFE: Art = [
  ['steel', 'M-3.800-4L-5-9C-6-18-3.500-29 6.500-39C3.800-28 5-17 4.200-9L3-4Z'],
  ['spine', 'M4.200-9C5-17 3.800-28 6.500-39C2.400-29 1.600-18 1.700-8L1.600-4H3Z'],
  ['edge', 'M-3.800-4L-5-9C-6-18-3.500-29 6.500-39C-.8-29-3.400-18-2.700-9L-2-4Z'],
  ...HILT,
];
const SWORD: Art = [
  ['steel', 'M-3.800-4L-4.800-10C-6-28-3-52 10.500-72C6-53 5-30 4.200-10L3.200-4Z'],
  ['spine', 'M4.200-10C5-30 6-53 10.500-72C4.600-53 1.900-30 1.800-10L1.600-4H3.200Z'],
  ['edge', 'M-3.800-4L-4.800-10C-6-28-3-52 10.500-72C.8-52-3-29-2.600-10L-2-4Z'],
  ...HILT,
];
/** A fist from the front: four fingers rolled in, the thumb over them, a gold bracelet and her blue sleeve. */
const FIST: Art = [
  ['sleeve', 'M-9.500 15H9.500L12 27H-12Z'],
  ['skin', 'M-15-4H15V3C15 9 12 12 10 15.500H-9.500C-12.500 12-15 9-15 3Z'],
  ['skin', 'M-16 1V-7.500A4 4 0 0 1-8-7.500V1ZM-8 1V-9.500A4 4 0 0 1 0-9.500V1ZM0 1V-9A4 4 0 0 1 8-9V1ZM8 1V-6.500A3.900 3.900 0 0 1 15.800-6.500V1Z'],
  ['fold', 'M-14.500-4.500H-9.500M-6.500-6H-1.500M1.500-5.500H6.500M9.500-3.500H14.300'],
  ['skin', 'M-15.500 3C-15-.5-11.500-2-8-1L4.500 1.500A3.900 3.900 0 0 1 3.500 9.200L-6 8.500C-11 9.500-15.500 8-15.500 3Z'],
  ['gilt', 'M-11 13H11V18.500H-11Z'],
  ['stone', 'M0 12L3.600 15.700 0 19.400-3.600 15.700Z'],
];

const PIECES: Readonly<Record<Arms, readonly { art: Art; transform: string }[]>> = {
  hands: [{ art: FIST, transform: 'translate(0 -5)' }],
  // Spread like a pair of wings.
  daggers: [
    { art: KNIFE, transform: 'translate(-7 9) scale(-1 1) rotate(-50) scale(.92)' },
    { art: KNIFE, transform: 'translate(7 9) rotate(-50) scale(.92)' },
  ],
  sword: [{ art: SWORD, transform: 'translate(-15 16) rotate(36) scale(.86)' }],
};

/** Draws a weapon around the middle of `parent`, about 60 wide. */
export function drawWeapon(arms: Arms, parent: Element): SVGGElement {
  const all = svg('g', { class: `weapon-art ${arms}` }, parent);
  for (const { art, transform } of PIECES[arms]) {
    const piece = svg('g', { transform }, svg('g', { class: 'piece' }, all));
    for (const [paint, d] of art) svg('path', { class: paint, d }, piece);
  }
  return all;
}

/** The metals everything on the screen is made of. Kept apart from what uses them, because hidden paint is no paint. */
export function mixPaints(parent: Element): void {
  const pot = svg('svg', { class: 'paints', 'aria-hidden': 'true' }, parent);
  const paint = (id: string, x2: number, y2: number, stops: [number, string][]) => {
    const g = svg('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, pot);
    for (const [offset, colour] of stops) svg('stop', { offset, 'stop-color': colour }, g);
  };
  paint('gilding', 0, 1, [[0, '#f6e3b4'], [0.45, '#c08f4a'], [1, '#5d3d1c']]);
  paint('gilding-lit', 0, 1, [[0, '#fff3cf'], [0.5, '#e6b968'], [1, '#8a5c28']]);
  paint('steel', 1, 0, [[0, '#e9f1fb'], [0.55, '#a9b6c9'], [1, '#76849b']]);
}
