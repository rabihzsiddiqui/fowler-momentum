import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three';
import type { ArcPart, BoxPart, Part } from './builder';

const _m = new Matrix4();
const ONE = new Vector3(1, 1, 1);

/** Box with UVs in metres, so textures keep one scale everywhere. */
function boxGeometry(p: BoxPart): BufferGeometry {
  const g = new BoxGeometry(p.size.x, p.size.y, p.size.z);
  const uv = g.getAttribute('uv');
  const { x, y, z } = p.size;
  const spans = [[z, y], [z, y], [x, z], [x, z], [x, y], [x, y]];
  for (let face = 0; face < 6; face++) {
    for (let i = 0; i < 4; i++) {
      const k = face * 4 + i;
      uv.setXY(k, (uv.getX(k) - 0.5) * spans[face][0], (uv.getY(k) - (face === 2 || face === 3 ? 0.5 : 0)) * spans[face][1]);
    }
  }
  return g.applyMatrix4(_m.compose(p.center, p.rotation, ONE));
}

function arcGeometry(p: ArcPart): BufferGeometry {
  const steps = Math.max(8, Math.ceil((p.sweep * p.outer) / 0.35));
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[][], u: number[][]) => {
    const k = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    for (const v of n) nor.push(...v);
    for (const v of u) uv.push(...v);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const y0 = p.center.y;
  const y1 = y0 + p.height;
  const at = (a: number, r: number, y: number) => [p.center.x + Math.sin(a) * r, y, p.center.z + Math.cos(a) * r];
  for (let i = 0; i < steps; i++) {
    const a = p.from + (p.sweep * i) / steps;
    const b = p.from + (p.sweep * (i + 1)) / steps;
    const na = [Math.sin(a), 0, Math.cos(a)];
    const nb = [Math.sin(b), 0, Math.cos(b)];
    const neg = (n: number[]) => n.map((v) => -v);
    const ua = a * p.outer;
    const ub = b * p.outer;
    quad(at(a, p.outer, y0), at(b, p.outer, y0), at(b, p.outer, y1), at(a, p.outer, y1), [na, nb, nb, na], [[ua, 0], [ub, 0], [ub, p.height], [ua, p.height]]);
    if (p.inner > 0)
      quad(at(b, p.inner, y0), at(a, p.inner, y0), at(a, p.inner, y1), at(b, p.inner, y1), [neg(nb), neg(na), neg(na), neg(nb)], [[ub, 0], [ua, 0], [ua, p.height], [ub, p.height]]);
    const t = [0, 1, 0];
    quad(at(a, p.inner, y1), at(a, p.outer, y1), at(b, p.outer, y1), at(b, p.inner, y1), [t, t, t, t], [[0, ua], [p.outer - p.inner, ua], [p.outer - p.inner, ub], [0, ub]]);
  }
  for (const [a, s] of [[p.from, -1], [p.from + p.sweep, 1]] as const) {
    const n = [Math.cos(a) * s, 0, -Math.sin(a) * s];
    const w = p.outer - p.inner;
    const c = [at(a, p.inner, y0), at(a, p.outer, y0), at(a, p.outer, y1), at(a, p.inner, y1)];
    const u = [[0, 0], [w, 0], [w, p.height], [0, p.height]];
    if (s > 0) quad(c[1], c[0], c[3], c[2], [n, n, n, n], [u[1], u[0], u[3], u[2]]);
    else quad(c[0], c[1], c[2], c[3], [n, n, n, n], u);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export const partGeometry = (p: Part): BufferGeometry => (p.kind === 'box' ? boxGeometry(p) : arcGeometry(p));
