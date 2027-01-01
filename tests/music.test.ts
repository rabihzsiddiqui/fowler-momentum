import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Music } from '../src/audio/music';
import { C, resetConfig } from '../src/config';
import { MAPS } from '../src/level/maps';

const page = { hidden: false, listeners: [] as (() => void)[], addEventListener: (_: string, f: () => void) => page.listeners.push(f) };
/** The last volume the output was sent to. */
let volume = 0;
const players: Player[] = [];

class Player {
  src = '';
  loop = false;
  paused = true;
  currentTime = 0;
  constructor() {
    players.push(this);
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

class Context {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  createGain() {
    const gain = { value: 0, cancelScheduledValues() {}, setTargetAtTime: (v: number) => (volume = v) };
    return { gain, connect: (to: unknown) => to };
  }
  createMediaElementSource() {
    return { connect: (to: unknown) => to };
  }
  async resume() {
    this.state = 'running';
  }
  async suspend() {
    this.state = 'suspended';
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', page);
  vi.stubGlobal('Audio', Player);
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('fetch', async () => new Response(new ArrayBuffer(8)));
  page.hidden = false;
  page.listeners.length = players.length = volume = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetConfig();
});

/** Music that plays on the mountain. */
async function playing(): Promise<[Music, Player]> {
  const music = new Music();
  music.set('expanses');
  await vi.waitFor(() => expect(players[0]?.paused).toBe(false));
  return [music, players[0]];
}

describe('the music', () => {
  it('belongs to the mountain, and the citadel has none', () => {
    expect(MAPS.map((m) => m.music)).toEqual(['expanses', null]);
  });

  it('repeats, and stands still while the game does', async () => {
    const [music, player] = await playing();
    expect(player.loop).toBe(true);
    expect(volume).toBeGreaterThan(0);
    music.run(false);
    expect(volume).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(player.paused).toBe(true);
    player.currentTime = 42;
    music.run(true);
    expect([player.paused, player.currentTime]).toEqual([false, 42]);
  });

  it('goes on when the menu was only open for a blink', async () => {
    const [music, player] = await playing();
    music.run(false);
    vi.advanceTimersByTime(100);
    music.run(true);
    vi.advanceTimersByTime(5000);
    expect(player.paused).toBe(false);
    expect(volume).toBeGreaterThan(0);
  });

  it('follows its volume and the volume of everything, and costs nothing at zero', async () => {
    const [music, player] = await playing();
    const before = volume;
    C.sound.music = 0.5;
    music.follow();
    expect(volume).toBeCloseTo(before / 2, 6);
    C.sound.volume = 0;
    music.follow();
    vi.advanceTimersByTime(1000);
    expect([volume, player.paused]).toEqual([0, true]);
  });

  it('is quiet in a hidden window and on the other map, and starts over on the way back', async () => {
    const [music, player] = await playing();
    page.hidden = true;
    for (const f of page.listeners) f();
    expect(volume).toBe(0);
    page.hidden = false;
    for (const f of page.listeners) f();
    expect(volume).toBeGreaterThan(0);
    player.currentTime = 100;
    music.set(null);
    expect(volume).toBe(0);
    vi.advanceTimersByTime(1000);
    music.set('expanses');
    expect([player.paused, player.currentTime]).toEqual([false, 0]);
  });

  it('can be heard for a moment in the menu while its volume is moved', async () => {
    const [music, player] = await playing();
    music.run(false);
    vi.advanceTimersByTime(1000);
    music.taste();
    expect([player.paused, volume > 0]).toEqual([false, true]);
    vi.advanceTimersByTime(4000);
    expect([player.paused, volume]).toEqual([true, 0]);
  });
});
