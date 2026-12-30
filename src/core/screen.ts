import { C } from '../config';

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
