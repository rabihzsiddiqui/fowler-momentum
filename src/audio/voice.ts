/**
 * When somebody uses their voice. Kestrel and the brute say one thing at a time: what matters more cuts short what matters less.
 * The rules are Peak Fowler's. Things that happen many times a second stay silent, or a voice soon grates.
 */

/** `jump` is a breath, `leap` a shout in the air, `strain` holding a charge or winding up, `cast` a big blow and `overcast` the biggest. */
export type Line = 'jump' | 'leap' | 'strain' | 'cast' | 'overcast' | 'light' | 'heavy' | 'death';

/** `gap` is how many seconds must pass before the same is said again. */
const LINES: Record<Line, { rank: number; gap: number }> = {
  jump: { rank: 0, gap: 2 },
  leap: { rank: 1, gap: 1 },
  strain: { rank: 2, gap: 0.5 },
  cast: { rank: 3, gap: 1.6 },
  overcast: { rank: 4, gap: 0 },
  light: { rank: 5, gap: 0.9 },
  heavy: { rank: 6, gap: 0.6 },
  death: { rank: 7, gap: 0 },
};

export class Voice {
  private line: Line = 'jump';
  private until = 0;
  private readonly last = new Map<Line, number>();

  /** Whether to say something now, by a clock in seconds. */
  wants(line: Line, now: number): boolean {
    const { rank, gap } = LINES[line];
    return now - (this.last.get(line) ?? -Infinity) >= gap && (now >= this.until || rank > LINES[this.line].rank);
  }

  straining(now: number): boolean {
    return this.line === 'strain' && now < this.until;
  }

  speak(line: Line, now: number, seconds: number): void {
    this.line = line;
    this.until = now + seconds;
    this.last.set(line, now);
  }

  /** Breaks off what is being said. */
  stop(): void {
    this.until = 0;
  }
}
