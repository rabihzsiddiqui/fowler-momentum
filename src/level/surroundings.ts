import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Points,
  ShaderMaterial, type Texture, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from '../config';
import { AIR, LIGHT, airUniforms } from '../render/mood';
import { Beyond } from './beyond';
import { pointedRoof, windowTexture } from './citadel';
import { type FarShadow, surface } from './surface';
import { type Skin, type Skins, TILE } from './textures';

const HOME = new Vector3(8, 0, 0);
/** Tops of the towers that birds circle: three of the keep, and one of the lone ones. */
const SPIRES = [new Vector3(28, 74, 186), new Vector3(52, 54, 170), new Vector3(8, 46, 168), new Vector3(HOME.x + Math.sin(1.36) * 165, 40, Math.cos(1.36) * 165)];

/** Repeatable random numbers, so the view never changes. */
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Sum of a few waves around the circle, about -1 to 1. */
function waves(seed: number, count: number, first: number): (a: number) => number {
  const r = dice(seed);
  const list = Array.from({ length: count }, (_, i) => ({ k: Math.round(first * 1.7 ** i), p: r() * 6.283, a: 0.62 ** i }));
  const sum = list.reduce((s, w) => s + w.a, 0);
  return (a) => list.reduce((s, w) => s + w.a * Math.sin(a * w.k + w.p), 0) / sum;
}

