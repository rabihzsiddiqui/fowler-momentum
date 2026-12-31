import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DataTexture, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FloatType, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, MeshDepthMaterial, type MeshStandardMaterial, NearestFilter, RGBADepthPacking,
  SRGBColorSpace, Vector3, type WebGLProgramParametersWithUniforms,
} from 'three';
import { C } from '../config';
import { TAU, lerp, smoothstep } from '../core/math';
import { MOONLIGHT } from '../render/night';
import { PARTS, ROWS, along } from './capeCut';
import { type CapeMesh, TALL, WIDE } from './capeMesh';
import type { Wings } from './wings';

/** Her colours in Peak Fowler. */
const VIOLET = new Color(0x4d289a);
const BRIGHT = new Color(0x6d3fca);
const BLUE = new Color(0x2032b4);
const SKY = new Color(0x4a6be0);
/** Light of the change from cape to wings and back. */
const CHANGE = new Color(0x3f6dff);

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
const DOWN = 16;
/**
 * One feather, a metre long and a metre wide, from its root along y. It bows a little, both along and across.
 * `position` is the piece of cloth it comes from, laid out flat, which tells whoever dresses her how large the cloth is.
 */
function blade(): InstancedBufferGeometry {
  const plain = new BufferGeometry();
  const shape: number[] = [];
  const uv: number[] = [];
  const light: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= DOWN; r++) {
    for (let c = 0; c <= ACROSS; c++) {
      const [u, v] = [c / ACROSS, r / DOWN];
      const across = u * 2 - 1;
      const full = v < 0.25 ? lerp(0.35, 1, Math.sin((v / 0.25) * (Math.PI / 2))) : v < 0.7 ? 1 : Math.sqrt(Math.max(0, 1 - ((v - 0.7) / 0.3) ** 2.4));
      shape.push(across * 0.5 * full, v, -0.05 * v * v - 0.045 * across * across * full);
      uv.push(u, v);
      // Darker at the root and paler at the tip, so that every one stands out from the next.
      light.push(lerp(0.6, 1.7, v ** 1.4) * (1 - 0.18 * Math.abs(across)));
      if (r === DOWN || c === ACROSS) continue;
      const a = r * (ACROSS + 1) + c;
      const b = a + ACROSS + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  plain.setAttribute('position', new Float32BufferAttribute(shape, 3));
  plain.setIndex(index);
  plain.computeVertexNormals();
  // The tip is one point and has no direction of its own.
  const { normal } = plain.attributes;
  for (let c = 0; c <= ACROSS; c++) for (let j = 0; j < 3; j++) normal.setComponent(DOWN * (ACROSS + 1) + c, j, normal.getComponent((DOWN - 1) * (ACROSS + 1) + c, j));
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(uv.flatMap((x, i) => (i % 2 ? [-x * C.cape.length, 0] : [x * C.cape.width])), 3));
  g.setAttribute('shape', plain.attributes.position);
  g.setAttribute('normal', plain.attributes.normal);
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('light', new Float32BufferAttribute(light, 1));
  g.setIndex(index);
  return g;
}

/** How much wider a feather is between cape and wing than at both ends, so that no gap opens. */
const COVER = 1.5;

/**
 * Where a point of a feather is on its way from the cape to the wing. `piece` is the part of the cloth it is made of:
 * its corners lie exactly on the corners of that piece while `vWing` is 0.
 */
