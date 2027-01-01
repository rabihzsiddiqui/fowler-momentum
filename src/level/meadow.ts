import {
  BufferAttribute, BufferGeometry, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RGBAFormat, ShaderChunk, type Texture, Vector2, Vector3, Vector4,
} from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import type { GroundCollider } from '../physics/ground';
import type { CollisionWorld } from '../physics/world';
import { type Land, type Spot, beyondEdge, bumps } from './peakGround';
import type { FarShadow } from './surface';
import { type Skins, weatherMap } from './textures';

/*
 * The ground of the mountain top as the eye sees it: turf, trodden earth where the loop runs, and rock where it gets steep.
 * What grows where is worked out once and kept in two small pictures, which the ground and the grass both read.
 */

/** Places in the picture of what grows for each metre. */
const FINE = 2;
/** The ground is drawn this far past the edge (m). From there on the cliffs hide it. */
const PAST = 2.2;

export interface Growth {
  /** Height of the ground, the way it faces along x and z, and how open it is to the sky. One place for each metre. */
  shape: DataTexture;
  /** Red: how long the grass is. Green: how worn. Blue: flowers. Alpha: how dry. */
  grass: DataTexture;
  /** Lowest corner along x and z, and the size of both pictures in metres. */
  area: Vector4;
  /** How long the grass is somewhere, and how many flowers there are, both 0 to 1. */
  long(x: number, z: number): number;
  blooms(x: number, z: number): number;
}

export interface Field {
  land: Land;
  ground: GroundCollider;
  loop: readonly Spot[];
  /** Round places where many feet have trodden. */
  worn: readonly { x: number; z: number; radius: number }[];
  /** How far from the loop the grass stays short at a place on it (m). */
  short(s: Spot): number;
}

const _p = new Vector3();

/** The sun with the shadow of the whole mountain, on top of the sharp one around her. `sunny` has to exist. A function, because spells add to the lights later on. */
export const sunLit = () => ShaderChunk.lights_fragment_begin.replace(/(vDirectionalShadowCoord\[ i \] \) : 1\.0;)/, '$1\n directLight.color *= sunny;');