/** The rock the citadel stands on. */
function cliffs(skins: Skins, far: FarShadow, env: Texture): Mesh {
  const w = 75;
  const d = 78;
  const n = 260;
  const levels = [0, -1.6, -3.5, -7, -12, -19, -28, -40, -56];
  const rough = waves(5, 7, 7);
  const slow = waves(9, 3, 3);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const total = (w + d) * 4;
  for (let j = 0; j < levels.length; j++) {
    for (let i = 0; i <= n; i++) {
      // Walk around the rectangle
      let s = ((i % n) / n) * total;
      let x: number;
      let z: number;
      let nx = 0;
      let nz = 0;
      if (s < w * 2) [x, z, nz] = [s - w, d, 1];
      else if ((s -= w * 2) < d * 2) [x, z, nx] = [w, d - s, 1];
      else if ((s -= d * 2) < w * 2) [x, z, nz] = [w - s, -d, -1];
      else [x, z, nx] = [-w, (s -= w * 2) - d, -1];
      const a = (i / n) * Math.PI * 2;
      const t = -levels[j];
      const out = j === 0 ? 0 : 0.3 + 0.5 * (rough(a) + 1) + t * (0.02 + 0.08 * slow(a)) + 1.4 * rough(a + j * 0.9) * Math.min(1, t / 8) - (t > 14 ? (t - 14) * 0.32 : 0);
      const corner = Math.max(0, Math.abs(x) / w + Math.abs(z) / d - 1.82) * 14;
      pos.push(HOME.x + x + nx * out - Math.sign(x) * corner * Math.min(1, t / 3), levels[j] + (j ? rough(a * 2 + j) * Math.min(1.6, t * 0.16) : 0), z + nz * out - Math.sign(z) * corner * Math.min(1, t / 3));
      uv.push(((i / n) * total) / TILE / 2.5, levels[j] / TILE / 2.5);
    }
  }
  for (let j = 0; j < levels.length - 1; j++) for (let i = 0; i < n; i++) {
    const k = j * (n + 1) + i;
    idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return new Mesh(flat, surface({ skin: skins.rock, bare: true, color: 0xffffff, envMap: env, side: DoubleSide }, far));
}

/** The rest of the citadel: spires on rocks of their own, out of reach. */
function skyline(skins: Skins, far: FarShadow, env: Texture): Group {
  const r = dice(77);
  const walls: BufferGeometry[] = [];
  const roofs: BufferGeometry[] = [];
  const panes: BufferGeometry[] = [];
  const m = new Matrix4();
  const put = (g: BufferGeometry, list: BufferGeometry[], x: number, y: number, z: number, yaw = 0) => {
    const plain = g.index ? g.toNonIndexed() : g;
    plain.deleteAttribute('normal');
    list.push(plain.applyMatrix4(m.makeRotationY(yaw).setPosition(x, y, z)));
  };
  const scaleUv = (g: BufferGeometry, u: number, v: number) => {
    const a = g.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v);
    return g;
  };
  const tower = (x: number, z: number, base: number, top: number, wide: number, windows: boolean) => {
    const h = top - base;
    put(scaleUv(new CylinderGeometry(wide, wide * 1.12, h, 8, 1, true), (wide * 6) / TILE / 1.6, h / TILE / 1.6), walls, x, base + h / 2, z);
    put(scaleUv(new CylinderGeometry(wide * 1.22, wide, wide * 0.55, 8, 1), (wide * 6) / TILE / 1.6, 0.3), walls, x, top - wide * 0.1, z);
    // Four small turrets around the roof
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.39;
      const tx = x + Math.sin(a) * wide * 1.05;
      const tz = z + Math.cos(a) * wide * 1.05;
      put(scaleUv(new CylinderGeometry(wide * 0.2, wide * 0.24, wide * 1.4, 6, 1), 0.6, 1), walls, tx, top + wide * 0.4, tz);
      put(pointedRoof(wide * 0.27, wide * 1.3), roofs, tx, top + wide * 1.1, tz);
    }
    put(pointedRoof(wide * 1.12, wide * (3 + r() * 1.4)), roofs, x, top + wide * 0.15, z);
    if (!windows) return;
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      const reach = wide * Math.cos(Math.PI / 8) * 1.03 + 0.05;
      for (let y = top - wide * 1.6; y > Math.max(base + 10, top - wide * 9); y -= wide * 1.7) {
        if (r() < 0.62) continue;
        put(new PlaneGeometry(wide * 0.3, wide * 0.72), panes, x + Math.sin(a) * reach, y, z + Math.cos(a) * reach, a);
      }
    }
  };
  const wall = (x0: number, z0: number, x1: number, z1: number, base: number, top: number, thick: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    put(scaleUv(new BoxGeometry(thick, top - base, len), len / TILE / 1.6, (top - base) / TILE / 1.6), walls, (x0 + x1) / 2, (top + base) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0));
    const teeth = Math.floor(len / 5);
    for (let i = 0; i < teeth; i++) {
      const t = (i + 0.5) / teeth;
      put(scaleUv(new BoxGeometry(thick * 1.1, 2.2, 2.4), 0.5, 0.4), walls, x0 + (x1 - x0) * t, top + 1.1, z0 + (z1 - z0) * t, Math.atan2(x1 - x0, z1 - z0));
    }
  };
  const rock = (x: number, z: number, wide: number, top: number) => {
    const g = new CylinderGeometry(wide, wide * 0.55, 70, 11, 6, false);
    const p = g.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const k = 0.82 + 0.4 * Math.abs(Math.sin(p.getX(i) * 3.1 + p.getY(i) * 0.7 + p.getZ(i) * 2.3));
      if (p.getY(i) < 34) p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    put(scaleUv(g, 5, 5), stones, x, top - 35, z);
  };
  const stones: BufferGeometry[] = [];

  // The keep, straight ahead at the start of a lap
  rock(28, 172, 58, -4);
  tower(28, 186, -6, 74, 11, true);
  tower(8, 168, -6, 46, 7.5, true);
  tower(52, 170, -6, 54, 8, true);
  tower(-10, 152, -6, 27, 6, true);
  tower(70, 150, -6, 31, 6, true);
  tower(30, 146, -6, 22, 5, true);
  wall(-10, 152, 30, 146, -8, 13, 4);
  wall(30, 146, 70, 150, -8, 13, 4);
  wall(8, 168, 28, 186, -8, 30, 5);
  wall(28, 186, 52, 170, -8, 34, 5);
  // Lone rocks with towers all around
  for (const [a, d, top, wide, n] of [[78, 165, 40, 7, 2], [112, 210, 58, 8, 3], [150, 158, 30, 6, 2], [188, 200, 52, 8, 3], [222, 150, 26, 5.5, 1], [246, 190, 44, 7.5, 2], [276, 170, 34, 6.5, 2], [302, 205, 62, 9, 3]] as const) {
    const k = (a * Math.PI) / 180;
    const x = HOME.x + Math.sin(k) * d;
    const z = Math.cos(k) * d;
    const low = -14 - r() * 10;
    rock(x, z, 17 + n * 5, low + 2);
    for (let i = 0; i < n; i++) {
      const b = r() * 6.28;
      const off = i ? 11 + r() * 5 : 0;
      tower(x + Math.sin(b) * off, z + Math.cos(b) * off, low, top * (i ? 0.45 + r() * 0.3 : 1), wide * (i ? 0.7 : 1), true);
    }
  }

  const group = new Group();
  const add = (list: BufferGeometry[], skin: Skin, tint: number) => {
    const g = mergeGeometries(list);
    g.computeVertexNormals();
    group.add(new Mesh(g, surface({ skin, bare: true, color: tint, envMap: env, side: DoubleSide }, far)));
  };
  add(walls, skins.ashlar, 0xaab2c8);
  add(roofs, skins.roof, 0xc0c0e0);
  add(stones, skins.rock, 0xffffff);
  group.add(new Mesh(mergeGeometries(panes), new MeshBasicMaterial({ map: windowTexture(), color: new Color(0xffffff).multiplyScalar(2.4), alphaTest: 0.5, side: DoubleSide })));
  return group;
}

