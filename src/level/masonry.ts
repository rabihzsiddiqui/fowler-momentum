import { BufferAttribute, BufferGeometry, Matrix3, type Matrix4, Vector3 } from 'three';
import type { ArcPart, BoxPart } from './builder';
import { TILE } from './textures';

const _p = new Vector3();
const _u = new Vector3();
const _v = new Vector3();
const _n = new Vector3();
const _x = new Vector3();
const _m3 = new Matrix3();

/** Collects geometry of one material. Every point also has a tint and room for baked light. */
export class Chunk {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly tint: number[] = [];
  readonly index: number[] = [];

  private push(p: Vector3, n: Vector3, u: number, v: number, tint: number): number {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.tint.push(tint);
    return this.tint.length - 1;
  }

  /** Flat rectangle around `c`, spanned by the half extents `a` and `b`, cut into cells so that baked light has somewhere to live. */
  sheet(c: Vector3, a: Vector3, b: Vector3, n: Vector3, uvAxes: [Vector3, Vector3], cell: number, tint = 1): void {
    const nu = Math.max(1, Math.min(64, Math.round((a.length() * 2) / cell)));
    const nv = Math.max(1, Math.min(64, Math.round((b.length() * 2) / cell)));
    const first = this.tint.length;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        _p.copy(c).addScaledVector(a, (i / nu) * 2 - 1).addScaledVector(b, (j / nv) * 2 - 1);
        this.push(_p, n, _p.dot(uvAxes[0]) / TILE, _p.dot(uvAxes[1]) / TILE, tint);
      }
    }
    const flip = _x.crossVectors(a, b).dot(n) < 0;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const k = first + j * (nu + 1) + i;
        const l = k + nu + 1;
        if (flip) this.index.push(k, l, k + 1, k + 1, l, l + 1);
        else this.index.push(k, k + 1, l, k + 1, l + 1, l);
      }
    }
  }

  /** Any other geometry. */
  add(g: BufferGeometry, m: Matrix4, tint = 1): void {
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const first = this.tint.length;
    _m3.getNormalMatrix(m);
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(m);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_m3).normalize();
      this.push(_p, _n, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, tint);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(first + g.index.getX(i));
    else for (let i = 0; i < pos.count; i++) this.index.push(first + i);
  }

  geometry(light?: (p: Vector3, n: Vector3, out: Float32Array, at: number, way: Float32Array, wayAt: number) => void): BufferGeometry {
    const count = this.tint.length;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('tint', new BufferAttribute(new Float32Array(this.tint), 1));
    const baked = new Float32Array(count * 4);
    const way = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      baked[i * 4 + 3] = 1;
      light?.(_p.fromArray(this.position, i * 3), _n.fromArray(this.normal, i * 3), baked, i * 4, way, i * 3);
    }
    g.setAttribute('baked', new BufferAttribute(baked, 4));
    g.setAttribute('lampWay', new BufferAttribute(way, 3));
    g.setIndex(count > 65535 ? new BufferAttribute(new Uint32Array(this.index), 1) : new BufferAttribute(new Uint16Array(this.index), 1));
    return g;
  }
}

/** Which chunk each side of a block goes into. */
export interface Sides {
  top: Chunk;
  side: Chunk;
  bottom: Chunk | null;
}

const CELL = 0.8;