const MORPH = /* glsl */ `
  attribute mat4 place;
  attribute vec4 look, piece;
  attribute vec3 shape;
  attribute float flank;
  uniform highp sampler2D clothAt, clothFace;
  uniform mat3 clothTurn;
  uniform float lead;
  varying float vWing, vShade;
  vec2 clothUv;
  vec4 onCloth(highp sampler2D t, vec2 at) {
    const vec2 most = vec2(${WIDE - 1}.0, ${TALL - 1}.0);
    vec2 p = at * most;
    vec2 i = min(floor(p), most - 1.0);
    vec2 f = p - i;
    ivec2 a = ivec2(i) + ivec2(0, int(flank) * ${TALL});
    return mix(mix(texelFetch(t, a, 0), texelFetch(t, a + ivec2(1, 0), 0), f.x), mix(texelFetch(t, a + ivec2(0, 1), 0), texelFetch(t, a + ivec2(1, 1), 0), f.x), f.y);
  }
  void morph(out vec3 at, out vec3 face) {
    // Strips run outwards from the middle of her back on both sides.
    vec2 on = mix(piece.xz, piece.yw, vec2(flank > 0.5 ? 1.0 - uv.x : uv.x, uv.y));
    vec4 cloth = onCloth(clothAt, on);
    // One end goes ahead of the other.
    vWing = look.w + lead * look.w * (1.0 - look.w) * (1.0 - 2.0 * uv.y);
    vShade = cloth.w;
    // The picture on the cloth has a hem on both sides, but none where the halves are one piece.
    float across = on.x + 0.06 * (1.0 - on.x) * (1.0 - smoothstep(${(PARTS - 1.6).toFixed(1)}, ${(PARTS - 0.6).toFixed(1)}, on.y * ${ROWS - 1}.0));
    clothUv = vec2(flank > 0.5 ? 1.0 - across : across, on.y);
    vec3 p = shape;
    vec3 n = normal;
    n.y -= 2.0 * look.x * p.y * n.z;
    p.z += look.x * p.y * p.y;
    mat3 turn = mat3(place);
    n = normalize(turn * (n / vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2]))));
    // The middle of the strip goes straight to the middle of the feather, and its sides turn with it. Going there point by
    // point would make it a thread on the way whenever cloth and wing face different ways, as in the somersault. On the
    // way it is wider than at both ends, because the feathers fan out before they have their full width.
    vec3 from = clothTurn * onCloth(clothAt, vec2(mix(piece.x, piece.y, 0.5), on.y)).xyz;
    vec3 to = (place * vec4(0.0, p.y, p.z + 0.18 * shape.x * uv.x - 0.09 * shape.x, 1.0)).xyz;
    vec3 side = clothTurn * cloth.xyz - from;
    vec3 vane = (place * vec4(p, 1.0)).xyz - to;
    float broad = mix(length(side), length(vane), vWing) * (1.0 + ${COVER.toFixed(2)} * 2.0 * vWing / (vWing + 0.12) * (1.0 - vWing));
    side = mix(side, vane, vWing);
    at = mix(from, to, vWing) + side * (broad / max(length(side), 0.25 * broad + 1e-6));
    face = normalize(mix(clothTurn * onCloth(clothFace, on).xyz, n, vWing));
  }`;

/** Rings and corners of the golden line along the front of a wing. */
const RINGS = 22;
const CORNERS = 5;
const THICK = 0.011;

const _p = new Vector3();
const _n = new Vector3();
const _t = new Vector3();
const _b = new Vector3();
const _e = new Vector3();
const _m = new Matrix4();

