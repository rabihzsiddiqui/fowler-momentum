import { C } from '../config';
import { type Binds, DEEDS, type Deed, FIXED, type Kit, bind, binds, deedsOf, keyCode, padCode, plainBinds, refusal, setBinds, wheelCode } from '../core/bindings';
import { BRANDS, learnKey, nameOf } from '../core/keycaps';
import type { PadBrand } from '../core/pad';
import { type Show, button, check, element, percent, slider } from './dom';
import { keycap } from './keycap';

const PAGES = [['keys', 'Keyboard and mouse'], ['pad', 'Controller'], ['sticks', 'Sticks and rumble']] as const;
type Page = (typeof PAGES)[number][0];

/** The screen where players choose what every key and button does. Grown from the one in Peak Fowler. */
export class Remap {
  readonly el = element('div', 'remap');
  private page: Page = 'keys';
  /** The place that waits for its new key or button. */
  private waiting: { deed: Deed; slot: 0 | 1 } | null = null;
  /** What Reset has just thrown away. */
  private undo: Partial<Record<Kit, Binds>> = {};
  private brand: PadBrand = 'xbox';
  private connected = false;
  private readonly tabs: Record<Page, HTMLButtonElement>;
  private readonly list = element('div', 'binds scrolls');
  private readonly sticks = element('div', 'sticks scrolls');
  private readonly note = element('p', 'note');
  private readonly again = button('Reset', () => this.reset());
  private readonly shows: Show[] = [];
  /** Keys that went down for this screen alone. Letting go of the space bar would press the button in focus. */
  private readonly swallowed = new Set<string>();

  /** `changed` hears about the sticks, `closed` that the player is done. */
  constructor(changed: () => void, private readonly closed: () => void) {
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Keys and buttons');
    const sheet = element('div', 'sheet');
    const tabs = element('div', 'tabs');
    tabs.setAttribute('role', 'tablist');
    this.tabs = Object.fromEntries(PAGES.map(([page, name]) => {
      const tab = button(name, () => this.show(page));
      tab.setAttribute('role', 'tab');
      tabs.append(tab);
      return [page, tab];
    })) as Record<Page, HTMLButtonElement>;
    this.note.setAttribute('role', 'status');
    const foot = element('div', 'foot');
    const actions = element('div', 'actions');
    actions.append(this.again, button('Done', () => this.close()));
    foot.append(this.note, actions);
    sheet.append(tabs, this.list, this.sticks, foot);
    this.el.append(sheet);

    const { pad } = C;
    const set = <K extends keyof typeof pad>(key: K) => (value: (typeof pad)[K]) => {
      pad[key] = value;
      changed();
    };
    this.shows.push(
      slider(this.sticks, 'Camera speed', { min: 0.3, max: 2.5, step: 0.05, says: (v) => v.toFixed(2) }, () => pad.speed, set('speed')),
      slider(this.sticks, 'Rumble', percent, () => pad.rumble, set('rumble')),
      slider(this.sticks, 'Dead zone, moving', { ...percent, max: 0.5, step: 0.01 }, () => pad.dead, set('dead')),
      slider(this.sticks, 'Dead zone, camera', { ...percent, max: 0.5, step: 0.01 }, () => pad.deadLook, set('deadLook')),
      check(this.sticks, 'Invert up and down', () => pad.invert, set('invert')),
      check(this.sticks, 'Swap the sticks', () => pad.swap, set('swap')),
    );
    this.listen();
  }

