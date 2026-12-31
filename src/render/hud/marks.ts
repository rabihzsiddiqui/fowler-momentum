import type { Device } from '../../core/actions';
import type { PadBrand } from '../../core/pad';
import { svg } from '../svg';

/** What is printed on a key or button: a few letters, or a shape. */
export interface Mark {
  text?: string;
  shape?: string;
}
export interface Marks {
  spells: readonly [Mark, Mark, Mark];
  cast: Mark;
  /** Fires while she aims, and without aiming. */
  fire: Mark;
  loose: Mark;
  /** Puts the weapon away. */
  hands: Mark;
  /** Daggers or sword. */
  blade: Mark;
}

// The D-pad. With a shaft, because △ is a button on some controllers.
const LEFT = { shape: 'M-6.500 0L0-5.500V-2H6V2H0V5.500Z' };
const UP = { shape: 'M0-6.500L5.500 0H2V6H-2V0H-5.500Z' };
const RIGHT = { shape: 'M6.500 0L0-5.500V-2H-6V2H0V5.500Z' };
const DOWN = { shape: 'M0 6.500L5.500 0H2V-6H-2V0H-5.500Z' };

/** A mouse with its left button lit. */
const MOUSE = { shape: 'M0-9.500C4.500-9.500 6.500-6.500 6.500-3V3C6.500 7 4 9.500 0 9.500C-4 9.500-6.500 7-6.500 3V-.5H0ZM1.200-7.800V-1.800H4.900V-3C4.900-5.600 3.700-7.400 1.200-7.800Z' };

const KEYS: Marks = { spells: [{ text: '1' }, { text: '2' }, { text: '3' }], cast: { text: 'E' }, fire: MOUSE, loose: { text: 'V' }, hands: { text: 'Tab' }, blade: { text: 'X' } };
const pad = (cast: string, fire: string, hands: string): Marks => ({ spells: [LEFT, UP, RIGHT], cast: { text: cast }, fire: { text: fire }, loose: { text: fire }, hands: { text: hands }, blade: DOWN });
const PADS: Readonly<Record<PadBrand, Marks>> = { xbox: pad('LT', 'RT', 'View'), playstation: pad('L2', 'R2', 'Share'), nintendo: pad('ZL', 'ZR', '−') };

export const marksOf = (device: Device, brand: PadBrand): Marks => (device === 'pad' ? PADS[brand] : KEYS);

/** A small plate that says which key or button leads here. */
export class Tab {
  private readonly el: SVGGElement;
  private readonly plate: SVGPathElement;
  private readonly shape: SVGPathElement;
  private readonly text: SVGTextElement;

  constructor(parent: Element, x: number, y: number) {
    this.el = svg('g', { class: 'tab', transform: `translate(${x} ${y})` }, parent);
    this.plate = svg('path', {}, this.el);
    this.shape = svg('path', { class: 'key', transform: 'scale(.72)' }, this.el);
    this.text = svg('text', { class: 'key', y: 4.4 }, this.el);
  }

  show(mark: Mark | null): void {
    this.el.style.display = mark ? '' : 'none';
    if (!mark) return;
    const { text = '', shape = '' } = mark;
    this.text.textContent = text;
    this.shape.setAttribute('d', shape);
    // One letter fits into a diamond. Words stretch it.
    const w = Math.max(0, text.length - 1) * 2.9;
    this.plate.setAttribute('d', `M${-w}-9.500H${w}L${w + 9.5} 0 ${w} 9.500H${-w}L${-w - 9.5} 0Z`);
  }
}
