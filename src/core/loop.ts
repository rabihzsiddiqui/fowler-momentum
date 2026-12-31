export const TICK = 1 / 120;
const MAX_FRAME = 0.1;

/** Runs the simulation in fixed ticks and tells the renderer how far it is between two of them. */
export class FixedLoop {
  private bank = 0;
  private readonly tick: (dt: number) => void;
  private readonly frame: (dt: number, alpha: number, real: number, raw: number) => void;
  timeScale = 1;
  /** The game stands still, but goes on being drawn. */
  paused = false;
  /** Seconds left in which the game only crawls. A heavy hit asks for this. */
  hold = 0;
  /** Speed of time during a hold. */
  crawl = 0.04;

  /**
   * `frame` gets the time that passed in the game, the time without hitstop, and what the frame
   * really took. Only the last one says how fast the machine is.
   */
  constructor(tick: (dt: number) => void, frame: (dt: number, alpha: number, real: number, raw: number) => void) {
    this.tick = tick;
    this.frame = frame;
  }

  advance(realDt: number): void {
    if (this.paused) return this.frame(0, this.bank / TICK, 0, realDt);
    const real = Math.min(realDt, MAX_FRAME) * this.timeScale;
    const held = Math.min(this.hold, real);
    this.hold -= held;
    let dt = real - held + held * this.crawl;
    this.bank += dt;
    while (this.bank >= TICK) {
      const before = this.hold;
      this.tick(TICK);
      this.bank -= TICK;
      if (this.hold > before && this.bank >= TICK) {
        // A hit freezes the very tick it lands on. What was left of this frame is dropped.
        dt -= this.bank;
        this.bank = 0;
      }
    }
    this.frame(dt, this.bank / TICK, real, realDt);
  }

  start(): void {
    let last = performance.now();
    const step = (now: number) => {
      requestAnimationFrame(step);
      const dt = (now - last) / 1000;
      last = now;
      if (dt > 0) this.advance(dt);
    };
    requestAnimationFrame(step);
  }
}
