import { C } from '../config';
import { clamp } from './math';

// The game is played sideways, like Peak Fowler. Browsers rarely let a page turn the screen (iPhones
// never do, Android only in fullscreen), so on a phone that is held upright src/style.css lays the page
// on its side: its top is along the right edge of the phone. What the browser says about fingers still
// counts from the phone's own corner, so read it through `spotOf`.

const media = (query: string) => (typeof matchMedia === 'undefined' ? { matches: false } : matchMedia(query));

/** The main way to point at things is a finger: a phone or a tablet. */
const coarse = media('(pointer: coarse)');
const upright = media('(max-aspect-ratio: 9/10) and (pointer: coarse)');

export const handheld = (): boolean => coarse.matches;

/** The device itself is held sideways. A narrow page on it, such as a panel next to a chat, is fine as it is. */
function wide(): boolean {
  const type = typeof screen === 'undefined' ? undefined : screen.orientation?.type;
  return type ? type.startsWith('landscape') : Math.abs((globalThis as { orientation?: number }).orientation ?? 0) === 90;
}

/** The page may lie on its side when it is narrow. */
export const mayTurn = (): boolean => C.touch.sideways && !wide();

/** Whether the page lies on its side right now. */
export const turned = (): boolean => upright.matches && mayTurn();

/** How large the page is, in CSS pixels. */
export function pageSize(): { width: number; height: number } {
  return turned() ? { width: innerHeight, height: innerWidth } : { width: innerWidth, height: innerHeight };
}

/** Where on the page a finger is. */
export function spotOf(e: { clientX: number; clientY: number }): { x: number; y: number } {
  return turned() ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
}

/** Where on the page something is, and how large. */
export function boxOf(thing: Element): DOMRect {
  const box = thing.getBoundingClientRect();
  return turned() ? new DOMRect(box.top, innerWidth - box.right, box.height, box.width) : box;
}

/** Width of the gem on a slider, which stops with its edge at either end. */
const GEM = 24;

/**
 * Browsers slide and scroll along the phone's own sides. While the page lies on its side, this moves the sliders of `root`
 * and scrolls whatever in it is marked with the class `scrolls`. The tuning panel has its own in src/debug/sideways.ts.
 */
export function slideAndScroll(root: HTMLElement): void {
  let finger: { id: number; move(spot: { x: number; y: number }): void } | null = null;
  const sliderAt = (e: Event) => (turned() ? (e.target as Element).closest<HTMLInputElement>('input[type=range]') : null);

  root.addEventListener('pointerdown', (e) => {
    if (finger || !turned() || e.pointerType === 'mouse') return;
    const slider = sliderAt(e);
    const list = (e.target as Element).closest<HTMLElement>('.scrolls');
    if (slider) {
      const [min, max] = [Number(slider.min), Number(slider.max)];
      const move = ({ x }: { x: number }) => {
        const { left, width } = boxOf(slider);
        const before = slider.value;
        slider.value = String(min + clamp((x - left - GEM / 2) / (width - GEM), 0, 1) * (max - min));
        if (slider.value !== before) slider.dispatchEvent(new Event('input', { bubbles: true }));
      };
      finger = { id: e.pointerId, move };
      move(spotOf(e));
    } else if (list && list.scrollHeight > list.clientHeight) {
      const { scrollTop } = list;
      const { y } = spotOf(e);
      finger = { id: e.pointerId, move: (spot) => (list.scrollTop = scrollTop + y - spot.y) };
    }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId === finger?.id) finger.move(spotOf(e));
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    addEventListener(type, (e) => {
      if (e.pointerId === finger?.id) finger = null;
    });
  }
  // Keeps the browser from moving the slider as well.
  root.addEventListener('touchstart', (e) => {
    if (sliderAt(e)) e.preventDefault();
  }, { passive: false });
  // After a stroke that it takes for a scroll of its own, it would swallow the next tap.
  root.addEventListener('touchmove', (e) => {
    if (finger && e.cancelable) e.preventDefault();
  }, { passive: false });
}
