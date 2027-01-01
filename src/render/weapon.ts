import {
  BufferGeometry, CatmullRomCurve3, Color, ExtrudeGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Shape, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Grip } from '../anim/poser';
import { C } from '../config';
import { lerp, smoothstep } from '../core/math';

/**
 * Kestrel's weapons after Rabih's pictures, which show them flat from the side. Everything is measured
 * in pixels of those pictures: along the weapon from the middle of the grip towards the point, and
 * across from the middle line towards the cutting edge.
 *
 * In the hand y runs along the blade, z towards the cutting edge, x through its thickness.
 */
export type WeaponKind = 'dagger' | 'sword';

/** Where the back and the edge of the blade are, at places along it. */
type Outline = readonly (readonly [along: number, back: number, edge: number])[];

const HILT = 0.0006;
const BLADE: Record<WeaponKind, { outline: Outline; /** Metres from the middle of the grip to the point. */ tip: number; thick: number }> = {
  dagger: {
    tip: 0.45,
    thick: 0.0058,
    outline: [
      [150, -31, 34], [200, -29, 30], [232, -40, 40], [240, -39, 50], [262, -29, 48], [320, -23, 49], [385, -18, 52], [460, -15, 54], [535, -14, 51],
      [600, -17, 42], [660, -25, 30], [715, -36, 11], [765, -51, -14], [805, -66, -40], [845, -84, -82],
    ],
  },
  sword: {
    tip: 0.9,
    thick: 0.0064,
    outline: [
      [150, -31, 34], [200, -29, 30], [232, -42, 38], [240, -41, 47], [264, -30, 43], [330, -23, 44], [440, -17, 50], [590, -14, 55], [760, -13, 55],
      [880, -16, 49], [990, -24, 36], [1090, -38, 14], [1170, -55, -14], [1245, -78, -52], [1305, -106, -104],
    ],
  },
};

const strip = (g: BufferGeometry): BufferGeometry => {
  const out = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(out.attributes)) if (name !== 'position') out.deleteAttribute(name);
  return out;
};
const solid = (...parts: BufferGeometry[]): BufferGeometry => {
  const g = mergeGeometries(parts.map(strip));
  g.computeVertexNormals();
  return g;
};

/** Triangles between two rows of points. */
function skin(rows: readonly (readonly Vector3[])[], pos: number[]): void {
  const tri = (...p: Vector3[]) => {
    for (const v of p) pos.push(v.x, v.y, v.z);
  };
  for (let k = 0; k + 1 < rows.length; k++) {
    for (let i = 0; i + 1 < rows[k].length; i++) {
      const [a, b, c, d] = [rows[k][i], rows[k][i + 1], rows[k + 1][i], rows[k + 1][i + 1]];
      tri(a, c, b);
      tri(b, c, d);
    }
  }
}
const fromPoints = (pos: number[]): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
};

/** Same as `fromPoints`, with the strips of a row in their own shade, so the middle of the blade is darker. */
function shaded(pos: number[], strips: number, shade: readonly number[]): BufferGeometry {
  const g = fromPoints(pos);
  const color: number[] = [];
  const half = pos.length / 18 / 2;
  for (let q = 0; q < half * 2; q++) {
    const k = q % strips;
    const s = shade[q < half ? k : strips - 1 - k];
    for (let i = 0; i < 6; i++) color.push(s, s, s);
  }
  g.setAttribute('color', new Float32BufferAttribute(color, 3));
  return g;
}

/** The blade between two stations of its outline, `u` from 0 to 1 along it. */
function profile(kind: WeaponKind, u: number): { y: number; back: number; edge: number } {
  const { outline, tip } = BLADE[kind];
  const [from, to] = [outline[0][0], outline[outline.length - 1][0]];
  const at = lerp(from, to, u);
  let i = 0;
  while (i + 2 < outline.length && outline[i + 1][0] < at) i++;
  const [a, b] = [outline[i], outline[i + 1]];
  const t = (at - a[0]) / (b[0] - a[0]);
  const long = (tip - from * HILT) / (to - from);
  // Wider than drawn on the dagger, because its blade is shortened a little against the hilt.
  return { y: from * HILT + (at - from) * long, back: lerp(a[1], b[1], t) * HILT, edge: lerp(a[2], b[2], t) * HILT };
}

