import { type Course, type CourseEvent, clock, gap } from '../sim/course';

/** Lap time, next gate and best lap at the top of the picture. */
export class LapClock {
  private readonly el = document.createElement('div');
  private readonly time = this.line('time');
  private readonly next = this.line('next');
  private readonly note = this.line('note');
  /** Seconds the last message stays. */
  private left = 0;
  /** The finished lap stays on the clock for a moment, while the next one already counts. */
  private frozen: number | null = null;

  constructor(parent: HTMLElement, private readonly course: Course) {
    this.el.className = 'lap';
    parent.append(this.el);
  }

  private line(name: string): HTMLElement {
    const e = document.createElement('div');
    e.className = name;
    this.el.append(e);
    return e;
  }

  private say(text: string, tone: '' | 'good' | 'bad', seconds: number): void {
    this.note.textContent = text;
    this.note.className = `note ${tone}`;
    this.left = seconds;
  }

  clear(): void {
    this.left = 0;
    this.frozen = null;
  }

  handle(e: CourseEvent): void {
    const tone = (delta: number) => (delta <= 0 ? 'good' : 'bad');
    if (e.type === 'gate') {
      this.frozen = null;
      if (e.delta === null) this.say(clock(e.time), '', 2.5);
      else this.say(gap(e.delta), tone(e.delta), 2.5);
    } else if (e.type === 'open') this.say('The gate is open', 'good', 2);
    else if (e.type === 'finish') {
      this.frozen = e.lap.time;
      if (e.delta === null) this.say('First lap done', 'good', 5);
      else this.say(e.best ? `New best, ${gap(e.delta)}` : gap(e.delta), tone(e.delta), 5);
    }
  }

  update(dt: number): void {
    const { course } = this;
    this.left = Math.max(0, this.left - dt);
    if (this.left === 0) this.frozen = null;
    this.note.style.opacity = String(Math.min(1, this.left * 3));
    const best = course.best ? `Best ${clock(course.best.time)}` : '';
    this.el.classList.toggle('idle', !course.running);
    this.time.textContent = course.running ? clock(this.frozen ?? course.time) : (best || 'Full loop');
    this.next.textContent = course.running
      ? course.shut
        ? 'Land a hit to open the gate'
        : `${course.next === 0 ? 'Finish' : course.gates[course.next].name}  ${course.next || course.gates.length}/${course.gates.length}${best && `  ·  ${best}`}`
      : 'Run through the arch to start the clock';
  }
}
