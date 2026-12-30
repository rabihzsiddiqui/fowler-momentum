import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, OctahedronGeometry, Quaternion, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Grip } from '../anim/poser';

/** One cross-section of a lofted shape: where it is along the dagger, how far it bends, half width and half thickness. */
interface Ring {
  y: number;
  bend: number;
  width: number;
  thick: number;
  /** Moves the ridge towards the back of the blade. */
  ridge?: number;
}

/** Skin over a row of cross-sections with `sides` corners each. Two or four corners give hard edges. */
function loft(rings: Ring[], sides: number): BufferGeometry {
  const at = (r: Ring, i: number): [number, number, number] => {
    const a = (i / sides) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [s * r.thick, r.y, r.bend + c * r.width + (1 - Math.abs(c)) * (r.ridge ?? 0)];
  };
  const pos: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [at(rings[k], i), at(rings[k], i + 1)];
      const [c, d] = [at(rings[k + 1], i), at(rings[k + 1], i + 1)];
      tri(a, c, b);
      tri(b, c, d);
    }
  }
  for (const [ring, flip] of [[rings[0], true], [rings[rings.length - 1], false]] as const) {
    const mid = [0, ring.y, ring.bend];
    for (let i = 0; i < sides; i++) {
      if (flip) tri(mid, at(ring, i), at(ring, i + 1));
      else tri(mid, at(ring, i + 1), at(ring, i));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function gem(size: number, x: number, y: number, z: number, long = 1.5): BufferGeometry {
  const g = new OctahedronGeometry(size);
  g.scale(0.7, long, 1);
  g.translate(x, y, z);
  g.deleteAttribute('uv');
  return g;
}

/** Length from the middle of the grip to the point. */
export const BLADE_TIP = 0.315;
const BLADE_START = 0.066;

/** Curved like a jambiya: a broad blade that sweeps forward and ends in a fine point. */
function bladeGeometry(): BufferGeometry {
  const rings: Ring[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const y = BLADE_START + (BLADE_TIP - BLADE_START) * u;
    const bend = 0.055 * u * u - 0.012 * Math.sin(u * Math.PI);
    const width = 0.0185 * (1 - u ** 2.6) + 0.004 * Math.sin(u * Math.PI) + 0.0006;
    rings.push({ y, bend, width, thick: 0.0052 * (1 - u ** 3) + 0.0005 });
  }
  return loft(rings, 4);
}

function gripGeometry(): BufferGeometry {
  const rings: Ring[] = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    // Waisted in the middle, with shallow finger ridges.
    const swell = 0.0125 + 0.0028 * (2 * u - 1) ** 2 + 0.0008 * Math.cos(u * Math.PI * 8);
    rings.push({ y: -0.054 + 0.108 * u, bend: 0, width: swell * 1.15, thick: swell });
  }
  return loft(rings, 10);
}

function goldGeometry(): BufferGeometry {
  // Guard: two wings that sweep towards the blade, thicker in the middle.
  const wing: Ring[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = (i / 10) * 2 - 1;
    wing.push({ y: u * 0.052, bend: 0.012 * u * u, width: 0.0105 * (1 - 0.55 * Math.abs(u)), thick: 0.0125 * (1 - 0.45 * Math.abs(u)) });
  }
  const guard = loft(wing, 8);
  // Wings along the edge direction (z), sweeping up the blade (y).
  guard.applyMatrix4(new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)));
  guard.translate(0, 0.057, 0);
  const collar = loft([{ y: 0.05, bend: 0, width: 0.017, thick: 0.013 }, { y: 0.062, bend: 0, width: 0.02, thick: 0.014 }, { y: 0.074, bend: 0, width: 0.019, thick: 0.0075 }], 8);
  const pommel = loft(
    [
      { y: -0.074, bend: 0, width: 0.009, thick: 0.009 },
      { y: -0.068, bend: 0, width: 0.0175, thick: 0.0155 },
      { y: -0.058, bend: 0, width: 0.0185, thick: 0.0165 },
      { y: -0.05, bend: 0, width: 0.0145, thick: 0.0125 },
    ],
    8,
  );
  // Diamond trim on both faces of the guard
  const trim = [-1, 1].flatMap((s) => [gem(0.0095, s * 0.0135, 0.0585, 0, 1.1), gem(0.0055, s * 0.0095, 0.061, 0.026, 1.1), gem(0.0055, s * 0.0095, 0.061, -0.026, 1.1)]);
  return mergeGeometries([guard, ...trim].map(strip).concat([strip(collar), strip(pommel)]));
}

const strip = (g: BufferGeometry) => {
  g.computeVertexNormals();
  return g;
};

const BLUE = new Color(0x2f7bff);

/** One of Kestrel's twin daggers. Royal blue grip, gold guard, a glowing blue diamond in the pommel. */
export class Dagger {
  readonly object = new Group();
  /** Point and base of the blade, for trails. */
  readonly tip = new Vector3();
  readonly base = new Vector3();
  private readonly gem: MeshStandardMaterial;
  private readonly steel: MeshStandardMaterial;
  private static parts: { blade: BufferGeometry; grip: BufferGeometry; gold: BufferGeometry; gem: BufferGeometry } | null = null;

  constructor(grip: Grip) {
    const p = (Dagger.parts ??= { blade: bladeGeometry(), grip: gripGeometry(), gold: goldGeometry(), gem: gem(0.0135, 0, -0.084, 0, 1.45) });
    this.steel = new MeshStandardMaterial({ color: 0xcfd9e6, metalness: 1, roughness: 0.22, flatShading: true, emissive: BLUE.clone(), emissiveIntensity: 0 });
    this.gem = new MeshStandardMaterial({ color: 0x1c4fd0, metalness: 0, roughness: 0.12, emissive: BLUE.clone(), emissiveIntensity: 1.3, flatShading: true });
    const parts = [
      new Mesh(p.blade, this.steel),
      new Mesh(p.grip, new MeshStandardMaterial({ color: 0x1d3fb4, metalness: 0.1, roughness: 0.55 })),
      new Mesh(p.gold, new MeshStandardMaterial({ color: 0xe0b04a, metalness: 1, roughness: 0.28, flatShading: true })),
      new Mesh(p.gem, this.gem),
    ];
    for (const m of parts) {
      m.castShadow = true;
      m.frustumCulled = false;
    }
    this.object.add(...parts);
    this.object.position.copy(grip.center);
    const x = new Vector3().crossVectors(grip.axis, grip.edge);
    this.object.quaternion.copy(new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, grip.axis, grip.edge)));
  }

  /** `here` 0 to 1 lets it appear and dissolve, `glow` 0 to 1 is gathered light. */
  update(here: number, glow: number): void {
    this.object.visible = here > 0.01;
    if (!this.object.visible) return;
    const s = 0.55 + 0.45 * here;
    this.object.scale.set(s * here ** 0.5, s, s * here ** 0.5);
    this.steel.emissiveIntensity = (1 - here) * 3 + glow * 1.6;
    this.gem.emissiveIntensity = 1.3 + glow * 6 + (1 - here) * 4;
    this.object.updateWorldMatrix(true, false);
    this.tip.set(0, BLADE_TIP, 0.055).applyMatrix4(this.object.matrixWorld);
    this.base.set(0, BLADE_START + 0.02, 0).applyMatrix4(this.object.matrixWorld);
  }
}
