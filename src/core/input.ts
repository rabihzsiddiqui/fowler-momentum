import { Vector3 } from 'three';
import { C } from '../config';
import type { Intent } from '../sim/intent';
import { type Action, COMMANDS, type Command, type Device } from './actions';
import { type Deed, binds, deedOf, keyCode, wheelCode } from './bindings';
import { DEG, angleTo, clamp, damp, smoothstep } from './math';
import { MouseFilter } from './mouse';
import { Pad } from './pad';
import { handheld } from './screen';
import { Touch } from './touch';

/** How far the camera looks down when nobody has moved it. */
const LEVEL = 0.22;
/** The camera takes this long to get behind her when it is asked to (s). */
const BEHIND = 0.45;
/** The mouse arrow hides again after this long while a controller is in use (s). */
const ARROW = 2;

/** Keys that say nothing about whether somebody plays on the keyboard. The one for the volume does not either. */
const ASIDE: ReadonlySet<Deed> = new Set(['map', 'help', 'tuning', 'menu']);
/** The mouse can be taken again this long after Esc let it go (ms). */
const AGAIN = 1300;
const SPELL_ACTIONS = ['bolt', 'ember', 'ray'] as const;
const ARMS = ['hands', 'daggers', 'sword'] as const;
/** A trackpad sends many small steps for one stroke. The wheel turns one spell further at most this often (ms). */
const NOTCH = 120;

/** Keyboard, mouse, controller and touch, merged into one intent. */
export class Input {
  yaw = 0;
  pitch = LEVEL;
  /** Seconds since the player moved the camera. */
  lookIdle = 99;
  /** What the player used last. */
  device: Device = handheld() ? 'touch' : 'keys';
  readonly pad = new Pad();
  readonly touch = new Touch();
  readonly rawMove = new Vector3();
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly element: HTMLElement;
  /** The player wants something of the game: the menu, the last gate and so on. */
  onCommand: ((command: Command) => void) | null = null;
  /** A button on the gamepad went down. */
  onPad: (() => void) | null = null;
  /** The browser took the mouse back, which Esc makes it do. */
  onLoose: (() => void) | null = null;
  /** The mouse was asked for and is not coming. */
  onRefused: (() => void) | null = null;
  /** A menu is open, so keys and buttons belong to it. */
  private asleep = false;
  /** The mouse is let go on purpose. */
  private letting = false;

