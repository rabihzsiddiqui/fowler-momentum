import type { Device } from '../../core/actions';
import { type Binds, type Deed, binds } from '../../core/bindings';
import { nameOf } from '../../core/keycaps';
import type { PadBrand } from '../../core/pad';
import { svg } from '../svg';

/** What is printed on a key or button: a few letters, or a shape. */
export interface Mark {
  text?: string;
  shape?: string;
}
export interface Marks {
  spells: readonly [Mark, Mark, Mark];
  /** They are laid out like a D-pad, because that is where they are. */
  cross: boolean;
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

/** The middle button is the wheel, and the right one is lit on the other side. */
const RIGHT_BUTTON = { shape: 'M0-9.500C-4.500-9.500-6.500-6.500-6.500-3V3C-6.500 7-4 9.500 0 9.500C4 9.500 6.500 7 6.500 3V-.5H0ZM-1.200-7.800V-1.800H-4.900V-3C-4.900-5.600-3.700-7.400-1.200-7.800Z' };
const SHAPES: Readonly<Record<string, Mark>> = {
  Pad12: UP, Pad13: DOWN, Pad14: LEFT, Pad15: RIGHT, ArrowUp: UP, ArrowDown: DOWN, ArrowLeft: LEFT, ArrowRight: RIGHT, WheelUp: UP, WheelDown: DOWN,
  Mouse0: MOUSE, Mouse2: RIGHT_BUTTON,
};
/** Names that are too long for a plate. */
const SHORT: Readonly<Record<string, string>> = { Pad10: 'LS', Pad11: 'RS', Mouse1: 'M3', Backspace: 'Back' };

function markOf(code: string, brand: PadBrand): Mark {
  if (!code) return { text: '?' };
  if (SHAPES[code]) return SHAPES[code];
  const name = (brand !== 'playstation' && SHORT[code]) || nameOf(code, brand).replace(/^(Num|Button|Mouse) /, '');
  return { text: name.length > 6 ? name.slice(0, 5) : name };
}

/** The spells are on the left, upper and right arm of the D-pad, where they are drawn around one. */
const crossed = (pad: Binds) => pad.bolt.includes('Pad14') && pad.ember.includes('Pad12') && pad.ray.includes('Pad15');

export function marksOf(device: Device, brand: PadBrand): Marks {
  const kit = device === 'pad' ? 'pad' : 'keys';
  const mark = (deed: Deed) => markOf(binds[kit][deed].find(Boolean) ?? '', brand);
  return {
    spells: [mark('bolt'), mark('ember'), mark('ray')], cross: kit === 'pad' && crossed(binds.pad),
    cast: mark('cast'),
    // The one that strikes fires too, and is the easier one to find.
    fire: kit === 'keys' && binds.keys.strike.some(Boolean) ? mark('strike') : mark('fire'),
    loose: mark('fire'),
    hands: mark('style'), blade: mark('weapon'),
  };
}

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