/** Steel from the back to the start of the bevel, and the bright cutting edge. */
function blade(kind: WeaponKind, marks = kind): { steel: BufferGeometry; edge: BufferGeometry; line: BufferGeometry } {
  const { outline, thick } = BLADE[kind];
  const [from, to] = [outline[0][0], outline[outline.length - 1][0]];
  const steps: number[] = [];
  for (let i = 0; i + 1 < outline.length; i++) for (let k = 0; k < 3; k++) steps.push((lerp(outline[i][0], outline[i + 1][0], k / 3) - from) / (to - from));
  steps.push(1);
  const steel: number[] = [];
  const edge: number[] = [];
  const line: number[] = [];
  for (const side of [1, -1]) {
    const flat = (points: Vector3[]) => (side === 1 ? points : points.reverse());
    const rows = steps.map((u) => {
      const p = profile(kind, u);
      const w = p.edge - p.back;
      // Thin towards the point.
      const t = thick * (1 - 0.75 * u ** 3) * smoothstep(0, 0.012, w);
      const v = (share: number, x: number) => new Vector3(side * x, p.y, p.back + w * share);
      return { back: v(0, 0.0006), ridge: v(0.3, t), low: v(0.45, t * 0.72), high: v(0.62, t * 0.86), bevel: v(0.7, t * 0.8), edge: v(1, 0) };
    });
    skin(rows.map((r) => flat([r.back, r.ridge, r.low, r.high, r.bevel])), steel);
    skin(rows.map((r) => flat([r.bevel, r.edge])), edge);
    // Engraved line that runs out in a row of diamonds towards the point
    const mark = (u: number, off: number): Vector3 => {
      const p = profile(kind, u);
      const w = p.edge - p.back;
      return new Vector3(side * (thick * (1 - 0.75 * u ** 3) * 0.78 + 0.0004), p.y, p.back + w * (0.47 + off));
    };
    const n = marks === 'sword' ? 64 : 40;
    const wave = (u: number) => (u < 0.55 ? 0 : 0.13 * Math.sin(((u - 0.55) / 0.37) * Math.PI * (kind === 'sword' ? 9 : 6)) * (1 - (u - 0.55) / 0.5));
    for (const s of [1, -1]) {
      const pts: Vector3[][] = [];
      for (let i = 0; i <= n; i++) {
        const u = lerp(0.1, 0.92, i / n);
        const mid = wave(u) * s;
        const half = u > 0.92 - 0.02 ? 0.004 : 0.012;
        pts.push(flat([mark(u, mid - half), mark(u, mid + half)]));
      }
      skin(pts, line);
    }
  }
  return { steel: shaded(steel, 4, [1, 0.55, 0.5, 0.95]), edge: fromPoints(edge), line: fromPoints(line) };
}

/** A star with four points and hollow sides, or a diamond when `hollow` is 0. Lies flat, `along` and `across` in pixels. */
function plate(points: { up: number; down: number; side: number; sweep?: number }, hollow: number, thick: number, y: number, bevel: number): BufferGeometry {
  const corners = [
    [0, points.up], [points.side, points.sweep ?? 0], [0, -points.down], [-points.side, points.sweep ?? 0],
  ].map(([z, a]) => [z * HILT, a * HILT] as const);
  const shape = new Shape();
  shape.moveTo(...corners[0]);
  for (let i = 0; i < 4; i++) {
    const [a, b] = [corners[i], corners[(i + 1) % 4]];
    const pull = 0.5 * (1 - hollow);
    shape.quadraticCurveTo((a[0] + b[0]) * pull, (a[1] + b[1]) * pull, b[0], b[1]);
  }
  const g = new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 7 });
  g.translate(0, 0, -thick / 2);
  // Drawn across and along, pushed out through the thickness
  g.applyMatrix4(new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(0, 1, 0), new Vector3(-1, 0, 0)));
  g.translate(0, y * HILT, 0);
  return g;
}

