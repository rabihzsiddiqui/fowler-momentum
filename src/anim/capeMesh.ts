import {
  Bone, Box3, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial,
  OctahedronGeometry, Quaternion, Skeleton as Bones, SkinnedMesh, Uint16BufferAttribute, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, smoothstep } from '../core/math';
import { C } from '../config';
import type { Cape } from './cape';
import { COLS, HALF, PARTS, ROWS, along, curve, sew } from './capeCut';
import { CHANGE } from './wingMesh';
import type { Skeleton } from './skeleton';

/** Pieces of the drawn cloth between two particles, across and down. */
const ACROSS = 5;
const DOWN = 3;
const WIDE = (COLS - 1) * ACROSS + 1;
const TALL = (ROWS - 1) * DOWN + 1;
const SIDE = WIDE * TALL;
/** Folds of one half that start under the band, and how deep they are (m). */
const PLEATS = 5.5;
const DEEP = 0.011;

/** Outline of a half: the tail starts to narrow here, and ends in a point this far out. */
const NARROWS = 0.52;
const POINT = 0.8;

const _v = new Vector3();
const _w = new Vector3();
const _t = new Vector3();

/** Draws the cloth: a smooth surface through the particles with soft pleats, plus the band and the clasps that hold it. */
export class CapeMesh {
  readonly object = new Group();
  private readonly cloth: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly position: Float32Array;
  private readonly normal: Float32Array;
  /** Column and blend of every drawn point, and the depth of its pleat. */
  private readonly column = new Uint8Array(SIDE);
  private readonly blend = new Float32Array(SIDE);
  private readonly pleat = new Float32Array(SIDE);
  /** The grid with all its drawn rows, but only the columns of particles. */
  private readonly rows = new Float64Array(2 * TALL * COLS * 3);
  private readonly smooth = new Float64Array(2 * SIDE * 3);
  /** How much of the cloth is wings, and the light along the edge between the two. */
  private readonly melt = { value: 0 };
  private readonly glow = { value: new Color() };

