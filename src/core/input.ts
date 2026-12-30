import { Vector3 } from 'three';
import { C } from '../config';
import type { Intent } from '../sim/intent';
import { DEG, angleTo, clamp, smoothstep } from './math';
import { MouseFilter } from './mouse';

const DEAD = 0.18;

/** Keyboard, mouse and gamepad, merged into one intent. */
export class Input {
  yaw = 0;
  pitch = 0.22;
  /** True while the mouse or stick moved the camera recently. */
  lookIdle = 99;
  readonly rawMove = new Vector3();
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly padHeld = new Set<number>();
  private readonly element: HTMLElement;
  /** Keys the debug tools listen for. */
  onKey: ((code: string) => void) | null = null;
  /** A button on the gamepad went down. */
  onPad: (() => void) | null = null;

  constructor(element: HTMLElement) {
    this.element = element;
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (['Space', 'Tab', 'AltLeft', 'KeyQ'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      this.pressed.add(e.code);
      this.onKey?.(e.code);
    });
    // Caught on the way down, because the tuning panel keeps key events to itself.
    addEventListener('keyup', (e) => this.held.delete(e.code), true);
    addEventListener('blur', () => this.held.clear());
    element.addEventListener('mousedown', (e) => {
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
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== element && !this.dragging) return;
      this.mouse.feed(e.movementX, e.movementY, e.timeStamp, C.camera.spikes);
    });
  }

  /**
   * Asks for the mouse. With `raw` its movements come straight from the device, so neither the
   * pointer acceleration of the system nor the browser's own cursor can bend them.
   */
  private capture(raw: boolean): void {
    const refused = () => {
      if (raw) this.capture(false);
      // Not available in every embed. Dragging works as a fallback.
      else this.free = true;
    };
    try {
      const asked = this.element.requestPointerLock(raw ? { unadjustedMovement: true } : undefined) as Promise<void> | undefined;
      asked?.then(() => (this.raw = raw), refused);
    } catch {
      refused();
    }
  }
  private dragging = false;
  /** The device itself is read, without the system's pointer in between. */
  raw = false;
  readonly mouse = new MouseFilter((x, y) => this.look(x * C.camera.sensitivity, y * C.camera.sensitivity));
  /** Direction from her to the locked opponent, or null. */
  bearing: number | null = null;
  /** The page may not capture the mouse. Buttons then act at once and dragging turns the camera. */
  private free = false;
  /** Recent sideways camera movement, for flicking between targets. */
  private swipe = 0;
  private flickWait = 0;

  private look(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    this.yaw -= dx;
    this.pitch = clamp(this.pitch + dy, -1.1, 1.35);
    this.lookIdle = 0;
    this.swipe -= dx;
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  private any(...codes: string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }
  private hit(...codes: string[]): boolean {
    return codes.some((c) => this.pressed.has(c));
  }

  /** Reads the devices once per frame. Presses stay in the intent until a tick uses them. */
  sample(intent: Intent, dt: number): void {
    this.lookIdle += dt;
    let x = (this.any('KeyD', 'ArrowRight') ? 1 : 0) - (this.any('KeyA', 'ArrowLeft') ? 1 : 0);
    let y = (this.any('KeyW', 'ArrowUp') ? 1 : 0) - (this.any('KeyS', 'ArrowDown') ? 1 : 0);
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }

    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? null;
    const padHit = (i: number) => {
      const down = !!pad?.buttons[i]?.pressed;
      const was = this.padHeld.has(i);
      if (down) this.padHeld.add(i);
      else this.padHeld.delete(i);
      if (!down || was) return false;
      this.onPad?.();
      return true;
    };
    const padDown = (i: number) => !!pad?.buttons[i]?.pressed;
    if (pad) {
      const m = Math.hypot(pad.axes[0], pad.axes[1]);
      if (m > DEAD) {
        const s = Math.min(1, (m - DEAD) / (0.95 - DEAD)) / m;
        x = pad.axes[0] * s;
        y = -pad.axes[1] * s;
      }
      const l = Math.hypot(pad.axes[2], pad.axes[3]);
      if (l > DEAD) {
        const s = ((l - DEAD) / (1 - DEAD)) ** 1.6 / l;
        this.look(pad.axes[2] * s * 3.4 * dt, pad.axes[3] * s * 2.4 * dt);
      }
    }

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
    intent.sprint = this.any('ShiftLeft', 'ShiftRight') || padDown(7) || padDown(10);
    intent.jumpHeld = this.any('Space') || padDown(0);
    intent.crouchHeld = this.any('KeyC') || padDown(1);
    intent.attackHeld = this.any('Mouse0', 'KeyF') || padDown(2);
    intent.guardHeld = this.any('Mouse2', 'KeyG') || padDown(5);
    intent.lockHeld = this.any('Mouse1', 'KeyQ') || padDown(6);
    if (this.hit('Space') || padHit(0)) intent.jump = true;
    if (this.hit('KeyC') || padHit(1)) intent.crouch = true;
    if (this.hit('Mouse0', 'KeyF') || padHit(2)) intent.attack = true;
    if (this.hit('KeyE') || padHit(3)) intent.cast = true;
    if (this.hit('Mouse1', 'KeyQ') || padHit(6)) intent.lock = true;
    if (this.hit('Tab') || padHit(8)) intent.style = true;
    if (this.hit('KeyX') || padHit(4)) intent.weapon = true;
    // Left, up and right on the cross.
    [14, 12, 15].forEach((button, i) => {
      if (this.hit(`Digit${i + 1}`) || padHit(button)) intent.spell = i + 1;
    });
    // Start: a new lap. Down on the cross: back to the last gate.
    if (padHit(9)) this.onKey?.('KeyT');
    if (padHit(13)) this.onKey?.('KeyR');
    this.flickWait = Math.max(0, this.flickWait - dt);
    if (Math.abs(this.swipe) > C.lock.flick && this.flickWait === 0) {
      intent.flick = Math.sign(this.swipe);
      this.flickWait = 0.35;
      this.swipe = 0;
    }
    this.swipe *= Math.exp(-dt * 9);
    this.pressed.clear();
  }
}