/** A value for every drawn point of the cape. */
function points(): DataTexture {
  const t = new DataTexture(new Float32Array(WIDE * TALL * 2 * 4), WIDE, TALL * 2);
  t.type = FloatType;
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Draws the wings: feathers in her violet and blue, with the gold of her bird along the front edge and between the rows. */
export class WingMesh {
  readonly object = new Group();
  private readonly feathers: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;
  private readonly line: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly glow = { value: new Color() };
  private readonly lead = { value: 1 };
  /** The cloth as it is drawn, for the graphics card: where every point is with its light, and where it faces. */
  private readonly clothAt = { value: points() };
  private readonly clothFace = { value: points() };
  private readonly clothTurn = { value: new Matrix3() };

  constructor(
    private readonly wings: Wings,
    private readonly cape: CapeMesh,
    gold: MeshStandardMaterial,
  ) {
    const at = this.clothAt.value.image.data as Float32Array;
    cape.shade.forEach((x, i) => (at[i * 4 + 3] = x));
    const moves = (s: WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, { clothAt: this.clothAt, clothFace: this.clothFace, clothTurn: this.clothTurn, lead: this.lead });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${MORPH}`)
        .replace('#include <uv_vertex>', 'vec3 featherAt, featherFace;\nmorph(featherAt, featherFace);\n#include <uv_vertex>')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = featherFace;')
        .replace('#include <begin_vertex>', 'vec3 transformed = featherAt;');
    };
    // Cloth of her cape that turns into feathers on the way: her own material with the feather on top.
    const material = cape.cloth.material.clone();
    material.name = 'Cape_Feathers';
    material.vertexColors = false;
    const barbs = { value: featherTexture() };
    material.onBeforeCompile = (s) => {
      moves(s);
      Object.assign(s.uniforms, { glow: this.glow, barbs });
      const maps = ['Map', 'NormalMap', 'EmissiveMap', 'RoughnessMap', 'MetalnessMap', 'AoMap'];
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float light;\nattribute vec3 tint;\nvarying vec2 vFeather;\nvarying vec3 vTint;\nvarying vec2 vLook;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vFeather = uv;
          vTint = tint * light;
          vLook = look.yz;
          ${maps.map((m) => `#ifdef USE_${m.toUpperCase()}\nv${m}Uv = (${m[0].toLowerCase()}${m.slice(1)}Transform * vec3(clothUv, 1.0)).xy;\n#endif`).join('\n')}`)
        // Feathers lie too close together to shade each other cleanly. They rise out of every shadow as they open.
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          #ifdef USE_SHADOWMAP
            worldPosition.xyz += vec3(${MOONLIGHT.toArray().map((v) => v.toFixed(5)).join(', ')}) * 30.0 * vWing * vWing;
          #endif`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFeather;\nvarying vec3 vTint;\nvarying vec2 vLook;\nvarying float vWing, vShade;\nuniform vec3 glow;\nuniform sampler2D barbs;')
        .replace(
          '#include <color_fragment>',
          `float wing = smoothstep(0.08, 0.8, vWing);
          float rim = vLook.y * smoothstep(0.7, 1.0, vWing) * smoothstep(0.74, 0.83, vFeather.y) * max(smoothstep(0.8, 0.86, abs(vFeather.x * 2.0 - 1.0)), smoothstep(0.925, 0.945, vFeather.y));
          vec3 feather = mix(vTint * texture2D(barbs, vFeather).rgb, vec3(0.572, 0.323, 0.091) * 1.5, rim);
          diffuseColor.rgb = mix(diffuseColor.rgb * vShade, feather, wing);
`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(0.55, 0.32, rim), wing);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, mix(0.05, 0.75, rim), wing);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, wing));')
        // The violet glow that her gold reflects comes from one side only and would light one wing and not the other, with a
        // hard edge down her back. The feathers get little of it and shine a bit in their own colour instead.
        .replace('#include <lights_fragment_maps>', 'vec3 plain = irradiance;\n#include <lights_fragment_maps>\nfloat share = mix(1.0, mix(0.3, 1.0, rim), wing);\nirradiance = mix(plain, irradiance, share);\nradiance *= share;')
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= 1.0 - wing;
          #include <emissivemap_fragment>
          totalEmissiveRadiance += feather * (1.0 - rim) * 0.3 * wing + glow * vLook.x * (0.35 + 0.65 * vFeather.y * vFeather.y);`);
    };
    material.customProgramCacheKey = () => 'feathers';

    const shape = blade();
    const each = (name: string, data: Float32Array, size: number, moving = false) => {
      const a = new InstancedBufferAttribute(data, size);
      if (moving) a.setUsage(DynamicDrawUsage);
      shape.setAttribute(name, a);
    };
    const most = wings.looks.length / 4;
    each('place', wings.places, 16, true);
    each('look', wings.looks, 4, true);
    each('piece', new Float32Array(most * 4), 4);
    each('flank', new Float32Array(most), 1);
    each('tint', new Float32Array(most * 3), 3);
    const { piece, flank, tint } = shape.attributes;
    const color = new Color();
    for (let i = 0; i < most; i++) {
      const q = wings.quills[i];
      if (q) piece.setXYZW(i, ...q.piece);
      flank.setX(i, q && q.side < 0 ? 1 : 0);
      // The long ones keep the violet of the cape. Those above them take the blue of the bird's back.
      if (!q || q.row === 0) color.copy(VIOLET).lerp(BRIGHT, 0.25 + (q ? q.order : 0.6) * 0.4);
      else if (q.row === 3) color.copy(BLUE).lerp(SKY, 0.7);
      else color.copy(VIOLET).lerp(BLUE, q.row === 1 ? 0.6 : 1);
      color.multiplyScalar((q ? q.nth : i) % 2 ? 1.18 : 1).toArray(tint.array, i * 3);
    }
    // Nothing to draw yet, but the shaders are made with the first picture rather than in the first jump.
    shape.instanceCount = 0;
    this.feathers = new Mesh(shape, material);
    this.feathers.name = 'Wings';
    this.feathers.frustumCulled = false;
    this.feathers.castShadow = this.feathers.receiveShadow = true;
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
    depth.onBeforeCompile = moves;
    depth.customProgramCacheKey = () => 'feathers';
    this.feathers.customDepthMaterial = depth;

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

  /** Call after the cape. */
  update(): void {
    const { wings, feathers, line, cape } = this;
    feathers.geometry.instanceCount = wings.count;
    line.geometry.setDrawRange(0, wings.out ? Infinity : 0);
    if (!wings.count) return;
    this.glow.value.copy(CHANGE).multiplyScalar(0.9 * C.wings.glow);
    this.lead.value = wings.lead;
    feathers.geometry.attributes.place.needsUpdate = true;
    feathers.geometry.attributes.look.needsUpdate = true;
    if (!wings.out) return;
    for (const [{ value }, from] of [[this.clothAt, cape.position], [this.clothFace, cape.normal]] as const) {
      const to = value.image.data as Float32Array;
      for (let i = 0, o = 0; i < from.length; i += 3, o += 4) {
        to[o] = from[i];
        to[o + 1] = from[i + 1];
        to[o + 2] = from[i + 2];
      }
      value.needsUpdate = true;
    }
    this.clothTurn.value.setFromMatrix4(_m.makeRotationFromQuaternion(cape.cloth.quaternion));
    this.trace();
  }

  /** The golden line, from the shoulder to the tip of the arm. It comes out of the outer edge of the cape and goes back into it. */
  private trace(): void {
    const { position, normal } = this.line.geometry.attributes;
    const { joints, edge } = this.wings;
    // It moves with the feathers that grow from it.
    const away = (u: number) => {
      const i = Math.min(2, Math.floor(u * 3));
      return lerp(edge[i], edge[i + 1], u * 3 - i);
    };
    joints.forEach(({ now }, k) => {
      const points = now.slice(1);
      const spot = (u: number, out: Vector3) => {
        const hem = (k * TALL + Math.round(lerp(2, (TALL - 1) * 0.96, u)) + 1) * WIDE - 1;
        _e.fromArray(this.cape.position, hem * 3).applyMatrix3(this.clothTurn.value);
        return along(points, u, out).lerp(_e, 1 - away(u));
      };
      for (let r = 0; r < RINGS; r++) {
        const u = r / (RINGS - 1);
        spot(u, _p);
        spot(Math.min(1, u + 0.03), _t).sub(spot(Math.max(0, u - 0.03), _b)).normalize();
        _n.set(0, 1, 0).addScaledVector(_t, -_t.y).normalize();
        _b.crossVectors(_t, _n);
        const size = THICK * smoothstep(0.1, 0.8, away(u)) * C.wings.size * Math.min(1, 6 * u + 0.2, 6 * (1 - u) + 0.1);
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