/** Block with worn, slightly cut edges that catch the light. It never leaves its collider. */
export function addBlock(p: BoxPart, to: Sides, tint = 1, bevel = 0.028): void {
  const axes = [0, 1, 2].map((i) => new Vector3().setComponent(i, 1).applyQuaternion(p.rotation));
  const h = [p.size.x / 2, p.size.y / 2, p.size.z / 2];
  const b = Math.min(bevel, Math.min(...h) * 0.35);
  const c = new Vector3();
  const flat: [Vector3, Vector3] = [axes[0], axes[2]];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    const k = (i + 2) % 3;
    for (const s of [1, -1]) {
      _n.copy(axes[i]).multiplyScalar(s);
      const chunk = i !== 1 ? to.side : s > 0 ? to.top : to.bottom;
      if (chunk) {
        c.copy(p.center).addScaledVector(_n, h[i]);
        const uv: [Vector3, Vector3] = i === 1 ? flat : [axes[i === 0 ? 2 : 0], axes[1]];
        chunk.sheet(c, _u.copy(axes[j]).multiplyScalar(h[j] - b), _v.copy(axes[k]).multiplyScalar(h[k] - b), _n, uv, CELL, tint);
      }
      // Cut edge towards the next axis, on both of its sides
      for (const t of [1, -1]) {
        const low = (i === 1 && s < 0) || (j === 1 && t < 0);
        if (low && !to.bottom) continue;
        const n = axes[i].clone().multiplyScalar(s).addScaledVector(axes[j], t).normalize();
        c.copy(p.center).addScaledVector(axes[i], s * (h[i] - b / 2)).addScaledVector(axes[j], t * (h[j] - b / 2));
        _u.copy(axes[i]).multiplyScalar((-s * b) / 2).addScaledVector(axes[j], (t * b) / 2);
        _v.copy(axes[k]).multiplyScalar(h[k] - b);
        to.side.sheet(c, _u, _v, n, i === 1 || j === 1 ? [axes[k], axes[1]] : [axes[i], axes[1]], CELL, tint * 1.25);
      }
    }
  }
}

/** Bent wall. */
export function addArc(p: ArcPart, chunk: Chunk, tint = 1): void {
  const steps = Math.max(8, Math.ceil((p.sweep * p.outer) / CELL));
  const rows = Math.max(1, Math.round(p.height / CELL));
  const c = new Vector3();
  const up = new Vector3(0, 1, 0);
  const half = new Vector3(0, p.height / rows / 2, 0);
  const along = new Vector3();
  const n = new Vector3();
  const strip = (r: number, side: number) => {
    // Shared corners, so the wall is lit as one smooth curve.
    const first = chunk.tint.length;
    for (let i = 0; i <= steps; i++) {
      const a = p.from + (p.sweep * i) / steps;
      n.set(Math.sin(a) * side, 0, Math.cos(a) * side);
      for (let j = 0; j <= rows; j++) {
        const y = (p.height * j) / rows;
        chunk.position.push(p.center.x + Math.sin(a) * r, p.center.y + y, p.center.z + Math.cos(a) * r);
        chunk.normal.push(n.x, n.y, n.z);
        chunk.uv.push((a * p.outer) / TILE, (p.center.y + y) / TILE);
        chunk.tint.push(tint);
      }
    }
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < rows; j++) {
        const k = first + i * (rows + 1) + j;
        const l = k + rows + 1;
        if (side > 0) chunk.index.push(k, l, k + 1, k + 1, l, l + 1);
        else chunk.index.push(k, k + 1, l, k + 1, l + 1, l);
      }
    }
  };
  strip(p.outer, 1);
  if (p.inner > 0) strip(p.inner, -1);
  const mid = (p.inner + p.outer) / 2;
  const wide = (p.outer - p.inner) / 2;
  for (let i = 0; i < steps; i++) {
    const a = p.from + (p.sweep * (i + 0.5)) / steps;
    n.set(Math.sin(a), 0, Math.cos(a));
    along.set(Math.cos(a), 0, -Math.sin(a));
    c.copy(p.center).addScaledVector(n, mid).setY(p.center.y + p.height);
    chunk.sheet(c, along.clone().multiplyScalar(((p.sweep / steps) * mid) / 2 + 0.01), n.clone().multiplyScalar(wide), up, [along.clone(), n.clone()], CELL * 2, tint);
  }
  for (const [a, s] of [[p.from, -1], [p.from + p.sweep, 1]] as const) {
    n.set(Math.sin(a), 0, Math.cos(a));
    along.set(Math.cos(a) * s, 0, -Math.sin(a) * s);
    for (let j = 0; j < rows; j++) {
      c.copy(p.center).addScaledVector(n, mid).setY(p.center.y + (p.height * (j + 0.5)) / rows);
      chunk.sheet(c, n.clone().multiplyScalar(wide), half, along, [n.clone(), up], CELL, tint);
    }
  }
}
