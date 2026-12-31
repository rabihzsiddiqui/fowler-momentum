import type { Device } from '../../core/actions';
import { SPELLS, type SpellKind } from '../../sim/combat/shots';
import { n, svg } from '../svg';
import { SIGNS } from '../touchArt';
import { type Marks, Tab } from './marks';

const NAMES: Readonly<Record<SpellKind, string>> = { bolt: 'Bolt', ember: 'Ember', ray: 'Ray' };
const SOCKET = 23;
const RING = 2 * Math.PI * SOCKET;

/** Between two keys that are side by side. */
const STEP = 72;
/** From the middle of the D-pad to the spell on each of its arms. */
const REACH = 59;

/**
 * Where the spells are: in the order of bolt, ember, ray, exactly as the fingers find them. 1 2 3 lie in a
 * row. On the D-pad they are left, up and right.
 */
export const PLACES = {
  keys: { box: '-108 -62 216 118', at: [[-STEP, 0], [0, 0], [STEP, 0]] },
  pad: { box: '-98 -104 196 150', at: [[-REACH, 0], [0, -REACH], [REACH, 0]] },
} as const;

/** One arm of the D-pad, pointing up, and the arrow on it. */
const ARM = 'M-8-7.500V-24Q-8-27-5-27H5Q8-27 8-24V-7.500L0 0Z';
const ARROW = 'M0-22L4.500-15H-4.500Z';
/** The turn of the arms for left, up, right and down. The last one changes the weapon, so no spell sits there. */
const ARMS = [-90, 0, 90, 180];

/** The three spells of Peak Fowler, laid out like the keys or buttons that bring them. The chosen one stands out. */
export class SpellSelect {
  private readonly el = document.createElement('div');
  private readonly image: SVGSVGElement;
  private readonly spots: { place: SVGGElement; root: SVGGElement; ring: SVGElement; tab: Tab }[];
  private readonly arms: SVGGElement[];
  private readonly key: Tab;
  private readonly how = document.createElement('i');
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
      svg('circle', { class: 'plate', r: SOCKET + 3.5 }, root);
      svg('circle', { class: 'well', r: SOCKET }, root);
      const ring = svg('circle', { class: 'ring', r: SOCKET, 'stroke-dasharray': n(RING), transform: 'rotate(-90)' }, root);
      svg('path', { class: 'glyph', d: SIGNS[spell], 'fill-rule': 'evenodd' }, root);
      return { place, root, ring, tab: new Tab(root, 0, -31) };
    });

    const label = document.createElement('div');
    const how = document.createElement('span');
    const key = svg('svg', { viewBox: '-11 -11 22 22', class: 'cast' }, how);
    this.key = new Tab(key, 0, 0);
    how.append(this.how);
    label.append(this.name, how);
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

  /** A spell leaves her hand. */
  flash(): void {
    this.el.classList.remove('flash');
    void this.el.offsetWidth;
    this.el.classList.add('flash');
  }

  /**
   * `ready` runs from 0 to 1 while she cannot cast the next one yet, or while a bolt charges. `spent`: she used up the one
   * cast of this jump. While she aims, the line below the name says how to fire.
   */
  update(spell: SpellKind, ready: number, spent: boolean, aiming: boolean): void {
    const now = `${spell} ${ready.toFixed(2)} ${spent} ${aiming}`;
    if (now === this.drawn || !this.marks) return;
    this.drawn = now;
    this.key.show(aiming ? this.marks.fire : this.marks.cast);
    this.how.textContent = !aiming ? 'Cast, hold to aim' : spell === 'bolt' ? 'Fire, hold to charge' : 'Fire';
    this.el.classList.toggle('aiming', aiming);
    const chosen = SPELLS.indexOf(spell);
    this.spots.forEach(({ root, ring }, i) => {
      root.classList.toggle('current', i === chosen);
      ring.setAttribute('stroke-dashoffset', n(i === chosen ? RING * (1 - ready) : 0));
    });
    this.arms.forEach((arm, i) => arm.classList.toggle('lit', i === chosen));
    this.el.classList.toggle('spent', spent);
    this.el.dataset.spell = spell;
    this.name.textContent = NAMES[spell];
  }
}
