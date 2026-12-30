import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, type Material, type Mesh, MeshStandardMaterial, type Object3D, RepeatWrapping, ShaderChunk, Vector3 } from 'three';
import { C } from '../config';
import { MOONLIGHT } from './night';

/*
 * What Kestrel, her opponents and their weapons get on top of their own materials: a thin edge of cold light that lifts them
 * off the dark, a faint warm light from the side away from the moon so that nobody goes flat, and threads in cloth.
 * It leaves the materials as they are and only adds to them, so it works on any of them.
 */

/** The edge of light, and the warm light. The stage sets them. */
const RIM = { value: new Color() };
const FILL = { value: new Color() };
const WEAVE = { value: 1 };
const FROM = new Vector3(-MOONLIGHT.x, 0.45, -MOONLIGHT.z).normalize();

const COLD = new Color(0.16, 0.26, 0.7);
const WARM = new Color(0xffdcc4);

export function lightFigures(): void {
  RIM.value.copy(COLD).multiplyScalar(C.shading.rim);
  FILL.value.copy(WARM).multiplyScalar(C.shading.fill);
  WEAVE.value = C.shading.weave;
}

/** Metres of cloth that one picture of threads covers. */
const PATCH = 0.045;
const CLOTH = /cape|skirt(?!.*gold)|bodice/i;

let threads: DataTexture | null = null;
/** Threads that cross over and under each other in slanting rows, as in heavy silk. Red and green: which way they face. Blue: how rough they are. */
function weave(): DataTexture {
  if (threads) return threads;
  const size = 128;
  const cells = 16;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [u, v] = [(x / size) * cells, (y / size) * cells];
      const [column, row] = [Math.floor(u), Math.floor(v)];
      // Threads that run up lie on top in three cells out of four. Each cell is a small rounded piece of one thread.
      const upright = (column + row) % 4 !== 0;
      const uneven = 0.85 + (0.3 * ((column * 7 + row * 13) % 5)) / 4;
      const across = Math.cos((u % 1) * Math.PI) * (upright ? 1 : 0.35) * uneven;
      const along = Math.cos((v % 1) * Math.PI) * (upright ? 0.35 : 1) * uneven;
      data.set([127.5 - across * 110, 127.5 - along * 110, upright ? 96 : 184, 255], (y * size + x) * 4);
    }
  }
  threads = new DataTexture(data, size, size);
  threads.wrapS = threads.wrapT = RepeatWrapping;
  threads.magFilter = LinearFilter;
  threads.minFilter = LinearMipmapLinearFilter;
  threads.generateMipmaps = true;
  threads.anisotropy = 4;
  threads.needsUpdate = true;
  return threads;
}

/** Metres that one unit of the picture on a surface stands for. */
function stretch({ geometry }: Mesh): number {
  const { position, uv } = geometry.attributes;
  const { index } = geometry;
  if (!uv) return 0;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let shape = 0;
  let picture = 0;
  const count = index ? index.count : position.count;
  for (let i = 0; i < count; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
    a.fromBufferAttribute(position, p);
    b.fromBufferAttribute(position, q).sub(a);
    c.fromBufferAttribute(position, r).sub(a);
    shape += b.cross(c).length();
    picture += Math.abs((uv.getX(q) - uv.getX(p)) * (uv.getY(r) - uv.getY(p)) - (uv.getX(r) - uv.getX(p)) * (uv.getY(q) - uv.getY(p)));
  }
  return picture > 0 ? Math.sqrt(shape / picture) : 0;
}

/** Adds to one material. `rim` is how strong its edge of light is, `repeat` how often the threads repeat over its picture. */
function add(m: MeshStandardMaterial, rim: number, repeat: number): void {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  const woven = repeat > 0 && m.normalMap !== null;
  m.onBeforeCompile = (s, renderer) => {
    before.call(m, s, renderer);
    Object.assign(s.uniforms, { rimColor: RIM, fillColor: FILL, rimShare: { value: rim } });
    let f = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 rimColor, fillColor;
        uniform float rimShare;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimEdge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += rimColor * rimEdge * rimEdge * rimEdge * rimShare;`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        IncidentLight fillLight;
        fillLight.direction = mat3(viewMatrix) * vec3(${FROM.toArray().map((v) => v.toFixed(5)).join(', ')});
        fillLight.color = fillColor;
        fillLight.visible = true;
        RE_Direct(fillLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);`);
    if (woven) {
      Object.assign(s.uniforms, { threads: { value: weave() }, threadRepeat: { value: repeat }, threadDepth: WEAVE });
      f = f
        .replace('#include <common>', `#include <common>
          uniform sampler2D threads;
          uniform float threadRepeat, threadDepth;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          vec3 thread = texture2D(threads, vNormalMapUv * threadRepeat).xyz - 0.5;
          roughnessFactor = clamp(roughnessFactor + thread.z * 0.18 * threadDepth, 0.05, 1.0);`)
        .replace('#include <normal_fragment_maps>', ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy = mapN.xy * normalScale + thread.xy * 0.4 * threadDepth;'));
    }
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `${key}|dress${woven ? 'woven' : ''}`;
  m.needsUpdate = true;
}

const done = new WeakSet<Material>();

/** Goes through everything in an object. Each material gets it once. */
export function dress(object: Object3D, rim = 0.5): void {
  object.traverse((o) => {
    const mesh = o as Mesh;
    for (const m of mesh.material ? [mesh.material].flat() : []) {
      if (!(m instanceof MeshStandardMaterial) || done.has(m)) continue;
      done.add(m);
      // Cloth has soft edges of its own, so it needs less.
      const cloth = CLOTH.test(m.name);
      add(m, cloth ? rim * 0.65 : rim, cloth ? stretch(mesh) / PATCH : 0);
    }
  });
}
