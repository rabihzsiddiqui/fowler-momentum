import { C } from '../config';
import { type Deed, binds, deedOf, padCode } from './bindings';
import { DEG, saturate, smoothstep } from './math';

/** Whose names the buttons go by. */
export type PadBrand = 'xbox' | 'playstation' | 'nintendo';

const MENU = 9;
const LEFT_CLICK = 10;
const TRIGGERS: ReadonlySet<number> = new Set([6, 7]);
/** A stick has to go this far past its dead zone to say that somebody plays with this controller. Worn ones rest up to there. */
const AWAKE = 0.3;
/** The same for a controller that is not the one in use, counted from the middle. */
const TAKEN = 0.5;
/** The right stick steers the camera from here on. Below, it may just be worn. */
const STEERS = 0.1;
/** How long each step of a shake that dies away lasts (s). The next one takes over halfway through it. */
const STEP = 0.09;
/** Below this the player has let go of the left stick, which ends a sprint that was clicked on. */
const LET_GO = 0.3;
/** Turning around takes this long (s). */
const TURN = 0.3;

/** What a device did in the last frame, to tell a press from a switch that is simply on. */
interface Known {
  id: string;
  down: ReadonlySet<number>;
  out: boolean;
  /** Buttons that were down from the start on something that is no usual controller: the switches of a throttle or a wheel. */
  stuck: Set<number>;
  /** The first stick was seen near the middle. A lever is not, until somebody moves it. */
  rested: boolean;
}

/** Reads the controller that was used last. */
export class Pad {
  /** Left stick, length 0 to 1. Forward is positive. */
  x = 0;
  y = 0;
  /** How far the right stick turns the camera in this frame (rad). */
  yaw = 0;
  pitch = 0;
  /** The player means it, so nothing else moves the camera. */
  steering = false;
  /** The right stick was pushed to a side: 1 left, -1 right. For changing targets. */
  flick = 0;
  /** The menu button was tapped, or held long enough. */
  menu: 'tap' | 'hold' | null = null;
  /** Somebody plays with it in this frame. A stick that only drifts does not count. */
  used = false;
  /** A button went down in this frame. */
  pressed = false;
  /** For menus: the buttons that went down and came up in this frame, and where the sticks are. Up is positive. */
  readonly went: number[] = [];
  readonly gone: number[] = [];
  readonly leftStick = { x: 0, y: 0 };
  readonly rightStick = { x: 0, y: 0 };
  /** The page may not read controllers at all. */
  refused = false;
  brand: PadBrand = 'xbox';

  private readonly down = new Set<number>();
  private readonly fresh = new Set<Deed>();
  /** Buttons that do nothing until they come up. */
  private readonly muted = new Set<number>();
  private readonly known = new Map<number, Known>();
  private index = -1;
  private id = '';
  private device: Gamepad | null = null;
  /** Sprint was clicked on, and for how long the stick has been let go since (s). */
  private running = false;
  private slack = 0;
  /** How long ago the stick was in the middle (s). */
  private away = 0;
  private rim = 0;
  private cocked = true;
  private menuTime = -1;
  /** How long the slide button has been down, and how long ago a hold of it ended (s). */
  private slid = 0;
  private sinceSlide = 99;
  /** The last shake: both motors, until when it goes on, when it has died away, and when that was last passed on (ms). */
  private readonly shaking = { heavy: 0, fine: 0, until: 0, ends: 0, told: 0 };

  /** There is a controller, and somebody has touched it. */
  get connected(): boolean {
    return this.device !== null;
  }

  held(deed: Deed): boolean {
    if (deed === 'sprint' && this.running) return true;
    // A slide goes on while the thumb is on its way to strike.
    if (deed === 'slide' && this.sinceSlide < C.pad.linger) return true;
    // A click on the stick turns the sprint on and off. Any other button for it has to be held.
    return this.presses(deed, deed === 'sprint' ? LEFT_CLICK : -1);
  }

  private presses(deed: Deed, but = -1): boolean {
    for (const b of this.down) if (b !== but && !this.muted.has(b) && deedOf(binds.pad, padCode(b)) === deed) return true;
    return false;
  }

  hit(deed: Deed): boolean {
    return this.fresh.has(deed);
  }

  /** Whatever is down right now does nothing more until it comes up. */
  mute(): void {
    for (const b of this.down) this.muted.add(b);
    this.fresh.clear();
    this.running = false;
    this.menuTime = -1;
    this.menu = null;
    this.slid = 0;
    this.sinceSlide = 99;
  }

  /** Ends every shake. */
  still(): void {
    this.shaking.ends = this.shaking.told = 0;
    try {
      void this.device?.vibrationActuator?.reset?.().catch(() => {});
    } catch {
      /* this one has no motors */
    }
  }

