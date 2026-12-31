import { nameOf, padIndex } from '../core/keycaps';
import type { PadBrand } from '../core/pad';
import { svg } from '../render/svg';

const COLOURS: Readonly<Record<PadBrand, readonly string[]>> = {
  xbox: ['#8fd16a', '#f0716c', '#6ea8ff', '#f3cf55'],
  playstation: ['#9db8ff', '#ff8d8d', '#f0a3d6', '#7fe0c0'],
  nintendo: ['#ece6da', '#ece6da', '#ece6da', '#ece6da'],
};
/** What is printed on PlayStation's buttons. */
const SHAPES = ['M-5-5L5 5M5-5L-5 5', 'M0-5.5A5.5 5.5 0 1 1 0 5.5A5.5 5.5 0 1 1 0-5.5Z', 'M-5-5H5V5H-5Z', 'M0-6L5.8 4.4H-5.8Z'];
/** For up, down, left and right: the arrow, and where on the D-pad it is. */
const ARROWS = [['M0-5L5 3.5H-5Z', 0, -7.4], ['M0 5L5-3.5H-5Z', 0, 7.4], ['M-5 0L3.5-5V5Z', -7.4, 0], ['M5 0L-3.5-5V5Z', 7.4, 0]] as const;

/** A key or button as it looks, for use in text. */
export function keycap(code: string, brand: PadBrand): HTMLElement {
  const cap = document.createElement('kbd');
  const b = padIndex(code);
  const name = nameOf(code, brand);
  const arrow = ARROWS[b - 12];
  if (Number.isNaN(b) || (b > 3 && !arrow)) {
    if (!Number.isNaN(b)) cap.className = 'pad-button';
    cap.textContent = name;
    return cap;
  }
  cap.className = 'drawn';
  cap.setAttribute('role', 'img');
  cap.setAttribute('aria-label', name);
  const image = svg('svg', { viewBox: '-13 -13 26 26', 'aria-hidden': 'true' }, cap);
  if (arrow) {
    svg('path', { class: 'cross', d: 'M-4-12H4V-4H12V4H4V12H-4V4H-12V-4H-4Z' }, image);
    svg('path', { class: 'point', d: arrow[0], transform: `translate(${arrow[1]} ${arrow[2]}) scale(.8)` }, image);
    return cap;
  }
  cap.style.setProperty('--button', COLOURS[brand][b]);
  svg('circle', { class: 'face', r: 11.8 }, image);
  if (brand === 'playstation') svg('path', { class: 'shape', d: SHAPES[b] }, image);
  else svg('text', { y: 5.2 }, image).textContent = name;
  return cap;
}