  constructor(element: HTMLElement) {
    this.element = element;
    addEventListener('keydown', (e) => {
      if (this.asleep || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const code = keyCode(e.code);
      const deed = deedOf(binds.keys, code);
      // Ctrl and a letter are for the browser.
      if (['Space', 'Tab', 'AltLeft'].includes(code) || (deed && !e.ctrlKey && !e.metaKey)) e.preventDefault();
      if (e.repeat) return;
      if (deed && !ASIDE.has(deed)) this.device = 'keys';
      this.held.add(code);
      this.pressed.add(code);
    });
    // Caught on the way down, because the tuning panel keeps key events to itself.
    addEventListener('keyup', (e) => this.held.delete(keyCode(e.code)), true);
    addEventListener('blur', () => {
      this.held.clear();
      this.touch.release();
    });
    document.addEventListener('visibilitychange', () => document.hidden && this.touch.release());
    document.addEventListener('pointerlockchange', () => {
      const own = this.letting;
      this.letting = false;
      if (!this.locked) return own ? undefined : this.onLoose?.();
      this.free = false;
      // It came while a menu was opening.
      if (this.asleep) this.loosen();
    });
    element.addEventListener('mousedown', (e) => {
      if (this.asleep) return;
      this.device = 'keys';
      if (document.pointerLockElement !== element) {
        this.capture(C.camera.raw);
        this.dragging = true;
        if (!this.free) return;
      }
      this.held.add(`Mouse${e.button}`);
      this.pressed.add(`Mouse${e.button}`);
    });
    addEventListener('mouseup', (e) => {
      this.dragging = false;
      this.held.delete(`Mouse${e.button}`);
    });
    element.addEventListener('contextmenu', (e) => e.preventDefault());
    let notch = -NOTCH;
    element.addEventListener(
      'wheel',
      (e) => {
        // With Ctrl it changes the size of the page.
        if (e.ctrlKey) return;
        e.preventDefault();
        if (this.asleep || !e.deltaY || e.timeStamp - notch < NOTCH) return;
        notch = e.timeStamp;
        this.device = 'keys';
        this.pressed.add(wheelCode(e.deltaY));
      },
      { passive: false },
    );
    addEventListener('mousemove', (e) => {
      if (e.movementX || e.movementY) this.arrow = ARROW;
      if (this.asleep || (document.pointerLockElement !== element && !this.dragging)) return;
      this.mouse.feed(e.movementX, e.movementY, e.timeStamp, C.camera.spikes);
    });
  }

  /**
   * Asks for the mouse. With `raw` its movements come straight from the device, so neither the
   * pointer acceleration of the system nor the browser's own cursor can bend them.
   */
  private capture(raw: boolean, given: () => void = () => (this.free = true)): void {
    const refused = () => {
      if (raw) this.capture(false, given);
      // Not available in every embed. Dragging works as a fallback.
      else given();
    };
    try {
      const asked = this.element.requestPointerLock(raw ? { unadjustedMovement: true } : undefined) as Promise<void> | undefined;
      asked?.then(() => (this.raw = raw), refused);
    } catch {
      refused();
    }
  }

  /**
   * Takes the mouse without a click on the picture, when the way out of a menu was a click as well. Browsers refuse that for a
   * moment after Esc, so it asks twice.
   */
  grab(): void {
    if (this.locked) return;
    this.capture(C.camera.raw, () => {
      setTimeout(() => {
        if (!this.asleep && !this.locked && this.device === 'keys') this.capture(C.camera.raw, () => this.onRefused?.());
      }, AGAIN);
    });
  }

  /** Lets the mouse go, without anybody taking that for Esc. */
  loosen(): void {
    if (!document.pointerLockElement) return;
    this.letting = true;
    document.exitPointerLock();
  }

  /** A menu opens. Nothing that is held goes on, and nothing that is pressed reaches her. */
  sleep(): void {
    this.asleep = true;
    this.dragging = false;
    this.held.clear();
    this.pressed.clear();
    this.touch.release();
    this.pad.still();
    this.rest();
    this.loosen();
  }

  /** The menu is gone. What is still held down was meant for it. */
  wake(): void {
    this.asleep = false;
    this.pressed.clear();
    this.pad.mute();
  }

  /** Reads only the controller, for a menu. */
  idle(dt: number): void {
    const { pad } = this;
    pad.read(dt, false);
    if (pad.used) this.device = 'pad';
    if (pad.pressed) this.onPad?.();
    this.arrow = pad.used ? 0 : Math.max(0, this.arrow - dt);
  }

  private dragging = false;
  /** The device itself is read, without the system's pointer in between. */
  raw = false;
  readonly mouse = new MouseFilter((x, y) => this.look(x * C.camera.sensitivity, y * C.camera.sensitivity * (C.camera.invert ? -1 : 1)));
  /** Direction from her to the locked opponent, or null. */
  bearing: number | null = null;
  /** Where she faces. */
  facing = 0;
  /** She aims by hand, so the camera is slower. */
  aiming = false;
  /** On the phone: the spell whose button was held, 1 to 3. She goes on aiming without the thumb, until it is tapped again. */
  private raised = 0;
  /** That tap ended it. The finger that is still down does not begin again. */
  private lowered = false;
  /** Who the crosshair is locked on to, how far it still has to go to get there, and how far the player has moved it off them (rad). */
  private on: object | null = null;
  private readonly slip = { yaw: 0, pitch: 0 };
  private readonly nudge = { yaw: 0, pitch: 0 };
  /** Seconds left in which the camera swings behind her, because the player asked for it. */
  private swing = 0;
  /** The lock button of the controller was pressed, and it is not known yet if there is somebody to lock on to. */
  private asked = false;
  /** Seconds the mouse arrow stays in the picture after the mouse moved. */
  arrow = 0;
  /** The page may not capture the mouse. Buttons then act at once and dragging turns the camera. */
  private free = false;
  /** Recent sideways camera movement, for flicking between targets. */
  private swipe = 0;
  private flickWait = 0;
  /** There was a target in the last frame. */
  private aimed = false;

  private turn(dx: number, dy: number): void {
    if (this.on) {
      const { nudge } = this;
      nudge.yaw -= dx;
      nudge.pitch += dy;
      const far = Math.hypot(nudge.yaw, nudge.pitch) / Math.max(C.aimCamera.leash * DEG, 1e-6);
      if (far > 1) (nudge.yaw /= far), (nudge.pitch /= far);
      return;
    }
    this.yaw -= dx;
    this.pitch = clamp(this.pitch + dy, -1.1, 1.35);
  }

  /**
   * She aims and has locked on to somebody: the view gets to them and stays there, however both of them move. The player can take it off
   * them a little, and it comes back. `yaw` and `pitch` are where it has to look now. Call it once per frame, right before the camera moves.
   */
  lockOn(who: object | null, yaw: number, pitch: number, dt: number): void {
    const { slip, nudge } = this;
    if (who !== this.on) {
      this.on = who;
      slip.yaw = angleTo(yaw, this.yaw);
      slip.pitch = this.pitch - pitch;
      nudge.yaw = nudge.pitch = 0;
    }
    if (!who) return;
    const near = 1 - damp(C.aimCamera.snap, dt);
    slip.yaw *= near;
    slip.pitch *= near;
    if (this.lookIdle > C.aimCamera.stay) {
      const back = 1 - damp(C.aimCamera.home, dt);
      nudge.yaw *= back;
      nudge.pitch *= back;
    }
    this.yaw = yaw + slip.yaw + nudge.yaw;
    this.pitch = clamp(pitch + slip.pitch + nudge.pitch, -1.1, 1.35);
  }

  /** Whatever was held on the glass is over. */
  rest(): void {
    this.raised = 0;
    this.lowered = true;
  }

  private look(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    if (this.aiming) {
      dx *= C.aimCamera.look;
      dy *= C.aimCamera.look;
    }
    this.turn(dx, dy);
    this.lookIdle = 0;
    this.swipe -= dx;
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  /** Whatever is bound to it on the keyboard or the mouse is down, or just went down. */
  private keyed(deed: Deed): boolean {
    return binds.keys[deed].some((c) => this.held.has(c));
  }
  private hit(deed: Deed): boolean {
    return binds.keys[deed].some((c) => this.pressed.has(c));
  }

  private down(action: Action): boolean {
    return this.keyed(action) || this.pad.held(action) || this.touch.held(action);
  }
  private went(action: Action): boolean {
    return this.hit(action) || this.pad.hit(action) || this.touch.hit(action);
  }

  /**
   * How the view swings behind her by itself. A thumb has more to do than a hand on a mouse, so on a
   * controller and on a phone the camera helps sooner. Null leaves it to the values for the mouse.
   */
  get trailing(): { align: number; wait: number } | null {
    return this.device === 'keys' ? null : C[this.device];
  }

  /** Reads the devices once per frame. Presses stay in the intent until a tick uses them. */
  sample(intent: Intent, dt: number): void {
    const { pad, touch } = this;
    this.lookIdle += dt;
    let x = (this.keyed('right') ? 1 : 0) - (this.keyed('left') ? 1 : 0);
    let y = (this.keyed('forward') ? 1 : 0) - (this.keyed('back') ? 1 : 0);
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }

    pad.read(dt, this.bearing !== null);
    if (pad.used) this.device = 'pad';
    if (pad.pressed) this.onPad?.();
    this.arrow = pad.used ? 0 : Math.max(0, this.arrow - dt);
    // One that only lies on the desk may have a worn stick.
    const inHand = this.device === 'pad';
    if (inHand && (pad.x || pad.y)) [x, y] = [pad.x, pad.y];
    if (touch.stick) [x, y] = [touch.x, touch.y];
    // The lock button brings the camera behind her when a tick found nobody to lock on to.
    if (this.asked && !intent.lock && this.bearing === null && !this.aiming) this.swing = BEHIND;
    if (!intent.lock) this.asked = false;
    if (pad.hit('lock') && this.bearing === null) this.asked = true;
    // Clicking the stick always tilts it as well.
    if (inHand && this.swing < BEHIND - 0.2) {
      const k = this.aiming ? C.aimCamera.look : 1;
      this.turn(pad.yaw * k, pad.pitch * k);
      if (pad.steering) this.lookIdle = 0;
    }
    const drag = touch.drag();
    this.look(drag.x * C.touch.look, drag.y * C.touch.look);
    this.follow(dt);
    // A thumb that rests on the glass holds the camera still.
    if (touch.resting) this.lookIdle = 0;

    // Camera space to world: the camera looks along (sin yaw, cos yaw), its right is (-cos yaw, sin yaw).
    // With a target, forward is towards the target as long as the camera looks roughly that way.
    let steer = this.yaw;
    if (this.bearing !== null) {
      const off = angleTo(this.yaw, this.bearing);
      steer += off * (1 - smoothstep(45 * DEG, 75 * DEG, Math.abs(off)));
    }
    const s = Math.sin(steer);
    const c = Math.cos(steer);
    this.rawMove.set(x, 0, y);
    intent.move.set(s * y - c * x, 0, c * y + s * x);
    intent.lookYaw = this.yaw;
    // A thumb that dodges around somebody goes too far all the time. It sprints again without the lock.
    intent.sprint = this.keyed('sprint') || pad.held('sprint') || (touch.held('sprint') && this.bearing === null);
    intent.jumpHeld = this.down('jump');
    intent.crouchHeld = this.down('slide');
    intent.attackHeld = this.down('strike');
    intent.guardHeld = this.down('guard');
    intent.lockHeld = this.down('lock');
    if (this.went('jump')) intent.jump = true;
    if (this.went('slide')) intent.crouch = true;
    if (this.went('strike')) intent.attack = true;
    intent.fireHeld = this.down('fire');
    if (this.went('fire')) intent.fire = true;
    intent.castHeld = this.down('cast');
    if (this.went('cast')) intent.cast = true;
    if (this.went('lock')) intent.lock = true;
    if (this.went('style')) intent.style = true;
    if (this.went('weapon')) intent.weapon = true;
    for (const arms of ARMS) if (this.went(arms)) intent.arms = arms;
    if (this.went('nextSpell')) intent.turnSpell = 1;
    if (this.went('lastSpell')) intent.turnSpell = -1;
    SPELL_ACTIONS.forEach((action, i) => {
      if (this.hit(action) || pad.hit(action)) intent.spell = i + 1;
    });
    this.thumb(intent);

    this.flickWait = Math.max(0, this.flickWait - dt);
    // Looking for somebody to lock on to is no flick to the next one.
    if (this.bearing !== null && !this.aimed) this.swipe = 0;
    this.aimed = this.bearing !== null;
    if (pad.flick) intent.flick = pad.flick;
    else if (Math.abs(this.swipe) > C.lock.flick && this.flickWait === 0) {
      intent.flick = Math.sign(this.swipe);
      this.flickWait = 0.35;
      this.swipe = 0;
    }
    this.swipe *= Math.exp(-dt * 9);
    const asked = COMMANDS.filter((c) => this.hit(c) || pad.hit(c));
    // The menu button of the controller: a tap opens the menu, holding it goes back to the last gate.
    if (pad.menu) asked.push(pad.menu === 'tap' ? 'menu' : 'gate');
    this.pressed.clear();
    touch.next(dt);
    for (const command of asked) this.onCommand?.(command);
  }

  /**
   * The phone has a button for each spell. A tap casts it. Held, she aims, and goes on when the thumb leaves to turn
   * the camera and to fire. Then the other two change the spell, and the lit one ends it.
   */
  private thumb(intent: Intent): void {
    const { touch } = this;
    let down = false;
    SPELL_ACTIONS.forEach((action, i) => {
      if (touch.hit(action)) {
        this.lowered = this.raised === i + 1;
        if (this.lowered) this.raised = 0;
        else {
          intent.spell = i + 1;
          if (this.raised) this.raised = i + 1;
          else intent.cast = true;
        }
      }
      if (!touch.pressing(action)) return;
      down = true;
      if (!this.lowered && touch.age(action) >= C.aim.hold) this.raised = i + 1;
    });
    if (!down) this.lowered = false;
    if (touch.hit('slide')) this.raised = 0;
    if (this.raised || (down && !this.lowered)) intent.castHeld = true;
  }

  private follow(dt: number): void {
    if (this.swing <= 0 || this.bearing !== null || this.aiming || this.lookIdle === 0) {
      this.swing = 0;
      return;
    }
    this.swing -= dt;
    const k = damp(0.06, dt);
    this.yaw += angleTo(this.yaw, this.facing) * k;
    this.pitch += (LEVEL - this.pitch) * k;
  }
}
