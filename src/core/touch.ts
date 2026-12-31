import { C } from '../config';
import type { Action } from './actions';
import { DEG, saturate } from './math';

/** Buttons on the glass that are no action of hers. */
export type Tool = 'gate' | 'tuning' | 'full';

/** Where a finger came down. */
export interface Landing {
  /** The button under it, if there is one. */
  on: Action | null;
  /** On the half where the stick comes up. */
  left: boolean;
  /** Radius of the stick's ring, and size of the page, in the same pixels as the finger. */
  ring: number;
  width: number;
  height: number;
}

/** What the spell button brings: a flick to the left, up or to the right. They lie as on the D-pad. */
const FLICKS = ['bolt', 'ember', 'ray'] as const;

/** The thumb on the spell button. */
export interface Choice {
  /** How far it is from where it landed, in pixels of the page. */
  dx: number;
  dy: number;
  /** It stayed long enough or moved far enough to see the three spells. */
  open: boolean;
  /** Which of them it points at: 0 to 2, or -1 while it is in the middle. */
  at: number;
}

interface Finger {
  role: 'stick' | 'look' | 'choice';
  action: Action | null;
  /** Where it landed, and where it was last. */
  from: { x: number; y: number };
  x: number;
  y: number;
  /** It moved far enough to turn the camera. */
  turning: boolean;
  /** Seconds on the glass. */
  age: number;
}

/** Pixels that stay free between the stick's farthest push and the edge of the glass. */
const EDGE = 8;
/** Once she sprints, the thumb may come back to this share of the ring before she stops. */
const KEEP = 0.8;
/** A flick goes on pointing at its spell until the thumb is back at this share of the way. */
const BACK = 0.6;
/** Further around than this from straight up is below the button (degrees). */
const UNDER = 150;

/**
 * What the thumbs want. The left one brings up a stick wherever it lands, and pushing it out past the
 * ring sprints. The right one presses buttons and turns the camera, also from a button it holds.
 * The spell button is the exception: a tap asks for the next spell, and a flick from it for one of the three.
 * Knows nothing about the page, so tests can play with it.
 */
export class Touch {
  /** The stick, length 0 to 1. Forward is positive. */
  x = 0;
  y = 0;
  sprint = false;
  /** Where the stick is and where its knob is pushed to, for drawing. Null while no thumb is on it. */
  stick: { x: number; y: number; dx: number; dy: number } | null = null;
  /** Null while no thumb is on the spell button. */
  choice: Choice | null = null;

  private readonly fingers = new Map<number, Finger>();
  private readonly fresh = new Set<Action>();
  private lookX = 0;
  private lookY = 0;
  private sinceJump = 99;
  private sinceSlide = 99;
  private ring = 1;
  private readonly page = { width: 1, height: 1 };

  /** Fingers on the glass right now. */
  get count(): number {
    return this.fingers.size;
  }

  down(id: number, x: number, y: number, at: Landing): void {
    this.up(id, true);
    const role = !at.on && at.left && !this.stick ? 'stick' : at.on === 'spell' && !this.choice ? 'choice' : 'look';
    this.fingers.set(id, { role, action: at.on, from: { x, y }, x, y, turning: !at.on, age: 0 });
    if (at.on) this.fresh.add(at.on);
    if (at.on === 'jump') this.sinceJump = 0;
    if (role === 'choice') this.choice = { dx: 0, dy: 0, open: false, at: -1 };
    if (role !== 'stick') return;
    this.ring = Math.max(1, at.ring);
    this.page.width = at.width;
    this.page.height = at.height;
    this.stick = { x, y, dx: 0, dy: 0 };
    this.push(x, y);
  }

  move(id: number, x: number, y: number): void {
    const f = this.fingers.get(id);
    if (!f) return;
    if (f.role === 'stick') this.push(x, y);
    else if (f.role === 'choice') this.point(x - f.from.x, y - f.from.y);
    else if (f.turning) {
      this.lookX += x - f.x;
      this.lookY += y - f.y;
    } else if (Math.hypot(x - f.from.x, y - f.from.y) > C.touch.slop) {
      // Pressing a button moves the thumb a little. That must not shake the camera.
      f.turning = true;
    }
    f.x = x;
    f.y = y;
  }

