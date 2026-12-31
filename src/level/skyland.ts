import {
  BufferAttribute, BufferGeometry, DataTexture, DataUtils, DoubleSide, Group, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial,
  PlaneGeometry, RGBAFormat, RedFormat, RepeatWrapping, ShaderMaterial, type Texture, Vector2, Vector3,
} from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import { AIR, LIGHT, airUniforms } from '../render/mood';
import { Beyond } from './beyond';
import { type Land, beyondEdge, bumps, heightOf } from './peakGround';
import { blotches, scatter } from './relief';
import { Motes } from './surroundings';
import { type Skins, weatherMap } from './textures';

/*
 * What lies around the mountain top: its cliffs, a sea of clouds with nothing under it, other peaks that come up through the
 * clouds, and birds. Nobody can get there, the edge of the grass is the end of the map.
 */

const TAU = Math.PI * 2;
/** The middle that the edge of the mountain runs around, as seen from above. */
const MIDDLE = new Vector2(0, 4);
/** Height of the sea of clouds, and how high its swells are (m). */
const SEA = -15;
const SWELL = 13;
/** Metres that one picture of clouds covers. */
const SPAN = 270;

/** Tops of clouds as seen from above, without a seam. Red: height. Green and blue: how steeply it rises along both sides. Alpha: broad patches. */
function cloudTops(): DataTexture {
  const size = 512;
  const random = scatter(907);
  const height = new Float32Array(size * size);
  // Round puffs of four sizes that sit on each other, each the dome around the nearest of many points.
  for (const [cells, much] of [[5, 0.5], [11, 0.27], [24, 0.15], [52, 0.08]] as const) {
    const px = Float32Array.from({ length: cells * cells * 2 }, random);
    const step = cells / size;
    for (let y = 0; y < size; y++) {
      const v = (y + 0.5) * step;
      const cy = Math.floor(v);
      for (let x = 0; x < size; x++) {
        const u = (x + 0.5) * step;
        const cx = Math.floor(u);
        let near = 9;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const at = (((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)) * 2;
            const dx = cx + i + px[at] - u;
            const dy = cy + j + px[at + 1] - v;
            near = Math.min(near, dx * dx + dy * dy);
          }
        }
        height[y * size + x] += much * Math.sqrt(Math.max(0, 1 - near * 0.92));
      }
    }
  }
  const broad = blotches(size, 3, 3, 4, 911);
  const data = new Uint8Array(size * size * 4);
  const wrap = size - 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      height[i] = clamp((height[i] - 0.25) * 1.33, 0, 1);
      data[i * 4] = height[i] * 255;
      data[i * 4 + 3] = clamp((broad[i] - 0.25) * 2, 0, 1) * 255;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4;
      const dx = height[y * size + ((x + 1) & wrap)] - height[y * size + ((x - 1) & wrap)];
      const dy = height[((y + 1) & wrap) * size + x] - height[((y - 1) & wrap) * size + x];
      data[at + 1] = clamp(0.5 + dx * 3.2, 0, 1) * 255;
      data[at + 2] = clamp(0.5 + dy * 3.2, 0, 1) * 255;
    }
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Metres from the middle to the edge of the mountain, all the way around. */
export function edgeAround(land: Land, count: number): Float32Array {
  return Float32Array.from({ length: count }, (_, i) => {
    const a = (i / count) * TAU;
    let low = 5;
    let high = 160;
    for (let k = 0; k < 18; k++) {
      const mid = (low + high) / 2;
      if (beyondEdge(land, MIDDLE.x + Math.sin(a) * mid, MIDDLE.y + Math.cos(a) * mid) < 0.5) low = mid;
      else high = mid;
    }
    return low;
  });
}