  /** `locked`: the camera is on an opponent, so the right stick picks targets. */
  read(dt: number, locked: boolean): void {
    this.x = this.y = this.yaw = this.pitch = this.flick = 0;
    this.used = this.pressed = this.steering = false;
    this.menu = null;
    this.fresh.clear();
    this.went.length = this.gone.length = 0;
    this.leftStick.x = this.leftStick.y = this.rightStick.x = this.rightStick.y = 0;
    const pad = (this.device = this.pick());
    this.dieAway();
    if (!pad) {
      this.release();
      return;
    }
    this.buttons(pad, dt);
    this.move(pad, dt);
    this.look(pad, dt, locked);
  }

  private release(): void {
    this.down.clear();
    this.muted.clear();
    this.running = false;
    this.slack = 0;
    this.rim = 0;
    this.cocked = true;
    this.menuTime = -1;
    this.slid = 0;
    this.sinceSlide = 99;
  }

  /** The one somebody plays with. Others lie around with a stick that drifts, or are no controllers at all. */
  private pick(): Gamepad | null {
    let all: (Gamepad | null)[];
    try {
      all = [...(navigator.getGamepads?.() ?? [])];
      this.refused = false;
    } catch {
      // The page around this one does not let it read controllers.
      this.refused = true;
      return null;
    }
    const here = all.filter((p): p is Gamepad => !!p?.connected);
    for (const index of this.known.keys()) if (!here.some((p) => p.index === index)) this.known.delete(index);
    const woken = here.filter((p) => this.wakes(p));
    const current = here.find((p) => p.index === this.index && p.id === this.id) ?? null;
    const usual = (p: Gamepad) => p.mapping === 'standard';
    const k = current && this.known.get(current.index)!;
    const busy = !!k && (k.out || [...k.down].some((i) => !k.stuck.has(i)));
    const next =
      // Whoever plays keeps it. Some tools show one controller twice, and the twin must not press everything again.
      current && busy && (usual(current) || !woken.some(usual)) ? current : (woken.find(usual) ?? woken[0] ?? current ?? here.find(usual) ?? null);
    if (next && next !== current) {
      this.release();
      this.index = next.index;
      this.id = next.id;
      this.brand = brandOf(next.id);
    }
    return next;
  }

  /** Somebody just took this one: a button went down or a stick went out since the last frame. */
  private wakes(p: Gamepad): boolean {
    const usual = p.mapping === 'standard';
    const down = new Set<number>();
    p.buttons.forEach((b, i) => b.pressed && down.add(i));
    const out = usual && p.axes.some((a) => Math.abs(a) > TAKEN);
    const before = this.known.get(p.index);
    const old = before?.id === p.id ? before : null;
    // Browsers show a usual controller after its first press, so that one counts.
    const stuck = old?.stuck ?? new Set(usual ? [] : down);
    // One that comes up was a button after all.
    let freed = false;
    for (const i of stuck) if (!down.has(i)) freed = stuck.delete(i);
    const rested = usual || !!old?.rested || Math.hypot(p.axes[0] ?? 0, p.axes[1] ?? 0) < LET_GO;
    this.known.set(p.index, { id: p.id, down, out, stuck, rested });
    return freed || (out && !old?.out) || [...down].some((i) => !stuck.has(i) && !old?.down.has(i));
  }

  private buttons(pad: Gamepad, dt: number): void {
    const { stuck } = this.known.get(pad.index)!;
    pad.buttons.forEach((b, i) => {
      if (stuck.has(i)) return;
      const was = this.down.has(i);
      // A trigger lets go a little later than it catches, so it cannot flutter in between.
      const now = TRIGGERS.has(i) ? Math.max(b.value, b.pressed && b.value === 0 ? 1 : 0) > C.pad.trigger * (was ? 0.6 : 1) : b.pressed;
      if (now) this.used = true;
      if (now === was) return;
      if (!now) {
        this.down.delete(i);
        this.muted.delete(i);
        this.gone.push(i);
        if (i === MENU && this.menuTime >= 0) this.menu = 'tap';
        if (i === MENU) this.menuTime = -1;
        return;
      }
      this.down.add(i);
      this.went.push(i);
      this.pressed = true;
      const deed = deedOf(binds.pad, padCode(i));
      // The menu waits to see if it is held.
      if (deed && deed !== 'menu') this.fresh.add(deed);
      if (i === MENU) this.menuTime = 0;
      if (i === LEFT_CLICK && deed === 'sprint') {
        // On the way out of the middle or through it, a click always means faster.
        this.running = !this.running || this.away < TURN;
        this.slack = 0;
      }
    });
    // Only a hold is a slide. A tap has to end at once, because it is a roll.
    const sliding = this.presses('slide');
    this.sinceSlide = !sliding && this.slid >= C.roll.tap ? 0 : this.sinceSlide + dt;
    this.slid = sliding ? this.slid + dt : 0;
    if (this.menuTime < 0) return;
    this.menuTime += dt;
    if (this.menuTime < C.pad.hold) return;
    this.menu = 'hold';
    // Counts once, and letting go is no tap any more.
    this.menuTime = -1;
  }

