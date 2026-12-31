import {
  BufferAttribute, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshLambertMaterial, Sphere, Vector3, Vector4,
} from 'three';
import { C } from '../config';
import type { GroundCollider } from '../physics/ground';
import { type Growth, PLACES, placeUniforms, sunLit } from './meadow';
import { scatter } from './relief';
import type { FarShadow } from './surface';
import { weatherMap } from './textures';

/*
 * Grass and flowers. The mountain top is cut into squares. All of them draw the same handful of blades, and the graphics card
 * works out for each blade where it stands, how long it is there, how the wind moves it and who pushes it aside. The blades
 * of a square are in random order, so any first part of them is spread evenly: far squares just draw fewer and wider ones.
 */

/** Metres along one side of a square. */
const CELL = 8;
/** Blades in a square with full detail, and how many points up a blade has near, further off and far away. */
const MOST = 7000;
const STEPS = [3, 2, 1, 1, 1, 1] as const;
/** From here on (m) a square makes do with fewer blades, and with fewer points for each. */
const FROM = [0, 11, 19, 29, 43, 64] as const;
const FLOWERS = 110;
/** Who bends the grass at the same time: her, where she just was, and a few others. */
const BODIES = 12;
const TRACE = 6;

/** How many of all blades still stand at a distance, 1 to 0. The shader has the same sum. */
const share = (far: number, reach: number) => Math.min(1, (11 / Math.max(11, far)) ** 1.45) * (1 - Math.max(0, Math.min(1, (far - reach * 0.75) / (reach * 0.25))));

/** Places that fill a square evenly, however many of them are used. */
function spread(count: number, seed: number, wide: number): { root: Float32Array; how: Float32Array } {
  const random = scatter(seed);
  const root = new Float32Array(count * 4);
  const how = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const x = (0.5 + i * 0.7548776662466927) % 1;
    const z = (0.5 + i * 0.5698402909980532) % 1;
    root.set([((x + random() * 0.03) % 1) * wide, ((z + random() * 0.03) % 1) * wide, i / count, random()], i * 4);
    how.set([random() * Math.PI * 2, random(), random(), random()], i * 4);
  }
  return { root, how };
}

/** A blade that gets thinner towards its tip, `steps` pieces high. */
function blade(steps: number): { position: Float32Array; index: number[] } {
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < steps; i++) {
    const y = i / steps;
    position.push(-0.5 * (1 - y * y * 0.55), y, 0, 0.5 * (1 - y * y * 0.55), y, 0);
    const k = i * 2;
    if (i < steps - 1) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    else index.push(k, k + 1, k + 2);
  }
  position.push(0, 1, 0);
  return { position: new Float32Array(position), index };
}

const shared = {
  time: { value: 0 },
  wind: { value: 1 },
  tall: { value: 1 },
  reach: { value: 80 },
  bodies: { value: Array.from({ length: BODIES }, () => new Vector4(0, -99, 0, 1)) },
};

/** GLSL: where a blade stands and how it bends. */
const SWAY = /* glsl */ `
attribute vec4 root, how;
uniform float time, wind, tall, reach; uniform vec4 bodies[${BODIES}]; uniform sampler2D weather;
varying vec4 vBlade; varying vec3 vWorld; varying float vSunny;
float standing(float far) { return min(1.0, pow(11.0 / max(11.0, far), 1.45)) * (1.0 - clamp((far - reach * 0.75) / (reach * 0.25), 0.0, 1.0)); }
// Gusts roll over the hill, and every blade trembles a little on its own.
vec2 blown(vec2 at, float own) {
  float gust = texture2D(weather, at / 46.0 - time * vec2(0.045, 0.03)).r, small = texture2D(weather, at / 13.0 - time * vec2(0.09, 0.05)).r;
  float push = smoothstep(0.32, 0.78, gust) * 0.75 + small * 0.35;
  float tremble = sin(time * (2.6 + own * 1.8) + own * 40.0 + at.x * 0.6) * (0.05 + 0.13 * push);
  return wind * (vec2(0.83, 0.56) * (push + tremble) + vec2(-0.56, 0.83) * tremble * 0.7);
}
// Everybody pushes the grass away from them and down.
vec3 trodden(vec2 at, float ground) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${BODIES}; i++) {
    vec4 b = bodies[i];
    vec2 off = at - b.xz;
    float d = length(off), much = smoothstep(b.w, b.w * 0.25, d) * smoothstep(0.75, 0.1, b.y - ground);
    sum += vec3(off / max(0.05, d) * much, much);
  }
  return vec3(clamp(sum.xy, -1.2, 1.2), min(1.0, sum.z));
}`;

