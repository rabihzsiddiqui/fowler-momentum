import { Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { C, applyChanges, changed, resetConfig, startHandheld } from '../src/config';
import { Pad, brandOf } from '../src/core/pad';
import { hum, pulse } from '../src/core/rumble';
import { type FakePad, fakePad, hands, plug } from './hands';
import { Sim } from './sim';

afterEach(() => {
  vi.unstubAllGlobals();
  resetConfig();
});

const DT = 1 / 60;
const read = (pad: Pad, seconds = DT, locked = false) => {
  for (let t = 0; t < seconds - 1e-6; t += DT) pad.read(DT, locked);
};
function held(...pads: FakePad[]): Pad {
  plug(...pads);
  return new Pad();
}

describe('controller', () => {
  it('gives every button its action, once per press', () => {
    const hw = fakePad();
    const pad = held(hw);
    const table = [[0, 'jump'], [1, 'slide'], [2, 'strike'], [3, 'cast'], [4, 'slide'], [5, 'guard'], [6, 'cast'], [7, 'fire'], [8, 'style'], [11, 'lock'], [12, 'ember'], [13, 'weapon'], [14, 'bolt'], [15, 'ray']] as const;
    for (const [i, action] of table) {
      hw.press(i);
      read(pad);
      expect(pad.hit(action), action).toBe(true);
      expect(pad.held(action), action).toBe(true);
      read(pad);
      expect(pad.hit(action), action).toBe(false);
      expect(pad.held(action), action).toBe(true);
      hw.let(i);
      read(pad);
      expect(pad.held(action), action).toBe(false);
    }
  });

  it('ignores a stick near the middle and reaches full speed before the edge', () => {
    const hw = fakePad();
    const pad = held(hw);
    hw.axes = [0.1, -0.08, 0.08, 0.06];
    read(pad);
    expect([pad.x, pad.y, pad.yaw, pad.pitch, pad.used]).toEqual([0, 0, 0, 0, false]);
    // Worn sticks rarely get all the way out.
    hw.axes = [0, -0.93, 0, 0];
    read(pad);
    expect(pad.y).toBeCloseTo(1);
    // Round, so a corner is no faster.
    hw.axes = [1, -1, 0, 0];
    read(pad);
    expect(Math.hypot(pad.x, pad.y)).toBeCloseTo(1);
    // Nothing jumps where the dead zone ends.
    hw.axes = [0, -(C.pad.dead + 0.01), 0, 0];
    read(pad);
    expect(pad.y).toBeLessThan(0.03);
    expect(pad.y).toBeGreaterThan(0);
  });

  it('turns the camera finely near the middle, and faster once the stick stays at the edge', () => {
    const hw = fakePad();
    const pad = held(hw);
    const speed = (x: number, wait = 0) => {
      hw.axes[2] = x;
      if (wait) read(pad, wait);
      read(pad);
      return (pad.yaw / DT) * (180 / Math.PI);
    };
    expect(speed(1)).toBeCloseTo(C.pad.turn, 0);
    expect(speed(0.5)).toBeLessThan(C.pad.turn * 0.35);
    expect(speed(1, 1)).toBeCloseTo(C.pad.turn * (1 + C.pad.boost), 0);
    hw.axes[2] = 0;
    hw.axes[3] = 1;
    read(pad);
    const down = pad.pitch;
    C.pad.invert = true;
    read(pad);
    expect(pad.pitch).toBeCloseTo(-down);
  });

  it('keeps sprinting after a click on the stick until the stick is let go', () => {
    const hw = fakePad();
    const pad = held(hw);
    hw.axes[1] = -1;
    hw.press(10);
    read(pad);
    hw.let(10);
    read(pad, 0.5);
    expect(pad.held('sprint')).toBe(true);
    // Turning around takes the stick through the middle.
    hw.axes[1] = 0;
    read(pad, 0.1);
    hw.axes[1] = 1;
    read(pad);
    expect(pad.held('sprint')).toBe(true);
    hw.axes[1] = 0;
    read(pad, C.pad.letGo + 0.05);
    hw.axes[1] = -1;
    read(pad);
    expect(pad.held('sprint')).toBe(false);
  });

  it('goes on sprinting when the stick is clicked again in a quick turn, and stops with a click on the run', () => {
    const hw = fakePad();
    const pad = held(hw);
    const click = () => {
      hw.press(10);
      read(pad);
      hw.let(10);
      read(pad);
    };
    hw.axes[1] = -1;
    read(pad, 0.5);
    click();
    expect(pad.held('sprint')).toBe(true);
    read(pad, 0.5);
    hw.axes[1] = 0;
    read(pad, 0.05);
    hw.axes[1] = 1;
    read(pad, 0.05);
    click();
    expect(pad.held('sprint')).toBe(true);
    read(pad, 0.5);
    click();
    expect(pad.held('sprint')).toBe(false);
  });

  it('takes the click for a sprint right before the stick is pushed', () => {
    const hw = fakePad();
    const pad = held(hw);
    hw.press(10);
    read(pad);
    hw.axes[1] = -1;
    read(pad);
    hw.let(10);
    read(pad, 0.3);
    expect(pad.held('sprint')).toBe(true);
  });

  it('counts a trigger from its threshold and does not let it flutter', () => {
    const hw = fakePad();
    const pad = held(hw);
    hw.press(7, 0.2);
    read(pad);
    expect(pad.held('fire')).toBe(false);
    hw.press(7, 0.32);
    read(pad);
    hw.press(7, 0.25);
    read(pad);
    expect(pad.held('fire')).toBe(true);
    hw.press(7, 0.1);
    read(pad);
    expect(pad.held('fire')).toBe(false);
    // Some report the trigger as a plain button.
    hw.buttons[6] = { pressed: true, touched: true, value: 0 };
    read(pad);
    expect(pad.held('cast')).toBe(true);
  });

  it('tells a tap on menu from holding it', () => {
    const hw = fakePad();
    const pad = held(hw);
    hw.press(9);
    read(pad, 0.2);
    expect(pad.menu).toBe(null);
    hw.let(9);
    read(pad);
    expect(pad.menu).toBe('tap');
    read(pad);
    expect(pad.menu).toBe(null);

    hw.press(9);
    const seen: unknown[] = [];
    for (let t = 0; t < 2; t += DT) {
      read(pad);
      if (pad.menu) seen.push(pad.menu);
    }
    hw.let(9);
    read(pad);
    expect([...seen, pad.menu]).toEqual(['hold', null]);
  });

  it('changes the target once per push of the right stick, and only while locked', () => {
    const hw = fakePad();
    const pad = held(hw);
    const flicks = (seconds: number, locked = true) => {
      const out: number[] = [];
      for (let t = 0; t < seconds; t += DT) {
        read(pad, DT, locked);
        if (pad.flick) out.push(pad.flick);
      }
      return out;
    };
    hw.axes[2] = 1;
    expect(flicks(0.5)).toEqual([-1]);
    hw.axes[2] = 0;
    expect(flicks(0.1)).toEqual([]);
    hw.axes[2] = -1;
    expect(flicks(0.5)).toEqual([1]);
    hw.axes[2] = 0;
    flicks(0.1);
    // A push from before the lock is no choice of target.
    hw.axes[2] = 1;
    expect([...flicks(0.2, false), ...flicks(0.2)]).toEqual([]);
  });

  it('listens to the controller in use, whatever else is plugged in', () => {
    const drifting = fakePad('Old pad', 0);
    drifting.axes = [0.3, 0.2, 0, 0];
    const wheel = fakePad('Wheel', 1);
    wheel.mapping = '';
    wheel.axes = [0, 0, 1, -1, 1, 1];
    const mine = fakePad('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 2);
    const pad = held(drifting, wheel, mine);
    read(pad);
    expect(pad.used).toBe(false);
    mine.axes[1] = -1;
    read(pad);
    expect([pad.used, pad.brand, pad.y]).toEqual([true, 'playstation', 1]);
    mine.axes[1] = 0;
    read(pad);
    expect([pad.x, pad.y, pad.brand]).toEqual([0, 0, 'playstation']);
    // Its battery dies with a button down.
    mine.press(7);
    read(pad);
    mine.connected = false;
    read(pad);
    expect(pad.held('fire')).toBe(false);
  });

  it('does not take the triggers of an unknown controller for a stick', () => {
    const odd = fakePad('Unknown');
    odd.mapping = '';
    odd.axes = [0, 0, -1, 0, 0, -1];
    const pad = held(odd);
    read(pad);
    odd.press(0);
    read(pad, 0.5);
    expect([pad.yaw, pad.pitch]).toEqual([0, 0]);
    expect(pad.held('jump')).toBe(true);
  });

  it('uses an unknown controller after its first press, which is when browsers show it', () => {
    const odd = fakePad('Unknown');
    odd.mapping = '';
    const pad = held(odd);
    odd.press(0);
    read(pad);
    odd.let(0);
    read(pad);
    odd.axes[1] = -1;
    read(pad);
    expect([pad.used, pad.y]).toEqual([true, 1]);
  });

  it('is not taken over by a throttle whose switch is on and whose lever is down', () => {
    const throttle = fakePad('Throttle', 0);
    throttle.mapping = '';
    throttle.axes = [-1, 0, 0, 0];
    throttle.press(5);
    const mine = fakePad(undefined, 1);
    const pad = held(throttle, mine);
    read(pad, 0.2);
    expect([pad.used, pad.held('guard'), pad.x]).toEqual([false, false, 0]);
    mine.press(0);
    mine.axes[1] = -1;
    read(pad);
    expect([pad.hit('jump'), pad.y, pad.held('guard')]).toEqual([true, 1, false]);
    // Even after somebody used it, a press on the real controller wins.
    mine.let(0);
    mine.axes[1] = 0;
    read(pad);
    throttle.press(3);
    read(pad);
    expect([pad.held('cast'), pad.x]).toEqual([true, 0]);
    mine.press(2);
    read(pad);
    expect([pad.hit('strike'), pad.held('cast')]).toEqual([true, false]);
  });

  it('counts a press once when a tool shows the same controller twice', () => {
    const real = fakePad('DualSense Wireless Controller (Vendor: 054c Product: 0ce6)', 0);
    const twin = fakePad(undefined, 1);
    const pad = held(real, twin);
    read(pad);
    let jumps = 0;
    const next = () => {
      read(pad);
      if (pad.hit('jump')) jumps++;
    };
    for (let i = 0; i < 5; i++) {
      real.press(0);
      next();
      twin.press(0);
      next();
      real.let(0);
      next();
      twin.let(0);
      next();
      next();
    }
    expect(jumps).toBe(5);
    expect(pad.brand).toBe('playstation');
  });

  it('takes over the names of the one that is plugged in next', () => {
    const first = fakePad();
    const pad = held(first);
    first.press(0);
    read(pad);
    expect(pad.brand).toBe('xbox');
    plug(null);
    read(pad);
    // Browsers hand out the free place again.
    plug(fakePad('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 0));
    read(pad);
    expect(pad.brand).toBe('playstation');
  });

  it('says so when the page may not read controllers, and lives without the whole feature', () => {
    vi.stubGlobal('navigator', { getGamepads: () => { throw new Error('SecurityError'); } });
    const pad = new Pad();
    read(pad);
    expect(pad.refused).toBe(true);
    vi.stubGlobal('navigator', {});
    read(pad);
    expect(pad.refused).toBe(false);
    pad.rumble(1, 1, 0.1);
  });

  it('knows the names on the buttons', () => {
    const names: Record<string, string> = {
      'Xbox 360 Controller (XInput STANDARD GAMEPAD)': 'xbox',
      '045e-0b13-Xbox Wireless Controller': 'xbox',
      'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)': 'playstation',
      '54c-ce6-DualSense Wireless Controller': 'playstation',
      'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)': 'nintendo',
      '57e-2009-Pro Controller': 'nintendo',
      '8BitDo Ultimate Controller': 'xbox',
    };
    for (const [id, brand] of Object.entries(names)) expect(brandOf(id), id).toBe(brand);
  });

  it('shakes in proportion to the slider', () => {
    const hw = fakePad();
    const pad = held(hw);
    read(pad);
    pad.rumble(1, 0.5, 0.2);
    expect(hw.rumbles).toEqual([{ duration: 200, strongMagnitude: C.pad.rumble, weakMagnitude: C.pad.rumble / 2 }]);
    C.pad.rumble = 0;
    pad.rumble(1, 1, 1);
    expect(hw.rumbles).toHaveLength(1);
  });
});

describe('what the hands feel', () => {
  const at = new Vector3();
  const strength = (p: ReturnType<typeof pulse>) => (p ? (p[0] + p[1]) * p[2] : 0);

  it('grows with the weight of the moment', () => {
    const hit = (weight: 'light' | 'finisher' | 'heavy', drive = 0) => strength(pulse({ type: 'hit', at, dir: at, weight, drive } as never));
    expect(hit('light')).toBeGreaterThan(0);
    expect(hit('finisher')).toBeGreaterThan(hit('light'));
    expect(hit('heavy')).toBeGreaterThan(hit('finisher'));
    expect(hit('light', 1)).toBeGreaterThan(hit('light'));
    const near = strength(pulse({ type: 'slam', at } as never, 1));
    expect(strength(pulse({ type: 'slam', at } as never, 30))).toBeLessThan(near / 3);
  });

  it('feels a charge gather softly, gold much harder, and most of all the burst when it is let go', () => {
    const power = (p: ReturnType<typeof pulse>) => (p ? p[0] + p[1] : 0);
    const over = (charge: number, past: number) => Array.from({ length: 40 }, (_, i) => power(hum(charge, past, i / 40)));
    const fire = (charge: number, gold = false) => pulse({ type: 'fire', spell: 'bolt', charge, gold } as never);
    expect(hum(0.1, 0, 0)).toBe(null);
    const [half, full, climbing, gold] = [over(0.5, 0), over(1, 0), over(1, 0.8), over(1, 1)];
    expect(Math.max(...full)).toBeGreaterThan(Math.max(...half));
    expect(Math.min(...climbing)).toBeGreaterThan(Math.min(...full));
    // Even its weakest moment is more than twice what a blue one ever does.
    expect(Math.min(...gold)).toBeGreaterThan(Math.max(...full) * 2);
    expect(power(pulse({ type: 'gold' } as never))).toBeGreaterThan(Math.max(...gold));
    expect(power(fire(1, true))).toBeGreaterThan(power(pulse({ type: 'gold' } as never)));
    expect(power(fire(1))).toBeGreaterThan(Math.max(...full) * 3);
    expect(power(fire(1, true))).toBeGreaterThan(power(fire(1)));
    expect(power(fire(1))).toBeGreaterThan(power(fire(0.3)));
    expect(power(fire(0))).toBeGreaterThan(0);
  });

  it('lets a burst die away in steps', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const hw = fakePad();
      const pad = held(hw);
      read(pad);
      pad.rumble(1.25, 1.25, 0.15, 0.5);
      for (let t = 0; t < 0.9; t += DT) {
        vi.advanceTimersByTime(DT * 1000);
        read(pad);
        pad.hum(0.1, 0.1, 0.15);
      }
      const strong = hw.rumbles.map((r) => r.strongMagnitude);
      const [first, ...rest] = strong;
      expect(first).toBe(1);
      expect(hw.rumbles[0].duration).toBeGreaterThan(150);
      const quiet = rest.findIndex((x) => Math.abs(x - 0.1 * C.pad.rumble) < 1e-9);
      // The hum of the next charge waits until it is over.
      expect(quiet).toBeGreaterThan(6);
      for (let i = 1; i < quiet; i++) expect(rest[i]).toBeLessThan(rest[i - 1]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not let something weaker cut a shake short', () => {
    const hw = fakePad();
    const pad = held(hw);
    read(pad);
    pad.rumble(1, 1, 0.4);
    pad.rumble(0, 0.3, 0.06);
    pad.hum(0.2, 0.2, 0.15);
    expect(hw.rumbles).toHaveLength(1);
  });

  it('leaves the small things alone', () => {
    const land = (impact: number) => pulse({ type: 'land', kind: 'soft', impact, fall: 0 } as never);
    expect(land(6)).toBe(null);
    expect(land(14)).not.toBe(null);
    expect(pulse({ type: 'jump', wall: false } as never)).toBe(null);
  });
});

describe('controller in her hands', () => {
  it('runs where the camera looks, sprints and jumps', () => {
    const hw = fakePad();
    const { input, play } = hands(hw);
    const s = Sim.flat().place(0, 0, 0);
    input.yaw = Math.PI / 2;
    hw.axes[1] = -1;
    play(s, 0.5);
    expect(input.device).toBe('pad');
    expect(s.c.vel.x).toBeGreaterThan(C.run.speed * 0.9);
    expect(Math.abs(s.c.vel.z)).toBeLessThan(0.2);
    hw.press(10);
    play(s, 0.1);
    hw.let(10);
    play(s, 1.1);
    expect(s.c.speed).toBeGreaterThan(C.sprint.speed * 0.97);
    hw.press(0);
    play(s, 0.1);
    expect(s.c.state).toBe('air');
  });

  it('walks when the stick is only tilted', () => {
    const hw = fakePad();
    const { play } = hands(hw);
    const s = Sim.flat().place(0, 0, 0);
    hw.axes[1] = -0.5;
    play(s, 1);
    expect(s.c.speed).toBeGreaterThan(1);
    expect(s.c.speed).toBeLessThan(C.run.speed * 0.7);
  });

  it('strikes with the same thumb that held the slide', () => {
    const hw = fakePad();
    const { play } = hands(hw);
    const s = Sim.flat().place(0, 0, 0);
    s.c.fight.style = 'light';
    hw.axes[1] = -1;
    hw.press(10);
    play(s, 1.2);
    hw.press(1);
    play(s, 0.3);
    expect(s.c.state).toBe('slide');
    // On its way from one button to the other.
    hw.let(1);
    play(s, 0.1);
    hw.press(2);
    play(s, 0.1);
    expect(s.all('strike').map((e) => e.strike.rush)).toEqual(['slide']);
  });

  it('brings the camera behind her with a click on the right stick when nobody is near', () => {
    const hw = fakePad();
    const { input, play } = hands(hw);
    const s = Sim.flat().place(0, 0, 0, 90);
    input.yaw = -1;
    hw.press(11);
    play(s, 0.1);
    hw.let(11);
    play(s, 0.5);
    expect(input.yaw).toBeCloseTo(s.c.yaw, 1);
  });

  it('slides with the left shoulder button too, so the thumb can stay on the right stick', () => {
    for (const button of [1, 4]) {
      const hw = fakePad();
      const { play } = hands(hw);
      const s = Sim.flat().place(0, 0, 0);
      hw.axes[1] = -1;
      play(s, 0.8);
      hw.press(button);
      play(s, 0.4);
      expect(s.c.state, String(button)).toBe('slide');
    }
  });

  it('locks on to the opponent in the middle of the picture, whichever way she faces', () => {
    for (const facing of [0, 90, 180]) {
      const hw = fakePad();
      const { input, play } = hands(hw);
      const s = Sim.flat().place(0, 0, 0, facing);
      const middle = s.foe('dummy', 0, 9);
      s.foe('dummy', 5.2, 7.4);
      input.yaw = 0;
      hw.press(11);
      play(s, 2 * DT);
      expect(s.c.fight.target, String(facing)).toBe(middle);
      expect(input.yaw).toBe(0);
    }
  });

  it('stays with the first target when the camera is still turning', () => {
    const hw = fakePad();
    const { input, play } = hands(hw);
    const s = Sim.flat().place(0, 0, 0);
    const first = s.foe('dummy', 0, 6);
    s.foe('dummy', -3, 6);
    input.yaw = 1.2;
    hw.axes[2] = 1;
    while (input.yaw > 0.05) play(s, DT);
    hw.press(11);
    play(s, 0.08);
    hw.axes[2] = 0;
    play(s, 0.5);
    expect(s.c.fight.target).toBe(first);
  });

  it('leaves the camera to the game when a worn stick rests off the middle', () => {
    const hw = fakePad();
    const { input, play } = hands(hw);
    const s = Sim.flat().place(0, 0, 0);
    hw.axes = [0.7, -0.7, 0.24, 0];
    play(s, 1);
    expect(input.device).toBe('pad');
    expect(input.lookIdle).toBeGreaterThan(0.9);
    hw.axes[2] = 0.5;
    play(s, DT);
    expect(input.lookIdle).toBe(0);
  });

  it('does nothing on the desk while the keyboard is in use, even with worn sticks', () => {
    const hw = fakePad();
    const { input, key, play } = hands(hw);
    const s = Sim.flat().place(0, 0, 0);
    hw.axes = [0.33, 0.1, 0.33, 0.1];
    play(s, 0.5);
    expect([input.device, s.c.speed, input.yaw]).toEqual(['keys', 0, 0]);
    key('keydown', 'KeyW');
    play(s, 1);
    expect(s.c.vel.z).toBeGreaterThan(C.run.speed * 0.95);
    expect(input.lookIdle).toBeGreaterThan(1);
  });

  it('keeps walking gently when somebody turns the volume up', () => {
    const hw = fakePad();
    const { input, key, play } = hands(hw);
    const s = Sim.flat().place(0, 0, 0);
    hw.axes[1] = -0.6;
    play(s, 0.5);
    hw.axes[1] = -0.38;
    play(s, 0.5);
    const { speed } = s.c;
    key('keydown', 'AudioVolumeUp');
    play(s, 0.5);
    expect(speed).toBeGreaterThan(1);
    expect(s.c.speed).toBeCloseTo(speed, 1);
    expect(input.device).toBe('pad');
  });

  it('hands over to the keyboard and back', () => {
    const hw = fakePad();
    const { input, key, play } = hands(hw);
    const s = Sim.flat().place(0, 0, 0);
    expect(input.device).toBe('keys');
    expect(input.trailing).toBe(null);
    hw.press(0);
    play(s, 0.1);
    expect(input.device).toBe('pad');
    expect(input.trailing).toBe(C.pad);
    hw.let(0);
    play(s, 0.1);
    key('keydown', 'KeyW');
    play(s, 0.5);
    expect(input.device).toBe('keys');
    expect(s.c.speed).toBeGreaterThan(3);
  });

  it('opens the menu with a tap on its button, and goes to the last gate when it is held', () => {
    const hw = fakePad();
    const { input, play } = hands(hw);
    const asked: string[] = [];
    input.onCommand = (command) => asked.push(command);
    const s = Sim.flat().place(0, 0, 0);
    hw.press(9);
    play(s, 0.1);
    hw.let(9);
    play(s, 0.1);
    hw.press(9);
    play(s, 1);
    hw.let(9);
    play(s, 0.1);
    expect(asked).toEqual(['menu', 'gate']);
  });
});

describe('what a phone starts with', () => {
  afterEach(() => startHandheld(false));

  it('is a lighter look, and only what the player changed is saved', () => {
    const [sharp, full] = [C.look.scale, C.shading.full];
    startHandheld();
    expect(C.look.scale).toBeLessThan(sharp);
    expect([full, C.shading.full]).toEqual([true, false]);
    expect(changed()).toEqual({});
    C.look.scale = sharp;
    expect(changed()).toEqual({ look: { scale: sharp } });
    resetConfig();
    expect(C.look.scale).toBeLessThan(sharp);
    applyChanges({ shading: { full: true } });
    expect(C.shading.full).toBe(true);
    startHandheld(false);
    expect([C.look.scale, C.shading.full]).toEqual([sharp, full]);
  });
});
