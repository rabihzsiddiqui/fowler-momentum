import type { Action, Command, Step } from './actions';

// Which key, mouse button or controller button does what. Grown from the bindings of Peak Fowler.
//
// Keys go by their place on the keyboard (`KeyW`), so the defaults work on every layout. Mouse buttons are `Mouse0` to
// `Mouse15`, the wheel is `WheelUp` and `WheelDown`, and controller buttons are `Pad0` to `Pad31` in the order of the
// browser's standard layout: https://w3c.github.io/gamepad/#remapping

export type Deed = Action | Step | Command;

/** What can be bound: the keyboard with the mouse, or a controller. */
export type Kit = 'keys' | 'pad';

/** Up to two for each. An empty one has nothing in it. */
export type Pair = [string, string];
export type Binds = Record<Deed, Pair>;

interface Entry {
  name: string;
  keys?: Pair;
  /** Left out for what the sticks do. */
  pad?: Pair;
  /** Only makes sense while it is held, which the wheel can't be. */
  held?: boolean;
}

const NONE: Pair = ['', ''];

/** Everything in the order of the list, with what it starts with. Without `keys` and `pad` it is only a button on the glass. */
export const DEEDS: Readonly<Record<Deed, Entry>> = {
  forward: { name: 'Move forward', keys: ['KeyW', 'ArrowUp'], held: true },
  back: { name: 'Move back', keys: ['KeyS', 'ArrowDown'], held: true },
  left: { name: 'Move left', keys: ['KeyA', 'ArrowLeft'], held: true },
  right: { name: 'Move right', keys: ['KeyD', 'ArrowRight'], held: true },
  sprint: { name: 'Sprint', keys: ['Shift', ''], pad: ['Pad10', ''], held: true },
  jump: { name: 'Jump', keys: ['Space', ''], pad: ['Pad0', ''] },
  // The second one lets the thumb stay on the right stick.
  slide: { name: 'Roll, slide, dodge', keys: ['KeyC', ''], pad: ['Pad1', 'Pad4'] },
  strike: { name: 'Strike', keys: ['Mouse0', 'KeyF'], pad: ['Pad2', ''] },
  guard: { name: 'Guard', keys: ['Mouse2', 'KeyG'], pad: ['Pad5', ''], held: true },
  lock: { name: 'Target', keys: ['KeyQ', 'Mouse1'], pad: ['Pad11', ''] },
  cast: { name: 'Aim, tap to cast', keys: ['KeyE', ''], pad: ['Pad6', 'Pad3'] },
  // The one that strikes fires as well while she aims.
  fire: { name: 'Fire', keys: ['KeyV', ''], pad: ['Pad7', ''] },
  bolt: { name: 'Bolt', keys: ['Digit1', ''], pad: ['Pad14', ''] },
  ember: { name: 'Ember', keys: ['Digit2', ''], pad: ['Pad12', ''] },
  ray: { name: 'Ray', keys: ['Digit3', ''], pad: ['Pad15', ''] },
  nextSpell: { name: 'Next spell', keys: ['WheelDown', ''], pad: NONE },
  lastSpell: { name: 'Previous spell', keys: ['WheelUp', ''], pad: NONE },
  aim: { name: 'Aim' },
  spell: { name: 'Spells' },
  weapon: { name: 'Janah or Janahayn', keys: ['KeyX', ''], pad: ['Pad13', ''] },
  style: { name: 'Unarmed and back', keys: ['Tab', ''], pad: ['Pad8', ''] },
  hands: { name: 'Unarmed' },
  daggers: { name: 'Janah' },
  sword: { name: 'Janahayn' },
  gate: { name: 'Last gate', keys: ['KeyR', ''], pad: NONE },
  lap: { name: 'New lap', keys: ['KeyT', ''], pad: NONE },
  map: { name: 'Other map', keys: ['KeyM', ''], pad: NONE },
  help: { name: 'List of controls', keys: ['KeyH', ''], pad: NONE },
  tuning: { name: 'Tuning panel', keys: ['Backquote', ''], pad: NONE },
  menu: { name: 'Menu', keys: ['Escape', ''], pad: ['Pad9', ''] },
};

/** The way to the menu always stays where it is, so that nobody gets stuck. It also cancels a change. */
export const FIXED: Readonly<Record<Kit, string>> = { keys: 'Escape', pad: 'Pad9' };

const EVERY = Object.keys(DEEDS) as Deed[];
export const deedsOf = (kit: Kit): Deed[] => EVERY.filter((deed) => DEEDS[deed][kit]);

