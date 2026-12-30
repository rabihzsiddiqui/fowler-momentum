/** Movements up to this many pixels are always believed, and against the current turn up to this many. */
const SMALL = 40;
const SMALL_BACK = 120;
/** Events further apart than this have nothing to do with each other (ms). */
const APART = 90;
/** The next event confirms a movement when it is at least this share as fast. */
const CONFIRM = 0.4;

/**
 * Takes the false jumps out of a captured mouse.
 *
 * While a page holds the mouse, Chromium keeps the real cursor inside the window: whenever it gets
 * near the edge, it is put back in the middle. On Windows that hop can arrive here as mouse
 * movement of a third of the window against the turn, once per few centimetres of travel.
 *
 * A hand never does that. It speeds up and slows down over several events, so a movement that is
 * far faster than the one before it, or suddenly runs against it, has to be confirmed by the next
 * event. Until then the view turns on at the speed it had. A real flick loses nothing: the rest of
 * it follows one event later.
 */
export class MouseFilter {
  /** Speed of the last movement that was believed, in pixels per millisecond, and when it came. */
  private vx = 0;
  private vy = 0;
  private time = -1e9;
  /** A movement that waits for its confirmation: its speed, and what has not been applied yet. */
  private held: { vx: number; vy: number; x: number; y: number } | null = null;
  /** False jumps so far. */
  dropped = 0;

  constructor(private readonly apply: (x: number, y: number) => void) {}

  /** `limit`: how many times faster than before a movement may get at once. 0 believes everything. */
  feed(x: number, y: number, now: number, limit: number): void {
    if (x === 0 && y === 0) return;
    const past = now - this.time;
    const fresh = past > APART;
    // Speeds instead of pixels, because a slow frame gathers the movement of several.
    const gap = Math.min(Math.max(past, 4), 50);
    const vx = x / gap;
    const vy = y / gap;
    const speed = Math.hypot(vx, vy);
    this.time = now;

    const { held } = this;
    if (held) {
      this.held = null;
      if (!fresh && vx * held.vx + vy * held.vy > 0 && speed > CONFIRM * Math.hypot(held.vx, held.vy)) {
        this.apply(held.x, held.y);
        [this.vx, this.vy] = [held.vx, held.vy];
      } else this.dropped++;
    }
    if (fresh) this.vx = this.vy = 0;

    const size = Math.hypot(x, y);
    const back = vx * this.vx + vy * this.vy < 0;
    const wild = back ? size > SMALL_BACK : size > SMALL && speed > limit * Math.max(Math.hypot(this.vx, this.vy), SMALL / 16);
    if (limit > 0 && wild) {
      const on = [this.vx * gap, this.vy * gap];
      this.held = { vx, vy, x: x - on[0], y: y - on[1] };
      if (!fresh) this.apply(on[0], on[1]);
      return;
    }
    [this.vx, this.vy] = [vx, vy];
    this.apply(x, y);
  }
}
