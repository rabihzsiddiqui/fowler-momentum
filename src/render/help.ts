import { C } from '../config';
import type { Device } from '../core/actions';
import type { PadBrand } from '../core/pad';

type Rows = readonly (readonly [button: string, does: string])[];

// Spells and weapons are missing here, because the HUD shows their keys next to them.

const KEYS: Rows = [
  ['WASD', 'Move'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump, again in the air and on dark rune walls'],
  ['C', 'In a run: tap to roll, hold to slide. With a target: dodge'],
  ['Left click', 'Strike, hold for a heavy'],
  ['Right click', 'Guard'],
  ['Q', 'Target, or let go. Also while aiming'],
  ['E', 'Tap to cast, hold to aim'],
  ['Aiming', 'Left click fires, held it charges a bolt'],
  ['V', 'Quick spell. Hold it to charge a bolt on the move'],
  ['1 2 3', 'Choose a spell, or with the wheel'],
  ['R', 'Last gate'],
  ['T', 'New lap'],
  ['M', 'Other map'],
  ['`', 'Tuning'],
  ['H', 'Hide or show this'],
];

/** The buttons by their place: down, right, left, up, the shoulders, the triggers, and the two in the middle. */
const NAMES: Readonly<Record<PadBrand, readonly string[]>> = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu'],
  playstation: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share or Create', 'Options'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+'],
};

function padRows(brand: PadBrand): Rows {
  const [down, right, left, up, l1, r1, l2, r2, , menu] = NAMES[brand];
  return [
    ['Left stick', 'Move, click to sprint'],
    [down, 'Jump, again in the air and on dark rune walls'],
    [`${right} or ${l1}`, 'In a run: tap to roll, hold to slide. With a target: dodge'],
    ['Right stick', 'Look, click to target or let go'],
    [l2, 'Hold to aim, tap for a quick spell'],
    [r2, 'Fire. Hold it to charge a bolt, aiming or not'],
    [left, 'Strike, hold for a heavy'],
    [r1, 'Guard'],
    [up, 'Quick spell'],
    ['D-pad', 'Choose a spell, down for the weapon'],
    [menu, 'Last gate, hold for a new lap'],
  ];
}

/** The keys or buttons for whatever the player holds, listed at the left for a while. On a phone the buttons are on the glass. */
export class Help {
  private readonly el = document.createElement('dl');
  private shown = '';
  /** Seconds until it goes away. Endless once the player asked for it. */
  private left = 0;

  constructor(parent: HTMLElement) {
    this.el.className = 'help';
    parent.append(this.el);
  }

  toggle(): void {
    this.left = this.left > 0 ? 0 : Infinity;
  }

  update(device: Device, brand: PadBrand, refused: boolean, dt: number): void {
    // Runs only while somebody looks, and long frames do not eat it up.
    this.left = Math.max(0, this.left - Math.min(dt, 0.1));
    const now = `${device} ${brand} ${refused}`;
    if (now !== this.shown) {
      this.shown = now;
      this.left = Math.max(this.left, C.hud.help);
      this.fill(device === 'pad' ? padRows(brand) : KEYS, refused);
    }
    this.el.classList.toggle('away', this.left <= 0);
  }

  private fill(rows: Rows, refused: boolean): void {
    this.el.replaceChildren(
      ...rows.flatMap(([button, does]) => {
        const name = document.createElement('dt');
        name.textContent = button;
        const what = document.createElement('dd');
        what.textContent = does;
        return [name, what];
      }),
    );
    if (!refused) return;
    const note = document.createElement('p');
    note.textContent = 'This page does not let the game read controllers.';
    this.el.append(note);
  }
}
