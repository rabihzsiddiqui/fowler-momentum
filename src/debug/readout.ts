import type { Character } from '../sim/character';

/** Small text readout for tuning. */
export class Readout {
  private readonly el = document.createElement('pre');
  private frames = 0;
  private clock = 0;
  private fps = 0;

  constructor(parent: HTMLElement) {
    this.el.className = 'readout';
    parent.append(this.el);
  }

  set visible(v: boolean) {
    this.el.style.display = v ? '' : 'none';
  }

  /** `keys`: the player is on the keyboard, so the keys for the fight styles are worth a word. */
  update(c: Character, dt: number, extra = '', keys = true): void {
    this.frames++;
    this.clock += dt;
    if (this.clock > 0.5) {
      this.fps = Math.round(this.frames / this.clock);
      this.frames = this.clock = 0;
    }
    this.el.textContent =
      `${String(this.fps).padStart(3)} fps\n` +
      `state   ${c.state}  ${c.time.toFixed(2)}\n` +
      `speed   ${c.speed.toFixed(1)} m/s\n` +
      `rise    ${c.vel.y.toFixed(1)} m/s\n` +
      `landing ${c.landing.kind} ${c.landing.fall.toFixed(1)} m\n` +
      `fight   ${c.fight.style === 'lock' ? `${c.fight.weapon} and lock-on${keys ? '  (X other weapon, Tab bare hands)' : ''}` : `bare hands and feet${keys ? '  (Tab)' : ''}`}\n` +
      (c.fight.blow ? `blow    ${c.fight.blow.times.toFixed(1)}x at ${c.fight.blow.speed.toFixed(1)} m/s, ${Math.round(c.fight.blow.damage)} damage\n` : '') +
      `spell   ${c.fight.spell}${extra}`;
  }
}
