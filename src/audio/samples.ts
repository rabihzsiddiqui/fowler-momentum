/**
 * The recordings in `assets/sounds`. Most come from Peak Fowler, the scripts in `tools` made the rest.
 * A number at the end of a name marks one of several takes.
 * They are files of their own that arrive in the background, so nobody waits for them to get into the game.
 */
const FILES = import.meta.glob<string>('../../assets/sounds/*.wav', { query: '?no-inline', import: 'default', eager: true });

/** Every recording without the number of its take. */
export const SOUNDS = [
  // Spells and the charged strike
  'bolt', 'ember', 'ray', 'blast', 'bolt-charge', 'gold-charge', 'bolt-overcharge', 'bolt-full', 'bolt-release', 'bolt-land', 'burst',
  // Blows
  'hit', 'slam', 'thud', 'chip', 'hurt', 'takedown',
  // Opponents
  'ember-charge', 'shock', 'voice-tusk-strain', 'voice-tusk-cast', 'voice-tusk-light', 'voice-tusk-heavy', 'voice-tusk-death',
  // Blades through the air
  'swing', 'swing-sword',
  // Movement
  'jump', 'land', 'ram', 'bird', 'flap', 'step', 'skid', 'slide', 'wind',
  // Choices and the sealed gate
  'switch', 'start',
  // Janah and Janahayn
  'join', 'part',
  // Her voice
  'voice-jump', 'voice-vault', 'voice-climb', 'voice-leap', 'voice-land', 'voice-quick', 'voice-kick', 'voice-power', 'voice-strain', 'voice-cast', 'voice-overcast', 'voice-light', 'voice-heavy', 'voice-death',
] as const;
export type SoundName = (typeof SOUNDS)[number];

const fileOf = (path: string) => path.replace(/^.*\/|\.wav$/g, '');
const nameOf = (file: string) => file.replace(/-\d+$/, '');

/** Names and how many takes each has. */
export function catalogue(): Map<string, number> {
  const out = new Map<string, number>();
  for (const path of Object.keys(FILES)) {
    const name = nameOf(fileOf(path));
    out.set(name, (out.get(name) ?? 0) + 1);
  }
  return out;
}

export interface Take {
  /** Name with the number of the take. */
  file: string;
  buffer: AudioBuffer;
  /** Seconds until it is close to its loudest. */
  rise: number;
}

/** When the sound first gets to half of the most it reaches. */
export function riseOf(sound: Float32Array, rate: number): number {
  const step = Math.round(rate * 0.01);
  const levels: number[] = [];
  for (let i = 0; i < sound.length; i += step) levels.push(sound.subarray(i, i + step).reduce((sum, v) => sum + v * v, 0));
  const most = levels.reduce((a, b) => Math.max(a, b), 0);
  return (levels.findIndex((v) => v >= most / 4) * step) / rate;
}

export class Samples {
  private readonly bytes = new Map<string, Promise<ArrayBuffer>>();
  private readonly takes = new Map<string, Take[]>();

  /** Starts to download everything. */
  fetch(): void {
    for (const [path, address] of Object.entries(FILES)) {
      const answer = fetch(address).then((r) => {
        if (!r.ok) throw new Error(`${address}: ${r.status}`);
        return r.arrayBuffer();
      });
      // The game plays fine without one of its sounds.
      answer.catch(() => {});
      this.bytes.set(path, answer);
    }
  }

  /** Makes everything ready to play, each as soon as it is there. */
  async unpack(ctx: BaseAudioContext): Promise<void> {
    await Promise.all(
      [...this.bytes].map(async ([path, bytes]) => {
        try {
          const file = fileOf(path);
          const buffer = await ctx.decodeAudioData(await bytes);
          const name = nameOf(file);
          this.takes.set(name, [...(this.takes.get(name) ?? []), { file, buffer, rise: riseOf(buffer.getChannelData(0), buffer.sampleRate) }]);
        } catch {
          /* stays silent */
        }
      }),
    );
    this.bytes.clear();
  }

  /** Any take but the last one played, or the one that is asked for. */
  pick(name: SoundName, file?: string): Take | null {
    const takes = this.takes.get(name);
    if (!takes?.length) return null;
    const wanted = file ? takes.findIndex((t) => t.file === file) : -1;
    const [take] = takes.splice(wanted >= 0 ? wanted : Math.floor(Math.random() * Math.max(1, takes.length - 1)), 1);
    takes.push(take);
    return take;
  }
}
