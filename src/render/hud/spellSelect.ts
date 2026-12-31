import type { Device } from '../../core/actions';
import { SPELLS, type SpellKind } from '../../sim/combat/shots';
import { n, svg } from '../svg';
import { SIGNS } from '../touchArt';
import { type Marks, Tab } from './marks';
import { type SpellState, lineOf } from './spellState';

const NAMES: Readonly<Record<SpellKind, string>> = { bolt: 'Bolt', ember: 'Ember', ray: 'Ray' };
const SOCKET = 23;
const RING = 2 * Math.PI * SOCKET;

/** Between two keys that are side by side. */
const STEP = 72;
/** From the middle of the D-pad to the spell on each of its arms. The chosen one, which is larger, keeps clear of it too. */
const REACH = 53;

/**
 * Where the spells are: in the order of bolt, ember, ray, exactly as the fingers find them. 1 2 3 lie in a
 * row. On the D-pad they are left, up and right.
 */
export const PLACES = {
  keys: { box: '-108 -62 216 118', at: [[-STEP, 0], [0, 0], [STEP, 0]] },
  pad: { box: '-76 -76 152 102', at: [[-REACH, 0], [0, -REACH], [REACH, 0]] },
} as const;

/** One arm of the D-pad, pointing up, and the arrow on it. */
const ARM = 'M-6.500-6V-18.500Q-6.500-21-4-21H4Q6.500-21 6.500-18.500V-6L0 0Z';
const ARROW = 'M0-17.500L3.700-11.500H-3.700Z';
/** The turn of the arms for left, up, right and down. The last one changes the weapon, so no spell sits there. */
const ARMS = [-90, 0, 90, 180];

/** The three spells of Peak Fowler, laid out like the keys or buttons that bring them. The chosen one stands out. */
export class SpellSelect {
  private readonly el = document.createElement('div');
  private readonly image: SVGSVGElement;
  private readonly spots: { place: SVGGElement; root: SVGGElement; ring: SVGElement; tab: Tab }[];
  /** Fills with gold on top of the ring of the bolt once that is full. */
  private readonly gilding: SVGElement;
  private readonly arms: SVGGElement[];
  /** Up to two keys below the name, and what they do. */
  private readonly hints: { el: HTMLElement; key: Tab; text: HTMLElement }[];
  private marks: Marks | null = null;
  private readonly name = document.createElement('strong');
  private drawn = '';

  constructor(parent: HTMLElement) {
    this.el.className = 'spells';
    parent.append(this.el);
    this.image = svg('svg', {}, this.el);
    // The same thin blades that link the weapons.
    const link = (x: number) => `M${x + 20} 0Q${x + STEP / 2}-4 ${x + STEP - 20} 0Q${x + STEP / 2} 4 ${x + 20} 0Z`;
    svg('path', { class: 'edges row', d: link(-STEP) + link(0) }, this.image);
    const cross = svg('g', { class: 'cross' }, this.image);
    this.arms = ARMS.map((turn) => {
      const arm = svg('g', { transform: `rotate(${turn})` }, cross);
      svg('path', { class: 'arm', d: ARM }, arm);
      svg('path', { class: 'arrow', d: ARROW }, arm);
      return arm;
    });
    this.spots = SPELLS.map((spell) => {
      const place = svg('g', {}, this.image);
      const root = svg('g', { class: `socket ${spell}` }, place);
      // Its light on what is around it, and the ring that flies off as one leaves her hand.
      const light = svg('radialGradient', { id: `light-${spell}` }, root);
      for (const [offset, opacity] of [[0.5, 0.85], [0.72, 0.32], [1, 0]]) svg('stop', { offset, 'stop-opacity': opacity }, light);
      svg('circle', { class: 'halo', r: SOCKET * 1.65, fill: `url(#light-${spell})` }, root);
      svg('circle', { class: 'burst', r: SOCKET + 3 }, root);
      svg('circle', { class: 'plate', r: SOCKET + 3.5 }, root);
      svg('circle', { class: 'well', r: SOCKET }, root);
      svg('circle', { class: 'track', r: SOCKET }, root);
      const ring = svg('circle', { class: 'ring', r: SOCKET, 'stroke-dasharray': n(RING), transform: 'rotate(-90)' }, root);
      svg('path', { class: 'glyph', d: SIGNS[spell], 'fill-rule': 'evenodd' }, root);
      return { place, root, ring, tab: new Tab(root, 0, -31) };
    });

    const { root } = this.spots[SPELLS.indexOf('bolt')];
    this.gilding = svg('circle', { class: 'ring gilding', r: SOCKET, 'stroke-dasharray': n(RING), transform: 'rotate(-90)' }, root);
    root.insertBefore(this.gilding, root.querySelector('.glyph'));

    const label = document.createElement('div');
    const line = document.createElement('span');
    this.hints = [0, 1].map(() => {
      const el = document.createElement('b');
      const key = new Tab(svg('svg', { viewBox: '-11 -11 22 22', class: 'cast' }, el), 0, 0);
      const text = document.createElement('i');
      el.append(text);
      line.append(el);
      return { el, key, text };
    });
    label.append(this.name, line);
    this.el.append(label);
  }

  arrange(device: Device, marks: Marks): void {
    const layout = device === 'pad' ? 'pad' : 'keys';
    const { box, at } = PLACES[layout];
    this.el.dataset.layout = layout;
    this.image.setAttribute('viewBox', box);
    this.spots.forEach(({ place, tab }, i) => {
      place.setAttribute('transform', `translate(${at[i][0]} ${at[i][1]})`);
      // The arrows on the cross say it already.
      tab.show(layout === 'pad' ? null : marks.spells[i]);
    });
    this.marks = marks;
    this.drawn = '';
  }

  /** A spell leaves her hand. The more is in it, the further its light flies. */
  flash(charge: number, gold: boolean): void {
    const { classList, style } = this.el;
    classList.remove('flash');
    void this.el.offsetWidth;
    style.setProperty('--far', n(gold ? 1 : 0.4 + 0.4 * charge));
    classList.toggle('golden', gold);
    classList.add('flash');
  }

  update(state: SpellState): void {
    const { spell, ready, spent, aiming, charge, over, waits } = state;
    const now = `${spell} ${ready.toFixed(2)} ${charge.toFixed(2)} ${over.toFixed(2)} ${spent} ${aiming} ${waits}`;
    if (now === this.drawn || !this.marks) return;
    this.drawn = now;
    const { marks, el } = this;
    const line = lineOf(state);
    this.hints.forEach((hint, i) => {
      const what = line[i];
      hint.el.hidden = !what;
      if (!what) return;
      hint.key.show(marks[what.key]);
      hint.text.textContent = what.text;
    });
    const chosen = SPELLS.indexOf(spell);
    const full = charge > 0 ? charge : ready;
    this.spots.forEach(({ root, ring }, i) => {
      root.classList.toggle('current', i === chosen);
      ring.setAttribute('stroke-dashoffset', n(i === chosen ? RING * (1 - full) : 0));
    });
    this.gilding.setAttribute('stroke-dashoffset', n(RING * (1 - over)));
    this.gilding.style.display = over > 0 ? '' : 'none';
    this.arms.forEach((arm, i) => arm.classList.toggle('lit', i === chosen));
    el.style.setProperty('--charge', n(charge));
    el.classList.toggle('aiming', aiming);
    el.classList.toggle('charging', charge > 0);
    el.classList.toggle('gold', over >= 1);
    el.classList.toggle('waits', waits);
    el.classList.toggle('spent', spent);
    el.dataset.spell = spell;
    this.name.textContent = NAMES[spell];
  }
}