  /** `lost`: the phone took it away, so whatever it was about to do is off. */
  up(id: number, lost = false): void {
    const f = this.fingers.get(id);
    if (!f) return;
    this.fingers.delete(id);
    // Only a hold is a slide. A tap has to end at once, because it is a roll.
    if (f.action === 'slide' && f.age >= C.roll.tap && !this.pressing('slide')) this.sinceSlide = 0;
    if (f.role === 'choice') {
      const { open, at } = this.choice!;
      this.choice = null;
      if (lost) return;
      if (at >= 0) this.fresh.add(FLICKS[at]);
      else if (!open) this.fresh.add('nextSpell');
      return;
    }
    if (f.role === 'look') return;
    this.stick = null;
    this.x = this.y = 0;
    this.sprint = false;
  }

  /** The phone took the fingers away: a call, a notification, another app. */
  release(): void {
    for (const id of [...this.fingers.keys()]) this.up(id, true);
    this.sinceJump = this.sinceSlide = 99;
  }

  /** The thumb moved on the spell button. Below it there is nothing, so that is the way to change one's mind, like the middle. */
  private point(dx: number, dy: number): void {
    const c = this.choice!;
    c.dx = dx;
    c.dy = dy;
    // One that points at a spell already may come back a little.
    if (Math.hypot(dx, dy) < C.touch.flick * (c.at < 0 ? 1 : BACK)) {
      c.at = -1;
      return;
    }
    c.open = true;
    const up = Math.atan2(dx, -dy) / DEG;
    c.at = Math.abs(up) <= 45 ? 1 : Math.abs(up) > UNDER ? -1 : up < 0 ? 0 : 2;
  }

  private push(x: number, y: number): void {
    const s = this.stick!;
    const far = C.touch.sprint;
    // A thumb that lands close to the edge has less room to push. The way it has left counts as the whole way.
    const stretch = (d: number, room: number) => d * Math.max(1, (this.ring * far) / Math.max(12, room - EDGE));
    const dx = stretch(x - s.x, x < s.x ? s.x : this.page.width - s.x);
    const dy = stretch(y - s.y, y < s.y ? s.y : this.page.height - s.y);
    const d = Math.hypot(dx, dy) / this.ring;
    const { dead } = C.touch;
    const k = d > dead ? saturate((d - dead) / (1 - dead)) / d : 0;
    this.x = (dx / this.ring) * k;
    this.y = (-dy / this.ring) * k;
    this.sprint = d >= far * 0.98 || (this.sprint && d > KEEP);
    // The knob waits at the ring, or outside of it while she sprints.
    const shown = Math.min(d, this.sprint ? far : 1) / Math.max(d, 1e-6);
    s.dx = dx * shown;
    s.dy = dy * shown;
  }

  /** A finger is on this button. */
  pressing(action: Action): boolean {
    for (const f of this.fingers.values()) if (f.action === action) return true;
    return false;
  }

  /** How long a finger has been on this button (s). */
  age(action: Action): number {
    let most = 0;
    for (const f of this.fingers.values()) if (f.action === action) most = Math.max(most, f.age);
    return most;
  }

  held(action: Action): boolean {
    if (action === 'sprint') return this.sprint;
    if (this.pressing(action)) return true;
    // Thumbs tap. A tap jumps as high as she can, and a slide goes on while the thumb is on its way to strike.
    if (action === 'jump') return this.sinceJump < C.touch.tap;
    if (action === 'slide') return this.sinceSlide < C.touch.linger;
    return false;
  }

  hit(action: Action): boolean {
    return this.fresh.has(action);
  }

  /** How far the camera was dragged since the last call, in pixels. */
  drag(): { x: number; y: number } {
    const by = { x: this.lookX, y: this.lookY };
    this.lookX = this.lookY = 0;
    return by;
  }

  /** A thumb rests on the right half, so the camera is the player's. */
  get resting(): boolean {
    for (const f of this.fingers.values()) if (f.role === 'look' && !f.action) return true;
    return false;
  }

  /** Call once per frame, after everything was read. */
  next(dt: number): void {
    this.fresh.clear();
    this.sinceJump += dt;
    this.sinceSlide += dt;
    for (const f of this.fingers.values()) {
      f.age += dt;
      if (f.role === 'choice' && f.age >= C.touch.open) this.choice!.open = true;
    }
  }
}
