import type { Device } from '../core/actions';
import type { PadBrand } from '../core/pad';

type Line = readonly (readonly [button: string, does: string])[];

const KEYS: readonly Line[] = [
  [
    ['WASD', 'move'],
    ['Shift', 'sprint'],
    ['Space', 'jump, again in the air and on dark rune walls'],
    ['C', 'slide, roll or dodge'],
    ['R', 'back to the last gate'],
    ['T', 'new lap'],
    ['`', 'tuning'],
  ],
  [
    ['Left click', 'strike, hold for a heavy'],
    ['Right click', 'guard'],
    ['Q', 'lock on'],
    ['E', 'cast'],
    ['1 2 3', 'bolt, ember, ray'],
    ['X', 'daggers or sword'],
    ['Tab', 'bare hands and feet: strike while running, sprinting, turning, sliding, rolling, in the air or on a wall'],
  ],
];

/** The buttons by their place: down, right, left, up, the shoulders, the triggers, and the two in the middle. */
const NAMES: Readonly<Record<PadBrand, readonly string[]>> = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu'],
  playstation: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share or Create', 'Options'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+'],
};

function padLines(brand: PadBrand): readonly Line[] {
  const [down, right, left, up, l1, r1, l2, r2, view, menu] = NAMES[brand];
  return [
    [
      ['Left stick', 'move'],
      [`${r2} or click`, 'sprint'],
      [down, 'jump, again in the air and on dark rune walls'],
      [`${right} or ${l1}`, 'slide, roll or dodge'],
      ['Right stick', 'look, click to look ahead'],
      [menu, 'back to the last gate, hold for a new lap'],
    ],
    [
      [left, 'strike, hold for a heavy'],
      [r1, 'guard'],
      [l2, 'lock on'],
      [up, 'cast'],
      ['D-pad', '← bolt, ↑ ember, → ray, ↓ daggers or sword'],
      [view, 'bare hands and feet: strike while running, sprinting, turning, sliding, rolling, in the air or on a wall'],
    ],
  ];
}

/** The keys or buttons at the bottom of the picture, for whatever the player holds. On a phone the buttons are on the glass. */
export class Help {
  private readonly el = document.createElement('div');
  private shown = '';

  constructor(parent: HTMLElement) {
    this.el.className = 'help';
    parent.append(this.el);
  }

  update(device: Device, brand: PadBrand, refused: boolean): void {
    const now = `${device} ${brand} ${refused}`;
    if (now === this.shown) return;
    this.shown = now;
    const lines = device === 'pad' ? padLines(brand) : KEYS;
    this.el.replaceChildren(
      ...lines.map((line) => {
        const row = document.createElement('div');
        for (const [button, does] of line) {
          const item = document.createElement('span');
          const name = document.createElement('b');
          name.textContent = button;
          item.append(name, ` ${does}`);
          row.append(item);
        }
        return row;
      }),
    );
    if (!refused) return;
    const note = document.createElement('div');
    note.textContent = 'This page does not let the game read controllers.';
    this.el.append(note);
  }
}