export const plainBinds = (kit: Kit): Binds => Object.fromEntries(EVERY.map((deed) => [deed, [...(DEEDS[deed][kit] ?? NONE)]])) as Binds;

/** What a key or button does. */
export const deedOf = (binds: Binds, code: string): Deed | undefined => (code ? EVERY.find((deed) => binds[deed].includes(code)) : undefined);

/** Both Shift keys are one. */
export const keyCode = (code: string): string => code.replace(/^Shift(Left|Right)$/, 'Shift');
/** What the wheel is called when it turns by `deltaY`. */
export const wheelCode = (deltaY: number): string => (deltaY > 0 ? 'WheelDown' : 'WheelUp');
export const padCode = (button: number): string => `Pad${button}`;

/** Browsers act on these themselves. Ctrl+W, for one, closes the page in the middle of a run, and no page can stop that. */
const TAKEN = /^(Control|Alt|Meta|OS)(Left|Right)?$|^(ContextMenu|F5|F11|F12|Unidentified|)$/;
const KNOWN: Readonly<Record<Kit, RegExp>> = { keys: /^(?!Pad\d)[A-Z][A-Za-z]{0,20}\d{0,2}$/, pad: /^Pad([0-9]|[12]\d|3[01])$/ };

/** Why a key or button can't be used for something, in words for the player. */
export function refusal(kit: Kit, deed: Deed, code: string): string | undefined {
  if (TAKEN.test(code)) return 'The browser needs that key for itself. Pick another one.';
  if (!KNOWN[kit].test(code)) return 'That one can’t be used. Pick another one.';
  if (DEEDS[deed].held && code.startsWith('Wheel')) return `The wheel can’t be held down, which “${DEEDS[deed].name}” needs. Pick another one.`;
  return undefined;
}

/**
 * Puts a key or button in one of the two places. If it did something else before, the two trade places, so nothing is left
 * without one by accident. `lost` is that other thing, and `got` what it has there now.
 */
export function bind(binds: Binds, deed: Deed, slot: 0 | 1, code: string): { binds: Binds; lost?: Deed; got?: string } {
  const next = Object.fromEntries(EVERY.map((d) => [d, [...binds[d]]])) as Binds;
  const lost = deedOf(binds, code);
  const old = binds[deed][slot];
  next[deed][slot] = code;
  if (!lost) return { binds: next };
  const from = binds[lost].indexOf(code);
  if (lost === deed) {
    if (from !== slot) next[deed][from] = old;
    return { binds: next };
  }
  const got = DEEDS[lost].held && old.startsWith('Wheel') ? '' : old;
  next[lost][from] = got;
  return { binds: next, lost, got };
}

/** Bindings from a save, whatever is in it. What it doesn't mention gets its default, unless that is in use already. */
export function readBinds(kit: Kit, saved: unknown): Binds {
  const plain = plainBinds(kit);
  const given = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<Deed, unknown>>;
  const used = new Set<string>([FIXED[kit]]);
  const read = {} as Binds;
  const claim = (deed: Deed, code: unknown): string => {
    if (typeof code !== 'string' || !code || used.has(code) || refusal(kit, deed, code)) return '';
    used.add(code);
    return code;
  };
  const pair = (deed: Deed, codes: unknown[]): Pair => [claim(deed, codes[0]), claim(deed, codes[1])];
  for (const deed of deedsOf(kit)) if (Array.isArray(given[deed])) read[deed] = pair(deed, given[deed]);
  for (const deed of EVERY) read[deed] ??= pair(deed, plain[deed]);
  read.menu[0] = FIXED[kit];
  return read;
}

const STORE = 'kestrel.controls';

/** The bindings in use. Everything reads them here, as it reads the tuning from `C`. */
export const binds: Record<Kit, Binds> & {
  /** Counts up with every change, for whatever is drawn from them. */
  stamp: number;
} = { keys: plainBinds('keys'), pad: plainBinds('pad'), stamp: 0 };

export function setBinds(kit: Kit, to: Binds): void {
  binds[kit] = to;
  binds.stamp++;
  try {
    localStorage.setItem(STORE, JSON.stringify({ keys: binds.keys, pad: binds.pad }));
  } catch {
    /* storage can be blocked, the change then lasts until the page closes */
  }
}

export function loadBinds(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    for (const kit of ['keys', 'pad'] as const) binds[kit] = readBinds(kit, saved?.[kit]);
    binds.stamp++;
  } catch {
    /* nothing saved */
  }
}
