import EXPANSES from '../../assets/music/expanses-of-air.mp3?url';
import { C } from '../config';

/** Where each track is. They are long, so they are played while they are read and never unpacked as a whole. */
const TRACKS = { expanses: EXPANSES } as const;
export type TrackName = keyof typeof TRACKS;

/** Brings the music below the blows and about level with her steps, which are much quieter than a finished track. */
const LEVEL = 0.075;
/** It comes in and goes out at this pace, to about a third (s). */
const IN = 0.5, OUT = 0.08;
/** After this it is too quiet to be missed, and stands still (ms). */
const GONE = 500;
/** How long it is heard in the menu after its volume was moved (ms). */
const TASTE = 2500;

/**
 * The music of a map. It repeats for as long as the game runs and waits where it is while the game does. It has an output of its own, because
 * the one of the effects stands still in the menu, where its volume should be heard.
 */
export class Music {
  private ctx: AudioContext | null = null;
  private gain!: GainNode;
  private player: HTMLAudioElement | null = null;
  /** What the map asks for, and what is in the player or on its way there. */
  private track: TrackName | null = null;
  private loaded: TrackName | null = null;
  private running = true;
  private tasting: ReturnType<typeof setTimeout> | null = null;
  private stopping: ReturnType<typeof setTimeout> | null = null;
  private volume = 0;

  constructor() {
    document.addEventListener('visibilitychange', () => this.follow());
  }

  /** The track of the map she is on. It starts at its beginning. */
  set(track: TrackName | null): void {
    if (track === this.track) return;
    this.track = track;
    if (track && track === this.loaded && this.player) this.player.currentTime = 0;
    if (track) void this.load(track);
    this.follow();
  }

  run(on: boolean): void {
    this.running = on;
    if (on) this.taste(false);
    this.follow();
  }

  /** Plays for a moment, also in the menu and on a map without music. */
  taste(on = true): void {
    if (this.tasting !== null) clearTimeout(this.tasting);
    this.tasting = on ? setTimeout(() => this.taste(false), TASTE) : null;
    if (on) void this.load(this.track ?? 'expanses');
    this.follow();
  }

  /** Call when the player did something, because browsers allow no sound before, and whenever a volume may have changed. */
  follow(): void {
    const wanted = !document.hidden && (this.tasting !== null || (this.running && this.track !== null));
    const volume = wanted ? C.sound.volume * C.sound.music * LEVEL : 0;
    const { player } = this;
    if (!player?.src) return;
    if (volume > 0 && (player.paused || this.stopping !== null)) this.play(player);
    if (!this.ctx || volume === this.volume) return;
    this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, volume > this.volume ? IN : OUT);
    this.volume = volume;
    if (volume === 0) this.stopping = setTimeout(() => this.halt(), GONE);
  }

  private play(player: HTMLAudioElement): void {
    if (this.stopping !== null) clearTimeout(this.stopping);
    this.stopping = null;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext({ latencyHint: 'playback' });
        this.gain = this.ctx.createGain();
        this.gain.gain.value = 0;
        // The volume of the player itself can't be set on an iPhone.
        this.ctx.createMediaElementSource(player).connect(this.gain).connect(this.ctx.destination);
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
      // Too early, before the player did anything. The next key or click tries again.
      void player.play().catch(() => {});
    } catch {
      /* stays silent */
    }
  }

  private halt(): void {
    this.stopping = null;
    this.player?.pause();
    void this.ctx?.suspend().catch(() => {});
  }

  /** The page that hosts the game lets a player read only what the game has fetched itself. */
  private async load(track: TrackName): Promise<void> {
    if (track === this.loaded) return;
    this.loaded = track;
    try {
      const answer = await fetch(TRACKS[track]);
      if (!answer.ok) throw new Error(`${track}: ${answer.status}`);
      const address = URL.createObjectURL(new Blob([await answer.arrayBuffer()], { type: 'audio/mpeg' }));
      if (track !== this.loaded) return URL.revokeObjectURL(address);
      this.player ??= new Audio();
      if (this.player.src) URL.revokeObjectURL(this.player.src);
      this.player.loop = true;
      this.player.src = address;
      this.follow();
    } catch {
      // The game plays fine without it. Another try comes with the next map.
      if (track === this.loaded) this.loaded = null;
    }
  }
}
