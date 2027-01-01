import { Box3, Vector3 } from 'three';
import { type Collider, RayHit } from './colliders';

const CELL = 8;
/** Smallest step of a sphere along something it nearly touches (m). */
const GRAZE = 0.02;

export interface Contact {
  /** From the surface towards the capsule. */
  normal: Vector3;
  point: Vector3;
  depth: number;
  collider: Collider;
}

const _box = new Box3();
const _p = new Vector3();
const _q = new Vector3();
const _n = new Vector3();
const _end = new Vector3();
const _hit = new RayHit();

/** Static solids in a flat grid, with the queries the controller needs. */
export class CollisionWorld {
  readonly colliders: Collider[] = [];
  private readonly cells = new Map<number, Collider[]>();
  private readonly found: Collider[] = [];
  private readonly contact: Contact = { normal: new Vector3(), point: new Vector3(), depth: 0, collider: null! };
  private stamp = 0;

  /** Takes everything out again, for another map. */
  clear(): void {
    this.colliders.length = 0;
    this.cells.clear();
  }

  add(collider: Collider): void {
    this.colliders.push(collider);
    const b = collider.aabb;
    for (let x = Math.floor(b.min.x / CELL); x <= Math.floor(b.max.x / CELL); x++) {
      for (let z = Math.floor(b.min.z / CELL); z <= Math.floor(b.max.z / CELL); z++) {
        const key = x * 4096 + z;
        const cell = this.cells.get(key);
        if (cell) cell.push(collider);
        else this.cells.set(key, [collider]);
      }
    }
  }

  /** Solids whose bounds touch `box`. The array is reused by the next query. */
  query(box: Box3): readonly Collider[] {
    this.found.length = 0;
    this.stamp++;
    for (let x = Math.floor(box.min.x / CELL); x <= Math.floor(box.max.x / CELL); x++) {
      for (let z = Math.floor(box.min.z / CELL); z <= Math.floor(box.max.z / CELL); z++) {
        const cell = this.cells.get(x * 4096 + z);
        if (!cell) continue;
        for (const c of cell) {
          if (c.stamp === this.stamp) continue;
          c.stamp = this.stamp;
          if (c.aabb.intersectsBox(box)) this.found.push(c);
        }
      }
    }
    return this.found;
  }

  /** Solids whose bounds come within `reach` of a point. */
  near(p: Vector3, reach: number): readonly Collider[] {
    _box.min.copy(p).subScalar(reach);
    _box.max.copy(p).addScalar(reach);
    return this.query(_box);
  }

  private rayBox(origin: Vector3, dir: Vector3, max: number, pad: number): Box3 {
    _end.copy(origin).addScaledVector(dir, max);
    _box.min.copy(origin).min(_end).subScalar(pad);
    _box.max.copy(origin).max(_end).addScalar(pad);
    return _box;
  }

  raycast(origin: Vector3, dir: Vector3, max: number, out: RayHit): boolean {
    let best = max;
    let any = false;
    for (const c of this.query(this.rayBox(origin, dir, max, 0.01))) {
      if (c.raycast(origin, dir, best, _hit) && _hit.distance <= best) {
        best = _hit.distance;
        out.copy(_hit);
        any = true;
      }
    }
    return any;
  }

  /** Straight down from `origin`. */
  down(origin: Vector3, max: number, out: RayHit): boolean {
    return this.raycast(origin, DOWN, max, out);
  }

  /** Moves a sphere along `dir` and reports where it first touches. A sphere that starts inside is ignored. */
  sphereCast(origin: Vector3, dir: Vector3, radius: number, max: number, out: RayHit): boolean {
    let any = false;
    let best = max;
    for (const c of this.query(this.rayBox(origin, dir, max, radius))) {
      let t = 0;
      // Along a wall that it almost touches the steps get tiny, so they have a smallest size. Otherwise it would run out of them and miss the wall.
      for (let i = 0; ; i++) {
        _p.copy(origin).addScaledVector(dir, t);
        const d = c.closest(_p, _q, _n) - radius;
        if (d < 1e-3) {
          if (i > 0 || d > -1e-3) {
            best = t;
            any = true;
            out.distance = t;
            out.point.copy(_q);
            out.normal.copy(_n);
            out.collider = c;
          }
          break;
        }
        t += Math.max(d, GRAZE);
        if (t > best) break;
      }
    }
    return any;
  }

  /** Signed distance from a point to the nearest solid within `reach`, or `reach` when there is none. `except` does not count. */
  distance(p: Vector3, reach: number, out?: RayHit, except?: Collider): number {
    _box.min.copy(p).subScalar(reach);
    _box.max.copy(p).addScalar(reach);
    let best = reach;
    for (const c of this.query(_box)) {
      if (c === except) continue;
      const d = c.closest(p, _q, _n);
      if (d < best) {
        best = d;
        if (out) {
          out.distance = d;
          out.point.copy(_q);
          out.normal.copy(_n);
          out.collider = c;
        }
      }
    }
    return best;
  }

  /**
   * Deepest contacts of an upright capsule, one per solid. `foot` is the bottom of
   * the capsule. The contact passed to `visit` is reused.
   */
  capsuleContacts(foot: Vector3, height: number, radius: number, visit: (c: Contact) => void): void {
    const y0 = foot.y + radius;
    const y1 = Math.max(y0, foot.y + height - radius);
    _box.min.set(foot.x - radius, foot.y, foot.z - radius);
    _box.max.set(foot.x + radius, y1 + radius, foot.z + radius);
    const list = this.query(_box).slice();
    for (const c of list) {
      const d = deepest(c, foot.x, foot.z, y0, y1);
      if (d >= radius) continue;
      this.contact.depth = radius - d;
      this.contact.normal.copy(_n);
      this.contact.point.copy(_q);
      this.contact.collider = c;
      visit(this.contact);
    }
  }

  capsuleOverlaps(foot: Vector3, height: number, radius: number): boolean {
    let hit = false;
    this.capsuleContacts(foot, height, radius, (c) => {
      if (c.depth > 1e-3) hit = true;
    });
    return hit;
  }
}

const DOWN = new Vector3(0, -1, 0);

/** Smallest distance from a vertical segment to a solid. The distance is convex along it, so narrow it down. */
function deepest(c: Collider, x: number, z: number, y0: number, y1: number): number {
  let lo = y0;
  let hi = y1;
  const at = (y: number) => c.closest(_p.set(x, y, z), _q, _n);
  for (let i = 0; i < 14 && hi - lo > 1e-3; i++) {
    const a = lo + (hi - lo) * 0.382;
    const b = lo + (hi - lo) * 0.618;
    if (at(a) <= at(b)) hi = b;
    else lo = a;
  }
  return at((lo + hi) / 2);
}