/** Works out what grows where. */
export function sow({ land, ground, loop, worn, short }: Field, world: CollisionWorld): Growth {
  const { x0, z0, nx, nz, heights, normals } = ground;
  const w = nx - 1;
  const d = nz - 1;
  const shape = new Uint16Array(nx * nz * 4);
  const half = DataUtils.toHalfFloat;
  for (let i = 0; i < nx * nz; i++) shape.set([half(heights[i]), half(normals[i * 3]), half(normals[i * 3 + 2]), half(1)], i * 4);

  const wide = loop.map(short);
  const mx = w * FINE;
  const mz = d * FINE;
  const grass = new Uint8Array(mx * mz * 4);
  for (let j = 0; j < mz; j++) {
    for (let i = 0; i < mx; i++) {
      const x = x0 + (i + 0.5) / FINE;
      const z = z0 + (j + 0.5) / FINE;
      const past = beyondEdge(land, x, z);
      const at = (j * mx + i) * 4;
      if (past > PAST) continue;
      let away = Infinity;
      let room = 1;
      for (let k = 0; k < loop.length; k++) {
        const [a, b] = [loop[k], loop[(k + 1) % loop.length]];
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / Math.max(1e-6, dx * dx + dz * dz), 0, 1);
        const off = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
        if (off < away) [away, room] = [off, lerp(wide[k], wide[(k + 1) % loop.length], t)];
      }
      const rough = bumps(x / 2.3, z / 2.3, 21) * 0.6 + bumps(x / 0.9, z / 0.9, 22) * 0.4;
      const broad = bumps(x / 13, z / 13, 23);
      let bare = 1 - smoothstep(0.5, 1.9, away + rough * 1.1);
      for (const c of worn) {
        const r = Math.hypot(x - c.x, z - c.z) / c.radius;
        if (r < 1.1) {
          bare = Math.max(bare, smoothstep(1.02, 0.86, r + rough * 0.07) * smoothstep(-0.35, 0.3, broad * 0.5 + rough * 0.75 + 0.16 * (1 - r)));
          away = Math.min(away, lerp(1.6, 4, smoothstep(0.8, 1.1, r)));
        }
      }
      const steep = ground.facing(x, z, _p).y;
      const y = ground.height(x, z);
      // Stone keeps the grass away, and the foot of a wall is where it grows best.
      const stone = world.distance(_p.set(x, y + 0.3, z), 1.2, undefined, ground);
      const long = (0.42 + 0.34 * broad + 0.24 * rough) * smoothstep(room * 0.4, room + 2, away + rough) + 0.26 + 0.16 * smoothstep(1.2, 0.3, stone);
      const covered = world.distance(_p.set(x, y + 0.08, z), 0.2, undefined, ground) < 0.06;
      const grows = (covered ? 0 : smoothstep(0.02, 0.16, stone)) * smoothstep(0.62, 0.78, steep) * smoothstep(1.6, 0.2, past + rough * 0.8) * (1 - 0.93 * bare);
      const patch = smoothstep(0.18, 0.6, bumps(x / 9, z / 9, 31) * 0.7 + bumps(x / 3.1, z / 3.1, 32) * 0.45);
      grass.set([255 * clamp(long, 0, 1) * grows, 255 * bare, 255 * patch * grows * smoothstep(1.4, 3, away), 255 * clamp(0.5 + 0.5 * bumps(x / 24, z / 24, 41) + 0.25 * rough, 0, 1)], at);
    }
  }
  const picture = (data: Uint16Array | Uint8Array, a: number, b: number) => {
    const t = new DataTexture(data, a, b, RGBAFormat, data instanceof Uint16Array ? HalfFloatType : undefined);
    t.magFilter = t.minFilter = LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  };
  const map = picture(grass, mx, mz);
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  const look = (x: number, z: number, layer: number) => {
    const i = Math.floor((x - x0) * FINE);
    const j = Math.floor((z - z0) * FINE);
    return i < 0 || j < 0 || i >= mx || j >= mz ? 0 : grass[(j * mx + i) * 4 + layer] / 255;
  };
  return {
    shape: picture(shape, nx, nz),
    grass: map,
    area: new Vector4(x0, z0, w, d),
    long: (x, z) => look(x, z, 0),
    blooms: (x, z) => look(x, z, 2),
  };
}

/** GLSL: where a place lies in the two pictures. The corners of the first are the corners of the ground. */
export const PLACES = /* glsl */ `
uniform sampler2D growShape, growGrass; uniform vec4 growArea;
vec4 shapeAt(vec2 at) { return textureLod(growShape, ((at - growArea.xy) + 0.5) / (growArea.zw + 1.0), 0.0); }
vec2 onGrass(vec2 at) { return (at - growArea.xy) / growArea.zw; }`;

export const placeUniforms = (g: Growth) => ({ growShape: { value: g.shape }, growGrass: { value: g.grass }, growArea: { value: g.area } });

/** The mesh of the ground, from the same triangles she stands on. */
export function groundMesh({ land, ground }: Field, growth: Growth, skins: Skins, env: Texture, far: FarShadow, open: (p: Vector3, n: Vector3) => number): Mesh {
  const { x0, z0, nx, nz, heights, normals } = ground;
  const id = new Int32Array(nx * nz).fill(-1);
  const pos: number[] = [];
  const nor: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  const n = new Vector3();
  const past = Float32Array.from({ length: nx * nz }, (_, k) => beyondEdge(land, x0 + (k % nx), z0 + Math.floor(k / nx)));
  const corner = (k: number) => {
    if (id[k] >= 0) return id[k];
    pos.push(x0 + (k % nx), heights[k], z0 + Math.floor(k / nx));
    n.fromArray(normals, k * 3);
    nor.push(n.x, n.y, n.z);
    shade.push(past[k] > 0 ? 1 : open(_p.set(x0 + (k % nx), heights[k], z0 + Math.floor(k / nx)), n));
    return (id[k] = shade.length - 1);
  };
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const k = j * nx + i;
      if (Math.min(past[k], past[k + 1], past[k + nx], past[k + nx + 1]) > PAST) continue;
      const [a, b, c, e] = [corner(k), corner(k + 1), corner(k + nx), corner(k + nx + 1)];
      index.push(a, c, b, b, c, e);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('shade', new BufferAttribute(new Float32Array(shade), 1));
  // Three.js turns its pictures towards the light with these.
  g.setAttribute('uv', new BufferAttribute(Float32Array.from({ length: shade.length * 2 }, (_, i) => (i % 2 ? pos[(i >> 1) * 3 + 2] : pos[(i >> 1) * 3]) / 3), 2));
  g.setIndex(index);
  const mesh = new Mesh(g, groundMaterial(growth, skins, env, far));
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  mesh.userData.pictures = [growth.shape, growth.grass];
  return mesh;
}

