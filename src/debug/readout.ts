import type { Character } from '../sim/character';
import { WEAPONS } from '../render/hud/weapons';

/** Frames per second, and all the numbers for tuning when somebody wants them. */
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

  update(c: Character, dt: number, all: boolean, extra = ''): void {
    this.frames++;
    this.clock += dt;
    if (this.clock > 0.5) {
      this.fps = Math.round(this.frames / this.clock);
      this.frames = this.clock = 0;
    }
    this.el.classList.toggle('all', all);
    const { blow, spell, arms } = c.fight;
    const text = !all
      ? `${this.fps} fps`
      : `${String(this.fps).padStart(3)} fps\n` +
        `state   ${c.state}  ${c.time.toFixed(2)}\n` +
        `speed   ${c.speed.toFixed(1)} m/s\n` +
        `rise    ${c.vel.y.toFixed(1)} m/s\n` +
        `landing ${c.landing.kind} ${c.landing.fall.toFixed(1)} m\n` +
        `fight   ${WEAPONS[arms].name}\n` +
        (blow ? `blow    ${blow.times.toFixed(1)}x at ${blow.speed.toFixed(1)} m/s, ${Math.round(blow.damage)} damage\n` : '') +
        `spell   ${spell}${extra}`;
    if (this.el.textContent !== text) this.el.textContent = text;
  }
}