  constructor(
    private readonly cape: Cape,
    suit: SkinnedMesh,
    sk: Skeleton,
    bones: readonly Bone[],
    /** Her own materials: the cloth of the old cape, and her gold. */
    look: { cloth: MeshStandardMaterial; gold: MeshStandardMaterial },
  ) {
    const g = new BufferGeometry();
    const uv = new Float32Array(2 * SIDE * 2);
    const color = new Float32Array(2 * SIDE * 3);
    for (let y = 0; y < TALL; y++) {
      const v = y / (TALL - 1);
      const near = Math.max(0, (v - NARROWS) / (1 - NARROWS));
      const from = POINT * near ** 1.7 * 0.985;
      const to = 1 - (1 - POINT) * near ** 3.2 * 0.985;
      const whole = 1 - smoothstep(PARTS - 1.6, PARTS - 0.6, y / DOWN);
      for (let i = 0; i < WIDE; i++) {
        const u = i / (WIDE - 1);
        const at = y * WIDE + i;
        const s = (from + (to - from) * u) * (COLS - 1);
        const c = Math.min(COLS - 2, Math.floor(s));
        this.column[at] = c;
        this.blend[at] = s - c;
        // Uneven folds look sewn by hand.
        const fold = Math.cos((u * PLEATS + 0.12 * Math.sin(u * 17)) * TAU);
        const fade = smoothstep(0, 0.05, v) * (1 - 0.7 * smoothstep(0.1, 0.45, v)) * (1 - smoothstep(0.55, 1, v));
        this.pleat[at] = (fold * 0.5 + 0.5) * DEEP * (0.35 * (1 - smoothstep(0, 0.05, v)) + fade);
        const shade = 1.12 - 0.55 * (0.5 - fold * 0.5) * (1 - 0.75 * smoothstep(0.05, 0.6, v)) - 0.25 * (1 - smoothstep(0, 0.035, v));
        // The hem is folded over once, so it catches the light.
        const rim = (i === 0 && y >= (PARTS - 1) * DOWN) || i === WIDE - 1 || y === TALL - 1 ? 1.35 : 1;
        // The picture has a hem on both sides. In the middle of her back there is none.
        const across = u + 0.06 * (1 - u) * whole;
        for (const k of [0, 1]) {
          uv.set([k ? 1 - across : across, v], (k * SIDE + at) * 2);
          color.fill(shade * rim, (k * SIDE + at) * 3, (k * SIDE + at) * 3 + 3);
        }
      }
    }
    const index: number[] = [];
    for (const k of [0, 1]) {
      for (let y = 0; y + 1 < TALL; y++) {
        for (let i = 0; i + 1 < WIDE; i++) {
          const a = k * SIDE + y * WIDE + i;
          const [b, c, d] = [a + 1, a + WIDE, a + WIDE + 1];
          // Its front is the side away from her, the one its normals are for.
          if (k === 0) index.push(a, b, c, b, d, c);
          else index.push(a, c, b, b, c, d);
        }
      }
    }
    const moving = (n: number) => {
      const a = new BufferAttribute(new Float32Array(2 * SIDE * n), n);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    g.setAttribute('position', moving(3));
    g.setAttribute('normal', moving(3));
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setAttribute('color', new BufferAttribute(color, 3));
    g.setIndex(index);
    this.position = g.attributes.position.array as Float32Array;
    this.normal = g.attributes.normal.array as Float32Array;
    // Spread out flat until the first picture, which tells whoever dresses her how large the cloth is.
    for (let at = 0; at < 2 * SIDE; at++) this.position.set([uv[at * 2] * C.cape.width, -uv[at * 2 + 1] * C.cape.length, 0], at * 3);

    const m = look.cloth.clone();
    m.name = 'Cape';
    m.side = DoubleSide;
    m.vertexColors = true;
    // Heavy silk: a soft shine, partly in its own colour, so the moon does not wash out the purple.
    m.metalness = 0.2;
    m.roughness = 0.7;
    // The upper part of the picture shows the straps of the old cape.
    for (const k of ['map', 'emissiveMap', 'normalMap'] as const) {
      const t = m[k];
      if (!t) continue;
      m[k] = t.clone();
      m[k]!.repeat.set(1, 0.84);
      m[k]!.offset.set(0, 0.16);
    }
    this.dissolve(m);
    this.cloth = new Mesh(g, m);
    this.cloth.name = 'Cloak';
    this.cloth.frustumCulled = false;
    this.cloth.castShadow = this.cloth.receiveShadow = true;
    this.object.add(this.cloth, this.band(suit, sk, bones, look.gold));
  }

  /** Lets the cloth disappear in shreds with a bright edge, from her shoulders to the hem. The collar stays. */
  private dissolve(m: MeshStandardMaterial): void {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { melt: this.melt, meltGlow: this.glow });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vCloth;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vCloth;
          uniform float melt;
          uniform vec3 meltGlow;
          float shred(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1, 0), vec2(12.9, 78.2)), dot(i + vec2(0, 1), vec2(12.9, 78.2)), dot(i + vec2(1, 1), vec2(12.9, 78.2)))) * 43758.5);
            return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
          }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (melt > 0.0) {
            float gone = clamp(melt * 1.6 - vCloth.y * 0.6, 0.0, 1.0) * smoothstep(0.05, 0.11, vCloth.y) * 1.15;
            float shreds = 0.65 * shred(vCloth * vec2(16.0, 22.0)) + 0.35 * shred(vCloth * vec2(41.0, 57.0));
            if (shreds < gone) discard;
            totalEmissiveRadiance += meltGlow * smoothstep(0.14, 0.0, shreds - gone) * smoothstep(0.0, 0.1, gone) * (1.0 - smoothstep(0.7, 1.0, melt));
          }`);
    };
    m.customProgramCacheKey = () => 'melt';
  }

  /** `rotation` is the one of the group she is drawn in. The cloth is calculated in world directions. `melt` is how much of it is wings. */
  update(rotation: Quaternion, melt = 0): void {
    this.melt.value = melt;
    this.glow.value.copy(CHANGE).multiplyScalar(1.4 * C.wings.glow);
    // What is gone must not leave a shadow on the feathers.
    this.cloth.castShadow = melt < 0.3;
    this.cloth.quaternion.copy(rotation).invert();
    const { rows, smooth, position, normal, column, blend, pleat } = this;
    const p = this.cape.shown;
    // Down the columns first
    for (let k = 0; k < 2; k++) {
      for (let y = 0; y < TALL; y++) {
        const r = Math.min(ROWS - 2, Math.floor(y / DOWN));
        const t = (y - r * DOWN) / DOWN;
        for (let c = 0; c < COLS; c++) {
          const b = (k * HALF + r * COLS + c) * 3;
          const a = r > 0 ? b - COLS * 3 : b;
          const d = b + COLS * 3;
          const e = r < ROWS - 2 ? d + COLS * 3 : d;
          const o = ((k * TALL + y) * COLS + c) * 3;
          for (let j = 0; j < 3; j++) {
            const before = r > 0 ? p[a + j] : 2 * p[b + j] - p[d + j];
            const after = r < ROWS - 2 ? p[e + j] : 2 * p[d + j] - p[b + j];
            rows[o + j] = curve(before, p[b + j], p[d + j], after, t);
          }
        }
      }
    }
    // Then across. Where both halves are one piece, the curve goes on into the other one.
    for (let k = 0; k < 2; k++) {
      for (let y = 0; y < TALL; y++) {
        const row = (k * TALL + y) * COLS * 3;
        const other = ((1 - k) * TALL + y) * COLS * 3 + 3;
        const joined = 1 - smoothstep(PARTS - 1.5, PARTS - 0.5, y / DOWN);
        for (let i = 0; i < WIDE; i++) {
          const at = y * WIDE + i;
          const c = column[at];
          const t = blend[at];
          const b = row + c * 3;
          const o = (k * SIDE + at) * 3;
          for (let j = 0; j < 3; j++) {
            const own = rows[b + j];
            const next = rows[b + 3 + j];
            const before = c > 0 ? rows[b - 3 + j] : (2 * own - next) * (1 - joined) + rows[other + j] * joined;
            const after = c < COLS - 2 ? rows[b + 6 + j] : 2 * next - own;
            smooth[o + j] = curve(before, own, next, after, t);
          }
        }
      }
    }
    this.face(smooth, normal);
    for (let k = 0; k < 2; k++) {
      for (let at = 0; at < SIDE; at++) {
        const o = (k * SIDE + at) * 3;
        const d = pleat[at];
        smooth[o] += normal[o] * d;
        smooth[o + 1] += normal[o + 1] * d;
        smooth[o + 2] += normal[o + 2] * d;
      }
    }
    this.face(smooth, normal);
    position.set(smooth);
    this.cloth.geometry.attributes.position.needsUpdate = true;
    this.cloth.geometry.attributes.normal.needsUpdate = true;
  }

  /** Normals that point away from her. */
  private face(p: Float64Array, out: Float32Array): void {
    for (let k = 0; k < 2; k++) {
      const flip = k === 0 ? 1 : -1;
      const base = k * SIDE;
      const other = (1 - k) * SIDE;
      for (let y = 0; y < TALL; y++) {
        const up = y > 0 ? WIDE : 0;
        const dn = y < TALL - 1 ? WIDE : 0;
        const whole = y < (PARTS - 1) * DOWN;
        // The last row is a point, it takes the direction of the row above.
        const wide = y === TALL - 1 ? WIDE : 0;
        for (let i = 0; i < WIDE; i++) {
          const at = y * WIDE + i;
          const l = (i > 0 ? base + at - 1 - wide : whole ? other + at + 1 : base + at - wide) * 3;
          const r = (base + at - wide + (i < WIDE - 1 ? 1 : 0)) * 3;
          const u = (base + at - up) * 3;
          const d = (base + at + dn) * 3;
          const ax = p[r] - p[l];
          const ay = p[r + 1] - p[l + 1];
          const az = p[r + 2] - p[l + 2];
          const bx = p[d] - p[u];
          const by = p[d + 1] - p[u + 1];
          const bz = p[d + 2] - p[u + 2];
          const nx = ay * bz - az * by;
          const ny = az * bx - ax * bz;
          const nz = ax * by - ay * bx;
          const s = flip / (Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12);
          const o = (base + at) * 3;
          out[o] = nx * s;
          out[o + 1] = ny * s;
          out[o + 2] = nz * s;
        }
      }
    }
  }

  /** The band around the root of her collar and the clasp at each end. They are part of the suit and move with its bones. */
  private band(suit: SkinnedMesh, sk: Skeleton, bones: readonly Bone[], gold: MeshStandardMaterial): Group {
    const out = new Group();
    const { seam } = this.cape.cut;
    const axis = new Vector3(0, 0, -0.012);
    const N = 72;
    const spots: { at: Vector3; dir: Vector3; up: Vector3; out: Vector3 }[] = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const p = along(seam, u, new Vector3());
      const dir = along(seam, Math.min(1, u + 0.01), new Vector3()).sub(along(seam, Math.max(0, u - 0.01), _w)).normalize();
      // The band leans against the collar.
      const side = _v.subVectors(p, axis).setY(0).normalize().clone();
      side.addScaledVector(dir, -side.dot(dir)).normalize();
      const up = new Vector3().crossVectors(side, dir).normalize();
      if (up.y < 0) up.negate();
      const lean = side.clone().multiplyScalar(0.82).addScaledVector(up, 0.57).normalize();
      spots.push({ at: p, dir, up: new Vector3().crossVectors(dir, lean).normalize(), out: lean });
      if (spots[i].up.y < 0) spots[i].up.negate();
    }
    const place = (s: (typeof spots)[number], x: number, y: number) => s.at.clone().addScaledVector(s.out, x).addScaledVector(s.up, y);
    const tube = (shape: (u: number) => [number, number][]) => {
      const pos: number[] = [];
      const idx: number[] = [];
      const m = shape(0).length;
      spots.forEach((s, i) => {
        for (const [x, y] of shape(i / N)) pos.push(...place(s, x, y).toArray());
        if (i === N) return;
        for (let j = 0; j < m; j++) idx.push(i * m + j, (i + 1) * m + j, i * m + ((j + 1) % m), i * m + ((j + 1) % m), (i + 1) * m + j, (i + 1) * m + ((j + 1) % m));
      });
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const round = (cx: number, cy: number, rx: number, ry: number, n: number): [number, number][] =>
      Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * TAU) * rx, cy + Math.sin((i / n) * TAU) * ry]);
    const HIGH = 0.0105;
    const blue = new MeshStandardMaterial({ color: 0x1a2a9c, roughness: 0.55, side: DoubleSide });
    blue.name = 'Cape_Band';
    const parts: [BufferGeometry, MeshStandardMaterial][] = [
      [tube(() => round(0.0035, 0, 0.0065, HIGH, 12)), blue],
      [tube(() => round(0.0055, HIGH * 0.92, 0.0026, 0.0024, 8)), gold],
      [tube(() => round(0.0055, -HIGH * 0.92, 0.0026, 0.0024, 8)), gold],
    ];
    for (const end of [0, N]) {
      const s = spots[end];
      const m = new Matrix4().makeBasis(s.up.clone().cross(s.out).normalize(), s.up, s.out);
      const add = (g: BufferGeometry, x: number, y: number, material: MeshStandardMaterial, turn = 0) => {
        if (turn) g.rotateZ(turn);
        g.applyMatrix4(m).translate(...place(s, x, y).toArray());
        parts.push([g, material]);
      };
      // A diamond like the ones on her arms: gold with a blue stone
      add(new OctahedronGeometry(0.024).scale(0.8, 1.25, 0.36), 0.0085, -0.002, gold);
      add(new OctahedronGeometry(0.0135).scale(0.8, 1.25, 0.6), 0.013, -0.002, blue);
      add(new CylinderGeometry(0.0045, 0.0045, 0.005, 10).rotateX(Math.PI / 2), 0.008, -0.035, gold);
    }
    // Only the bones of her body carry it. Everything of one material is drawn at once.
    const own = bones.slice(0, sk.bodyCount);
    const inverse = own.map((_, i) => {
      _t.set(0, 0, 0);
      for (let b = i; b >= 0; b = sk.parents[b]) _t.add(sk.restPos[b]);
      return new Matrix4().makeTranslation(-_t.x, -_t.y, -_t.z);
    });
    const rig = new Bones(own, inverse);
    const pieces = new Map<MeshStandardMaterial, BufferGeometry[]>();
    for (const [g, material] of parts) {
      const { position } = g.attributes;
      // The band bends with the suit. Every ring of it shares one place there, so its edge stays a clean line.
      // Small parts are stiff.
      const rings = position.count % (N + 1) === 0;
      const each = rings ? position.count / (N + 1) : position.count;
      const middle = new Box3().setFromBufferAttribute(position as BufferAttribute).getCenter(new Vector3());
      const patches = sew(rings ? spots.map((s) => s.at) : [middle], suit, sk);
      const index = new Uint16Array(position.count * 4);
      const weight = new Float32Array(position.count * 4);
      for (let i = 0; i < position.count; i++) {
        const s = patches[Math.floor(i / each)];
        s.bones.forEach((b, k) => {
          index[i * 4 + k] = b;
          weight[i * 4 + k] = s.weights[k];
        });
      }
      g.setAttribute('skinIndex', new Uint16BufferAttribute(index, 4));
      g.setAttribute('skinWeight', new Float32BufferAttribute(weight, 4));
      g.deleteAttribute('uv');
      pieces.set(material, [...(pieces.get(material) ?? []), g.index ? g.toNonIndexed() : g]);
    }
    for (const [material, list] of pieces) {
      const mesh = new SkinnedMesh(mergeGeometries(list), material);
      mesh.name = 'Cape_Band';
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.bind(rig, new Matrix4());
      out.add(mesh);
    }
    return out;
  }
}
