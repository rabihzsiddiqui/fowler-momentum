import { C } from '../config';
import type { Command, Device } from '../core/actions';
import type { Way } from '../core/ahead';
import type { Pad } from '../core/pad';
import { slideAndScroll } from '../core/screen';
import type { SoundName } from '../audio/samples';
import { type GameMap, MAPS } from '../level/maps';
import { controls } from '../render/help';
import { largestButtons } from '../render/touchControls';
import { type Course, clock } from '../sim/course';
import { saveTuning } from '../tuning';
import { VERSION } from '../version';
import { type Show, button, check, choices, element, percent, slider } from './dom';
import { LEVELS, PARTS, type PartName, choose, chooseLevel, chosen, chosenLevel } from './graphics';
import { Navigator } from './navigator';
import { Remap } from './remap';

const PAGES = ['Game', 'Controls', 'Graphics', 'Settings'] as const;
type Page = (typeof PAGES)[number];

/** What the menu asks of the game. */
export interface MenuHooks {
  resume(): void;
  /** Back to the last gate, a new lap or the tuning panel. */
  command(command: Command): void;
  travel(map: GameMap): void;
  bestOf(map: GameMap): number | null;
  /** A slider that moves the camera was changed. */
  look(): void;
  taste(name: SoundName, voice: boolean): void;
  /** Lets the music be heard for a moment. */
  tune(): void;
  /** Null where the browser has no fullscreen. */
  fill: (() => void) | null;
}

/** Times what a mouse or a thumb does at first. */
const times = { min: 0.3, max: 2.5, step: 0.05, says: (v: number) => v.toFixed(2) };
const SENSITIVITY = 0.0021;
const THUMB = 0.0055;
const SHAKE = 0.05;
/** Milliseconds between two samples while a volume is being moved. */
const SAMPLE = 260;

/** The pause menu. The game stands still behind it, so what is changed here can be seen right away. */
export class Menu {
  private readonly el = element('div', 'pause-menu');
  private readonly pages = {} as Record<Page, HTMLElement>;
  private readonly tabs = {} as Record<Page, HTMLButtonElement>;
  private readonly scroller = element('div', 'pages scrolls');
  private readonly shows: Show[] = [];
  private readonly remap: Remap;
  private readonly navigator: Navigator;
  private readonly lap = element('p', 'lap-line');
  private readonly list = element('dl');
  private page: Page = 'Game';
  private map!: GameMap;
  private device: Device = 'keys';
  private pad: Pad | null = null;
  private listed = '';
  /** When it opened. Some browsers hear Esc twice, as the end of the mouse capture and as a key. */
  private opened = 0;
  private sampled = 0;

  constructor(parent: HTMLElement, private readonly course: Course, private readonly hooks: MenuHooks) {
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Paused');
    const panel = element('div', 'panel');
    const head = element('header');
    const flourish = element('div', 'flourish');
    flourish.innerHTML = '<svg viewBox="0 0 320 16" aria-hidden="true"><path d="M0 8L128 6.4V9.6ZM320 8L192 6.4V9.6ZM160 0L172 8 160 16 148 8ZM138 4L144 8 138 12 132 8ZM182 4L188 8 182 12 176 8Z"/></svg>';
    flourish.append(element('span', '', `Version ${VERSION}`));
    const start = element('div', 'actions');
    start.append(button('Resume', () => hooks.resume(), 'first main'));
    head.append(element('h1', '', 'Paused'), flourish, start);
    const tabs = element('div', 'tabs');
    tabs.setAttribute('role', 'tablist');
    for (const page of PAGES) {
      const tab = (this.tabs[page] = button(page, () => this.open(page)));
      tab.setAttribute('role', 'tab');
      const body = (this.pages[page] = element('section'));
      body.setAttribute('role', 'tabpanel');
      body.setAttribute('aria-label', page);
      tabs.append(tab);
      this.scroller.append(body);
    }
    panel.append(head, tabs, this.scroller);

    this.remap = new Remap(saveTuning, () => {
      panel.inert = false;
      this.listed = '';
      this.refresh();
      this.tabs.Controls.focus({ preventScroll: true });
    });
    this.fillGame();
    this.fillControls(() => {
      panel.inert = true;
      this.remap.open(this.device === 'keys' ? 'keys' : 'pad');
    });
    this.fillGraphics();
    this.fillSettings();
    this.el.append(panel, this.remap.el);
    parent.append(this.el);
    slideAndScroll(this.el);
    this.open('Game');

    // The lower edge fades while there is more below, because phones show no scroll bar before you scroll.
    const { scroller } = this;
    const fade = () => scroller.classList.toggle('more', scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 8);
    scroller.addEventListener('scroll', fade, { passive: true });
    const watch = new ResizeObserver(fade);
    for (const part of [scroller, ...scroller.children]) watch.observe(part);

    this.navigator = new Navigator({
      layer: () => (this.remap.active ? this.remap.el : panel),
      back: () => (this.remap.active ? this.remap.close() : hooks.resume()),
      turn: (step) => (this.remap.active ? this.remap.turn(step) : this.turn(step)),
      start: () => (this.remap.active ? this.remap.close() : hooks.resume()),
      clear: (item) => this.remap.active && this.remap.clear(item),
      takes: (b) => this.remap.button(b),
    });
    addEventListener('keydown', (e) => {
      if (!this.active || e.defaultPrevented) return;
      if (e.code === 'Escape' && performance.now() - this.opened > 300) return hooks.resume();
      const way = /^Arrow(Up|Down|Left|Right)$/.exec(e.code)?.[1].toLowerCase() as Way | undefined;
      if (!way) return;
      e.preventDefault();
      this.navigator.go(way);
    });
  }

