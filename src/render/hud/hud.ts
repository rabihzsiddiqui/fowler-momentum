import { C } from '../../config';
import type { Device } from '../../core/actions';
import type { PadBrand } from '../../core/pad';
import type { Character } from '../../sim/character';
import type { SimEvent } from '../../sim/events';
import { HealthBar } from './healthBar';
import { marksOf } from './marks';
import { SpellSelect } from './spellSelect';
import { WeaponRack } from './weaponRack';
import { mixPaints } from './weapons';

/**
 * What is drawn over the game while playing: health at the top left, spells at the bottom left, weapons
 * at the bottom right. On a phone the buttons on the glass are the spells and the weapons.
 */
export class Hud {
  private readonly el = document.createElement('div');
  private readonly health: HealthBar;
  private readonly spells: SpellSelect;
  private readonly weapons: WeaponRack;
  /** She cast in the air, which she can do once before she lands. */
  private spent = false;
  private marked = '';
  private size = 0;

  constructor(parent: HTMLElement) {
    this.el.id = 'hud';
    mixPaints(parent);
    parent.append(this.el);
    this.health = new HealthBar(this.el);
    this.spells = new SpellSelect(this.el);
    this.weapons = new WeaponRack(this.el);
  }

  set visible(v: boolean) {
    this.el.hidden = !v;
  }

  handle(e: SimEvent, c: Character): void {
    if (e.type === 'cast') {
      this.spent = !c.ground.on;
      this.spells.flash();
    } else if (e.type === 'style') this.weapons.change(e.from, e.arms);
    else if (e.type === 'hurt') this.health.strike();
  }

  update({ fight, ground }: Character, device: Device, brand: PadBrand, dt: number): void {
    const marked = `${device} ${brand}`;
    if (marked !== this.marked) {
      this.marked = marked;
      const marks = marksOf(device, brand);
      this.spells.arrange(device, marks);
      this.weapons.label(marks);
    }
    if (C.hud.size !== this.size) {
      this.size = C.hud.size;
      this.el.style.setProperty('--size', String(this.size));
    }
    if (ground.on) this.spent = false;
    this.health.update(Math.max(0, fight.health) / C.kestrel.health, dt);
    this.spells.update(fight.spell, fight.cast ? Math.min(1, fight.cast.time / C.cast.time) : 1, this.spent && !fight.cast);
    this.weapons.update(fight.arms, fight.weapon);
  }
}