  // These come before everything else on the page, as any key or button may be the new one.
  private listen(): void {
    const on = <K extends keyof WindowEventMap>(type: K, hear: (e: WindowEventMap[K]) => void) => addEventListener(type, hear, { capture: true, passive: false });
    on('keydown', (e) => {
      if (!this.active) return;
      if (!this.waiting) {
        if (e.code === 'Escape') this.swallow(e, () => this.close());
        if (e.code === 'Delete' || e.code === 'Backspace') this.clear(document.activeElement);
        return;
      }
      this.swallow(e);
      if (e.repeat) return;
      learnKey(e.code, e.key);
      if (e.code === 'Escape') this.cancel();
      else if (e.code === 'Delete') this.take('');
      else if (this.page === 'keys') this.take(keyCode(e.code));
    });
    on('keyup', (e) => {
      if (this.active && this.swallowed.delete(e.code)) e.preventDefault();
    });
    on('pointerdown', (e) => {
      // A finger is no mouse button, and neither is a click on a tab or on Done.
      if (this.waiting && (e.pointerType !== 'mouse' || this.page !== 'keys' || (e.target as Element).closest('.tabs, .foot'))) this.cancel();
    });
    on('mousedown', (e) => {
      if (!this.waiting) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.take(`Mouse${e.button}`);
      // The same press must not go on to click on whatever is under the mouse.
      const kinds = ['mouseup', 'click', 'auxclick', 'contextmenu'];
      const stop = (after: Event) => {
        after.preventDefault();
        after.stopImmediatePropagation();
        // The click comes right after the button is let go.
        if (after.type === 'mouseup') setTimeout(() => kinds.forEach((kind) => removeEventListener(kind, stop, true)), 50);
      };
      for (const kind of kinds) addEventListener(kind, stop, true);
    });
    on('wheel', (e) => {
      if (!this.waiting || this.page !== 'keys' || !e.deltaY) return;
      e.preventDefault();
      this.take(wheelCode(e.deltaY));
    });
  }

  private swallow(e: KeyboardEvent, then?: () => void): void {
    e.preventDefault();
    e.stopImmediatePropagation();
    this.swallowed.add(e.code);
    then?.();
  }

  get active(): boolean {
    return !this.el.hidden;
  }

  /** Opens it with the page for whatever the player has in their hands. */
  open(kit: Kit): void {
    this.undo = {};
    this.el.hidden = false;
    this.show(kit);
    this.tabs[kit].focus({ preventScroll: true });
  }

  close(): void {
    if (!this.active) return;
    this.waiting = null;
    this.el.hidden = true;
    this.closed();
  }

  /** The next page, or the one before. */
  turn(step: number): void {
    const names = PAGES.map(([page]) => page);
    this.show(names[(names.indexOf(this.page) + step + names.length) % names.length]);
    this.tabs[this.page].focus({ preventScroll: true });
  }

  /** Which controller is there decides what its buttons are called. */
  controller(brand: PadBrand, connected: boolean): void {
    if (brand === this.brand && connected === this.connected) return;
    this.brand = brand;
    this.connected = connected;
    if (this.active && !this.waiting) this.draw();
  }

  /** Offers a button of the controller, and answers whether it was wanted here. */
  button(b: number): boolean {
    if (!this.waiting) return false;
    const code = padCode(b);
    if (code === FIXED.pad || this.page !== 'pad') this.cancel();
    else this.take(code);
    return true;
  }

  /** Empties a place, if that is what is given. */
  clear(item: Element | null): void {
    const { deed, slot } = (item as HTMLElement | null)?.dataset ?? {};
    if (!deed || this.waiting) return;
    this.waiting = { deed: deed as Deed, slot: Number(slot) as 0 | 1 };
    this.take('');
  }

  private show(page: Page): void {
    this.page = page;
    this.waiting = null;
    for (const [id] of PAGES) this.tabs[id].setAttribute('aria-selected', String(id === page));
    this.list.hidden = page === 'sticks';
    this.sticks.hidden = page !== 'sticks';
    this.list.scrollTop = 0;
    for (const show of this.shows) show();
    this.draw();
  }

  private cancel(): void {
    this.waiting = null;
    this.draw();
  }

  private reset(): void {
    if (this.page === 'sticks') return;
    const kit = this.page;
    const old = this.undo[kit];
    this.undo[kit] = old ? undefined : binds[kit];
    setBinds(kit, old ?? plainBinds(kit));
    this.draw(old ? 'Your own choices are back.' : 'Everything is back to how it was at first.');
  }

