import { C } from '../config';
import type { Input } from '../core/input';
import { clamp } from '../core/math';
import { pageSize, spotOf } from '../core/screen';
import type { Tool } from '../core/touch';
import type { Character } from '../sim/character';
import { SPELLS } from '../sim/combat/shots';
import { stateOf } from './hud/spellState';
import { ORDER, drawWeapon } from './hud/weapons';
import { svg } from './svg';
import { Selector } from './spellFlick';
import { type Art, type Button, KNOB, LOOKS, type Look, NAMES, RING, SIGNS, SPELL_TINTS } from './touchArt';

/** The middle of a button counted from the lower right corner, and its size, on a phone 390 pixels high. */
interface Spot {
  x: number;
  y: number;
  size: number;
}

// Jump, strike and slide touch each other, so the thumb gets from one to the next without looking. What her left hand
// does is above them, and guard and lock stand to the left, because they come and go.
const SPOTS: Readonly<Record<Button, Spot>> = {
  jump: { x: 82, y: 84, size: 104 },
  strike: { x: 176, y: 150, size: 86 },
  slide: { x: 200, y: 54, size: 76 },
  fire: { x: 66, y: 194, size: 82 },
  aim: { x: 60, y: 274, size: 58 },
  spell: { x: 152, y: 236, size: 62 },
  guard: { x: 262, y: 108, size: 60 },
  lock: { x: 252, y: 182, size: 56 },
  hands: { x: 174, y: -38, size: 60 },
  daggers: { x: 107, y: -38, size: 60 },
  sword: { x: 40, y: -38, size: 60 },
};
/** Small ones at the top left, for things that are not done on the run. */
const TOOLS: readonly Tool[] = ['menu', 'gate', 'full'];
/** Size of the stick, and the radius of its ring as a share of that. */
const STICK = { x: 108, y: 96, size: 116 };
const RADIUS = 47 / 100;
/** The part of the glass where a thumb brings up the stick. */
const LEFT = 0.45;
/** Opponents further away than this many lock-on ranges leave the fight buttons away. */
const NEAR = 1.2;
/** A button loses its name after this many presses. */
const LEARNED = 3;

/** The largest `C.touch.size` that makes a difference on this page, for the slider in the menu. */
export function largestButtons(): number {
  const { width, height } = pageSize();
  return clamp(Math.floor((height / 390 / roomOf(width, height)) * 20 + 0.01) / 20, 0.6, 1.5);
}

const el = (tag: string, name: string, parent: Element) => {
  const e = document.createElement(tag);
  e.className = name;
  parent.append(e);
  return e;
};

/**
 * Pixels of the page for each pixel in the table above, for a page this wide and with this much height that is clear of notch and
 * home bar. Short pages get smaller buttons, or they would cover her in a fight. Larger than the height allows they would run into the weapons.
 */
const unitOf = (width: number, height: number) => Math.min(C.touch.size * roomOf(width, height), height / 390);
const roomOf = (width: number, height: number) => clamp(Math.min(height / 390, width / 844), 0.68, 1.15);

/** Draws one button and returns its picture. */
function picture(look: Look, parent: HTMLElement): SVGElement {
  parent.style.setProperty('--tint', look.tint);
  const image = svg('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' }, parent);
  const paint = (art: Art, on: Element) => art.forEach(([name, d]) => svg('path', { class: name, d }, on));
  if (look.sides) for (const transform of ['', 'scale(-1 1)']) paint(look.sides, svg('g', { transform }, image));
  paint(look.body, image);
  return image;
}

/** The controls on the glass: a stick for the left thumb, buttons for the right one. */
export class TouchControls {
  private readonly layer = document.createElement('div');
  private readonly stick: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly buttons = new Map<Button, HTMLElement>();
  private readonly signs = new Map<Button, SVGElement>();
  private readonly selector: Selector;
  private readonly gate: HTMLElement;
  private readonly presses = new Map<Button, number>();
  /** Fingers on the small buttons. */
  private readonly tools = new Map<number, Tool>();
  /** Seconds the gate button has been held, or -1. */
  private waiting = -1;
  private unit = 1;
  /** Height of the page without what the phone keeps for itself, 0 while the buttons are away. */
  private clear = 0;
  private readonly drawn = new Map<string, string>();

