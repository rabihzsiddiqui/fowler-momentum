import { Color, type PerspectiveCamera } from 'three';
import { C } from '../../config';
import { DEG, clamp } from '../../core/math';
import type { Character } from '../../sim/character';
import { PAST } from '../../sim/combat/aiming';
import { COLOURS, OVERCHARGED } from '../aim/radiance';
import { n, svg } from '../svg';

// Kestrel's crosshair from Peak Fowler. It shows while she aims.

/** One of the three floating lines, placed around the middle of the screen. Sizes are in pixels. */
interface Line {
  /** Direction from the middle, in degrees. 90 is straight down. */
  angle: number;
  distance: number;
  length: number;
  width: number;
  /** How much it is bent around the middle. */
  bend: number;
}

/** Every crosshair is the same set of parts, so one can morph into another. */
export interface Shape {
  /** Size of the ring, and how far it has turned into a triangle, 0 to 1. */
  ring: number;
  triangle: number;
  /** Gems set into the ring. */
  gems: number;
  dot: number;
  /** How solid the lines are. */
  lines: number;
  line: [Line, Line, Line];
}

/** How far away an ember lands at each of its lines when she aims level (m). */
export const EMBER_RANGES = [14, 17, 20] as const;
/** How far the lines of a bolt move in once somebody is in the crosshair (px). */
const CLOSER = 5;
/** Points along each half of the ring. Three of these steps lead from one corner of the triangle to the next. */
const HALF = 42;
/** In a window this high the crosshair has its full size. In smaller ones it shrinks, but never to less than this share. */
const FULL = 860;
const SMALLEST = 0.65;

/**
 * How far below the middle an ember is after this many metres, as a slope of the picture. It starts where the line of the
 * camera begins to count, so the camera is that much further away.
 */
export function drop(range: number): number {
  const { emberSpeed, emberLift, emberGravity } = C.aim;
  const fall = (emberGravity * range) / (2 * emberSpeed) - emberLift;
  return ((fall / emberSpeed) * range) / (range + C.aimCamera.distance + PAST);
}

/** `focal` turns slopes into pixels, so the lines of the ember stay true in any window. */
export function shapeOf({ spell, aiming: { charge, over, foe } }: Pick<Character['fight'], 'spell' | 'aiming'>, focal: number): Shape {
  if (spell === 'bolt') {
    // Charging opens the whole thing up: a larger ring, with longer lines further out. Gold opens it once more.
    const more = over >= 1 ? 1 : 0;
    const line = (angle: number): Line => ({ angle, distance: 20 + charge * 15 + more * 11 - (foe ? CLOSER : 0), length: 14 + charge * 20 + more * 12, width: 2.6 + charge * 0.8 + more * 1.4, bend: 2 + charge * 2.8 + more * 1.7 });
    return { ring: 10 + charge * 12 + more * 7, triangle: 0, gems: more * 4, dot: 2 + more, lines: 1, line: [line(90), line(-45), line(-135)] };
  }
  if (spell === 'ember') {
    // They stay put when somebody is in the crosshair, since they mark distances.
    const line = (angle: number, i: number): Line => ({ angle, distance: Math.max(0, drop(EMBER_RANGES[i])) * focal, length: 36 - i * 9, width: 3, bend: 5 - i * 1.26 });
    // The ring keeps to a share of the view, as the lines do, so that it stays clear of the first one. The upper two lines swing down around it.
    const ring = focal * 0.034;
    return { ring, triangle: 0, gems: ring * 0.15, dot: 2, lines: 1, line: [line(90, 2), line(90, 0), line(-270, 1)] };
  }
  // The three lines close in and become the sides of the triangle.
  const line = (angle: number): Line => ({ angle, distance: 4.5, length: 15, width: 1, bend: 0 });
  return { ring: 9, triangle: 1, gems: 0, dot: 1.3, lines: 0, line: [line(90), line(-30), line(-150)] };
}

