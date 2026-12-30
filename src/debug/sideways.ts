import type GUI from 'lil-gui';
import { clamp } from '../core/math';
import { spotOf, turned } from '../core/screen';

/** What this needs of a slider's controller. */
interface Slider {
  $slider?: HTMLElement;
  _min: number;
  _max: number;
  _snapClampSetValue(value: number): void;
}
/** Pixels a finger moves before it is clear whether it slides or scrolls. */
const START = 6;

/**
 * Browsers slide and scroll along the phone's own sides. While the page lies on its side, this moves
 * the panel's sliders and scrolls its list along the sides of the page.
 */
export function followFingers(gui: GUI): void {
  const root = gui.domElement;
  const list = gui.$children;
  let finger: { id: number; x: number; y: number; top: number; slider: Slider | null; way: 'slide' | 'scroll' | null } | null = null;

  root.addEventListener('pointerdown', (e) => {
    if (finger || !turned() || e.pointerType === 'mouse') return;
    const bar = (e.target as Element).closest('.lil-slider');
    const slider = bar && (gui.controllersRecursive() as unknown as Slider[]).find((c) => c.$slider === bar);
    finger = { id: e.pointerId, ...spotOf(e), top: list.scrollTop, slider: slider || null, way: null };
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger?.id) return;
    const { x, y } = spotOf(e);
    const [dx, dy] = [Math.abs(x - finger.x), Math.abs(y - finger.y)];
    if (!finger.way && Math.max(dx, dy) > START) finger.way = finger.slider && dx > dy ? 'slide' : 'scroll';
    if (finger.way === 'scroll') list.scrollTop = finger.top + finger.y - y;
    if (finger.way !== 'slide') return;
    const { $slider, _min, _max } = finger.slider!;
    // The left end of a slider on the page is its upper end on the phone.
    const { top, height } = $slider!.getBoundingClientRect();
    finger.slider!._snapClampSetValue(_min + clamp((x - top) / Math.max(1, height), 0, 1) * (_max - _min));
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    addEventListener(type, (e) => {
      if (e.pointerId === finger?.id) finger = null;
    });
  }
  // The slider would also move by itself, along the wrong side.
  root.addEventListener('touchstart', (e) => {
    if (turned() && (e.target as Element).closest('.lil-slider')) e.stopPropagation();
  }, true);
}