  constructor(
    parent: HTMLElement,
    private readonly input: Input,
    private readonly does: { gate(): void; lap(): void; menu(): void },
  ) {
    const { layer } = this;
    layer.id = 'touch';
    layer.innerHTML = `<svg class="paints" aria-hidden="true">
      <linearGradient id="gold" x2=".4" y2="1"><stop stop-color="#fff0bf"/><stop offset=".45" stop-color="#d3a24f"/><stop offset="1" stop-color="#7a4c1c"/></linearGradient>
      <linearGradient id="plume" x2="0" y2="1"><stop stop-color="#dfe9ff"/><stop offset="1" stop-color="#5a7fee"/></linearGradient>
      <linearGradient id="steel" x2=".3" y2="1"><stop stop-color="#f4f7ff"/><stop offset="1" stop-color="#8391b4"/></linearGradient>
    </svg>`;
    parent.append(layer);
    new ResizeObserver(([e]) => (this.clear = e.contentRect.height)).observe(el('div', 'clear', layer));

    this.stick = el('div', 'stick', layer);
    this.place(this.stick, STICK);
    picture(RING, this.stick);
    this.knob = el('div', 'knob', this.stick);
    picture(KNOB, this.knob);
    el('span', 'name', this.stick).textContent = 'Push further to sprint';

    for (const [name, spot] of Object.entries(SPOTS) as [Button, Spot][]) {
      const button = el('div', `button ${name}`, layer);
      button.dataset.does = name;
      button.setAttribute('role', 'button');
      this.place(button, spot);
      const look = LOOKS[name];
      const image = picture(look, button);
      if (look.ring) {
        svg('path', { class: 'track', d: look.ring }, image);
        svg('path', { class: 'ring', d: look.ring, pathLength: '1' }, image);
      }
      this.signs.set(name, svg('path', { class: 'sign', 'fill-rule': 'evenodd', transform: `scale(${name === 'jump' ? 1.9 : name === 'spell' ? 1.6 : 1.85})` }, image));
      el('span', 'name', button);
      this.buttons.set(name, button);
      if (name in SIGNS) this.sign(name, name as keyof typeof SIGNS);
    }
    for (const arms of ORDER) {
      const image = this.buttons.get(arms)!.querySelector('svg')!;
      image.querySelector('.sign')!.remove();
      drawWeapon(arms, svg('g', { transform: 'scale(1.35)' }, image));
    }
    // Last, because it opens over the other buttons.
    this.selector = new Selector(layer);
    this.place(this.selector.el, SPOTS.spell);

    const tools = el('div', 'tools', layer);
    for (const tool of TOOLS) {
      if (tool === 'full' && !canFill()) continue;
      const button = el('div', `tool ${tool}`, tools);
      button.dataset.tool = tool;
      button.setAttribute('role', 'button');
      button.setAttribute('aria-label', NAMES[tool]);
      svg('path', { d: SIGNS[tool], 'fill-rule': 'evenodd' }, svg('svg', { viewBox: '-20 -20 40 40', 'aria-hidden': 'true' }, button));
    }
    this.gate = tools.querySelector<HTMLElement>('.gate')!;
    this.listen();
  }

  private place(e: HTMLElement, { x, y, size }: Spot): void {
    e.style.setProperty('--x', String(x));
    e.style.setProperty('--y', String(Math.abs(y)));
    e.style.setProperty('--size', String(size));
    // The ones with a negative height hang from the top.
    e.classList.toggle('high', y < 0);
  }

  /** What the button does right now, in a picture and in a word. */
  private sign(button: Button, sign: keyof typeof SIGNS, name = NAMES[button]): void {
    this.set(`sign ${button}`, sign, () => {
      this.signs.get(button)!.setAttribute('d', SIGNS[sign]);
      const e = this.buttons.get(button)!;
      e.setAttribute('aria-label', name);
      e.querySelector('.name')!.textContent = name;
    });
  }

