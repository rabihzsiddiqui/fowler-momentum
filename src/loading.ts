// The screen over everything else, from before the code has arrived until the game can be played, and again when the map
// changes. It is part of index.html, so that it is there first.

const screen = document.querySelector<HTMLElement>('#loading')!;
const state = screen.querySelector<HTMLElement>('.state')!;
const tip = screen.querySelector<HTMLElement>('.tip')!;
const enter = screen.querySelector<HTMLButtonElement>('button')!;
const root = document.documentElement;

const TIPS = [
  'Dark walls with blue runes are there to run along. Jump from one to the next.',
  'Speed makes every blow heavier, so strike on the run.',
  'Roll right before you land from a height, and you keep your speed.',
  'In a run, tap for a roll and hold for a slide.',
  'Hold a bolt past its full charge, and it turns gold.',
  'Jump again in the air, and her cape becomes wings for one beat.',
  'Janahayn means two wings. It is the two knives of Janah, joined into one sword.',
  'Pale stone is safe to run on. Gold edges can be grabbed.',
  'Every map keeps a best lap of its own.',
  'Every key and button can be changed in the menu.',
  'You can play with a controller too. Connect it and press any button.',
  'On a phone, hold the spell button and flick towards the spell you want.',
  'Going back to the last gate does not stop the clock.',
  'A target stays in the picture, so you can circle around it.',
  'Bare hands hit with your whole body: try to strike while you run, slide or fly.',
];
/** A new tip after this long (ms). */
const READ = 6000;
let shown = Math.floor(Math.random() * TIPS.length);
let turning = 0;

function nextTip(): void {
  clearTimeout(turning);
  shown = (shown + 1) % TIPS.length;
  tip.textContent = TIPS[shown];
  tip.classList.remove('fresh');
  // So that the same animation starts again.
  void tip.offsetWidth;
  tip.classList.add('fresh');
  turning = window.setTimeout(nextTip, READ);
}
screen.addEventListener('click', (e) => (e.target as Element).closest('button') || nextTip());

/** Fills the wing and says what is going on. `share` runs from 0 to 1. */
export function showLoading(share: number, text: string): void {
  screen.style.setProperty('--loaded', share.toFixed(3));
  screen.setAttribute('aria-valuenow', String(Math.round(share * 100)));
  if (state.textContent !== text) state.textContent = text;
}

/** Resolves once what was shown last is in the picture. What comes next may hold up the page for a while. */
export const drawn = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

/** Brings the screen back while the game is already there. */
export async function coverAgain(text: string): Promise<void> {
  root.classList.add('loading');
  screen.classList.remove('done', 'ready');
  showLoading(0.15, text);
  nextTip();
  // As long as it takes to appear.
  await new Promise((done) => setTimeout(done, 260));
  await drawn();
}

/** Fades it away. */
export function uncover(): void {
  clearTimeout(turning);
  screen.classList.add('done');
  screen.classList.remove('ready');
  root.classList.remove('loading');
}

/**
 * Offers the way in and waits for a click on it. Browsers only allow sound and the capture of the mouse after a click, so
 * the game begins with both.
 */
export function waitToEnter(): Promise<void> {
  showLoading(1, 'Ready');
  screen.classList.add('ready');
  enter.focus({ preventScroll: true });
  return new Promise((entered) => enter.addEventListener('click', () => entered(), { once: true }));
}

/** A button of the controller does the same as the click. */
export function pressEnter(): void {
  if (screen.classList.contains('ready')) enter.click();
}

export function failLoading(error: unknown): void {
  clearTimeout(turning);
  screen.classList.add('failed');
  state.textContent = 'The game could not start';
  tip.textContent = `${error instanceof Error ? error.message : String(error)}. Reload the page to try again.`;
}

nextTip();