  private take(code: string): void {
    const kit = this.page as Kit;
    const { deed, slot } = this.waiting!;
    const problem = code && refusal(kit, deed, code);
    if (problem) return this.say(problem, true);
    const { binds: next, lost, got } = bind(binds[kit], deed, slot, code);
    setBinds(kit, next);
    this.undo[kit] = undefined;
    this.waiting = null;
    const name = (what: string) => nameOf(what, this.brand);
    const does = DEEDS[deed].name;
    const left = !!lost && next[lost].some(Boolean);
    this.draw(
      !code ? (next[deed].some(Boolean) ? 'Cleared.' : `“${does}” has nothing on it now.`)
      : !lost ? `${name(code)} is now “${does}”.`
      : got ? `${name(code)} is now “${does}”, and “${DEEDS[lost].name}” went to ${name(got)}.`
      : left ? `${name(code)} is now “${does}” and no longer “${DEEDS[lost].name}”.`
      : `${name(code)} is now “${does}”. “${DEEDS[lost].name}” has nothing on it now.`,
      !!lost && !left,
    );
  }

  private say(text: string, important = false): void {
    this.note.textContent = text;
    this.note.classList.toggle('important', important);
  }

  /** What to do next, unless there is something to tell. */
  private hint(): string {
    if (this.page !== 'keys' && !this.connected) return 'No controller yet. Connect one and press any button on it.';
    if (this.page === 'sticks') return `${BRANDS[this.brand]} connected.`;
    if (this.waiting) {
      const { name } = DEEDS[this.waiting.deed];
      return this.page === 'keys' ? `Press a key or mouse button for “${name}”. Esc cancels, Delete clears it.` : `Press a button on your controller for “${name}”. ${nameOf(FIXED.pad, this.brand)} cancels.`;
    }
    return this.page === 'keys' ? 'Select a slot, then press the new key or mouse button.' : `Select a slot, then press the new button. ${nameOf('Pad2', this.brand)} clears it.`;
  }

  private draw(told?: string, important = false): void {
    const { page, waiting, list } = this;
    this.say(told ?? this.hint(), important);
    this.again.hidden = page === 'sticks';
    if (page === 'sticks') return;
    this.again.textContent = this.undo[page] ? 'Undo reset' : 'Reset';

    const focused = (document.activeElement as HTMLElement | null)?.dataset;
    const place = (deed: Deed, slot: 0 | 1) => {
      const code = binds[page][deed][slot];
      const wanted = waiting?.deed === deed && waiting.slot === slot;
      const b = button('', () => {
        this.waiting = { deed, slot };
        this.draw();
      });
      b.dataset.deed = deed;
      b.dataset.slot = String(slot);
      if (wanted) b.append('...');
      else if (code) b.append(keycap(code, this.brand));
      b.setAttribute('aria-label', `${DEEDS[deed].name}, ${slot ? 'second' : 'first'}: ${wanted ? 'waiting' : code ? nameOf(code, this.brand) : 'empty'}`);
      b.classList.toggle('waiting', wanted);
      b.disabled = code === FIXED[page];
      return b;
    };
    list.replaceChildren(
      ...deedsOf(page).map((deed) => {
        const row = element('div', 'bind');
        row.append(element('span', '', DEEDS[deed].name), place(deed, 0), place(deed, 1));
        // Only what had a button at first is worth a warning.
        row.classList.toggle('bare', !binds[page][deed].some(Boolean) && DEEDS[deed][page]!.some(Boolean));
        return row;
      }),
    );
    // Two columns, one after the other.
    list.style.setProperty('--rows', String(Math.ceil(list.children.length / 2)));
    // The buttons are new ones, so the focus goes to the one in the same place.
    if (focused?.deed) list.querySelector<HTMLElement>(`[data-deed='${focused.deed}'][data-slot='${focused.slot}']`)?.focus({ preventScroll: true });
  }
}
