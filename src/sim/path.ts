import { Vector3 } from 'three';
import { hermite, hermiteVelocity } from '../core/math';

const _p = new Vector3();
const _v = new Vector3();

interface Key {
  t: number;
  p: Vector3;
  v: Vector3;
}

/**
 * Motion warping. A trick is a set of key moments pinned to the obstacle, such as
 * "over the edge" or "feet on top". The path starts at whatever position and velocity
 * she arrives with and meets every key exactly, so angle and speed never spoil the contact.
 */
export class WarpPath {
  private readonly keys: Key[] = [];

  /** Keys are added in order of time. */
  key(t: number, p: Vector3, v: Vector3): this {
    this.keys.push({ t, p: p.clone(), v: v.clone() });
    return this;
  }

  get duration(): number {
    return this.keys[this.keys.length - 1].t;
  }

  /** When the path first gets `s` metres past `mark`, measured along `dir`. */
  passes(mark: Vector3, dir: Vector3, s: number): number {
    const T = this.duration;
    for (let i = 0; i <= 60; i++) {
      this.sample((i / 60) * T, _p, _v);
      if (_p.sub(mark).dot(dir) >= s) return (i / 60) * T;
    }
    return T;
  }

  sample(t: number, p: Vector3, v: Vector3): void {
    const k = this.keys;
    let i = 0;
    while (i < k.length - 2 && t > k[i + 1].t) i++;
    const a = k[i];
    const b = k[i + 1];
    const span = b.t - a.t;
    const u = Math.min(1, Math.max(0, (t - a.t) / span));
    for (const c of ['x', 'y', 'z'] as const) {
      p[c] = hermite(a.p[c], a.v[c], b.p[c], b.v[c], span, u);
      v[c] = hermiteVelocity(a.p[c], a.v[c], b.p[c], b.v[c], span, u);
    }
  }
}
