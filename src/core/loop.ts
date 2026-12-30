export const TICK = 1 / 120;
const MAX_FRAME = 0.1;

/** Runs the simulation in fixed ticks and tells the renderer how far it is between two of them. */
export class FixedLoop {
  private bank = 0;
  private readonly tick: (dt: number) => void;
  private readonly frame: (dt: number, alpha: number) => void;
  timeScale = 1;

  constructor(tick: (dt: number) => void, frame: (dt: number, alpha: number) => void) {
    this.tick = tick;
    this.frame = frame;
  }

  advance(realDt: number): void {
    const dt = Math.min(realDt, MAX_FRAME) * this.timeScale;
    this.bank += dt;
    while (this.bank >= TICK) {
      this.tick(TICK);
      this.bank -= TICK;
    }
    this.frame(dt, this.bank / TICK);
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