function groundMaterial(growth: Growth, skins: Skins, env: Texture, far: FarShadow): MeshStandardMaterial {
  const { turf, trail, rock } = skins;
  const m = new MeshStandardMaterial({ normalMap: turf.normal, normalScale: new Vector2(1.2, 1.2), roughness: 1, metalness: 0, envMap: env, envMapIntensity: 0.55 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      ...placeUniforms(growth), farMap: far.map, farMatrix: far.matrix, weather: weatherMap(),
      turfMap: { value: turf.map }, turfDetail: { value: turf.detail }, trailMap: { value: trail.map }, trailNormal: { value: trail.normal }, rockMap: { value: rock.map },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n attribute float shade; varying float vShade; varying vec3 vWorld, vFace;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vShade = shade; vWorld = transformed; vFace = objectNormal;')
      // The pictures take no notice of the repeat of the first one.
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vNormalMapUv = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vShade; varying vec3 vWorld, vFace;
        uniform sampler2D weather, turfMap, turfDetail, trailMap, trailNormal, rockMap;
        ${PLACES}
        ${far.glsl}`)
      .replace('#include <map_fragment>', `
        vec4 grown = texture2D(growGrass, onGrass(vWorld.xz));
        vec3 face = normalize(vFace);
        float stain = texture2D(weather, vWorld.xz / 23.0).r, fleck = texture2D(weather, vWorld.xz / 5.3 + 0.4).r;
        vec4 turfed = texture2D(turfDetail, vNormalMapUv);
        // Earth shows between the tufts first.
        float bare = smoothstep(0.32, 0.68, grown.g + (fleck - 0.5) * 0.5 - (turfed.a - 0.8) * 0.9);
        float stony = smoothstep(0.8, 0.62, face.y + (fleck - 0.5) * 0.22);
        vec3 fresh = vec3(0.2, 0.3, 0.055), dry = vec3(0.46, 0.4, 0.12);
        vec3 green = texture2D(turfMap, vNormalMapUv).rgb * mix(fresh, dry, clamp(grown.a * 0.75 + (stain - 0.5) * 0.9, 0.0, 1.0)) * 3.1;
        // Under long grass there is little light.
        green *= 1.0 - 0.42 * grown.r;
        vec3 earth = texture2D(trailMap, vNormalMapUv).rgb * vec3(1.35, 1.12, 0.84) * (0.75 + 0.5 * stain);
        vec3 side = abs(face); side = side * side * side; side /= side.x + side.y + side.z;
        vec3 cliff = texture2D(rockMap, vWorld.zy / 5.0).rgb * side.x + texture2D(rockMap, vWorld.xz / 5.0).rgb * side.y + texture2D(rockMap, vWorld.xy / 5.0).rgb * side.z;
        cliff *= vec3(2.7, 2.3, 1.85);
        diffuseColor.rgb = mix(mix(green, earth, bare), cliff, stony);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = mix(texture2D(normalMap, vNormalMapUv).xyz, texture2D(trailNormal, vNormalMapUv).xyz, bare) * 2.0 - 1.0;
        mapN.xy *= normalScale * (1.0 - stony);
        normal = normalize(tbn * mapN);`)
      .replace('#include <lights_fragment_begin>', `float sunny = farShadow(vWorld, face * 2.6);
        ${sunLit()}`)
      .replace('#include <aomap_fragment>', `
        float open = vShade * mix(turfed.r, 1.0, bare);
        reflectedLight.indirectDiffuse *= open;
        reflectedLight.indirectSpecular *= open * 0.6;
        reflectedLight.directDiffuse *= mix(1.0, open, 0.35);`);
  };
  m.customProgramCacheKey = () => 'ground';
  return m;
}