/** A steep side of rock, from its rim down into the clouds. `reach` and `top` go around it once. A lone rock is narrower at its top, and has one. */
function crag(x: number, z: number, reach: ArrayLike<number>, top: (i: number) => number, deep: number, seed: number, alone: boolean): BufferGeometry {
  const n = reach.length;
  const rows = Math.round(deep / 1.5);
  const pos: number[] = [];
  const hollow: number[] = [];
  const index: number[] = [];
  let mean = 0;
  for (let i = 0; i < n; i++) mean += reach[i] / n;
  const around = Math.max(1, Math.round((mean * TAU) / 8));
  // Noise that comes back to where it began.
  const ring = (i: number, k: number, y: number, s: number) => {
    const t = i / n;
    const a = bumps(t * around * k, y, seed + s);
    return t < 0.94 ? a : lerp(a, bumps((t - 1) * around * k, y, seed + s), smoothstep(0.94, 1, t));
  };
  const ridge = (v: number) => 1 - Math.abs(v) * 2;
  const rough = alone ? Math.min(1, mean / 14) : 1;
  const domes = alone ? 6 : 0;
  for (let i = 0; i <= n; i++) {
    const k = i % n;
    const a = (k / n) * TAU;
    const high = top(k);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    // The top of a lone rock, from its middle out to the rim.
    for (let j = 0; j < domes; j++) {
      const share = j / domes;
      const r = share * reach[k] * 0.68;
      const [px, pz] = [x + s * r, z + c * r];
      const middle = lerp(deep - 46, high, share);
      pos.push(px, middle + (1 - share * share) * mean * 0.24 + bumps(px / 4, pz / 4, seed) * 0.9 * share * (1 - share) * 4, pz);
      hollow.push(1);
    }
    for (let j = 0; j <= rows; j++) {
      const t = (j / rows) * deep;
      const y = high - t;
      const grown = smoothstep(0, alone ? 4 : 1.8, t);
      // Pillars that run down, broken by ledges.
      const [p1, p2, p3] = [ridge(ring(k, 1, y / 46, 1)), ridge(ring(k, 2.7, y / 17, 2)), ring(k, 6, y / 5, 3)];
      const step = bumps(y / 5.2 + ring(k, 0.7, 0.5, 4) * 1.6, seed + 0.5, seed + 5);
      const ledge = smoothstep(-0.05, 0.12, step) * 1.5;
      const off = (p1 * 2.8 + p2 * 1.5 + p3 * 0.5 + ledge - 1) * rough;
      const narrow = alone ? 0.68 + 0.42 * smoothstep(0, deep * 0.9, t) : 1;
      const out = reach[k] * narrow + (alone ? 0 : 0.35) + grown * off + t * 0.12 + Math.max(0, t - 14) * 0.2;
      pos.push(x + s * out, y, z + c * out);
      hollow.push(lerp(1, clamp(0.55 + off * 0.14, 0.25, 1), grown));
    }
  }
  const column = domes + rows + 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < column - 1; j++) {
      const k = i * column + j;
      index.push(k, k + 1, k + column, k + 1, k + column + 1, k + column);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('hollow', new BufferAttribute(new Float32Array(hollow), 1));
  g.setIndex(index);
  g.computeVertexNormals();
  // The first and the last column are the same place.
  const nor = g.getAttribute('normal') as BufferAttribute;
  const [p, q] = [new Vector3(), new Vector3()];
  for (let j = 0; j < column; j++) {
    const l = n * column + j;
    p.fromBufferAttribute(nor, j).add(q.fromBufferAttribute(nor, l)).normalize();
    nor.setXYZ(j, p.x, p.y, p.z);
    nor.setXYZ(l, p.x, p.y, p.z);
  }
  return g;
}