  get active(): boolean {
    return !this.el.hidden;
  }

  show(map: GameMap, pad: Pad): void {
    this.map = map;
    this.pad = pad;
    this.opened = performance.now();
    this.el.hidden = false;
    this.listed = '';
    this.refresh();
    this.navigator.open();
  }

  hide(): void {
    this.remap.close();
    this.el.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** Call every frame while it is open. */
  update(device: Device, dt: number): void {
    const pad = this.pad!;
    this.device = device;
    this.navigator.read(pad, dt);
    this.remap.controller(pad.brand, pad.connected);
    this.listControls();
  }

  /** She is on another map now. */
  arrived(map: GameMap): void {
    this.map = map;
    this.refresh();
    this.navigator.open();
  }

  private refresh(): void {
    for (const show of this.shows) show();
  }

  private open(page: Page): void {
    this.page = page;
    for (const p of PAGES) {
      this.pages[p].hidden = p !== page;
      this.tabs[p].setAttribute('aria-selected', String(p === page));
    }
    this.scroller.scrollTop = 0;
  }

  private turn(step: number): void {
    this.open(PAGES[(PAGES.indexOf(this.page) + step + PAGES.length) % PAGES.length]);
    this.tabs[this.page].focus({ preventScroll: true });
  }

  // Pages

  private fillGame(): void {
    const { course, hooks } = this;
    const page = this.pages.Game;
    this.shows.push(() => {
      const next = course.next === 0 ? 'the finish' : course.gates[course.next]?.name;
      this.lap.textContent = course.running ? `This lap: ${clock(course.time)}, on the way to ${next}.` : 'No lap is running. Go through the arch to start one.';
    });
    const actions = element('div', 'actions small');
    actions.append(button('Last gate', () => hooks.command('gate')), button('New lap', () => hooks.command('lap')));
    const maps = element('div', 'maps');
    maps.setAttribute('role', 'radiogroup');
    maps.setAttribute('aria-label', 'Map');
    for (const map of MAPS) {
      const card = button('', () => hooks.travel(map));
      card.setAttribute('role', 'radio');
      const best = element('span');
      card.append(element('strong', '', map.name), element('span', '', map.about), best);
      maps.append(card);
      this.shows.push(() => {
        const time = hooks.bestOf(map);
        best.textContent = time === null ? 'No lap yet' : `Best lap ${clock(time)}`;
        card.setAttribute('aria-checked', String(map === this.map));
      });
    }
    page.append(this.lap, actions, element('h2', '', 'Map'), maps);
  }

  private fillControls(rebind: () => void): void {
    const page = this.pages.Controls;
    const { camera, pad, touch } = C;
    this.shows.push(
      slider(page, 'Mouse speed', times, () => camera.sensitivity / SENSITIVITY, (v) => this.set(() => (camera.sensitivity = v * SENSITIVITY)), 'for-keys'),
      check(page, 'Invert the mouse up and down', () => camera.invert, (v) => this.set(() => (camera.invert = v)), 'for-keys'),
      slider(page, 'Camera speed', times, () => pad.speed, (v) => this.set(() => (pad.speed = v)), 'for-pad'),
      check(page, 'Invert up and down', () => pad.invert, (v) => this.set(() => (pad.invert = v)), 'for-pad'),
      slider(page, 'Camera speed', times, () => touch.look / THUMB, (v) => this.set(() => (touch.look = v * THUMB)), 'for-touch'),
      slider(page, 'Size of the buttons', { ...percent, min: 0.6, max: largestButtons }, () => Math.min(touch.size, largestButtons()), (v) => this.set(() => (touch.size = v)), 'for-touch'),
      check(page, 'Always sideways', () => touch.sideways, (v) => this.set(() => (touch.sideways = v)), 'for-touch'),
    );
    const actions = element('div', 'actions small');
    actions.append(button('Change keys and buttons', rebind));
    page.append(actions, this.list);
  }

  /** What every button does, for the device in use. */
  private listControls(): void {
    const { brand } = this.pad!;
    const now = `${this.device} ${brand}`;
    if (now === this.listed) return;
    this.listed = now;
    this.list.hidden = this.device === 'touch';
    this.list.replaceChildren(...controls(this.device === 'pad' ? 'pad' : 'keys', brand).flatMap(([name, does]) => [element('dt', '', name), element('dd', '', does)]));
  }

  private fillGraphics(): void {
    const page = this.pages.Graphics;
    const { look } = C;
    this.shows.push(choices(page, 'Quality', LEVELS.map((l) => l.name), chosenLevel, (i) => this.set(() => chooseLevel(i))));
    for (const part of Object.keys(PARTS) as PartName[]) {
      this.shows.push(choices(page, PARTS[part].name, PARTS[part].choices.map(([name]) => name), () => chosen(part), (i) => this.set(() => choose(part, i))));
    }
    this.shows.push(
      slider(page, 'Brightness', { ...percent, min: 0.5, max: 1.6 }, () => look.brightness, (v) => this.set(() => (look.brightness = v))),
      check(page, 'Fewer pixels when it gets slow', () => look.steady, (v) => this.set(() => (look.steady = v))),
      check(page, 'Show the frames per second', () => C.hud.fps, (v) => this.set(() => (C.hud.fps = v))),
    );
  }

  private fillSettings(): void {
    const page = this.pages.Settings;
    const { camera, hud, impact, sound } = C;
    const { hooks } = this;
    const heard = (name: SoundName, voice: boolean, change: () => void) => {
      this.set(change);
      const now = performance.now();
      if (now - this.sampled < SAMPLE) return;
      this.sampled = now;
      hooks.taste(name, voice);
    };
    const framed = (change: () => void) => {
      this.set(change);
      hooks.look();
    };
    this.shows.push(
      slider(page, 'Volume', percent, () => sound.volume, (v) => heard('swing-sword', false, () => (sound.volume = v))),
      slider(page, 'Music', { ...percent, max: 2 }, () => sound.music, (v) => {
        this.set(() => (sound.music = v));
        hooks.tune();
      }),
      slider(page, 'Effects', { ...percent, max: 1.5 }, () => sound.effects, (v) => heard('swing-sword', false, () => (sound.effects = v))),
      slider(page, 'Voices', { ...percent, max: 1.5 }, () => sound.voices, (v) => heard('voice-kick', true, () => (sound.voices = v))),
      slider(page, 'Field of view', { min: 50, max: 90, step: 1, says: (v) => `${v}°` }, () => camera.fov, (v) => framed(() => (camera.fov = v))),
      slider(page, 'Camera distance', { min: 3, max: 8, step: 0.1, says: (v) => `${v.toFixed(1)} m` }, () => camera.distance, (v) => framed(() => (camera.distance = v))),
      slider(page, 'Camera shake', { ...percent, max: 2 }, () => impact.shake / SHAKE, (v) => this.set(() => (impact.shake = v * SHAKE))),
      check(page, 'Show the HUD', () => hud.show, (v) => this.set(() => (hud.show = v))),
      slider(page, 'Size of the HUD', { ...percent, min: 0.6, max: 1.6 }, () => hud.size, (v) => this.set(() => (hud.size = v))),
    );
    this.shows.push(check(page, 'Optimize before you play', () => C.look.optimize, (v) => this.set(() => (C.look.optimize = v))));
    page.append(element('p', 'note', 'It takes a few seconds on the loading screen and helps prevent stutters.'));
    const actions = element('div', 'actions small');
    if (hooks.fill) actions.append(button('Full screen', hooks.fill));
    actions.append(button('Tuning panel', () => hooks.command('tuning')));
    page.append(actions);
  }

  private set(change: () => void): void {
    change();
    saveTuning();
    // One choice may light up another, as the quality does.
    this.refresh();
  }
}
