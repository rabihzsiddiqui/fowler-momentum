import { C } from '../../config';
import { n, svg } from '../svg';

/** Pixels from the middle of the emblem to both ends of the bar. */
const FROM = 24;
const TO = 330;
const THICK = 15;
const STEPS = 40;
/** The bar begins behind the emblem. */
const ROOT = -0.05;
/** Of the whole bar in a second. */
const GHOST = 0.7;
const HEAL = 1.6;

/** A point on the bar. `t` runs from the emblem at 0 to the tip at 1, `out` is the distance above the middle line. */
function at(t: number, out: number): string {
  // Bowed like the leading edge of a wing: up to the wrist, then level out to the tip.
  const line = (s: number) => -8 * Math.sin(Math.min(1, Math.max(0, s)) ** 0.8 * Math.PI);
  const slope = (line(t + 0.01) - line(t - 0.01)) / (0.02 * (TO - FROM));
  const k = 1 / Math.hypot(1, slope);
  return `${n(FROM + (TO - FROM) * t + slope * k * out)} ${n(line(t) + 3 - k * out)}`;
}

/** Half its thickness, which narrows to a point at the tip. */
const half = (t: number, extra: number) => (THICK / 2) * Math.min(1, (1 - t) * 7 + 0.12) + extra;

/** The part of the bar between two places. */
function band(from: number, to: number, extra = 0): string {
  const ts = Array.from({ length: STEPS + 1 }, (_, i) => from + ((to - from) * i) / STEPS);
  return `M${[...ts.map((t) => at(t, half(t, extra))), ...ts.reverse().map((t) => at(t, -half(t, extra)))].join('L')}Z`;
}

/** Feathers that lie on the bar and point away from the emblem. */
const crest = [[0.045, 0.27, 19], [0.035, 0.19, 27], [0.02, 0.115, 34]]
  .map(([from, to, up]) => `M${at(from, 8)}Q${at(from + 0.015, up)} ${at(to, up - 4)}Q${at(to * 0.72, up - 9)} ${at(from + 0.035, 8)}Z`)
  .join('');

/** Kestrel's raised wing, as in Peak Fowler. */
const WING = 'M11.4-11.2C4-11.6-4.6-9-8.4-1.6C-9.8 1.2-10.4 5-11.4 9.4C-8.8 8.2-6.8 6.6-5.4 4.6C-5.8 6.8-6.2 8.4-7 10.4C-3.4 9.2-1 6.8.2 3.8C.2 5.4 0 6.8-.6 8.6C2.8 6.8 4.6 4.2 5 .8C5.4 1.8 5.4 2.8 5.2 4C9.4-.2 11-5 11.4-11.2ZM8-8.4C6.6-4.4 3-1.6-2-1.2C-4.4-1-6-.2-7 1.2C-5.6-4.6.4-8 8-8.4Z';

/** Her health at the top left: a gilded wing that empties from the tip towards the gem she wears. */
export class HealthBar {
  private readonly el = document.createElement('div');
  private readonly fill: SVGPathElement;
  private readonly shine: SVGPathElement;
  private readonly lost: SVGPathElement;
  private shown = 1;
  /** Lost health stays pale for a moment, so a blow can be read. */
  private ghost = 1;
  private wait = 0;
  private drawn = '';

  constructor(parent: HTMLElement) {
    this.el.className = 'health';
    this.el.setAttribute('role', 'meter');
    this.el.setAttribute('aria-label', 'Health');
    parent.append(this.el);
    const image = svg('svg', { viewBox: '-34 -36 390 72' }, this.el);
    const path = (name: string, d = '') => svg('path', { class: name, d }, image);
    path('gilt', crest);
    path('gilt', band(ROOT, 1.012, 4.2));
    path('trough', band(ROOT, 1, 1.4));
    this.lost = path('lost');
    this.fill = path('fill');
    this.shine = path('shine');
    for (const t of [0.25, 0.5, 0.75]) path('notch', `M${at(t, THICK / 2 + 3)}L${at(t, -THICK / 2 - 3)}`);
    path('gilt', `M${at(0.972, 0)}L${at(1.01, 9)} ${at(1.062, 0)} ${at(1.01, -9)}Z`);
    // The star of her weapons' guards, with the gem in it.
    path('gilt', 'M0-35Q7-9 33 0Q7 9 0 35Q-7 9-33 0Q-7-9 0-35Z');
    path('gilt', 'M0-26L26 0 0 26-26 0Z');
    path('gem', 'M0-20.500L20.500 0 0 20.500-20.500 0Z');
    path('facet', 'M0-20.500L20.500 0H-20.500Z');
    svg('path', { class: 'wing', d: WING, 'fill-rule': 'evenodd', transform: 'translate(.5 .5) scale(.92)' }, image);
  }

  /** A blow landed. */
  strike(): void {
    this.el.classList.remove('struck');
    // Starts the same animation again.
    void this.el.offsetWidth;
    this.el.classList.add('struck');
  }

  update(health: number, dt: number): void {
    // Lost health goes at once. Healing flows back in.
    if (health < this.shown) {
      this.shown = health;
      this.wait = C.hud.ghost;
    } else this.shown = Math.min(health, this.shown + dt * HEAL);
    this.wait -= dt;
    if (this.wait <= 0) this.ghost -= dt * GHOST;
    this.ghost = Math.max(this.ghost, this.shown);
    const now = `${this.shown.toFixed(3)} ${this.ghost.toFixed(3)}`;
    if (now === this.drawn) return;
    this.drawn = now;
    const full = this.shown;
    this.fill.setAttribute('d', full > 0 ? band(ROOT, full) : '');
    this.shine.setAttribute('d', full > 0 ? band(ROOT, full * 0.985, -5) : '');
    this.lost.setAttribute('d', this.ghost > full ? band(full, this.ghost) : '');
    this.el.classList.toggle('low', health <= C.hud.low);
    this.el.setAttribute('aria-valuenow', String(Math.round(health * 100)));
  }
}
