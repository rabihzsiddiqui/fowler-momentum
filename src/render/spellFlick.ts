import { C } from '../config';
import { clamp } from '../core/math';
import type { Choice } from '../core/touch';
import { SPELLS, type SpellKind } from '../sim/combat/shots';
import { n, svg } from './svg';
import { GEM, KNOB, SIGNS, SPELL_NAMES, SPELL_TINTS } from './touchArt';

/** Its half, in the units of its own picture. The button it opens from is 62 of them wide. */
const SPAN = 138;
/** From the middle to a spell. */
const REACH = 78;
/** Left, up and right, as on the D-pad of a controller. */
const PLACES = [[-REACH, 0], [0, -REACH], [REACH, 0]] as const;
/** The knob under the thumb goes this far. */
const PUSH = 24;

/** What opens around the spell button while it is held: the three spells, and the thumb flicks towards one. */
export class Selector {
  readonly el = document.createElement('div');
  private readonly spots: SVGGElement[];
  private readonly arms: SVGElement[];
  private readonly knob: SVGElement;
  private open = false;
  private at = -1;
  private held = '';
  private pushed = '';

  constructor(parent: HTMLElement) {
    const { el } = this;
    el.className = 'selector';
    parent.append(el);
    const image = svg('svg', { viewBox: `${-SPAN} ${-SPAN} ${SPAN * 2} ${SPAN * 2}`, 'aria-hidden': 'true' }, el);
    svg('path', { class: 'veil', d: `M${-SPAN} 0A${SPAN} ${SPAN} 0 0 1 ${SPAN} 0C${SPAN} 66 60 66 0 66C-60 66 ${-SPAN} 66 ${-SPAN} 0Z` }, image);
    // A tapered blade from the middle to each of them.
    this.arms = PLACES.map((_, i) => svg('path', { class: 'arm', d: 'M-5-14L0-44 5-14Z', transform: `rotate(${(i - 1) * 90})` }, image));
    this.knob = svg('g', {}, image);
    this.knob.style.setProperty('--tint', KNOB.tint);
    const cap = svg('g', { transform: 'scale(.34)' }, this.knob);
    for (const [name, d] of KNOB.body) svg('path', { class: name, d }, cap);
    this.spots = SPELLS.map((spell, i) => {
      const spot = svg('g', { class: `spot ${spell}`, transform: `translate(${PLACES[i][0]} ${PLACES[i][1]})` }, image);
      const gem = svg('g', { class: 'gem' }, spot);
      gem.style.setProperty('--tint', SPELL_TINTS[spell]);
      const setting = svg('g', { transform: 'scale(.6)' }, gem);
      for (const [name, d] of GEM) svg('path', { class: name, d }, setting);
      svg('path', { class: 'sign', d: SIGNS[spell], 'fill-rule': 'evenodd', transform: 'scale(1.1)' }, gem);
      svg('text', { class: 'word', y: i === 1 ? -49 : 49 }, spot).textContent = SPELL_NAMES[spell];
      return spot;
    });
  }

  /** `now` is the spell she has. */
  update(choice: Choice | null, now: SpellKind): void {
    const open = choice?.open === true;
    // On its way out it still shows what was picked.
    const at = open ? choice.at : this.at;
    if (at !== this.at) {
      this.at = at;
      this.spots.forEach((spot, i) => spot.classList.toggle('picked', i === at));
      this.arms.forEach((arm, i) => arm.classList.toggle('lit', i === at));
      if (at >= 0 && C.touch.buzz > 0) navigator.vibrate?.(Math.round(C.touch.buzz * 14));
    }
    if (open !== this.open) {
      this.open = open;
      this.el.classList.toggle('open', open);
      this.el.parentElement!.classList.toggle('choosing', open);
    }
    if (now !== this.held) {
      this.held = now;
      this.spots.forEach((spot, i) => spot.classList.toggle('current', SPELLS[i] === now));
    }
    if (!open) return;
    const far = Math.hypot(choice.dx, choice.dy);
    const k = far > 0 ? clamp(far, 0, PUSH) / far : 0;
    const pushed = `translate(${n(choice.dx * k)} ${n(choice.dy * k)})`;
    if (pushed !== this.pushed) this.knob.setAttribute('transform', (this.pushed = pushed));
  }
}