  private move(pad: Gamepad, dt: number): void {
    if (!this.known.get(pad.index)!.rested) return;
    const [ax = 0, ay = 0] = sticks(pad)[0];
    this.leftStick.x = ax;
    this.leftStick.y = -ay;
    const far = Math.hypot(ax, ay);
    const push = stick(far, C.pad.dead);
    if (push > 0) {
      this.x = (ax / far) * push;
      this.y = (-ay / far) * push;
    }
    if (push > AWAKE) this.used = true;
    // A quick turn takes the stick through the middle. That is not letting go.
    this.slack = push < LET_GO ? this.slack + dt : 0;
    this.away = push < LET_GO ? 0 : this.away + dt;
    if (this.slack > C.pad.letGo) this.running = false;
  }

  private look(pad: Gamepad, dt: number, locked: boolean): void {
    // Without the standard layout only two pairs of axes are sure to be two sticks. A trigger there would spin the view.
    if (pad.mapping !== 'standard' && pad.axes.length !== 4) return;
    const [ax = 0, ay = 0] = sticks(pad)[1];
    this.rightStick.x = ax;
    this.rightStick.y = -ay;
    const far = Math.hypot(ax, ay);
    const push = stick(far, C.pad.deadLook);
    this.rim = push > 0.97 ? this.rim + dt : 0;
    if (push > AWAKE) this.used = true;
    this.steering = push > STEERS;
    if (push > 0) {
      const k = (push ** C.pad.curve / far) * (locked ? C.pad.lockLook : 1 + C.pad.boost * smoothstep(0.15, 0.6, this.rim)) * DEG * dt;
      this.yaw = ax * k * C.pad.turn * C.pad.speed;
      this.pitch = ay * k * C.pad.tilt * C.pad.speed * (C.pad.invert ? -1 : 1);
    }
    // One push changes the target once. The stick has to come back before the next.
    if (Math.abs(ax) < C.pad.flick * 0.55) this.cocked = true;
    else if (this.cocked && Math.abs(ax) > C.pad.flick) {
      this.cocked = false;
      if (locked) this.flick = -Math.sign(ax);
    }
  }

  /**
   * Shakes the controller: the heavy motor, the fine one, for how long, and how long it dies away after that (s). Something weaker does
   * not cut it short.
   */
  rumble(heavy: number, fine: number, seconds: number, fades = 0): void {
    const now = performance.now();
    const { shaking } = this;
    if (now < shaking.ends && heavy * 2 + fine < (shaking.heavy * 2 + shaking.fine) * this.left(now)) return;
    shaking.heavy = heavy;
    shaking.fine = fine;
    shaking.until = shaking.told = now + seconds * 1000;
    shaking.ends = shaking.until + fades * 1000;
    // The motors go on until the first step down has reached them.
    this.shake(heavy, fine, fades ? seconds + STEP : seconds);
  }

  /** How much of the last shake there still is. */
  private left(now: number): number {
    const { until, ends } = this.shaking;
    return now < until ? 1 : now < ends ? (1 - (now - until) / (ends - until)) ** 1.5 : 0;
  }

  /** A controller only knows on and off, so a shake that dies away is passed on in steps. */
  private dieAway(): void {
    const now = performance.now();
    const { shaking } = this;
    if (now < shaking.told || now >= shaking.ends) return;
    shaking.told = now + STEP * 500;
    const k = this.left(now);
    this.shake(shaking.heavy * k, shaking.fine * k, STEP);
  }

  /** Shakes along with something that goes on, below everything that happens. */
  hum(heavy: number, fine: number, seconds: number): void {
    if (performance.now() >= this.shaking.ends) this.shake(heavy, fine, seconds);
  }

  private shake(heavy: number, fine: number, seconds: number): void {
    const k = C.pad.rumble;
    const motor = this.device?.vibrationActuator;
    if (k <= 0 || !motor?.playEffect) return;
    try {
      void motor.playEffect('dual-rumble', { duration: seconds * 1000, strongMagnitude: saturate(heavy * k), weakMagnitude: saturate(fine * k) }).catch(() => {});
    } catch {
      /* this one has no motors */
    }
  }
}

/** The stick that moves her, then the one that turns the camera. */
function sticks({ axes, mapping }: Gamepad): [readonly number[], readonly number[]] {
  const two: [readonly number[], readonly number[]] = [axes.slice(0, 2), axes.slice(2, 4)];
  return C.pad.swap && (mapping === 'standard' || axes.length === 4) ? [two[1], two[0]] : two;
}

/** 0 inside the part that does nothing, 1 at the edge. */
const stick = (far: number, dead: number) => (far <= dead ? 0 : saturate((far - dead) / Math.max(0.01, C.pad.edge - dead)));

/** Browsers name a controller by its maker's number, its product name, or both. Firefox leaves out leading zeros. */
export function brandOf(id: string): PadBrand {
  if (/\b0?54c\b|playstation|dualshock|dualsense|sony|^wireless controller/i.test(id)) return 'playstation';
  if (/\b0?57e\b|nintendo|switch|joy-?con/i.test(id)) return 'nintendo';
  return 'xbox';
}
