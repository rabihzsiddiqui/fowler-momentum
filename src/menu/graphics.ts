import { C } from '../config';

// What the graphics page changes. Every choice is a handful of values in `C`, so the tuning panel shows the same thing and
// can still set anything in between. Then none of the choices is lit.

type Values = Readonly<Record<string, number | boolean>>;

export interface Part {
  name: string;
  /** From the lightest to the best looking. */
  choices: readonly (readonly [name: string, values: Values])[];
}

const OFF_ON = (off: Values, on: Values): Part['choices'] => [['Off', off], ['On', on]];

export const PARTS = {
  resolution: { name: 'Resolution', choices: [['Low', { 'look.scale': 0.6 }], ['Medium', { 'look.scale': 0.8 }], ['High', { 'look.scale': 1 }]] },
  edges: { name: 'Smooth edges', choices: OFF_ON({ 'look.smooth': false }, { 'look.smooth': true }) },
  shadows: { name: 'Shadows', choices: [['Off', { 'look.shadows': 0 }], ['Soft', { 'look.shadows': 1 }], ['Sharp', { 'look.shadows': 2 }]] },
  surfaces: { name: 'Stone and wood', choices: [['Simple', { 'shading.full': false }], ['Deep', { 'shading.full': true }]] },
  grass: {
    name: 'Grass',
    choices: [
      ['Off', { 'meadow.density': 0, 'meadow.flowers': 0 }],
      ['Light', { 'meadow.density': 0.4, 'meadow.reach': 50, 'meadow.flowers': 0.6 }],
      ['Full', { 'meadow.density': 1, 'meadow.reach': 95, 'meadow.flowers': 1 }],
    ],
  },
  fog: {
    name: 'Ground fog',
    choices: [['Off', { 'mist.amount': 0 }], ['Still', { 'mist.amount': 0.16, 'mist.stir': false }], ['Moving', { 'mist.amount': 0.16, 'mist.stir': true }]],
  },
  spells: { name: 'Light from spells', choices: OFF_ON({ 'shading.spells': 0 }, { 'shading.spells': 1 }) },
  heat: { name: 'Hot air', choices: OFF_ON({ 'shading.shimmer': 0 }, { 'shading.shimmer': 1 }) },
  glow: { name: 'Glow', choices: OFF_ON({ 'look.glow': false }, { 'look.glow': true }) },
} as const satisfies Record<string, Part>;
export type PartName = keyof typeof PARTS;

/** Which choice of each part a level takes. Medium is what phones start with, and high what computers do. */
export const LEVELS: readonly { name: string; takes: Readonly<Record<PartName, number>> }[] = [
  { name: 'Low', takes: { resolution: 0, edges: 0, shadows: 0, surfaces: 0, grass: 0, fog: 0, spells: 0, heat: 0, glow: 0 } },
  { name: 'Medium', takes: { resolution: 1, edges: 1, shadows: 1, surfaces: 0, grass: 1, fog: 1, spells: 1, heat: 0, glow: 1 } },
  { name: 'High', takes: { resolution: 2, edges: 1, shadows: 2, surfaces: 1, grass: 2, fog: 2, spells: 1, heat: 1, glow: 1 } },
];
const NAMES = Object.keys(PARTS) as PartName[];

const live = C as unknown as Record<string, Record<string, number | boolean>>;
const split = (path: string) => path.split('.') as [string, string];
const is = (path: string, value: number | boolean) => {
  const [group, key] = split(path);
  const now = live[group][key];
  return typeof value === 'number' ? Math.abs((now as number) - value) < 1e-6 : now === value;
};

/** The choice that is set now, or -1 for something in between. */
export const chosen = (part: PartName): number => PARTS[part].choices.findIndex(([, values]) => Object.entries(values).every(([path, value]) => is(path, value)));

export function choose(part: PartName, i: number): void {
  for (const [path, value] of Object.entries(PARTS[part].choices[i][1] as Values)) {
    const [group, key] = split(path);
    live[group][key] = value;
  }
}

export const chosenLevel = (): number => LEVELS.findIndex(({ takes }) => NAMES.every((part) => chosen(part) === takes[part]));

export function chooseLevel(i: number): void {
  for (const part of NAMES) choose(part, LEVELS[i].takes[part]);
}
