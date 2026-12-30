import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh,
  LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3,
} from 'three';
import { C } from '../config';
import { TAU, lerp } from '../core/math';
import { along } from './capeCut';
import type { Wings } from './wings';

/** Her colours in Peak Fowler. */
const VIOLET = new Color(0x4d289a);
const BRIGHT = new Color(0x6d3fca);
const BLUE = new Color(0x2032b4);
const SKY = new Color(0x4a6be0);
/** Light of the change from cape to wings and back. */
export const CHANGE = new Color(0x3f6dff);

/** Barbs that slant away from the shaft, a few splits, darker edges. Drawn as in Peak Fowler. */
function featherTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [128, 256];
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, 128, 256);
  for (const side of [-1, 1]) {
    for (let y = -40; y < 300; y += 3) {
      c.strokeStyle = `rgb(16 20 60 / ${0.1 + ((y * 7 + 400) % 5) * 0.045})`;
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(64, y + 30);
      c.quadraticCurveTo(64 + side * 34, y + 14, 64 + side * 66, y - 18);
      c.stroke();
    }
    for (const y of [70, 132, 171, 214]) {
      c.fillStyle = 'rgb(10 14 50 / 0.5)';
      c.beginPath();
      c.moveTo(64 + side * 64, y - 22 + side * 9);
      c.lineTo(64 + side * 26, y + side * 9);
      c.lineTo(64 + side * 64, y - 16 + side * 9);
      c.fill();
    }
    const edge = c.createLinearGradient(64 + side * 64, 0, 64 + side * 40, 0);
    edge.addColorStop(0, 'rgb(14 18 60 / 0.42)');
    edge.addColorStop(1, 'rgb(14 18 60 / 0)');
    c.fillStyle = edge;
    c.fillRect(0, 0, 128, 256);
  }
  c.fillStyle = 'rgb(20 24 70 / 0.35)';
  c.fillRect(61, 0, 6, 256);
  c.fillStyle = 'rgb(255 255 255 / 0.9)';
  c.fillRect(62.5, 0, 2.5, 256);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

