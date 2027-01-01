import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, type ColorRepresentation, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, RepeatWrapping, SRGBColorSpace, ShaderMaterial, type Texture, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CollisionWorld } from '../physics/world';
import { layMist } from '../render/mist';
import { LIGHT } from '../render/mood';
import { Baker } from './bake';
import { type BoxPart, type LevelBuilder, type Prop, brackets } from './builder';
import { labelMesh } from './greybox';
import { Chunk, addArc, addBlock } from './masonry';
import { type FarShadow, STONE, color, surface } from './surface';
import { type Skins, TILE } from './textures';

const UP = new Vector3(0, 1, 0);
const _m = new Matrix4();
const _s = new Vector3(1, 1, 1);

const place = (at: Vector3, yaw = 0, scale = 1): Matrix4 => new Matrix4().compose(at, new Quaternion().setFromAxisAngle(UP, yaw), new Vector3(scale, scale, scale));

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, wrap = false): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (wrap) t.wrapS = RepeatWrapping;
  return t;
}

const diamond = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x + w, y);
  g.lineTo(x, y + h);
  g.lineTo(x - w, y);
  g.closePath();
};

/** One repeat of the rune band: two lines, diamonds and small signs between them. */
const runeTexture = () =>
  canvas(1024, 128, (g) => {
    g.strokeStyle = g.fillStyle = '#ffffff';
    g.lineWidth = 6;
    for (const y of [14, 114]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(1024, y);
      g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const x = i * 256 + 64;
      g.lineWidth = 6;
      diamond(g, x, 64, 24, 38);
      g.stroke();
      diamond(g, x, 64, 9, 15);
      g.fill();
      g.lineWidth = 5;
      const s = x + 128;
      g.beginPath();
      if (i % 2) {
        g.moveTo(s - 34, 88);
        g.lineTo(s - 12, 40);
        g.lineTo(s + 10, 88);
        g.moveTo(s + 14, 40);
        g.lineTo(s + 14, 88);
        g.lineTo(s + 36, 64);
      } else {
        g.moveTo(s - 32, 40);
        g.lineTo(s - 32, 88);
        g.moveTo(s - 32, 64);
        g.lineTo(s - 6, 40);
        g.lineTo(s - 6, 88);
        g.moveTo(s + 12, 88);
        g.lineTo(s + 24, 40);
        g.lineTo(s + 36, 88);
      }
      g.stroke();
    }
  }, true);

/** Three chevrons, pointing up. */
const arrowTexture = () =>
  canvas(256, 256, (g) => {
    g.strokeStyle = '#ffffff';
    g.lineJoin = 'miter';
    for (let i = 0; i < 3; i++) {
      g.globalAlpha = 1 - i * 0.3;
      g.lineWidth = 20;
      g.beginPath();
      g.moveTo(52, 118 + i * 58);
      g.lineTo(128, 48 + i * 58);
      g.lineTo(204, 118 + i * 58);
      g.stroke();
    }
  });

/** Rings with diamonds, like a summoning circle. */
const circleTexture = () =>
  canvas(1024, 1024, (g) => {
    g.translate(512, 512);
    g.strokeStyle = g.fillStyle = '#ffffff';
    const ring = (r: number, w: number) => {
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    };
    ring(500, 5);
    ring(474, 2.5);
    ring(400, 2.5);
    ring(212, 4);
    ring(196, 2);
    g.lineWidth = 3;
    for (let k = 0; k < 2; k++) {
      g.save();
      g.rotate((k * Math.PI) / 4);
      g.strokeRect(-283, -283, 566, 566);
      g.restore();
    }
    for (let i = 0; i < 24; i++) {
      g.save();
      g.rotate((i / 24) * Math.PI * 2);
      if (i % 3 === 0) {
        g.lineWidth = 4;
        diamond(g, 0, -437, 15, 27);
        g.stroke();
        diamond(g, 0, -437, 6, 11);
        g.fill();
      } else {
        g.lineWidth = 3.5;
        g.beginPath();
        g.moveTo(-10, -418);
        g.lineTo(i % 2 ? 0 : -10, -456);
        g.lineTo(10, i % 2 ? -418 : -456);
        g.stroke();
      }
      g.restore();
    }
    g.lineWidth = 4;
    diamond(g, 0, 0, 88, 150);
    g.stroke();
    diamond(g, 0, 0, 150, 88);
    g.stroke();
  });