  /** Touches the page only when something changed. */
  private set(what: string, value: string, apply: () => void): void {
    if (this.drawn.get(what) === value) return;
    this.drawn.set(what, value);
    apply();
  }

  // Fingers

  private listen(): void {
    const { input, layer } = this;
    // The tuning panel and the menus handle their own fingers.
    const ours = (e: Event) => !(e.target instanceof Element && e.target.closest('.lil-gui, .pause-menu, #loading'));
    addEventListener('pointerdown', (e) => {
      if (!ours(e)) return;
      if (e.pointerType === 'mouse') {
        input.device = 'keys';
        return;
      }
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      // A pen would come again as a mouse.
      e.preventDefault();
      // The first touch on a computer only brings the buttons up.
      input.device = 'touch';
      if (document.pointerLockElement) {
        // While the mouse is captured, every finger is said to be where the mouse was.
        input.loosen();
        return;
      }
      const { x, y } = spotOf(e);
      const at = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-does], [data-tool]') : null;
      const tool = at?.dataset.tool as Tool | undefined;
      if (tool) {
        this.tools.set(e.pointerId, tool);
        if (tool === 'gate') this.waiting = 0;
        return;
      }
      const on = (at?.dataset.does ?? null) as Button | null;
      const { width, height } = pageSize();
      input.touch.down(e.pointerId, x, y, { on, left: x < width * LEFT, ring: STICK.size * RADIUS * this.unit, width, height });
      if (!on) return;
      const n = (this.presses.get(on) ?? 0) + 1;
      this.presses.set(on, n);
      if (n >= LEARNED) at!.classList.add('known');
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') return;
      const { x, y } = spotOf(e);
      input.touch.move(e.pointerId, x, y);
    });
    const lift = (e: PointerEvent, done: boolean) => {
      if (e.pointerType === 'mouse') return;
      // Touches are kept from the browser, so nobody else gives the game the keyboard of a tablet.
      if (done && ours(e) && !document.hasFocus()) document.querySelector<HTMLElement>('#view')?.focus({ preventScroll: true });
      input.touch.up(e.pointerId, !done);
      const tool = this.tools.get(e.pointerId);
      if (!tool) return;
      this.tools.delete(e.pointerId);
      if (tool === 'gate') {
        if (done && this.waiting >= 0) this.does.gate();
        this.waiting = -1;
      } else if (done && tool === 'menu') this.does.menu();
      else if (done) fill();
    };
    addEventListener('pointerup', (e) => lift(e, true));
    addEventListener('pointercancel', (e) => lift(e, false));
    // Without this a tap also arrives as a click of the mouse, and two of them zoom in.
    const still = (e: Event) => {
      if (ours(e) && e.cancelable) e.preventDefault();
    };
    document.addEventListener('touchstart', still, { passive: false });
    document.addEventListener('touchmove', still, { passive: false });
    layer.addEventListener('contextmenu', (e) => e.preventDefault());
    // Safari on iPhones and iPads has pinching of its own.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  // Drawing

