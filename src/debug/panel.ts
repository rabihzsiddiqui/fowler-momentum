import GUI, { type Controller } from 'lil-gui';
import { C, applyChanges, changed, entries, resetConfig } from '../config';
import { followFingers } from './sideways';

const STORE = 'kestrel.tuning';
const TITLES: Record<string, string> = {
  pad: 'Controller',
  touch: 'Phone and tablet',
  hud: 'HUD',
  momentum: 'Momentum attacks',
  weight: 'Weight in attacks',
  knee: 'Momentum: running knee',
  ram: 'Momentum: ram',
  wheel: 'Momentum: wheel kick',
  spring: 'Momentum: handspring',
  slideKick: 'Momentum: sliding kick',
  flyKick: 'Momentum: flying kick',
  wallKick: 'Momentum: kick off a wall',
  heelDrop: 'Momentum: heel drop',
  rollCut: 'Knives: out of a roll',
  slideCut: 'Knives: in a slide',
  wallCut: 'Knives: off a wall run',
  swordRollCut: 'Sword: out of a roll',
  swordSlideCut: 'Sword: out of a slide',
  swordWallCut: 'Sword: off a wall run',
  head: 'Head in a run',
};
/** swordThrust becomes Sword thrust. */
const titled = (group: string) => group[0].toUpperCase() + group.slice(1).replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);

export interface PanelHooks {
  view: Record<string, boolean | number>;
  /** The maps to choose from by name, and the one she is on. */
  maps: { names: string[]; now: string; go: (name: string) => void };
  actions: Record<string, () => void>;
}

/** Sliders for every value in config.ts, built from its table. Changes are kept in this browser. */
export class DebugPanel {
  readonly gui: GUI;
  private readonly places: GUI;
  private readonly map: Controller;
  private readonly chosen = { map: '' };

  constructor(hooks: PanelHooks) {
    this.gui = new GUI({ title: 'Tuning  ( ` )', width: 330 }).close();
    // Buttons and switches give the keyboard back to the game. Only text fields keep it.
    this.gui.domElement.addEventListener('click', () => {
      const e = document.activeElement;
      if (e instanceof HTMLElement && this.gui.domElement.contains(e) && !(e instanceof HTMLInputElement && /text|number/.test(e.type))) e.blur();
    });
    followFingers(this.gui);
    try {
      applyChanges(JSON.parse(localStorage.getItem(STORE) ?? '{}'));
    } catch {
      /* no saved tuning */
    }

    this.chosen.map = hooks.maps.now;
    this.map = this.gui.add(this.chosen, 'map', hooks.maps.names).name('Map  ( M )').onFinishChange((name: string) => hooks.maps.go(name));
    this.places = this.gui.addFolder('Go to').close();

    const view = this.gui.addFolder('View and time').close();
    for (const [key, value] of Object.entries(hooks.view)) {
      if (typeof value === 'number') view.add(hooks.view, key, 0, 1, 0.01);
      else view.add(hooks.view, key);
    }
    for (const [name, fn] of Object.entries(hooks.actions)) view.add({ fn }, 'fn').name(name);

    const live = C as unknown as Record<string, Record<string, number | boolean>>;
    const folders = new Map<string, GUI>();
    for (const e of entries()) {
      let folder = folders.get(e.group);
      if (!folder) {
        folder = this.gui.addFolder(TITLES[e.group] ?? titled(e.group)).close();
        folders.set(e.group, folder);
      }
      const ctl = typeof e.initial === 'boolean' ? folder.add(live[e.group], e.key) : folder.add(live[e.group], e.key, e.min, e.max, e.step);
      ctl.name(e.label).onChange(() => this.save());
    }

    const file = this.gui.addFolder('Save').close();
    file.add({ copy: () => void navigator.clipboard?.writeText(JSON.stringify(changed(), null, 2)) }, 'copy').name('Copy changed values');
    file.add(
      {
        reset: () => {
          resetConfig();
          this.save();
          this.gui.controllersRecursive().forEach((c) => c.updateDisplay());
        },
      },
      'reset',
    ).name('Back to defaults');
  }

  private save(): void {
    try {
      localStorage.setItem(STORE, JSON.stringify(changed()));
    } catch {
      /* storage can be blocked, the sliders still work */
    }
  }

  /** Another map, with places of its own to go to. */
  moved(map: string, places: { name: string; go: () => void }[]): void {
    this.chosen.map = map;
    this.map.updateDisplay();
    for (const c of [...this.places.controllers]) c.destroy();
    for (const p of places) this.places.add({ go: p.go }, 'go').name(p.name);
  }

  get open(): boolean {
    return !this.gui._closed;
  }

  toggle(): void {
    this.gui.open(this.gui._closed);
    // An open panel needs the mouse.
    if (!this.gui._closed) document.exitPointerLock?.();
  }
}