/** Purple cloth with her diamond in gold. */
const bannerTexture = () =>
  canvas(256, 640, (g) => {
    const shade = g.createLinearGradient(0, 0, 256, 0);
    shade.addColorStop(0, '#2c1b63');
    shade.addColorStop(0.5, '#4a2f96');
    shade.addColorStop(1, '#2c1b63');
    g.fillStyle = shade;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(256, 0);
    g.lineTo(256, 540);
    g.lineTo(128, 638);
    g.lineTo(0, 540);
    g.closePath();
    g.fill();
    g.strokeStyle = '#d9a94c';
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(13, 0);
    g.lineTo(13, 533);
    g.lineTo(128, 621);
    g.lineTo(243, 533);
    g.lineTo(243, 0);
    g.stroke();
    g.lineWidth = 12;
    diamond(g, 128, 235, 66, 112);
    g.stroke();
    g.lineWidth = 7;
    diamond(g, 128, 235, 40, 70);
    g.stroke();
    g.fillStyle = '#4f86ff';
    diamond(g, 128, 235, 25, 46);
    g.fill();
    g.lineWidth = 9;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(128 + s * 66, 320);
      g.lineTo(128 + s * 36, 352);
      g.lineTo(128 + s * 58, 378);
      g.lineTo(128 + s * 14, 424);
      g.stroke();
    }
    diamond(g, 128, 440, 14, 24);
    g.stroke();
  });

export const windowTexture = () =>
  canvas(128, 256, (g) => {
    g.fillStyle = '#05060c';
    g.beginPath();
    g.moveTo(6, 252);
    g.lineTo(6, 96);
    g.quadraticCurveTo(10, 40, 64, 6);
    g.quadraticCurveTo(118, 40, 122, 96);
    g.lineTo(122, 252);
    g.closePath();
    g.fill();
    const light = g.createLinearGradient(0, 20, 0, 250);
    light.addColorStop(0, '#d9772a');
    light.addColorStop(0.65, '#ffb65c');
    light.addColorStop(1, '#ffd58c');
    g.fillStyle = light;
    g.beginPath();
    g.moveTo(16, 242);
    g.lineTo(16, 98);
    g.quadraticCurveTo(20, 50, 64, 20);
    g.quadraticCurveTo(108, 50, 112, 98);
    g.lineTo(112, 242);
    g.closePath();
    g.fill();
    g.strokeStyle = '#0a0a12';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(64, 16);
    g.lineTo(64, 246);
    for (const y of [98, 146, 194]) {
      g.moveTo(14, y);
      g.lineTo(114, y);
    }
    g.stroke();
  });

