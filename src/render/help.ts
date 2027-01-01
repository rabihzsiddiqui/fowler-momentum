import { C } from '../config';
import type { Device } from '../core/actions';
import { type Deed, FIXED, type Kit, binds } from '../core/bindings';
import { nameOf } from '../core/keycaps';
import type { PadBrand } from '../core/pad';

type Rows = readonly (readonly [button: string, does: string])[];

const SLIDE = 'In a run: tap to roll, hold to slide. With a target: dodge';

// Spells and weapons are missing here, because the HUD shows their keys next to them.

/** The names of everything bound to these, or of the first one of each. */
const names = (kit: Kit, brand: PadBrand, many: boolean, ...deeds: Deed[]) => deeds.flatMap((deed) => binds[kit][deed].filter(Boolean).slice(0, many ? 2 : 1)).map((code) => nameOf(code, brand));

function keyRows(): Rows {
  const k = (...deeds: Deed[]) => names('keys', 'xbox', false, ...deeds);
  const steps = k('forward', 'left', 'back', 'right');
  const strike = k('strike')[0];
  return [
    [steps.join(steps.some((s) => s.length > 1) ? ' ' : ''), 'Move'],
    [k('sprint').join(), 'Sprint'],
    [k('jump').join(), 'Jump, again in the air and on dark rune walls'],
    [k('slide').join(), SLIDE],
    [k('strike').join(), 'Strike, hold for a heavy'],
    [k('guard').join(), 'Guard'],
    [k('lock').join(), 'Target, or let go. Also while aiming'],
    [k('cast').join(), 'Tap to cast, hold to aim'],
    [strike ? 'Aiming' : '', `${strike} fires, held it charges a bolt`],
    [k('fire').join(), 'Quick spell. Hold it to charge a bolt on the move'],
    [k('bolt', 'ember', 'ray').join(' '), binds.keys.nextSpell.includes('WheelDown') ? 'Choose a spell, or with the wheel' : 'Choose a spell'],
    [k('gate').join(), 'Last gate'],
    [k('lap').join(), 'New lap'],
    [k('map').join(), 'Other map'],
    [k('menu').join(), 'Menu and settings'],
    [k('help').join(), 'Hide or show this'],
  ];
}

function padRows(brand: PadBrand): Rows {
  const k = (...deeds: Deed[]) => names('pad', brand, true, ...deeds).join(' or ');
  const [look, move] = C.pad.swap ? ['Left stick', 'Right stick'] : ['Right stick', 'Left stick'];
  const spells = binds.pad;
  // The usual places have a shorter name.
  const cross = ['bolt', 'ember', 'ray', 'weapon'].every((deed, i) => spells[deed as Deed][0] === ['Pad14', 'Pad12', 'Pad15', 'Pad13'][i]);
  return [
    [move, 'Move'],
    [k('sprint'), 'Sprint'],
    [k('jump'), 'Jump, again in the air and on dark rune walls'],
    [k('slide'), SLIDE],
    [look, 'Look'],
    [k('lock'), 'Target or let go'],
    [k('cast'), 'Hold to aim, tap for a quick spell'],
    [k('fire'), 'Fire. Hold it to charge a bolt, aiming or not'],
    [k('strike'), 'Strike, hold for a heavy'],
    [k('guard'), 'Guard'],
    ...(cross ? ([['D-pad', 'Choose a spell, down for the weapon']] as const) : ([[k('bolt', 'ember', 'ray'), 'Choose a spell'], [k('weapon'), 'Change the weapon']] as const)),
    [k('gate'), 'Last gate'],
    [nameOf(FIXED.pad, brand), 'Menu, settings and maps. Hold for the last gate'],
  ];
}

/** What every key or button does, as the player has set them. */
export const controls = (kit: Kit, brand: PadBrand): Rows => (kit === 'pad' ? padRows(brand) : keyRows()).filter(([button]) => button);

/** The keys or buttons for whatever the player holds, listed at the left for a while. On a phone the buttons are on the glass. */
export class Help {
  private readonly el = document.createElement('dl');
  private held = '';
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
    const held = `${device} ${brand} ${refused}`;
    const now = `${held} ${binds.stamp} ${C.pad.swap}`;
    if (held !== this.held) {
      this.held = held;
      this.left = Math.max(this.left, C.hud.help);
    }
    if (now !== this.shown) {
      this.shown = now;
      this.fill(controls(device === 'pad' ? 'pad' : 'keys', brand), refused);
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
