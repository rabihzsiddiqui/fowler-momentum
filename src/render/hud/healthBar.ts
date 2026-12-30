import { C } from '../../config';
import { n, svg } from '../svg';

/** Pixels from the middle of the emblem to both ends of the bar. */
const FROM = 30;
const TO = 336;
const THICK = 15;
/** The bar begins behind the emblem. */
const ROOT = -0.05;
/** From here on it narrows. */
const TAPER = 0.94;
/** Of the whole bar in a second. */
const GHOST = 0.7;
const HEAL = 1.6;

/** A point on the bar. `t` runs from the emblem at 0 to the tip at 1, `out` is the distance above the middle line. */
const at = (t: number, out: number) => `${n(FROM + (TO - FROM) * t)} ${n(-out)}`;

/** Half its thickness, which narrows to a point at the tip. */
const half = (t: number, extra: number) => Math.max(0, (THICK / 2) * Math.min(1, 0.12 + (0.88 * (1 - t)) / (1 - TAPER)) + extra);

/** The part of the bar between two places. */
function band(from: number, to: number, extra = 0): string {
  // It only changes its thickness close to the tip.
  const ts = [from, ...[TAPER, 0.99, 1].filter((t) => t > from && t < to), to];
  return `M${[...ts.map((t) => at(t, half(t, extra))), ...ts.reverse().map((t) => at(t, -half(t, extra)))].join('L')}Z`;
}

/** Feathers that lie on the bar and point away from the emblem. */
const crest = [[-0.02, 0.24, 19], [-0.025, 0.16, 27], [-0.03, 0.09, 34]]
  .map(([from, to, up]) => `M${at(from, 8)}Q${at(from + 0.015, up)} ${at(to, up - 4)}Q${at(from + (to - from) * 0.68, up - 9)} ${at(from + 0.035, 8)}Z`)
  .join('');

/** Kestrel's head from the side, from Peak Fowler: neck, face and hair, from back to front. An outline in the colour behind it sets each part apart. */
const HEAD = [
  'M-3 6.5H3.4V12H-4C-3.2 10.4-3 8.6-3 6.5Z',
  'M2-4H7.8C7.7-1.6 7.8-.2 8.3 .9L9.7 3.1 8.4 3.9 8.8 5 8.3 5.9C8.5 7.4 7.8 8.5 6.4 8.5L2 7.4Z',
  'M8.6-3C8.4-8.4 4.4-11.8-.6-11.8C-5-11.8-8-9-8.7-5C-9.4-3.4-10.6-2.4-12-1.8C-10.6-1-9.4-1-8.3-1.3C-8.7.6-9.7 2.2-11.2 3.4C-8.9 3.3-7.2 2.5-6 1.3C-5.7 3.4-4.9 5.5-3.5 7.3L-2.3 5-.5 8 .6 5.4C1.2 7.9 2.3 10 4.1 11.8C5 7.4 5.2 2.2 4.2-3.2C5.6-4.2 7.2-4 8.6-3Z',
];

/** Her health at the top left: a straight gilded bar that empties from the tip towards the gem with her silhouette. */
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
    const image = svg('svg', { viewBox: '-43 -45 405 90' }, this.el);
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
    path('gilt', 'M0-44Q9-12 42 0Q9 12 0 44Q-9 12-42 0Q-9-12 0-44Z');
    path('gilt', 'M0-34L34 0 0 34-34 0Z');
    path('gem', 'M0-28.500L28.500 0 0 28.500-28.500 0Z');
    path('facet', 'M0-28.500L28.500 0H-28.500Z');
    const head = svg('g', { class: 'head', transform: 'translate(1.500 .5) scale(1.36)' }, image);
    for (const d of HEAD) svg('path', { d }, head);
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
