import type { PadBrand } from './pad';

// What keys and buttons are called. Controllers differ in what is printed on them, so a button's name depends on the brand.

export const BRANDS: Readonly<Record<PadBrand, string>> = { xbox: 'Xbox style controller', playstation: 'PlayStation controller', nintendo: 'Nintendo controller' };

/** By their place: down, right, left, up, the shoulders, the triggers, the two in the middle, and a click on each stick. */
const PRINTED: Readonly<Record<PadBrand, readonly string[]>> = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick click', 'Right stick click'],
  playstation: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'Left stick click', 'Right stick click'],
};
const CROSS = ['D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];

const NAMES: Readonly<Record<string, string>> = {
  Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', WheelUp: 'Wheel up', WheelDown: 'Wheel down', Escape: 'Esc',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps lock', PageUp: 'Page up', PageDown: 'Page down',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '<', Semicolon: ';', Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter', NumpadEqual: 'Num =',
};

/** What is printed on this player's own keys, by their place. */
const printed = new Map<string, string>();

/** Learns what a key is called on this keyboard. `KeyW` is a Z on a French one. */
export function learnKey(code: string, key: string): void {
  if (/^(Key|Intl|Bracket|Semicolon|Quote|Backquote|Comma|Period|Slash|Backslash|Minus|Equal)/.test(code) && key.length === 1 && key.trim()) printed.set(code, key.toUpperCase());
}

/** Asks the browser for the whole keyboard. Only some of them answer. */
export async function learnKeyboard(): Promise<void> {
  try {
    const { keyboard } = navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } };
    (await keyboard?.getLayoutMap())?.forEach((key, code) => learnKey(code, key));
  } catch {
    /* the usual names will do */
  }
}

/** The number of a controller button, or NaN for a key. */
export const padIndex = (code: string): number => Number(/^Pad(\d+)$/.exec(code)?.[1] ?? NaN);

/** The name of a key or button, in words. */
export function nameOf(code: string, brand: PadBrand = 'xbox'): string {
  const button = padIndex(code);
  if (!Number.isNaN(button)) return PRINTED[brand][button] ?? CROSS[button - 12] ?? (button === 17 && brand === 'playstation' ? 'Touchpad' : `Button ${button + 1}`);
  const known = printed.get(code) ?? NAMES[code];
  if (known) return known;
  const [, group, rest] = /^(Key|Digit|Mouse|Numpad)(.+)$/.exec(code) ?? [];
  if (group === 'Mouse') return `Mouse ${Number(rest) + 1}`;
  if (group === 'Numpad') return `Num ${rest}`;
  return rest ?? code;
}
