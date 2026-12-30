import { C } from '../../config';
import type { Arms } from '../../sim/combat/strikes';
import { svg } from '../svg';
import { type Marks, Tab } from './marks';
import { ORDER, WEAPONS, drawWeapon } from './weapons';

/** Between the middles of two frames. */
const STEP = 82;
const SIZE = 34;

/** What she can take in her hands, side by side at the bottom right. The one she holds stands out. */
export class WeaponRack {
  private readonly el = document.createElement('div');
  private readonly slots: { arms: Arms; root: SVGGElement; tab: Tab }[];
  private readonly spark: SVGPathElement;
  private readonly name = document.createElement('strong');
  private readonly kind = document.createElement('span');
  private marks: Marks | null = null;
  private drawn = '';

  constructor(parent: HTMLElement) {
    this.el.className = 'weapons';
    parent.append(this.el);
    const label = document.createElement('div');
    label.append(this.name, this.kind);
    this.el.append(label);
    const image = svg('svg', { viewBox: `-50 -62 ${STEP * 2 + 100} 118` }, this.el);
    // A single link to her hands, a double one between the two shapes of the same weapon.
    svg('path', { class: 'edges', d: `M${SIZE - 10} 0Q${STEP / 2}-4 ${STEP - SIZE + 10} 0Q${STEP / 2} 4 ${SIZE - 10} 0Z` }, image);
    const bridge = (y: number) => `M${STEP + SIZE - 14} ${y * 0.4}Q${STEP * 1.5} ${y * 2.4} ${STEP * 2 - SIZE + 14} ${y * 0.4}Q${STEP * 1.5} ${y * 1.3} ${STEP + SIZE - 14} ${y * 0.4}Z`;
    svg('path', { class: 'edges', d: bridge(-5) + bridge(5) }, image);
    this.slots = ORDER.map((arms, i) => {
      const root = svg('g', { class: `slot ${arms}` }, svg('g', { transform: `translate(${i * STEP} 0)` }, image));
      const diamond = (name: string, r: number) => svg('path', { class: name, d: `M0${-r}L${r} 0 0 ${r}${-r} 0Z` }, root);
      diamond('plate', SIZE);
      diamond('well', SIZE - 5);
      drawWeapon(arms, root);
      return { arms, root, tab: new Tab(root, 0, -SIZE - 3) };
    });
    this.spark = svg('path', { class: 'spark', d: 'M0-9L5 0 0 9-5 0Z' }, image);
  }

  label(marks: Marks): void {
    this.marks = marks;
    this.drawn = '';
  }

  /** The two knives become the sword, or the sword falls apart again. A light crosses over between them. */
  change(from: Arms, to: Arms): void {
    this.spark.classList.remove('fuse', 'split');
    if (from === 'hands' || to === 'hands') return;
    // As long as it takes in her hands.
    this.spark.style.animationDuration = `${C.weapons.fuse}s`;
    void this.spark.getBoundingClientRect();
    this.spark.classList.add(to === 'sword' ? 'fuse' : 'split');
  }

  /** `blade` is the weapon she had last, which is what the key for blades draws while she is unarmed. */
  update(arms: Arms, blade: Arms): void {
    const now = `${arms} ${blade}`;
    if (now === this.drawn) return;
    this.drawn = now;
    const next = arms === 'hands' ? blade : arms === 'daggers' ? 'sword' : 'daggers';
    for (const slot of this.slots) {
      slot.root.classList.toggle('current', slot.arms === arms);
      slot.tab.show(slot.arms === arms ? null : slot.arms === 'hands' ? this.marks!.hands : slot.arms === next ? this.marks!.blade : null);
    }
    this.name.textContent = WEAPONS[arms].name;
    this.kind.textContent = WEAPONS[arms].kind;
  }
}
