import { vi } from 'vitest';
import { Input } from '../src/core/input';
import { yawOf } from '../src/core/math';
import type { Sim } from './sim';

const FRAME = 1 / 60;

/** A controller lying on the table until a test picks it up. */
export function fakePad(id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index = 0) {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const rumbles: { duration: number; strongMagnitude: number; weakMagnitude: number }[] = [];
  return {
    id, index, buttons, rumbles,
    connected: true,
    mapping: 'standard',
    timestamp: 0,
    axes: [0, 0, 0, 0],
    vibrationActuator: {
      playEffect: (_: string, o: (typeof rumbles)[number]) => {
        rumbles.push(o);
        return Promise.resolve('complete');
      },
    },
    press(i: number, value = 1) {
      buttons[i] = { pressed: value > 0.1, touched: value > 0, value };
    },
    let(i: number) {
      this.press(i, 0);
    },
  };
}
export type FakePad = ReturnType<typeof fakePad>;

/** Lets the code under test find these controllers. */
export function plug(...pads: (FakePad | null)[]): void {
  vi.stubGlobal('navigator', { getGamepads: () => pads });
}

/** The real input, on a page that is not there. */
export function hands(...pads: FakePad[]) {
  const page = new EventTarget();
  const canvas = Object.assign(new EventTarget(), { requestPointerLock: () => Promise.resolve() });
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { pointerLockElement: null, hidden: false }));
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('HTMLSelectElement', class {});
  plug(...pads);
  const input = new Input(canvas as unknown as HTMLElement);
  const key = (type: 'keydown' | 'keyup', code: string) => page.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }));
  /** Plays on with whatever is held right now, in the order of the game: her last ticks, then the devices. */
  const play = (s: Sim, seconds: number) => {
    for (let t = 0; t < seconds - 1e-6; t += FRAME) {
      input.facing = s.c.yaw;
      const { target } = s.c.fight;
      input.bearing = target ? yawOf(target.pos.x - s.c.pos.x, target.pos.z - s.c.pos.z) : null;
      input.sample(s.c.intent, FRAME);
      s.step(FRAME);
    }
  };
  return { input, page, canvas, key, play };
}