/** A cut stone on both faces. */
function stone(size: number, long: number, y: number, x: number): BufferGeometry {
  const pos: number[] = [];
  for (const s of [1, -1]) {
    const c = [[0, long], [size, 0], [0, -long], [-size, 0]].map(([z, a]) => new Vector3(s * x, (y + a) * HILT, z * HILT));
    const inner = c.map((p) => new Vector3(s * (x + 0.0042), y * HILT + (p.y - y * HILT) * 0.35, p.z * 0.35));
    const top = new Vector3(s * (x + 0.0055), y * HILT, 0);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const tris = [[c[i], c[j], inner[i]], [inner[i], c[j], inner[j]], [inner[i], inner[j], top]];
      for (const t of tris) for (const v of s === 1 ? t : t.slice().reverse()) pos.push(v.x, v.y, v.z);
    }
  }
  return fromPoints(pos);
}

/** Round body from rings along the weapon. */
function turned(rings: readonly (readonly [along: number, radius: number])[], sides = 14, flat = 0.86): BufferGeometry {
  const pos: number[] = [];
  skin(
    rings.map(([a, r]) => Array.from({ length: sides + 1 }, (_, i) => {
      const w = (i / sides) * Math.PI * 2;
      return new Vector3(Math.cos(w) * r * HILT * flat, a * HILT, Math.sin(w) * r * HILT);
    })),
    pos,
  );
  return fromPoints(pos);
}

/**
 * The blade of the sword, which can also take the shape of a dagger, since both are drawn with the same places
 * along the blade.
 */
function longBlade(): ReturnType<typeof blade> {
  const long = blade('sword');
  const short = blade('dagger', 'sword');
  for (const part of ['steel', 'edge', 'line'] as const) long[part].morphAttributes.position = [short[part].getAttribute('position')];
  return long;
}

const GRIP = { from: -72, to: 88, radius: 27 };
const GUARD_AT = 128;
const POMMEL_AT = -106;

function hilt() {
  const lattice: BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const dir = k % 2 ? 1 : -1;
    const from = (Math.floor(k / 2) / 3) * Math.PI * 2;
    const points = Array.from({ length: 22 }, (_, i) => {
      const u = i / 21;
      const a = from + dir * u * Math.PI * 1.9;
      const r = (GRIP.radius + 0.6) * HILT;
      return new Vector3(Math.cos(a) * r * 0.86, lerp(GRIP.from, GRIP.to, u) * HILT, Math.sin(a) * r);
    });
    lattice.push(new TubeGeometry(new CatmullRomCurve3(points), 24, 1.9 * HILT, 4));
  }
  return {
    grip: solid(turned([[GRIP.from, GRIP.radius], [-10, GRIP.radius + 1], [GRIP.to, GRIP.radius]])),
    gold: solid(
      ...lattice,
      plate({ up: 104, down: 74, side: 102, sweep: -10 }, 0.62, 0.0155, GUARD_AT, 0.0035),
      plate({ up: 36, down: 36, side: 36 }, 0, 0.0245, GUARD_AT, 0.002),
      // Setting that runs out onto the blade
      plate({ up: 42, down: 42, side: 13 }, 0.2, 0.0135, GUARD_AT + 104, 0.001),
      turned([[GRIP.to - 12, 30], [GRIP.to - 10, 33], [GRIP.to + 4, 33], [GRIP.to + 6, 30]]),
      turned([[GRIP.from - 4, 28], [GRIP.from - 2, 32], [GRIP.from + 9, 32], [GRIP.from + 11, 28]]),
      plate({ up: 52, down: 60, side: 53 }, 0, 0.022, POMMEL_AT, 0.004),
      plate({ up: 30, down: 30, side: 30 }, 0, 0.0305, POMMEL_AT, 0.002),
    ),
    ivory: solid(
      plate({ up: 80, down: 56, side: 78, sweep: -7 }, 0.6, 0.0205, GUARD_AT, 0.0015),
      plate({ up: 42, down: 46, side: 42 }, 0, 0.0265, POMMEL_AT, 0.0015),
      plate({ up: 24, down: 24, side: 5 }, 0.1, 0.0158, GUARD_AT + 108, 0.0005),
    ),
    stones: solid(stone(27, 27, GUARD_AT, 0.0143), stone(24, 24, POMMEL_AT, 0.0173)),
  };
}

/** The point of a blade. */
function middle(kind: WeaponKind): Vector3 {
  const end = profile(kind, 1);
  return new Vector3(0, end.y, (end.back + end.edge) / 2);
}