/** Lines of light on stone. They breathe slowly, a brighter wave runs along them. */
function runeMaterial(map: Texture, hex: number, power: number, wave: number): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { map: { value: map }, color: { value: color(hex, power) }, time: CLOCK, lamps: STONE.lamps },
    vertexShader: 'varying vec2 p; varying float far; void main() { p = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); far = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: `
      varying vec2 p; varying float far; uniform sampler2D map; uniform vec3 color; uniform float time; uniform float lamps;
      void main() {
        float a = texture2D(map, p).a * texture2D(map, p).r;
        float wave = 0.62 + 0.16 * sin(time * 1.1) + ${wave.toFixed(2)} * pow(0.5 + 0.5 * sin(p.x * 1.571 - time * 1.4), 6.0);
        gl_FragColor = vec4(color * wave * lamps * exp(-far / 260.0), a);
        #include <colorspace_fragment>
      }`,
  });
}

/** Seconds since the start, shared by everything that moves on its own. */
const CLOCK = { value: 0 };

/** Lights that always face the camera: halos of lanterns and flames of fires. */
function halos(points: { at: Vector3; size: number; color: Color; flame: number }[]): Mesh {
  const plane = new PlaneGeometry(2, 2);
  const g = new InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute('position', plane.getAttribute('position'));
  g.instanceCount = points.length;
  const at = new Float32Array(points.length * 4);
  const tone = new Float32Array(points.length * 4);
  points.forEach((p, i) => {
    at.set([p.at.x, p.at.y, p.at.z, p.size], i * 4);
    tone.set([p.color.r, p.color.g, p.color.b, p.flame], i * 4);
  });
  g.setAttribute('at', new InstancedBufferAttribute(at, 4));
  g.setAttribute('tone', new InstancedBufferAttribute(tone, 4));
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { time: CLOCK, lamps: STONE.lamps },
    vertexShader: `
      attribute vec4 at; attribute vec4 tone; varying vec2 p; varying vec4 c; varying float seed; varying float far;
      void main() {
        p = position.xy; c = tone; seed = fract(at.x * 0.37 + at.z * 0.71 + at.y * 0.13) * 40.0;
        vec4 v = modelViewMatrix * vec4(at.xyz, 1.0);
        far = -v.z;
        // Flames stay upright, halos face the eye. Both come forward a little, out of their lantern.
        v.xyz += tone.a > 0.5 ? position.x * at.w * vec3(0.55, 0.0, 0.0) + (position.y + 0.75) * at.w * (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz : vec3(position.xy * at.w, 0.0);
        v.xyz *= 1.0 - min(0.3, 0.35 / max(0.5, far));
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      varying vec2 p; varying vec4 c; varying float seed; varying float far; uniform float time; uniform float lamps;
      float hash(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
      float value(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float flicker = 0.86 + 0.14 * sin(time * 7.0 + seed) * sin(time * 11.3 + seed * 1.7);
        vec3 light; float a;
        if (c.a > 0.5) {
          float y = p.y * 0.5 + 0.5;
          float n = value(vec2(p.x * 2.2 + seed, y * 2.6 - time * 2.6)) * 0.65 + value(vec2(p.x * 5.0 - seed, y * 5.5 - time * 4.6)) * 0.35;
          float w = (1.0 - y) * 0.95 + 0.05;
          float body = smoothstep(w, w * 0.25, abs(p.x + (n - 0.5) * 0.9 * y) * 1.35 + (n - 0.42) * y * 0.9);
          a = body * smoothstep(0.0, 0.1, y) * smoothstep(1.0, 0.72, y);
          light = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.62, 0.2), clamp(body * 1.3 - y * 0.9 + 0.25, 0.0, 1.0)) * 2.3;
        } else {
          float d = length(p);
          a = pow(max(0.0, 1.0 - d), 2.8);
          light = c.rgb * 0.75;
        }
        gl_FragColor = vec4(light * flicker * lamps, a * exp(-far / 320.0));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Hanging cloth with a slow wind in it. All banners in one draw. */
function banners(list: Extract<Prop, { kind: 'banner' }>[]): Mesh {
  const parts = list.map((p) => {
    const g = new PlaneGeometry(p.width, p.length, 6, 14).translate(0, -p.length / 2, 0.07);
    return g.applyMatrix4(place(p.at, p.yaw));
  });
  const m = new MeshStandardMaterial({ map: bannerTexture(), side: DoubleSide, roughness: 0.75, metalness: 0, alphaTest: 0.5 });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = CLOCK;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float time;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float hang = 1.0 - uv.y;
       float gust = sin(time * 1.7 + position.x * 0.8 + position.z * 0.6 + hang * 5.0) + 0.5 * sin(time * 2.9 + position.z * 1.7 + uv.x * 4.0 + hang * 3.0);
       transformed += normal * (gust * 0.07 * hang + 0.05 * hang);`,
    );
  };
  const mesh = new Mesh(mergeGeometries(parts), m);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/** Small lantern of gold bars around a light, standing on its foot. */
function lanternParts(): { cage: BufferGeometry; core: BufferGeometry } {
  const cage: BufferGeometry[] = [
    new BoxGeometry(0.3, 0.05, 0.3).translate(0, 0.025, 0),
    new BoxGeometry(0.32, 0.04, 0.32).translate(0, 0.42, 0),
    new ConeGeometry(0.22, 0.2, 4, 1).rotateY(Math.PI / 4).translate(0, 0.54, 0),
    new OctahedronGeometry(0.045).scale(1, 1.6, 1).translate(0, 0.68, 0),
  ];
  for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.12]) cage.push(new BoxGeometry(0.026, 0.38, 0.026).translate(x, 0.23, z));
  return { cage: mergeGeometries(cage.map((g) => (g.index ? g.toNonIndexed() : g))), core: new OctahedronGeometry(0.095).scale(1, 1.5, 1).translate(0, 0.22, 0) };
}

function bowl(): BufferGeometry {
  return mergeGeometries([
    new CylinderGeometry(0.44, 0.2, 0.26, 8, 1).translate(0, 0.13, 0),
    new TorusGeometry(0.44, 0.035, 5, 8).rotateX(Math.PI / 2).translate(0, 0.27, 0),
  ].map((g) => (g.index ? g.toNonIndexed() : g)));
}

/** The great crystal of the courtyard, turning in its frame. */
class Monument {
  readonly object = new Group();
  private readonly frames: Mesh[];
  private readonly stone: Mesh;
  private readonly shards: { mesh: Mesh; a: number; r: number; y: number; k: number }[] = [];

  constructor(at: Vector3, size: number) {
    this.object.position.copy(at);
    const crystal = new ShaderMaterial({
      uniforms: { time: CLOCK, lamps: STONE.lamps, towards: { value: LIGHT } },
      vertexShader: 'varying vec3 v; varying vec3 w; void main() { v = (modelViewMatrix * vec4(position, 1.0)).xyz; w = position; gl_Position = projectionMatrix * vec4(v, 1.0); }',
      fragmentShader: `
        varying vec3 v; varying vec3 w; uniform float time; uniform float lamps; uniform vec3 towards;
        void main() {
          vec3 n = normalize(cross(dFdx(v), dFdy(v)));
          vec3 e = normalize(-v);
          float f = pow(1.0 - abs(dot(n, e)), 2.0);
          vec3 up = (viewMatrix * vec4(towards, 0.0)).xyz;
          float sheen = pow(max(0.0, dot(reflect(-e, n), up)), 14.0);
          float core = exp(-dot(w * vec3(1.0, 0.45, 1.0), w * vec3(1.0, 0.45, 1.0)) * 0.55);
          float pulse = 0.85 + 0.15 * sin(time * 0.9);
          vec3 c = mix(vec3(0.004, 0.03, 0.32), vec3(0.02, 0.15, 0.95), 0.35 + 0.5 * dot(n, up)) * pulse;
          c += vec3(0.06, 0.26, 1.1) * f * 0.8 + vec3(0.6, 0.8, 1.2) * sheen * 1.3 + vec3(0.02, 0.14, 0.9) * core * 0.7;
          gl_FragColor = vec4(c * (0.4 + 0.6 * lamps), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.stone = new Mesh(new OctahedronGeometry(1).scale(size * 0.42, size, size * 0.42), crystal);
    const gold = new MeshStandardMaterial({ color: 0xe2a94e, metalness: 1, roughness: 0.3, emissive: 0x3a2408, emissiveIntensity: 0.6 });
    const ring = new TorusGeometry(1, 0.035, 4, 4).scale(size * 0.62, size * 1.28, size);
    this.frames = [0, Math.PI / 2].map((a) => {
      const m = new Mesh(ring, gold);
      m.rotation.y = a;
      m.castShadow = true;
      return m;
    });
    const chip = new OctahedronGeometry(1).scale(0.12, 0.3, 0.12);
    for (let i = 0; i < 9; i++) {
      const mesh = new Mesh(chip, crystal);
      mesh.scale.setScalar(0.7 + (i % 3) * 0.35);
      this.shards.push({ mesh, a: i * 2.4, r: size * (0.95 + (i % 4) * 0.16), y: ((i * 0.37) % 1) * 3.4 - 1.7, k: 0.12 + (i % 3) * 0.05 });
    }
    this.object.add(this.stone, ...this.frames, ...this.shards.map((s) => s.mesh));
  }

  update(time: number): void {
    this.stone.rotation.y = time * 0.25;
    this.stone.position.y = Math.sin(time * 0.6) * 0.18;
    this.frames.forEach((f, i) => {
      f.rotation.y = (i * Math.PI) / 2 - time * 0.12;
      f.position.y = Math.sin(time * 0.6 - 0.5) * 0.12;
    });
    for (const s of this.shards) {
      const a = s.a + time * s.k;
      s.mesh.position.set(Math.sin(a) * s.r, s.y + Math.sin(time * 0.8 + s.a) * 0.25, Math.cos(a) * s.r);
      s.mesh.rotation.y = a * 2;
    }
  }
}

/** What stone looks like on a map. */
export interface Stones {
  paving: ColorRepresentation;
  ashlar: ColorRepresentation;
  slate: ColorRepresentation;
  roof: ColorRepresentation;
  wood: ColorRepresentation;
  /** How much of the sky it reflects. */
  shine: number;
  /** How overgrown it is, 0 to 1. */
  moss: number;
}
const BY_NIGHT: Stones = { paving: 0xd6d3dc, ashlar: 0xc0bec9, slate: 0xc8c8d4, roof: 0xffffff, wood: 0xffffff, shine: 1.35, moss: 0 };

/** The finished look of everything that was built: old walls, gold and light. Made from the same parts as the greybox. */
export class Citadel {
  readonly object = new Group();
  /** What throws the moon shadow that never changes. */
  readonly solid: Mesh[] = [];
  private readonly monuments: Monument[] = [];

  constructor(level: LevelBuilder, world: CollisionWorld, far: FarShadow, env: Texture, skins: Skins, look = BY_NIGHT) {
    const baker = new Baker(world, level.lamps);
    const c = { paving: new Chunk(), ashlar: new Chunk(), slate: new Chunk(), roof: new Chunk(), wood: new Chunk(), gold: new Chunk(), line: new Chunk(), core: new Chunk(), runes: new Chunk() };
    const { shine, moss } = look;
    const shared = { envMap: env, envMapIntensity: shine };
    const materials = {
      paving: surface({ ...shared, skin: skins.paving, color: look.paving, damp: 0.6, moss }, far),
      ashlar: surface({ ...shared, skin: skins.ashlar, color: look.ashlar, damp: 0.7, moss }, far),
      slate: surface({ ...shared, skin: skins.slate, color: look.slate, damp: 0.5, envMapIntensity: shine * 1.26 }, far),
      roof: surface({ ...shared, skin: skins.roof, color: look.roof, moss }, far),
      wood: surface({ ...shared, skin: skins.wood, color: look.wood }, far),
      gold: surface({ ...shared, color: 0xd79c45, metalness: 1, roughness: 0.34, envMapIntensity: 2.6 }, far),
    };

    // Floor. A map with hills has none.
    const slab = level.parts.find((p): p is BoxPart => p.look === 'floor' && p.kind === 'box');
    if (slab) {
      const { x: w, z: d } = slab.size;
      const y = slab.center.y + slab.size.y / 2;
      const ground = new Chunk();
      ground.sheet(slab.center.clone().setY(y), new Vector3(w / 2, 0, 0), new Vector3(0, 0, d / 2), UP, [new Vector3(1, 0, 0), new Vector3(0, 0, 1)], 40);
      const floorLight = baker.floor(slab.center.x, slab.center.z, w, d, y);
      layMist(slab.center.x, slab.center.z, w, d, floorLight.air);
      const floor = new Mesh(ground.geometry(), surface({ ...shared, skin: skins.court, color: 0xc4c2ce, damp: 1, floor: { ...floorLight, x: slab.center.x, z: slab.center.z, w, d } }, far));
      floor.receiveShadow = true;
      floor.name = 'floor';
      floor.userData.pictures = [floorLight.map, floorLight.way];
      this.object.add(floor);
    }

    // Blocks
    for (const p of level.parts) {
      if (p.look === 'floor') continue;
      const wall = p.surface.wallRun ? c.slate : c.ashlar;
      if (p.kind === 'arc') {
        addArc(p, p.surface.wallRun ? c.slate : c.ashlar, p.look === 'trim' ? 1.3 : 1);
        if (p.surface.wallRun) for (const at of bandHeights(p.height)) bentBand(c.runes, p, at);
        continue;
      }
      if (p.look === 'accent') {
        // Lines on the ground are take-offs. Upright ones mark an edge to grab, like every other edge.
        (p.size.y > 0.05 ? c.gold : c.line).add(new BoxGeometry(p.size.x, p.size.y, p.size.z), new Matrix4().compose(p.center, p.rotation, _s));
        continue;
      }
      const upright = Math.abs(new Vector3(0, 1, 0).applyQuaternion(p.rotation).y) > 0.999;
      const low = p.center.y - p.size.y / 2;
      const hidden = upright && low < 0.02;
      const side = p.look === 'rail' ? c.gold : p.look === 'wood' ? c.wood : p.look === 'trim' ? c.paving : wall;
      const top = p.look === 'roof' ? c.roof : p.look === 'stone' ? c.paving : side;
      const tint = p.look === 'dark' && !p.surface.wallRun ? 0.72 : p.look === 'trim' ? 1.05 : 1;
      addBlock(p, { top, side, bottom: hidden ? null : side }, tint, p.look === 'rail' ? 0.02 : p.look === 'trim' ? 0.05 : 0.028);
      if (!upright) continue;
      // A line of gold under every edge she can grab
      if (p.look === 'stone' && p.surface.climb !== false && p.size.y > 0.3) goldLine(c.gold, p);
      if (p.surface.wallRun) for (const at of bandHeights(p.size.y)) band(c.runes, p, at);
      for (const k of brackets(p)) addBlock({ ...p, ...k }, { top: c.ashlar, side: c.ashlar, bottom: c.ashlar }, 0.8);
    }

    // Props
    const lantern = lanternParts();
    const dish = bowl();
    const lights: Parameters<typeof halos>[0] = [];
    for (const l of level.lamps) {
      if (l.kind === 'glow') continue;
      _m.makeTranslation(l.at.x, l.at.y, l.at.z);
      const tone = new Color(l.color);
      if (l.kind === 'lantern') {
        c.gold.add(lantern.cage, _m);
        c.core.add(lantern.core, _m);
        lights.push({ at: l.at.clone().add(new Vector3(0, 0.22, 0)), size: 1.1, color: tone, flame: 0 });
      } else {
        c.gold.add(dish, _m);
        lights.push({ at: l.at.clone().add(new Vector3(0, 0.3, 0)), size: 0.62, color: tone, flame: 1 });
        lights.push({ at: l.at.clone().add(new Vector3(0, 0.6, 0)), size: 1.7, color: tone, flame: 0 });
      }
    }
    const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI);
    const decals: { arrow: BufferGeometry[]; circle: BufferGeometry[]; window: BufferGeometry[] } = { arrow: [], circle: [], window: [] };
    for (const p of level.props) {
      if (p.kind === 'arrow') decals.arrow.push(flat.clone().applyMatrix4(place(p.at, p.yaw, p.size)));
      else if (p.kind === 'circle') decals.circle.push(flat.clone().applyMatrix4(place(p.at, 0, p.radius * 2)));
      else if (p.kind === 'window') decals.window.push(new PlaneGeometry(p.width, p.height).translate(0, p.height / 2, 0.012).applyMatrix4(place(p.at, p.yaw)));
      else if (p.kind === 'spire') {
        c.roof.add(pointedRoof(p.radius, p.height), place(p.at), 0.9);
        c.gold.add(new OctahedronGeometry(0.3).scale(1, 2.4, 1), place(p.at.clone().setY(p.at.y + p.height + 0.4)));
      } else if (p.kind === 'crystal') {
        const m = new Monument(p.at, p.size);
        this.monuments.push(m);
        this.object.add(m.object);
      }
    }

    for (const key of ['paving', 'ashlar', 'slate', 'roof', 'wood', 'gold'] as const) {
      if (!c[key].tint.length) continue;
      const mesh = new Mesh(c[key].geometry(baker.vertex), materials[key]);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = `citadel_${key}`;
      this.solid.push(mesh);
      this.object.add(mesh);
    }
    const blue = 0x4d8dff;
    const line = new Mesh(c.line.geometry(), new MeshBasicMaterial({ color: color(blue, 1.6) }));
    const core = new Mesh(c.core.geometry(), new MeshBasicMaterial({ color: color(0xffb35a, 5) }));
    const runes = new Mesh(c.runes.geometry(), runeMaterial(runeTexture(), 0x3f80ff, 2, 1.3));
    runes.renderOrder = 1;
    this.object.add(line, core, runes);
    for (const [list, picture, hex, power] of [[decals.arrow, arrowTexture, 0x4d90ff, 1.4], [decals.circle, circleTexture, 0x3a74ff, 0.75]] as const) {
      if (!list.length) continue;
      const mesh = new Mesh(mergeGeometries(list), runeMaterial(picture(), hex, power, 0));
      mesh.renderOrder = 1;
      this.object.add(mesh);
    }
    if (decals.window.length) this.object.add(new Mesh(mergeGeometries(decals.window), new MeshBasicMaterial({ map: windowTexture(), color: color(0xffffff, 1.5), alphaTest: 0.5 })));
    if (lights.length) this.object.add(halos(lights));
    const cloths = level.props.filter((p) => p.kind === 'banner');
    if (cloths.length) this.object.add(banners(cloths));
    for (const l of level.labels) this.object.add(labelMesh(l, '#ffd9a0'));
  }

  update(dt: number): void {
    CLOCK.value += dt;
    for (const m of this.monuments) m.update(CLOCK.value);
  }
}

/** Heights of the rune bands on a wall, from its top down. */
function bandHeights(height: number): number[] {
  const out: number[] = [];
  for (let y = height - 1.3; y > 0.8; y -= 2.6) out.push(y);
  return out;
}

const BAND = 0.42;

function band(to: Chunk, p: BoxPart, at: number): void {
  const long = p.size.x > p.size.z;
  const half = (long ? p.size.x : p.size.z) / 2;
  const thick = (long ? p.size.z : p.size.x) / 2;
  const along = new Vector3(long ? 1 : 0, 0, long ? 0 : 1).applyQuaternion(p.rotation);
  const out = new Vector3(long ? 0 : 1, 0, long ? 1 : 0).applyQuaternion(p.rotation);
  for (const s of [1, -1]) {
    const g = new PlaneGeometry(half * 2 - 0.3, BAND);
    const uv = g.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * (half * 2 - 0.3)) / TILE);
    const c = p.center.clone().addScaledVector(out, s * (thick + 0.006)).setY(p.center.y - p.size.y / 2 + at);
    to.add(g, new Matrix4().makeBasis(along.clone().multiplyScalar(s), UP, out.clone().multiplyScalar(s)).setPosition(c));
  }
}