  update(player: Character, dt: number): void {
    const { touch } = this.input;
    const { fight } = player;
    if (this.waiting >= 0 && (this.waiting += dt) >= C.pad.hold) {
      // Held long enough. Letting go does nothing any more.
      this.waiting = -1;
      this.does.lap();
    }
    this.set('hold', this.waiting < 0 ? '0' : Math.min(1, this.waiting / C.pad.hold).toFixed(2), () => this.gate.style.setProperty('--held', this.drawn.get('hold')!));

    const { width, height } = pageSize();
    this.unit = unitOf(width, this.clear || height);
    this.set('unit', this.unit.toFixed(3), () => this.layer.style.setProperty('--u', `${this.drawn.get('unit')}px`));
    this.set('solid', String(C.touch.solid), () => this.layer.style.setProperty('--solid', String(C.touch.solid)));
    this.set('names', String(C.touch.names), () => this.layer.classList.toggle('named', C.touch.names));

    const s = touch.stick;
    this.set('stick', s ? `${s.x.toFixed(1)} ${s.y.toFixed(1)}` : '', () => {
      this.stick.classList.toggle('active', !!s);
      // It stays where the thumb was, so the eye finds it again.
      if (s) {
        this.stick.style.left = `${s.x}px`;
        this.stick.style.top = `${s.y}px`;
      }
    });
    this.set('knob', s ? `translate(${s.dx.toFixed(1)}px, ${s.dy.toFixed(1)}px)` : '', () => (this.knob.style.transform = this.drawn.get('knob')!));
    const fast = touch.sprint && fight.target === null;
    this.set('sprint', String(fast), () => {
      this.stick.classList.toggle('fast', fast);
      if (fast) this.stick.classList.add('known');
    });

    for (const [name, button] of this.buttons) this.set(`down ${name}`, String(touch.pressing(name)), () => button.classList.toggle('down', touch.pressing(name)));

    const locked = fight.target !== null;
    const armed = fight.style === 'lock';
    const near = locked || fight.foes.some((f) => f.up && Math.hypot(f.pos.x - player.pos.x, f.pos.z - player.pos.z) < C.lock.range * NEAR);
    this.set('fight', String(armed && near), () => this.layer.classList.toggle('fight', armed && near));
    this.set('near', String(near), () => this.layer.classList.toggle('near', near));
    this.set('locked', String(locked), () => this.layer.classList.toggle('locked', locked));
    const { spell, charge, over, ready, waits } = stateOf(fight, false);
    const { aims } = this.input;
    this.set('aim', String(aims), () => this.buttons.get('aim')!.classList.toggle('raised', aims));
    this.set('gold', String(over >= 1), () => this.layer.classList.toggle('golden', over >= 1));
    this.set('waits', String(waits), () => this.layer.classList.toggle('waits', waits));
    this.sign('strike', fight.arms);
    // One shows what she fires, the other what a tap brings.
    const after = SPELLS[(SPELLS.indexOf(spell) + 1) % SPELLS.length];
    for (const [button, shown] of [['fire', spell], ['spell', after]] as const) {
      this.sign(button, shown);
      this.set(`tint ${button}`, shown, () => this.buttons.get(button)!.style.setProperty('--tint', SPELL_TINTS[shown]));
    }
    this.selector.update(touch.choice, spell);
    if (locked && armed && !fight.aiming.on) this.sign('slide', 'hop', 'Dodge');
    else this.sign('slide', 'slide');
    for (const arms of ORDER) this.set(`arms ${arms}`, String(fight.arms === arms), () => this.buttons.get(arms)!.classList.toggle('current', fight.arms === arms));
    this.fill('strike', player.state === 'charge' ? fight.charge : 0);
    // How far the bolt is charged, or how soon the next spell is ready. With nothing to wait for it is empty.
    this.fill('fire', charge > 0 ? charge : ready < 1 ? ready : 0);
  }

  /** How far the ring around a button is filled, 0 to 1. */
  private fill(button: Button, share: number): void {
    this.set(`ring ${button}`, share.toFixed(2), () => {
      const { style } = this.buttons.get(button)!.querySelector<SVGElement>('.ring')!;
      style.strokeDasharray = `${share.toFixed(3)} 2`;
      // Some browsers draw a dot for an empty dash.
      style.visibility = share > 0.01 ? 'visible' : 'hidden';
    });
  }
}

/**
 * Safari on an iPad leaves fullscreen when a finger flicks down, and no page can prevent it. The installed game on Android
 * fills the screen from the start, so there is nothing left to ask for. Read this while the game starts.
 */
export const canFill = () =>
  document.fullscreenEnabled === true && !('GestureEvent' in window && navigator.maxTouchPoints > 1) && !matchMedia('(display-mode: fullscreen)').matches;

/** Into fullscreen and back. In there a phone may also be told to stay sideways. */
export function fill(): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen().catch(() => {});
    return;
  }
  const turn = () => (screen.orientation as ScreenOrientation & { lock?: (way: string) => Promise<void> }).lock?.('landscape').catch(() => {});
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(turn, () => {});
}