const BLUE = new Color(0x2f7bff);
const SKY = new Color(0x4fb0ff);

/** One weapon in her hand. Appears and dissolves in light. */
export class Weapon {
  readonly object = new Group();
  /** Point and root of the blade, for trails. */
  readonly tip = new Vector3();
  readonly base = new Vector3();
  /** The same two points in the space of the hand. */
  readonly localTip = new Vector3();
  readonly localBase = new Vector3();
  private readonly gem = new MeshStandardMaterial({ color: 0x1340d8, metalness: 0.1, roughness: 0.08, emissive: new Color(0x0f4dff), emissiveIntensity: 0.7, flatShading: true });
  private readonly steel = new MeshStandardMaterial({ color: 0xaab4c2, metalness: 0.9, roughness: 0.34, flatShading: true, vertexColors: true, emissive: BLUE.clone(), emissiveIntensity: 0 });
  private readonly edge = new MeshStandardMaterial({ color: 0x8fd0ff, metalness: 0.4, roughness: 0.2, emissive: SKY.clone(), emissiveIntensity: 0.6 });
  private readonly point: Vector3;
  /** The point while the sword is only as long as a dagger. */
  private readonly near = middle('dagger');
  private readonly blade: Mesh[];
  private static hilt: ReturnType<typeof hilt> | null = null;
  private static readonly blades = new Map<WeaponKind, ReturnType<typeof blade>>();

  constructor(readonly kind: WeaponKind, grip: Grip) {
    const h = (Weapon.hilt ??= hilt());
    let b = Weapon.blades.get(kind);
    if (!b) Weapon.blades.set(kind, (b = kind === 'sword' ? longBlade() : blade(kind)));
    const parts = [
      new Mesh(b.steel, this.steel),
      new Mesh(b.edge, this.edge),
      new Mesh(b.line, new MeshStandardMaterial({ color: 0x2c3542, metalness: 0.6, roughness: 0.6 })),
      new Mesh(h.grip, new MeshStandardMaterial({ color: 0x1b3aa6, metalness: 0.05, roughness: 0.6 })),
      new Mesh(h.gold, new MeshStandardMaterial({ color: 0xd3a04a, metalness: 1, roughness: 0.3, flatShading: true })),
      new Mesh(h.ivory, new MeshStandardMaterial({ color: 0xefe7d8, metalness: 0, roughness: 0.42, flatShading: true })),
      new Mesh(h.stones, this.gem),
    ];
    for (const m of parts) {
      m.castShadow = true;
      m.frustumCulled = false;
    }
    this.object.add(...parts);
    this.blade = parts.slice(0, 3);
    this.object.position.copy(grip.center);
    const x = new Vector3().crossVectors(grip.axis, grip.edge);
    this.object.quaternion.copy(new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, grip.axis, grip.edge)));
    this.point = middle(kind);
  }

  /** `here` 0 to 1 lets it appear and dissolve, `glow` 0 to 1 is gathered light, `grown` 0 to 1 is how far a dagger has become the sword. */
  update(here: number, glow: number, grown = 1): void {
    this.object.visible = here > 0.01;
    if (!this.object.visible) return;
    const s = (0.55 + 0.45 * here) * (this.kind === 'sword' ? lerp(C.weapons.daggers, C.weapons.sword, grown) : C.weapons.daggers);
    this.object.scale.set(s * here ** 0.5, s, s * here ** 0.5);
    this.steel.emissiveIntensity = (1 - here) * 3 + glow * 1.3;
    this.edge.emissiveIntensity = C.weapons.edge + glow * 3 + (1 - here) * 3;
    this.gem.emissiveIntensity = 0.7 + glow * 6 + (1 - here) * 4;
    this.object.updateWorldMatrix(true, false);
    if (this.kind === 'sword') for (const m of this.blade) m.morphTargetInfluences![0] = 1 - grown;
    this.localTip.lerpVectors(this.near, this.point, grown).applyMatrix4(this.object.matrix);
    this.localBase.set(0, (GUARD_AT + 60) * HILT, 0).applyMatrix4(this.object.matrix);
    this.tip.copy(this.localTip).applyMatrix4(this.object.parent!.matrixWorld);
    this.base.copy(this.localBase).applyMatrix4(this.object.parent!.matrixWorld);
  }
}