/** Moves every number in one shape part of the way to another. */
function approach<T extends object>(from: T, to: T, amount: number): void {
  for (const key of Object.keys(to) as (keyof T)[]) {
    const goal = to[key];
    if (typeof goal === 'number') (from[key] as number) += (goal - (from[key] as number)) * amount;
    else approach(from[key] as object, goal as object, amount);
  }
}

type Point = [x: number, y: number];
const join = (points: Point[]) => points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');

function ringPath({ ring, triangle }: Shape): string {
  const right = Array.from({ length: HALF + 1 }, (_, i): Point => {
    const part = i / HALF / 2;
    const angle = part * Math.PI * 2 - Math.PI / 2;
    const fromSide = ((part * 3) % 1) * ((Math.PI * 2) / 3) - Math.PI / 3;
    const radius = ring * (1 - triangle + (triangle * 0.5) / Math.cos(fromSide));
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
  const left = right.map(([x, y]): Point => [-x, y]).reverse();
  return `M${join([...right, ...left.slice(1, -1)])}Z`;
}

const gemsPath = ({ ring, gems: g }: Shape) =>
  [[0, -ring], [ring, 0], [0, ring], [-ring, 0]].map(([x, y]) => `M${n(x)} ${n(y - g)}l${n(g)} ${n(g)}l${n(-g)} ${n(g)}l${n(-g)} ${n(-g)}Z`).join('');

/** A slender blade, bowed slightly around the middle of the screen. */
function linePath({ length, width, bend }: Line): string {
  const half = length / 2;
  return `M${n(-half)} 0Q0 ${n(bend + width)} ${n(half)} 0Q0 ${n(bend - width)} ${n(-half)} 0Z`;
}

/** The triangle jumps as the ray becomes ready. */
const READY: Keyframe[] = [{ transform: 'scale(1.9)', strokeWidth: 4 }, { transform: 'scale(1)', strokeWidth: 2 }];

/** A blade springs this far out from the middle (px), and is drawn this much larger. */
const springTo = (out: number, size: number): Keyframe[] => [
  { opacity: 1, transform: `translateY(${out * 0.45}px) scale(${size * 0.7})` },
  { opacity: 1, transform: `translateY(${out * 1.15}px) scale(${size * 1.25})`, offset: 0.16 },
  { opacity: 1, transform: `translateY(${out}px) scale(${size})`, offset: 0.55 },
  { opacity: 0, transform: `translateY(${out * 1.25}px) scale(${size * 0.8})` },
];
/** The same mark for those who prefer less movement: it stays in place and fades. */
const fadeAt = (out: number, size: number): Keyframe[] => {
  const transform = `translateY(${out}px) scale(${size})`;
  return [{ opacity: 1, transform }, { opacity: 1, transform, offset: 0.5 }, { opacity: 0, transform }];
};
/** Four blades spring out from around the ring. Every other one is mirrored, so that the left side matches the right. */
const BLADES = ['rotate(45)', 'rotate(135)', 'rotate(225)', 'rotate(315)'].map((turn, i) => (i % 2 ? `${turn} scale(-1 1)` : turn));
/** Small and quick for a hit. For a kill, red talons: a scale of the toe, and the claw that hooks out of it. */
const MARKS = {
  hit: { blade: 'M0 -3Q4.5 7 0 20Q-4.5 7 0 -3Z', out: 28, size: 1, lasts: 320 },
  kill: { blade: 'M-4.6 2.2C-7.6 12-6.6 25 11 31C4.4 25 2.4 14 4.4 3.4C1.4.9-1.8.6-4.6 2.2ZM-5-1.4C-1.8-3 2-2.8 5-.6C5.4-4.4 3.6-8.4 0-11C-3.2-8.8-5-5-5-1.4Z', out: 34, size: 1.3, lasts: 850 },
} as const;
type Mark = keyof typeof MARKS;

const gold = new Color(OVERCHARGED);

export class Reticle {
  private readonly root = document.createElement('div');
  private readonly image: SVGSVGElement;
  private readonly lines: SVGPathElement[];
  private readonly rings: SVGPathElement[];
  private readonly gems: SVGPathElement;
  private readonly dot: SVGCircleElement;
  private readonly marks: Record<Mark, SVGPathElement[]>;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly color = new Color();
  private shape: Shape | null = null;
  private time = 0;
  private ready = 1;

  constructor(parent: HTMLElement) {
    this.root.className = 'crosshair';
    parent.append(this.root);
    this.image = svg('svg', {}, this.root);
    this.lines = [0, 1, 2].map(() => svg('path', { class: 'line' }, this.image));
    this.rings = ['ring-edge', 'ring'].map((name) => svg('path', { class: name, pathLength: 1 }, this.image));
    this.gems = svg('path', { class: 'gems' }, this.image);
    this.dot = svg('circle', { class: 'dot' }, this.image);
    const blades = (kind: Mark) => BLADES.map((transform) => svg('path', { d: MARKS[kind].blade }, svg('g', { class: `mark ${kind}`, transform }, this.image)));
    this.marks = { hit: blades('hit'), kill: blades('kill') };
  }

  /** She has just hit somebody, or put an end to them. */
  mark(kind: Mark): void {
    const { out, size, lasts } = MARKS[kind];
    // A kill takes the place of the hits that led to it.
    if (kind === 'kill') for (const blade of this.marks.hit) for (const animation of blade.getAnimations()) animation.cancel();
    for (const blade of this.marks[kind]) {
      for (const animation of blade.getAnimations()) animation.cancel();
      blade.animate((this.still.matches ? fadeAt : springTo)(out, size), { duration: lasts, easing: 'ease-out' });
    }
  }

  /** `height` is that of the picture in pixels of the page. */
  update({ fight }: Character, camera: PerspectiveCamera, height: number, dt: number): void {
    const { aiming, spell } = fight;
    this.root.classList.toggle('on', aiming.on);
    if (!aiming.on) {
      // The next time it opens up from a point.
      this.shape = null;
      return;
    }
    this.time += dt;
    const size = clamp(height / FULL, SMALLEST, 1) * C.hud.size;
    const goal = shapeOf(fight, height / (2 * Math.tan((camera.fov * DEG) / 2)) / size);
    const shape = (this.shape ??= { ...goal, ring: goal.ring * 2.2, line: goal.line.map((l) => ({ ...l, distance: l.distance * 1.8 })) as Shape['line'] });
    approach(shape, goal, 1 - Math.exp(-dt * 13));
    this.image.style.scale = n(size);

    this.root.classList.toggle('on-enemy', aiming.foe !== null);
    this.root.classList.toggle('over', aiming.over >= 1);
    // After a ray the triangle is drawn again side by side. It is whole and bright only when the next one is ready.
    const ready = spell === 'ray' ? clamp(1 - aiming.cooldown / Math.max(C.aim.rayEvery, 1e-3), 0, 1) : 1;
    this.root.classList.toggle('waiting', ready < 1);
    this.root.classList.toggle('lit', spell === 'ray' && ready === 1);
    const ring = this.rings[1];
    ring.style.strokeDasharray = ready < 1 ? `${n(ready)} 1` : '';
    if (ready === 1 && this.ready < 1 && spell === 'ray' && !this.still.matches) ring.animate(READY, { duration: 260, easing: 'ease-out' });
    this.ready = ready;

    this.color.set(COLOURS[spell]).lerp(gold, spell !== 'bolt' ? 0 : aiming.over < 1 ? aiming.over * 0.4 : 1);
    this.root.style.setProperty('--spell', this.color.getStyle());
    for (const r of this.rings) r.setAttribute('d', ringPath(shape));
    this.gems.setAttribute('d', gemsPath(shape));
    this.dot.setAttribute('r', n(shape.dot));
    this.lines.forEach((path, i) => {
      const line = shape.line[i];
      // The lines of a bolt drift a little. Those of an ember mark distances.
      const drift = spell === 'bolt' && !this.still.matches ? Math.sin(this.time * 2.4 + i * 2.1) * 0.8 : 0;
      path.setAttribute('d', linePath(line));
      path.setAttribute('transform', `rotate(${n(line.angle - 90)}) translate(0 ${n(line.distance + drift)})`);
      path.style.opacity = n(shape.lines);
    });
  }
}
