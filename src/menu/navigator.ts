import { type Way, ahead } from '../core/ahead';
import type { Pad, PadBrand } from '../core/pad';
import { boxOf } from '../core/screen';

const ARMS: Readonly<Record<number, Way>> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
/** How far a stick has to be pushed to move on, seconds until it moves on again, and then between each. */
const PUSH = 0.55;
const WAIT = 0.38;
const AGAIN = 0.11;
/** Pixels a second. */
const SCROLL = 900;
/** Seconds after a menu opens in which no button does anything, because the thumbs may still be playing. */
const SETTLE = 0.3;

/** What the menus do for buttons that are not about the thing in focus. */
export interface Deeds {
  /** The screen on top. Only what is on it can be reached. */
  layer(): HTMLElement;
  /** The button that goes back. */
  back(): void;
  /** The shoulder buttons. */
  turn(step: 1 | -1): void;
  /** The menu button. */
  start(): void;
  /** Empties what is in focus. */
  clear(item: HTMLElement): void;
  /** Offers a button first to whoever waits for one, and hears if it was wanted. */
  takes(button: number): boolean;
}

/** Finds the way around the menus with a controller or the arrow keys: a stick or the D-pad moves on, and the lower button presses. */
export class Navigator {
  private held: Way | null = null;
  private pushed: Way | null = null;
  private wait = 0;
  private settled = 0;

  constructor(private readonly deeds: Deeds) {}

  /** A screen opened under the player's thumbs. */
  open(): void {
    this.settled = SETTLE;
    this.held = this.pushed = null;
    this.focus(this.first);
  }

  read(pad: Pad, dt: number): void {
    this.settled = Math.max(0, this.settled - dt);
    for (const b of pad.went) if (!this.deeds.takes(b)) this.press(b, pad.brand);
    for (const b of pad.gone) if (this.held === ARMS[b]) this.held = null;

    const { x, y } = pad.leftStick;
    const far = Math.max(Math.abs(x), Math.abs(y));
    const way: Way | null = far < PUSH ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'up' : 'down';
    if (way !== this.pushed) {
      this.pushed = way;
      if (way) this.go(way, WAIT);
    } else if (this.held ?? way) {
      this.wait -= dt;
      if (this.wait <= 0) this.go((this.held ?? way)!, AGAIN);
    }
    if (Math.abs(pad.rightStick.y) < PUSH) return;
    for (const list of this.deeds.layer().querySelectorAll<HTMLElement>('.scrolls')) list.scrollTop -= pad.rightStick.y * SCROLL * dt;
  }

  private press(b: number, brand: PadBrand): void {
    const way = ARMS[b];
    if (way) return this.go((this.held = way), WAIT);
    if (this.settled > 0) return;
    // On Nintendo's controllers the button on the right says yes, and the lower one goes back.
    const [yes, back] = brand === 'nintendo' ? [1, 0] : [0, 1];
    const { item } = this;
    if (b === yes) (item ?? this.first)?.click();
    else if (b === back) this.deeds.back();
    else if (b === 2 && item) this.deeds.clear(item);
    else if (b === 4 || b === 5) this.deeds.turn(b === 4 ? -1 : 1);
    else if (b === 9) this.deeds.start();
  }

  /** What is in focus, if it is on top. */
  get item(): HTMLElement | null {
    const item = document.activeElement as HTMLElement | null;
    return item && item !== document.body && this.deeds.layer().contains(item) ? item : null;
  }

  private get first(): HTMLElement | undefined {
    return this.deeds.layer().querySelector<HTMLElement>('.first:not(:disabled)') ?? this.items[0];
  }

  private get items(): HTMLElement[] {
    return [...this.deeds.layer().querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')].filter((item) => item.getClientRects().length > 0);
  }

  private focus(item: HTMLElement | undefined): void {
    item?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: 'nearest' });
  }

  /** On to whatever lies that way. A slider takes left and right for itself. */
  go(way: Way, wait = WAIT): void {
    this.wait = wait;
    const { item } = this;
    if (!item) return this.focus(this.first);
    if (item instanceof HTMLInputElement && item.type === 'range' && (way === 'left' || way === 'right')) {
      if (way === 'right') item.stepUp();
      else item.stepDown();
      item.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const others = this.items.filter((other) => other !== item);
    this.focus(others[ahead(boxOf(item), others.map(boxOf), way)]);
  }
}