const ACROSS = 6;
const DOWN = 12;
/** One feather, a metre long and a metre wide, from its root along y. It bows a little, both along and across. */
function blade(): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= DOWN; r++) {
    for (let c = 0; c <= ACROSS; c++) {
      const [u, v] = [c / ACROSS, r / DOWN];
      const across = u * 2 - 1;
      const full = v < 0.25 ? lerp(0.35, 1, Math.sin((v / 0.25) * (Math.PI / 2))) : v < 0.7 ? 1 : Math.sqrt(Math.max(0, 1 - ((v - 0.7) / 0.3) ** 2.4));
      position.push(across * 0.5 * full, v, -0.05 * v * v - 0.045 * across * across * full);
      uv.push(u, v);
      // Darker at the root and paler at the tip, so that every one stands out from the next.
      const light = lerp(0.6, 1.7, v ** 1.4) * (1 - 0.18 * Math.abs(across));
      color.push(light, light, light);
      if (r === DOWN || c === ACROSS) continue;
      const a = r * (ACROSS + 1) + c;
      const b = a + ACROSS + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Rings and corners of the golden line along the front of a wing. */
const RINGS = 22;
const CORNERS = 5;
const THICK = 0.011;

const _p = new Vector3();
const _n = new Vector3();
const _t = new Vector3();
const _b = new Vector3();

/** Draws the wings: feathers in her violet and blue, with the gold of her bird along the front edge and between the rows. */
export class WingMesh {
  readonly object = new Group();
  private readonly feathers: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly line: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly glow = { value: new Color() };

  constructor(
    private readonly wings: Wings,
    gold: MeshStandardMaterial,
  ) {
    const material = new MeshStandardMaterial({ map: featherTexture(), side: DoubleSide, vertexColors: true, roughness: 0.55, metalness: 0.05 });
    material.name = 'Feathers';
    material.onBeforeCompile = (s) => {
      s.uniforms.glow = this.glow;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 look;\nvarying vec3 vLook;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.y -= 2.0 * look.x * position.y * objectNormal.z;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += look.x * position.y * position.y;\nvLook = look;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLook;\nuniform vec3 glow;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float rim = vLook.z * smoothstep(0.74, 0.83, vMapUv.y) * max(smoothstep(0.8, 0.86, abs(vMapUv.x * 2.0 - 1.0)), smoothstep(0.925, 0.945, vMapUv.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.572, 0.323, 0.091) * 1.5, rim);`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, rim);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.75, rim);')
        // The violet glow that her gold reflects comes from one side only and would light one wing and not the other, with a
        // hard edge down her back. The feathers get little of it and shine a bit in their own colour instead.
        .replace('#include <lights_fragment_maps>', 'vec3 plain = irradiance;\n#include <lights_fragment_maps>\nfloat share = mix(0.3, 1.0, rim);\nirradiance = mix(plain, irradiance, share);\nradiance *= share;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (1.0 - rim) * 0.3 + glow * vLook.y * (0.35 + 0.65 * vMapUv.y * vMapUv.y);');
    };
    material.customProgramCacheKey = () => 'feathers';
    const shape = blade();
    const looks = new InstancedBufferAttribute(wings.looks, 3);
    looks.setUsage(DynamicDrawUsage);
    shape.setAttribute('look', looks);
    const most = wings.looks.length / 3;
    this.feathers = new InstancedMesh(shape, material, most);
    this.feathers.instanceMatrix = new InstancedBufferAttribute(wings.places, 16);
    this.feathers.instanceMatrix.setUsage(DynamicDrawUsage);
    this.feathers.name = 'Wings';
    this.feathers.frustumCulled = false;
    // They lie too close together to shade each other cleanly.
    this.feathers.castShadow = true;
    const color = new Color();
    for (let i = 0; i < most; i++) {
      const q = wings.quills[i];
      // The long ones keep the violet of the cape. Those above them take the blue of the bird's back.
      if (!q || q.row === 0) color.copy(VIOLET).lerp(BRIGHT, 0.25 + (q ? q.order : 0.6) * 0.4);
      else if (q.row === 3) color.copy(BLUE).lerp(SKY, 0.7);
      else color.copy(VIOLET).lerp(BLUE, q.row === 1 ? 0.6 : 1);
      this.feathers.setColorAt(i, color.multiplyScalar((q ? q.nth : i) % 2 ? 1.18 : 1));
    }
    // Nothing to draw yet, but the shaders are made with the first picture rather than in the first jump.
    this.feathers.count = 0;

    const g = new BufferGeometry();
    const total = 2 * RINGS * CORNERS;
    for (const name of ['position', 'normal']) {
      const a = new BufferAttribute(new Float32Array(total * 3), 3);
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    const index: number[] = [];
    for (const k of [0, 1]) {
      for (let r = 0; r + 1 < RINGS; r++) {
        for (let j = 0; j < CORNERS; j++) {
          const a = (k * RINGS + r) * CORNERS + j;
          const b = (k * RINGS + r) * CORNERS + ((j + 1) % CORNERS);
          index.push(a, b, a + CORNERS, b, b + CORNERS, a + CORNERS);
        }
      }
    }
    g.setIndex(index);
    this.line = new Mesh(g, gold);
    this.line.name = 'Wing_Gold';
    this.line.frustumCulled = false;
    g.setDrawRange(0, 0);
    this.object.add(this.feathers, this.line);
  }

  update(): void {
    const { wings, feathers, line } = this;
    feathers.count = wings.count;
    line.geometry.setDrawRange(0, wings.open > 0 ? Infinity : 0);
    if (!wings.count) return;
    this.glow.value.copy(CHANGE).multiplyScalar(0.9 * C.wings.glow);
    feathers.instanceMatrix.needsUpdate = true;
    feathers.geometry.attributes.look.needsUpdate = true;
    if (wings.open > 0) this.trace();
  }

  /** The golden line, from the shoulder to the tip of the arm. */
  private trace(): void {
    const { position, normal } = this.line.geometry.attributes;
    const thick = THICK * this.wings.open * C.wings.size;
    this.wings.joints.forEach(({ now }, k) => {
      const points = now.slice(1);
      for (let r = 0; r < RINGS; r++) {
        const u = r / (RINGS - 1);
        along(points, u, _p);
        along(points, Math.min(1, u + 0.02), _t).sub(along(points, Math.max(0, u - 0.02), _b)).normalize();
        _n.set(0, 1, 0).addScaledVector(_t, -_t.y).normalize();
        _b.crossVectors(_t, _n);
        const size = thick * Math.min(1, 6 * u + 0.2, 6 * (1 - u) + 0.1);
        for (let j = 0; j < CORNERS; j++) {
          const a = (j / CORNERS) * TAU;
          const i = (k * RINGS + r) * CORNERS + j;
          const [x, y] = [Math.cos(a), Math.sin(a)];
          normal.setXYZ(i, _n.x * x + _b.x * y, _n.y * x + _b.y * y, _n.z * x + _b.z * y);
          position.setXYZ(i, _p.x + normal.getX(i) * size, _p.y + normal.getY(i) * size, _p.z + normal.getZ(i) * size);
        }
      }
    });
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}