/** Weathered rock in layers, with grass wherever it is flat enough. */
export function cragMaterial({ rock, turf }: Skins, env: Texture, size = 1): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.95, metalness: 0, envMap: env, envMapIntensity: 0.4 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { weather: weatherMap(), rockMap: { value: rock.map }, turfMap: { value: turf.map } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n attribute float hollow; varying float vHollow; varying vec3 vWorld, vFace;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vHollow = hollow; vWorld = transformed; vFace = objectNormal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vHollow; varying vec3 vWorld, vFace; uniform sampler2D weather, rockMap, turfMap;
        vec3 onSides(sampler2D from, float size, vec3 side) {
          return texture2D(from, vWorld.zy / size).rgb * side.x + texture2D(from, vWorld.xz / size).rgb * side.y + texture2D(from, vWorld.xy / size).rgb * side.z;
        }`)
      .replace('#include <map_fragment>', `
        vec3 face = normalize(vFace), side = abs(face);
        side = side * side * side; side /= side.x + side.y + side.z;
        vec3 fine = onSides(rockMap, ${(5.5 * size).toFixed(2)}, side), broad = onSides(rockMap, ${(23 * size).toFixed(2)}, side);
        float stain = texture2D(weather, vec2(vWorld.x + vWorld.z, vWorld.y * 0.35) / 37.0).r, layer = texture2D(weather, vec2((vWorld.x - vWorld.z) / 160.0, vWorld.y / 21.0)).r;
        vec3 stone = (fine * 1.5 + broad * 1.9) * mix(vec3(1.05, 0.86, 0.68), vec3(0.8, 0.76, 0.74), smoothstep(0.35, 0.65, layer)) * (0.65 + 0.7 * stain);
        stone *= mix(0.3, 1.0, vHollow);
        float green = smoothstep(0.52, 0.74, face.y + (stain - 0.5) * 0.4 + (fine.g - 0.25) * 0.4);
        vec3 lawn = texture2D(turfMap, vWorld.xz / 6.0).rgb * mix(vec3(0.55, 0.8, 0.16), vec3(1.1, 0.95, 0.3), stain);
        diffuseColor.rgb = mix(stone, lawn, green);`)
      .replace('#include <normal_fragment_maps>', `
        // The cracks in the picture stand out as if they were real.
        float bump = (fine.g * 0.5 + broad.g * 1.6) * (1.0 - green) * ${(1.6 * size ** 1.4).toFixed(2)};
        vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
        float det = dot(dx, r1);
        normal = normalize(abs(det) * normal + sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2));`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(0.45, 1.0, vHollow);');
  };
  m.customProgramCacheKey = () => `crag ${size}`;
  return m;
}

/** The sea of clouds: a round sheet that swells, finer near the mountain. */
function sea(clouds: Texture, edge: Texture): Mesh<BufferGeometry, ShaderMaterial> {
  const around = 200;
  const rings = 96;
  const pos = new Float32Array((around + 1) * (rings + 1) * 3);
  const index: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const r = 46 * (3400 / 46) ** ((j / rings) ** 1.12);
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * TAU;
      pos.set([Math.sin(a) * r, 0, Math.cos(a) * r], (j * (around + 1) + i) * 3);
      const k = j * (around + 1) + i;
      if (i < around && j < rings) index.push(k, k + around + 1, k + 1, k + 1, k + around + 1, k + around + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(index);
  const m = new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    uniforms: { time: { value: 0 }, clouds: { value: clouds }, edge: { value: edge }, towards: { value: LIGHT }, ...airUniforms },
    vertexShader: `
      uniform float time; uniform sampler2D clouds; varying vec3 w; varying float high;
      ${CLOUDS}
      void main() {
        w = position + vec3(${MIDDLE.x.toFixed(1)}, 0.0, ${MIDDLE.y.toFixed(1)});
        high = swell(w.xz, max(0.0, log2(length(position.xz) * 0.031 * ${(512 / SPAN).toFixed(3)})));
        w.y = ${SEA.toFixed(1)} + (high - 0.45) * ${SWELL.toFixed(1)};
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `
      uniform float time; uniform sampler2D clouds, edge; uniform vec3 towards; varying vec3 w; varying float high;
      ${AIR}
      ${CLOUDS}
      ${CLOUD_LIGHT}
      void main() {
        vec3 d = w - cameraPosition;
        float far = length(d);
        vec2 off = w.xz - vec2(${MIDDLE.x.toFixed(1)}, ${MIDDLE.y.toFixed(1)});
        float out1 = length(off) - texture2D(edge, vec2(atan(off.x, off.y) / ${TAU.toFixed(6)}, 0.5)).r * 200.0;
        vec4 a = texture2D(clouds, drift1(w.xz)), b = texture2D(clouds, drift2(w.xz)), c = texture2D(clouds, w.xz / 47.0 + time * vec2(0.004, -0.002));
        // Fine puffs lose themselves with distance.
        float close = 1.0 - smoothstep(60.0, 420.0, far);
        vec2 slope = (a.gb - 0.5) * 1.5 + (b.gb - 0.5) * 1.0 + (c.gb - 0.5) * 0.4 * close;
        vec3 n = normalize(vec3(-slope.x, 0.3, -slope.y));
        float deep = clamp(high * 1.15 - 0.1 + (c.r - 0.6) * 0.35 * close, 0.0, 1.0);
        // Swells between here and the sun throw their shade over the ones behind them.
        vec2 sunward = normalize(towards.xz);
        float shade = 0.0;
        for (float i = 1.0; i < 4.0; i++) shade = max(shade, swell(w.xz + sunward * i * 11.0, 2.0) - high - i * 0.2);
        vec3 color = cloudColor(n, d / far, deep, 1.0 - smoothstep(0.0, 0.3, shade) * 0.6);
        color = mix(color, airColor(d), 1.0 - exp(-max(0.0, far - 60.0) / 900.0));
        // Thin where it meets the rock.
        float alpha = smoothstep(-1.0, 7.0, out1 + (c.r - 0.5) * 9.0);
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  // After the solid ground, which hides most of it.
  mesh.renderOrder = 45;
  return mesh;
}

/** GLSL: how high the clouds are somewhere, 0 to 1. */
const CLOUDS = /* glsl */ `
vec2 drift1(vec2 at) { return at / ${SPAN.toFixed(1)} + time * vec2(0.0011, 0.0006); }
vec2 drift2(vec2 at) { return (mat2(0.8, 0.6, -0.6, 0.8) * at) / ${(SPAN * 0.43).toFixed(1)} - time * vec2(0.0009, 0.0014); }
float swell(vec2 at, float lod) {
  vec4 a = textureLod(clouds, drift1(at), lod), b = textureLod(clouds, drift2(at), lod + 1.2);
  return a.r * (0.35 + 0.55 * a.a) + b.r * 0.42;
}`;

/** GLSL: colour of a cloud that faces `n`, seen along `way`. `deep` is 0 in the hollows and 1 on the tops, `sun` how much of the sun gets there. */
const CLOUD_LIGHT = /* glsl */ `
vec3 cloudColor(vec3 n, vec3 way, float deep, float sun) {
  float facing = dot(n, towards), ahead = max(0.0, dot(way, towards));
  // Light goes into a cloud and comes out all around, so the shade has a soft edge.
  float lit = smoothstep(-0.15, 0.8, facing) * sun * (0.2 + 0.8 * deep);
  vec3 shade = mix(vec3(0.15, 0.17, 0.33), vec3(0.33, 0.33, 0.53), deep);
  vec3 gold = mix(vec3(1.0, 0.68, 0.49), vec3(1.4, 0.72, 0.33), pow(ahead, 3.0));
  return mix(shade, gold, lit) + vec3(1.0, 0.6, 0.3) * pow(ahead, 7.0) * (0.25 + 0.55 * (1.0 - abs(facing))) * sun;
}`;

/** Loose shreds of cloud that drift along the cliffs. */
function shreds(clouds: Texture, edge: Texture, reach: Float32Array): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const random = scatter(613);
  const count = 46;
  const at = new Float32Array(count * 4);
  const how = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const turn = ((i + random() * 0.8) / count) * TAU;
    const r = reach[Math.floor((turn / TAU) * reach.length) % reach.length] + 9 + random() ** 2 * 60;
    at.set([MIDDLE.x + Math.sin(turn) * r, -10.5 + random() * 6.5, MIDDLE.y + Math.cos(turn) * r, 15 + random() * 17], i * 4);
    how.set([random(), random(), 0.35 + random() * 0.4, random() * TAU], i * 4);
  }
  const plane = new PlaneGeometry(2, 2);
  const g = new InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute('position', plane.getAttribute('position'));
  g.setAttribute('at', new InstancedBufferAttribute(at, 4));
  g.setAttribute('how', new InstancedBufferAttribute(how, 4));
  g.instanceCount = count;
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, clouds: { value: clouds }, edge: { value: edge }, towards: { value: LIGHT }, ...airUniforms },
    vertexShader: `
      attribute vec4 at, how; uniform float time; varying vec2 p; varying vec4 h; varying vec3 w;
      void main() {
        p = position.xy; h = how;
        vec3 middle = at.xyz + vec3(sin(time * 0.05 + how.w) * 5.0, sin(time * 0.11 + how.w * 2.0) * 0.8, cos(time * 0.04 + how.w) * 5.0);
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - middle));
        w = middle + side * position.x * at.w + vec3(0.0, position.y * at.w * 0.36, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `
      uniform float time; uniform sampler2D clouds, edge; uniform vec3 towards; varying vec2 p; varying vec4 h; varying vec3 w;
      ${AIR}
      ${CLOUD_LIGHT}
      void main() {
        vec2 q = p * vec2(0.17, 0.07) + h.xy;
        vec4 a = texture2D(clouds, q + time * 0.0016), b = texture2D(clouds, q * 2.7 - time * 0.0021);
        float body = 1.0 - dot(p, p) + (a.r - 0.62) * 1.5 + (b.r - 0.6) * 0.8;
        vec2 off = w.xz - vec2(${MIDDLE.x.toFixed(1)}, ${MIDDLE.y.toFixed(1)});
        float out1 = length(off) - texture2D(edge, vec2(atan(off.x, off.y) / ${TAU.toFixed(6)}, 0.5)).r * 200.0;
        vec3 d = w - cameraPosition;
        float far = length(d);
        float alpha = smoothstep(0.12, 1.0, body) * h.z * smoothstep(1.0, 8.0, out1) * smoothstep(1.0, 0.72, length(p)) * smoothstep(3.0, 16.0, far);
        vec3 n = normalize(vec3((a.gb - 0.5) * 1.6 + p * 0.5, 0.5).xzy);
        vec3 color = mix(cloudColor(n, d / far, 0.62 + p.y * 0.35, 1.0), airColor(d), 1.0 - exp(-far / 900.0));
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 46;
  return mesh;
}

/** Other mountains, far away, each group paler than the one before it. Only what stands above the clouds is there. */
function peaks(): Mesh<BufferGeometry, ShaderMaterial> {
  const pos: number[] = [];
  const far: number[] = [];
  const index: number[] = [];
  const ridged = (x: number, y: number, seed: number) => {
    let [sum, much, k, carry] = [0, 0.55, 1, 1];
    for (let o = 0; o < 6; o++) {
      const n = 1 - Math.abs(bumps(x * k, y * k, seed + o));
      sum += n * n * much * carry;
      carry = Math.min(1, n * n * 1.5);
      much *= 0.5;
      k *= 2.03;
    }
    return sum;
  };
  for (const [ring, radius, deep, height, seed, many] of [[0, 620, 300, 175, 503, 5], [1, 1050, 420, 330, 541, 7], [2, 1700, 600, 520, 577, 9]] as const) {
    const n = 640;
    const rows = 26;
    const first = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = (i % n) / n;
      const a = t * TAU;
      // Ranges with gaps between them, where the clouds go on to the horizon.
      const [cx, cy] = [Math.sin(a) * many * 0.5, Math.cos(a) * many * 0.5];
      const range = smoothstep(-0.12, 0.42, bumps(cx, cy, seed + 40));
      for (let j = 0; j <= rows; j++) {
        const s = j / rows;
        const r = radius + s * deep;
        const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
        const rise = Math.sin(Math.min(1, s * 1.25) * Math.PI * 0.5) * (1 - smoothstep(0.75, 1, s) * 0.5);
        const h = ridged(x / (height * 1.15), z / (height * 1.15), seed) * height * rise * range;
        pos.push(MIDDLE.x + x, SEA - 14 + h, MIDDLE.y + z);
        far.push(ring, h / height);
      }
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < rows; j++) {
        const k = first + i * (rows + 1) + j;
        index.push(k, k + 1, k + rows + 1, k + 1, k + rows + 2, k + rows + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('far', new BufferAttribute(new Float32Array(far), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { towards: { value: LIGHT }, weather: weatherMap(), ...airUniforms },
    vertexShader: 'attribute vec2 far; varying vec2 f; varying vec3 n; varying vec3 d; varying vec3 w; void main() { f = far; n = normal; w = position; d = position - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 f; varying vec3 n; varying vec3 d; varying vec3 w; uniform vec3 towards; uniform sampler2D weather;
      ${AIR}
      void main() {
        vec3 k = normalize(n); if (k.y < 0.0) k = -k;
        // Ribs and gullies that are too small for the mesh.
        float size = 150.0 + 170.0 * f.x;
        vec2 q = vec2(w.x + w.z * 0.6, w.y * 0.55 + w.z * 0.35) / size;
        float a = texture2D(weather, q).r, b = texture2D(weather, q * 3.1 + 0.3).r, c = texture2D(weather, q * 8.3 + 0.6).r;
        float rib = a * 0.5 + b * 0.32 + c * 0.18;
        k = normalize(k + vec3(texture2D(weather, q + vec2(0.012, 0.0)).r - a, 0.0, texture2D(weather, q + vec2(0.0, 0.012)).r - a) * 5.0 + vec3(texture2D(weather, q * 3.1 + vec2(0.32, 0.3)).r - b, 0.0, 0.0) * 3.0);
        float sun = max(0.0, dot(k, towards));
        float snow = smoothstep(0.02, 0.12, f.y - 0.36 + 0.62 * (k.y - 0.62) + (rib - 0.5) * 0.9);
        vec3 stone = mix(vec3(0.2, 0.16, 0.16) * (0.5 + rib), vec3(0.8, 0.8, 0.86), snow);
        vec3 lit = stone * (vec3(0.2, 0.26, 0.5) * (0.6 + 0.4 * k.y) + vec3(2.0, 1.02, 0.5) * sun);
        float haze = 1.0 - exp(-length(d) / 1500.0);
        haze = clamp(haze + 0.75 * exp(-(w.y - ${SEA.toFixed(1)}) / 24.0), 0.0, 1.0);
        gl_FragColor = vec4(mix(lit, airColor(d), haze), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 40;
  return mesh;
}

/** Lone rocks that stand in the clouds not far away: direction (degrees), distance, width and height of the top. */
const ROCKS = [[-12, 176, 13, 12], [-37, 250, 24, 38], [22, 215, 18, 27], [31, 188, 8, 9], [66, 158, 10, 4], [101, 190, 20, 33], [112, 165, 8, 6], [146, 152, 11, 9], [186, 205, 23, 29], [226, 150, 10, 3], [262, 195, 19, 24], [271, 168, 8, 8], [303, 164, 12, 13]] as const;

/** Everything beyond the edge of the grass. */
export class Skyland {
  readonly object = new Group();
  private readonly sea: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly shreds: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly pollen = new Motes(200, [[2.1, 1.5, 0.75], [1.9, 1.75, 1.3]]);
  private readonly beyond: Beyond;

  constructor(land: Land, skins: Skins, env: Texture) {
    const clouds = cloudTops();
    const reach = edgeAround(land, 512);
    const edge = new DataTexture(Uint16Array.from(reach, (r) => DataUtils.toHalfFloat(r / 200)), reach.length, 1, RedFormat, HalfFloatType);
    edge.wrapS = RepeatWrapping;
    edge.magFilter = edge.minFilter = LinearFilter;
    edge.needsUpdate = true;
    this.sea = sea(clouds, edge);
    this.shreds = shreds(clouds, edge, reach);

    const rock = cragMaterial(skins, env);
    const at = (i: number) => {
      const a = (i / reach.length) * TAU;
      return heightOf(land, MIDDLE.x + Math.sin(a) * reach[i], MIDDLE.y + Math.cos(a) * reach[i]) + 0.05;
    };
    this.object.add(new Mesh(crag(MIDDLE.x, MIDDLE.y, reach, at, 44, 71, false), rock));
    const tops: Vector3[] = [];
    ROCKS.forEach(([turn, distance, wide, top], k) => {
      const a = (turn * Math.PI) / 180;
      const [x, z] = [Math.sin(a) * distance, Math.cos(a) * distance];
      const around = Float32Array.from({ length: 72 }, (_, i) => wide * (0.8 + 0.3 * bumps(Math.sin((i / 72) * TAU) * 1.7 + k * 9, Math.cos((i / 72) * TAU) * 1.7, 88)));
      this.object.add(new Mesh(crag(x, z, around, (i) => top + bumps(Math.sin((i / 72) * TAU) * 1.4, Math.cos((i / 72) * TAU) * 1.4 + k * 7, 89) * 2.4, 46 + top, 120 + k * 11, true), rock));
      if (k % 2) tops.push(new Vector3(x, Math.max(top, 6) + 12, z));
    });
    this.beyond = new Beyond(new Vector3(), tops, false);
    this.object.add(peaks(), this.sea, this.shreds, this.pollen.object, this.beyond.object);
  }

  update(dt: number, pixels: number, light: number): void {
    this.sea.material.uniforms.time.value += dt;
    this.shreds.material.uniforms.time.value += dt;
    this.beyond.update(dt);
    this.pollen.update(dt, pixels, light);
  }
}