function grassMaterial(growth: Growth, far: FarShadow): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ side: DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { ...shared, ...placeUniforms(growth), weather: weatherMap(), farMap: far.map, farMatrix: far.matrix });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        ${PLACES}
        ${far.glsl}
        ${SWAY}`)
      .replace('#include <beginnormal_vertex>', `
        vec2 at = modelMatrix[3].xz + root.xy;
        vec4 ground = shapeAt(at);
        vec4 grown = textureLod(growGrass, onGrass(at), 0.0);
        float farOff = distance(at, cameraPosition.xz), part = standing(farOff);
        float up = position.y, tallness = grown.r * tall * (0.55 + 0.75 * how.y);
        tallness *= smoothstep(part, part * 0.8, root.z) * step(0.04, grown.r);
        // Seen from far away a few wide blades stand for many.
        float wide = (0.012 + 0.018 * how.z) * (0.75 + 0.55 * grown.r) * min(5.5, pow(1.0 / max(0.02, part), 0.62));
        vec2 face = vec2(cos(how.x), sin(how.x));
        vec3 pushed = farOff < 26.0 ? trodden(at, ground.r) : vec3(0.0);
        vec2 lean = vec2(-face.y, face.x) * (0.12 + 0.5 * how.w * how.w) + blown(at, how.z) * 0.62 + pushed.xy * 1.5;
        float bent = length(lean), over = min(1.35, bent);
        lean *= over / max(0.001, bent);
        tallness *= 1.0 - 0.45 * pushed.z;
        // It bends more towards the tip, and keeps its length.
        float curl = up * up;
        vec3 rise = vec3(lean.x * curl, up * (1.0 - 0.36 * over * over * up), lean.y * curl) * tallness;
        vec3 bladeUp = normalize(vec3(ground.g, 0.0, ground.b) + vec3(0.0, sqrt(max(0.0, 1.0 - dot(ground.gb, ground.gb))), 0.0));
        vec3 bladeSide = vec3(-face.y, 0.0, face.x);
        vec3 objectNormal = normalize(mix(bladeUp, bladeSide * (dot(bladeSide.xz, cameraPosition.xz - at) > 0.0 ? 1.0 : -1.0) + vec3(0.0, 0.5, 0.0), 0.35));
        vBlade = vec4(up, clamp(grown.a * 0.8 + (how.z - 0.5) * 0.5, 0.0, 1.0), how.w, grown.r);`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(root.x, ground.r - modelMatrix[3].y - 0.02, root.y) + rise + vec3(face.x, 0.0, face.y) * position.x * wide;
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSunny = farShadowOnce(vWorld + vec3(0.0, 0.12, 0.0), bladeUp);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec4 vBlade; varying vec3 vWorld; varying float vSunny;')
      .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>
        void RE_Direct_Blade(const in IncidentLight light, const in vec3 at, const in vec3 facing, const in vec3 eye, const in vec3 coat, const in LambertMaterial stuff, inout ReflectedLight result) {
          // The sun shines through a blade, brightest when she looks towards it.
          float soft = saturate(dot(facing, light.direction) * 0.6 + 0.4), through = pow(saturate(-dot(eye, light.direction)), 3.0);
          result.directDiffuse += light.color * BRDF_Lambert(stuff.diffuseColor) * (soft + vec3(1.5, 1.35, 0.5) * through * vBlade.x);
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Blade`)
      .replace('#include <map_fragment>', `
        vec3 foot = mix(vec3(0.035, 0.07, 0.014), vec3(0.11, 0.1, 0.03), vBlade.y), head = mix(vec3(0.2, 0.33, 0.05), vec3(0.62, 0.5, 0.17), vBlade.y * vBlade.y);
        diffuseColor.rgb = mix(foot, head, vBlade.x * (0.7 + 0.3 * vBlade.z));`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\n vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', `float sunny = vSunny;
        ${sunLit()}`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.35 + 0.65 * vBlade.x;');
  };
  m.customProgramCacheKey = () => 'grass';
  return m;
}

/** Heads of flowers on thin stalks, always turned a little to the eye. */
function flowerMaterial(growth: Growth, far: FarShadow): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ side: DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { ...shared, ...placeUniforms(growth), weather: weatherMap(), farMap: far.map, farMatrix: far.matrix });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec2 vOn;
        ${PLACES}
        ${far.glsl}
        ${SWAY}`)
      .replace('#include <beginnormal_vertex>', `
        vec2 at = modelMatrix[3].xz + root.xy;
        vec4 ground = shapeAt(at);
        vec4 grown = textureLod(growGrass, onGrass(at), 0.0);
        float farOff = distance(at, cameraPosition.xz);
        float there = step(root.z, grown.b * 1.1) * smoothstep(reach * 0.8, reach * 0.55, farOff);
        float tallness = max(0.12, grown.r * tall * (0.75 + 0.35 * how.y));
        vec3 pushed = farOff < 26.0 ? trodden(at, ground.r) : vec3(0.0);
        vec2 lean = blown(at, how.z) * 0.5 + pushed.xy * 1.3 + (how.xz / vec2(6.283, 1.0) - 0.5) * 0.3;
        float over = min(1.2, length(lean));
        vec3 rise = vec3(lean.x, 1.0 - 0.36 * over * over, lean.y) * tallness * (1.0 - 0.4 * pushed.z);
        vec3 toEye = normalize(cameraPosition - vec3(at.x, ground.r + tallness, at.y));
        vec3 objectNormal = normalize(vec3(0.0, 1.0, 0.0) + toEye * 0.8 + vec3(lean.x, 0.0, lean.y) * 0.4);
        vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), objectNormal)), along = cross(objectNormal, across);
        vOn = position.xy;
        vBlade = vec4(1.0, texture2D(weather, at / 31.0 + 0.2).r, how.w, how.y);`)
      .replace('#include <begin_vertex>', `
        float size = (0.024 + 0.02 * how.w) * there * (1.0 + farOff * 0.008);
        vec3 transformed = vec3(root.x, ground.r - modelMatrix[3].y, root.y) + rise + (across * position.x + along * position.y) * size;
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSunny = farShadowOnce(vWorld + vec3(0.0, 0.12, 0.0), vec3(0.0, 1.0, 0.0));`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec4 vBlade; varying vec3 vWorld; varying float vSunny; varying vec2 vOn;')
      .replace('#include <map_fragment>', `
        float r = length(vOn), a = atan(vOn.y, vOn.x);
        // Five round petals and a yellow middle.
        if (r > 0.62 + 0.38 * abs(sin(a * 2.5 + vBlade.w * 6.0))) discard;
        vec3 white = vec3(0.78, 0.74, 0.68), gold = vec3(0.95, 0.62, 0.06), violet = vec3(0.36, 0.24, 0.82);
        float kind = vBlade.y + (vBlade.z - 0.5) * 0.12;
        vec3 petal = kind < 0.46 ? white : kind < 0.55 ? gold : violet;
        diffuseColor.rgb = mix(petal * (0.75 + 0.3 * r), vec3(0.9, 0.55, 0.05), smoothstep(0.34, 0.26, r));`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\n vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', `float sunny = vSunny;
        ${sunLit()}`);
  };
  m.customProgramCacheKey = () => 'flower';
  return m;
}

const _at = new Vector3();

export class Grass {
  readonly object = new Group();
  private readonly squares: { mesh: Mesh; middle: Vector3; flowers: Mesh | null }[] = [];
  private readonly kinds: InstancedBufferGeometry[];
  private readonly petals: InstancedBufferGeometry;
  private readonly trace: Vector4[] = Array.from({ length: TRACE }, () => new Vector4(0, -99, 0, 1));
  private readonly last = new Vector3();
  private next = 0;

  constructor(growth: Growth, ground: GroundCollider, far: FarShadow) {
    const { root, how } = spread(MOST, 77, CELL);
    const [roots, hows] = [new InstancedBufferAttribute(root, 4), new InstancedBufferAttribute(how, 4)];
    const around = new Sphere(new Vector3(CELL / 2, 0, CELL / 2), CELL * 0.71 + 3.5);
    this.kinds = STEPS.map((steps) => {
      const { position, index } = blade(steps);
      const g = new InstancedBufferGeometry();
      g.setAttribute('position', new BufferAttribute(position, 3));
      g.setAttribute('normal', new BufferAttribute(new Float32Array(position.length), 3));
      g.setAttribute('root', roots);
      g.setAttribute('how', hows);
      g.setIndex(index);
      g.boundingSphere = around;
      return g;
    });
    const f = spread(FLOWERS, 191, CELL);
    this.petals = new InstancedBufferGeometry();
    this.petals.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.petals.setAttribute('normal', new BufferAttribute(new Float32Array(12), 3));
    this.petals.setAttribute('root', new InstancedBufferAttribute(f.root, 4));
    this.petals.setAttribute('how', new InstancedBufferAttribute(f.how, 4));
    this.petals.setIndex([0, 1, 2, 0, 2, 3]);
    this.petals.boundingSphere = around;

    const blades = grassMaterial(growth, far);
    const heads = flowerMaterial(growth, far);
    const { x: x0, y: z0, z: w, w: d } = growth.area;
    for (let z = z0; z < z0 + d; z += CELL) {
      for (let x = x0; x < x0 + w; x += CELL) {
        let any = false;
        let blooms = false;
        let sum = 0;
        let count = 0;
        for (let j = 0.5; j < CELL; j++) {
          for (let i = 0.5; i < CELL; i++) {
            const h = ground.height(x + i, z + j);
            if (growth.long(x + i, z + j) < 0.04 || h === -Infinity) continue;
            any = true;
            blooms ||= growth.blooms(x + i, z + j) > 0.02;
            sum += h;
            count++;
          }
        }
        if (!any) continue;
        const make = (g: InstancedBufferGeometry, m: MeshLambertMaterial) => {
          const mesh = new Mesh(g, m);
          mesh.position.set(x, sum / count, z);
          mesh.updateMatrixWorld();
          mesh.matrixAutoUpdate = false;
          mesh.receiveShadow = true;
          this.object.add(mesh);
          return mesh;
        };
        this.squares.push({ mesh: make(this.kinds[0], blades), middle: new Vector3(x + CELL / 2, sum / count, z + CELL / 2), flowers: blooms ? make(this.petals, heads) : null });
      }
    }
  }

  /** `bodies` are the feet of everybody who stands in the grass, hers first. */
  update(dt: number, eye: { x: number; y: number; z: number }, bodies: readonly { x: number; y: number; z: number }[], detail = 1): void {
    const { meadow } = C;
    shared.time.value += dt;
    shared.wind.value = meadow.wind;
    shared.tall.value = meadow.tall;
    shared.reach.value = meadow.reach;
    // Squares at one distance draw the same number of blades: as many as stand at their nearest corner.
    this.kinds.forEach((g, i) => (g.instanceCount = Math.ceil(MOST * meadow.density * detail * share(FROM[i], meadow.reach))));
    this.petals.instanceCount = Math.ceil(FLOWERS * Math.min(1, meadow.flowers));
    _at.set(eye.x, eye.y, eye.z);
    for (const { mesh, middle, flowers } of this.squares) {
      const far = middle.distanceTo(_at) - CELL * 0.71;
      mesh.visible = far < meadow.reach && meadow.density > 0;
      if (flowers) flowers.visible = far < meadow.reach * 0.8 && meadow.flowers > 0;
      if (!mesh.visible) continue;
      let kind = 0;
      while (kind < FROM.length - 1 && far >= FROM[kind + 1]) kind++;
      mesh.geometry = this.kinds[kind];
    }
    this.press(bodies, dt);
  }

  /** The grass she ran through takes a moment to stand up again. */
  private press(bodies: readonly { x: number; y: number; z: number }[], dt: number): void {
    const her = bodies[0];
    for (const t of this.trace) t.w = Math.max(0.01, t.w - dt * 0.55);
    if (her && Math.hypot(her.x - this.last.x, her.z - this.last.z) > 0.55) {
      this.last.set(her.x, her.y, her.z);
      this.trace[this.next].set(her.x, her.y, her.z, 0.62);
      this.next = (this.next + 1) % TRACE;
    }
    const list = shared.bodies.value;
    this.trace.forEach((t, i) => list[i].copy(t));
    for (let i = 0; i + TRACE < BODIES; i++) {
      const b = bodies[i];
      if (b) list[i + TRACE].set(b.x, b.y, b.z, i ? 0.85 : 0.75);
      else list[i + TRACE].y = -99;
    }
  }
}
