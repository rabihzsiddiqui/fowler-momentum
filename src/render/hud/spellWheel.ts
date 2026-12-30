import { SPELLS, type SpellKind } from '../../sim/combat/shots';
import { n, svg } from '../svg';
import { SIGNS } from '../touchArt';
import { type Marks, Tab } from './marks';

const NAMES: Readonly<Record<SpellKind, string>> = { bolt: 'Bolt', ember: 'Ember', ray: 'Ray' };
/** From the middle to each corner. */
const REACH = 60;
const SOCKET = 23;
const RING = 2 * Math.PI * SOCKET;

const at = (degrees: number, distance: number) => `${n(Math.cos((degrees * Math.PI) / 180) * distance)} ${n(Math.sin((degrees * Math.PI) / 180) * distance)}`;

/** A tapered blade along one side of the triangle, bowed outwards a little. */
const edge = (from: number) => `M${at(from + 21, 51)}Q${at(from + 60, 44)} ${at(from + 99, 51)}Q${at(from + 60, 34)} ${at(from + 21, 51)}Z`;

/** Peak Fowler's triangle with a spell on every corner. It turns to bring the one in use to the right, next to its name. */
export class SpellWheel {
  private readonly el = document.createElement('div');
  private readonly wheel: SVGGElement;
  private readonly sockets: { root: SVGGElement; upright: SVGGElement; ring: SVGElement; tab: Tab }[];
  private readonly heart: SVGGElement;
  private readonly cast: Tab;
  private readonly name = document.createElement('strong');
  private turn = 0;
  private corner = 0;
  private drawn = '';

  constructor(parent: HTMLElement) {
    this.el.className = 'spells';
    parent.append(this.el);
    const image = svg('svg', { viewBox: '-100 -100 200 200' }, this.el);
    this.wheel = svg('g', { class: 'wheel' }, image);
    svg('path', { class: 'edges', d: [0, 120, 240].map(edge).join('') }, this.wheel);
    this.sockets = SPELLS.map((spell, i) => {
      const upright = svg('g', { class: 'upright' }, svg('g', { transform: `translate(${at(i * 120, REACH)})` }, this.wheel));
      const root = svg('g', { class: `socket ${spell}` }, upright);
      svg('circle', { class: 'plate', r: SOCKET + 3.5 }, root);
      svg('circle', { class: 'well', r: SOCKET }, root);
      const ring = svg('circle', { class: 'ring', r: SOCKET, 'stroke-dasharray': n(RING), transform: 'rotate(-90)' }, root);
      svg('path', { class: 'glyph', d: SIGNS[spell], 'fill-rule': 'evenodd' }, root);
      return { root, upright, ring, tab: new Tab(root, 0, -31) };
    });
    this.heart = svg('g', { class: 'heart' }, image);
    svg('path', { class: 'plate', d: 'M0-20L20 0 0 20-20 0Z' }, this.heart);
    this.cast = new Tab(this.heart, 0, 0);
    svg('path', { class: 'pointer', d: 'M99 0L92-6 94 0 92 6Z' }, image);
    this.el.append(this.name);
  }

  label(marks: Marks): void {
    this.sockets.forEach(({ tab }, i) => tab.show(marks.spells[i]));
    this.cast.show(marks.cast);
  }

  /** A spell leaves her hand. */
  flash(): void {
    this.heart.classList.remove('flash');
    void this.heart.getBoundingClientRect();
    this.heart.classList.add('flash');
  }

  /** `ready` runs from 0 to 1 while she cannot cast the next one yet. `spent`: she used up the one cast of this jump. */
  update(spell: SpellKind, ready: number, spent: boolean): void {
    const now = `${spell} ${ready.toFixed(2)} ${spent}`;
    if (now === this.drawn) return;
    this.drawn = now;
    const corner = SPELLS.indexOf(spell);
    // Always the short way round.
    this.turn -= (((corner - this.corner + 4) % 3) - 1) * 120;
    this.corner = corner;
    this.wheel.style.transform = `rotate(${this.turn}deg)`;
    this.sockets.forEach(({ root, upright, ring }, i) => {
      upright.style.transform = `rotate(${-this.turn}deg)`;
      root.classList.toggle('current', i === corner);
      ring.setAttribute('stroke-dashoffset', n(i === corner ? RING * (1 - ready) : 0));
    });
    this.el.classList.toggle('spent', spent);
    this.el.dataset.spell = spell;
    this.name.textContent = NAMES[spell];
  }
}