/** Ranges of mountains around the valley, each paler than the one before it. */
function mountains(): Mesh {
  const r = dice(31);
  const table = Float32Array.from({ length: 4096 }, r);
  // Noise on a ring: `a` repeats after `period` steps.
  const at = (i: number, j: number, seed: number) => table[(((i * 73) ^ (j * 179) ^ (seed * 283)) >>> 0) & 4095];
  const noise = (x: number, y: number, period: number, seed: number) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = (x - i) ** 2 * (3 - 2 * (x - i));
    const v = (y - j) ** 2 * (3 - 2 * (y - j));
    const p = (k: number) => ((k % period) + period) % period;
    const top = at(p(i), j, seed) * (1 - u) + at(p(i + 1), j, seed) * u;
    const low = at(p(i), j + 1, seed) * (1 - u) + at(p(i + 1), j + 1, seed) * u;
    return top * (1 - v) + low * v;
  };
  const ridges = (a: number, t: number, seed: number) => {
    let sum = 0;
    let amp = 0.55;
    let k = 17;
    let carry = 1;
    for (let o = 0; o < 6; o++) {
      const n = 1 - Math.abs(noise(a * k, t * k + 3, k, seed + o) * 2 - 1);
      sum += n * n * amp * carry;
      carry = Math.min(1, n * 1.6);
      amp *= 0.5;
      k *= 2;
    }
    return sum;
  };
  const parts: BufferGeometry[] = [];
  for (const [ring, radius, deep, height, seed] of [[0, 380, 190, 150, 3], [1, 560, 260, 270, 19], [2, 800, 330, 420, 41]]) {
    const n = 900;
    const rows = 30;
    const pos: number[] = [];
    const far: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n;
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        const rise = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) ** 1.3;
        const h = ridges(a, (t * deep) / (6.28318 * radius), seed) * height * rise * (0.65 + 0.6 * noise(a * 5, 0.5, 5, seed + 9));
        const d = radius + t * deep;
        pos.push(HOME.x + Math.sin(a * 6.28318) * d, h - 55, Math.cos(a * 6.28318) * d);
        far.push(ring, h / height);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      const k = i * (rows + 1) + j;
      idx.push(k, k + 1, k + rows + 1, k + 1, k + rows + 2, k + rows + 1);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('far', new BufferAttribute(new Float32Array(far), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    parts.push(g);
  }
  const m = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { towards: { value: LIGHT }, ...airUniforms },
    vertexShader: 'attribute vec2 far; varying vec2 f; varying vec3 n; varying vec3 d; varying float y; void main() { f = far; n = normal; y = position.y; d = position - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 f; varying vec3 n; varying vec3 d; varying float y; uniform vec3 towards;
      ${AIR}
      void main() {
        vec3 k = normalize(n); if (k.y < 0.0) k = -k;
        float moon = max(0.0, dot(k, towards));
        float snow = smoothstep(0.3, 0.55, f.y + 0.3 * (k.y - 0.6));
        vec3 rock = mix(vec3(0.008, 0.011, 0.026), vec3(0.09, 0.12, 0.21), snow) * (0.22 + 1.9 * moon * moon);
        vec3 air = airColor(d);
        float haze = clamp(0.3 + 0.2 * f.x + 0.7 * exp(-(y + 30.0) / 38.0), 0.0, 1.0);
        gl_FragColor = vec4(mix(rock, air, haze), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(mergeGeometries(parts), m);
  // Most of it is hidden behind the island, so it comes after everything on it.
  mesh.renderOrder = 40;
  mesh.frustumCulled = false;
  return mesh;
}

/** Sea of mist between the rocks. */
function mist(): Mesh<PlaneGeometry, ShaderMaterial> {
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, ...airUniforms },
    vertexShader: 'varying vec3 w; void main() { w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `
      varying vec3 w; uniform float time;
      ${AIR}
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float value(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float cloud(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * value(p); p = p * 2.1 + 9.0; a *= 0.5; } return s; }
      void main() {
        vec3 d = w - cameraPosition;
        float n = cloud(w.xz * 0.016 + time * vec2(0.012, 0.005) + cloud(w.xz * 0.03 - time * 0.01));
        float a = smoothstep(0.22, 0.62, n) * 0.86 + 0.1;
        a *= smoothstep(900.0, 420.0, length(w.xz)) * smoothstep(1.0, 30.0, length(d));
        gl_FragColor = vec4(airColor(d) * (0.62 + 0.75 * n), a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(1900, 1900).rotateX(-Math.PI / 2), m);
  mesh.position.set(HOME.x, -23, 0);
  mesh.renderOrder = -5;
  return mesh;
}

/** Small lights that drift around her. They live in a box that moves with the eye. */
export class Motes {
  readonly object: Points<BufferGeometry, ShaderMaterial>;

  /** Two colours, the second for about a quarter of them. */
  constructor(count = 260, [most, some]: readonly (readonly number[])[] = [[0.3, 0.6, 1.8], [1.7, 0.95, 0.35]]) {
    const r = dice(5);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = r();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, light: { value: 1 }, scale: { value: 500 } },
      vertexShader: `
        uniform float time; uniform float scale; varying float a; varying float warm;
        void main() {
          const vec3 box = vec3(34.0, 13.0, 34.0);
          vec3 q = position;
          vec3 way = vec3(sin(q.y * 40.0), 0.0, cos(q.z * 40.0)) * 0.35;
          vec3 p = q * box + way * time + 0.6 * vec3(sin(time * 0.5 + q.x * 60.0), sin(time * 0.37 + q.y * 60.0) + 0.16 * time, cos(time * 0.43 + q.z * 60.0));
          p = cameraPosition + mod(p - cameraPosition, box) - 0.5 * box;
          vec4 v = viewMatrix * vec4(p, 1.0);
          vec3 edge = abs(p - cameraPosition) / (0.5 * box);
          a = (1.0 - smoothstep(0.7, 1.0, max(edge.x, max(edge.y, edge.z)))) * smoothstep(0.8, 3.0, -v.z) * (0.45 + 0.55 * sin(time * (0.8 + q.x) + q.z * 90.0)) * step(-1.0, p.y);
          warm = step(0.72, fract(q.x * 17.0));
          gl_Position = projectionMatrix * v;
          gl_PointSize = max(1.0, (0.05 + 0.05 * fract(q.z * 31.0)) * scale / max(0.1, -v.z));
        }`,
      fragmentShader: `
        varying float a; varying float warm; uniform float light;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(mix(vec3(${most.join(', ')}), vec3(${some.join(', ')}), warm), pow(max(0.0, 1.0 - d), 2.0) * max(0.0, a) * light);
          #include <colorspace_fragment>
        }`,
    });
    this.object = new Points(g, m);
    this.object.frustumCulled = false;
    this.object.renderOrder = 3;
  }

  update(dt: number, pixels: number, light: number): void {
    const { uniforms } = this.object.material;
    uniforms.time.value += dt;
    uniforms.light.value = light;
    uniforms.scale.value = pixels;
  }
}

/** Everything beyond the island. */
export class Surroundings {
  readonly object = new Group();
  private readonly sea = mist();
  private readonly motes = new Motes();
  private readonly beyond = new Beyond(HOME, SPIRES);

  constructor(skins: Skins, env: Texture, far: FarShadow) {
    const rocks = cliffs(skins, far, env);
    const towers = skyline(skins, far, env);
    this.object.add(mountains(), this.sea, rocks, towers, this.motes.object, this.beyond.object);
  }

  update(dt: number, pixels: number): void {
    this.sea.material.uniforms.time.value += dt;
    this.beyond.update(dt);
    this.motes.update(dt, pixels, C.look.motes);
  }
}