function bentBand(to: Chunk, p: Extract<LevelBuilder['parts'][number], { kind: 'arc' }>, at: number): void {
  const steps = 40;
  for (const [r, s] of [[p.inner - 0.006, -1], [p.outer + 0.006, 1]]) {
    const first = to.tint.length;
    for (let i = 0; i <= steps; i++) {
      const a = p.from + 0.01 + ((p.sweep - 0.02) * i) / steps;
      for (const v of [0, 1]) {
        to.position.push(p.center.x + Math.sin(a) * r, p.center.y + at + (v - 0.5) * BAND, p.center.z + Math.cos(a) * r);
        to.normal.push(Math.sin(a) * s, 0, Math.cos(a) * s);
        to.uv.push((a * p.inner) / TILE, v);
        to.tint.push(1);
      }
      if (i < steps) to.index.push(first + i * 2, first + i * 2 + 1, first + i * 2 + 2, first + i * 2 + 1, first + i * 2 + 3, first + i * 2 + 2);
    }
  }
}

/** Thin inlay around a block, just below its top. */
function goldLine(to: Chunk, p: BoxPart): void {
  const x = new Vector3(1, 0, 0).applyQuaternion(p.rotation);
  const z = new Vector3(0, 0, 1).applyQuaternion(p.rotation);
  const top = p.center.y + p.size.y / 2 - Math.min(0.13, p.size.y * 0.22);
  for (const [n, half, side, len] of [[x, p.size.x / 2, z, p.size.z / 2], [z, p.size.z / 2, x, p.size.x / 2]] as const) {
    for (const s of [1, -1]) {
      const c = p.center.clone().addScaledVector(n, s * (half + 0.004)).setY(top);
      to.sheet(c, side.clone().multiplyScalar(len - 0.02), new Vector3(0, 0.022, 0), n.clone().multiplyScalar(s), [side, UP], 1.6);
    }
  }
}

/** Steep eight-sided roof that flares out at the bottom. Slates run around it. */
function pointedRoof(radius: number, height: number): BufferGeometry {
  const sides = 8;
  const rings = 10;
  const pos: number[] = [];
  const uv: number[] = [];
  const at = (i: number, j: number) => {
    const t = j / rings;
    const r = radius * ((1 - t) * 0.82 + 0.18 * (1 - t) ** 5);
    const a = (i / sides) * Math.PI * 2;
    return [Math.sin(a) * r, t * height, Math.cos(a) * r];
  };
  const around = (2 * Math.PI * radius * 0.8) / TILE;
  for (let i = 0; i < sides; i++) {
    for (let j = 0; j < rings; j++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const t = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [(a / sides) * around, ((b / rings) * height * 1.05) / TILE]);
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(...q[k]);
        uv.push(...t[k]);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  return g;
}

export { pointedRoof };
