import {
  Color, DepthTexture, FloatType, LessEqualCompare, LinearFilter, Matrix4, MeshBasicMaterial, MeshStandardMaterial, type MeshStandardMaterialParameters, type Object3D,
  OrthographicCamera, Scene, ShaderChunk, type Texture, Vector2, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { LIGHT } from '../render/mood';
import { CREST } from './relief';
import { REACHED, SOLID } from './solid';
import { type Skin, weatherMap } from './textures';

/** Moon shadow of the whole island, drawn once. The sharp shadow around her comes on top of it. */
export class FarShadow {
  readonly map = { value: null as Texture | null };
  readonly matrix = { value: new Matrix4() };
  private readonly target: WebGLRenderTarget;
  private readonly camera = new OrthographicCamera(-105, 105, 105, -105, 10, 330);

  constructor(private readonly size = 4096) {
    const depth = new DepthTexture(size, size, FloatType);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter;
    this.target = new WebGLRenderTarget(size, size, { depthTexture: depth });
    this.map.value = depth;
  }

  /** Draws the shadow of a map that has its middle at `x`, `z`, with the light it has now. */
  draw(renderer: WebGLRenderer, objects: Object3D[], x: number, z: number): void {
    this.camera.position.set(x, 0, z).addScaledVector(LIGHT, 170);
    this.camera.lookAt(x, 0, z);
    this.camera.updateMatrixWorld();
    this.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.camera.projectionMatrix).multiply(this.camera.matrixWorldInverse);
    const scene = new Scene();
    scene.overrideMaterial = new MeshBasicMaterial({ side: 2 });
    const parents = objects.map((o) => o.parent);
    scene.add(...objects);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    objects.forEach((o, i) => parents[i]?.add(o));
    scene.overrideMaterial.dispose();
  }

  get glsl(): string {
    return `
      uniform highp sampler2DShadow farMap; uniform mat4 farMatrix;
      float farShadow(vec3 w, vec3 n) {
        vec3 q = (farMatrix * vec4(w + n * 0.09, 1.0)).xyz;
        if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
        q.z -= 0.0003;
        const float t = ${(0.75 / this.size).toFixed(7)};
        return 0.25 * (texture(farMap, q + vec3(-t, -t, 0.0)) + texture(farMap, q + vec3(t, -t, 0.0)) + texture(farMap, q + vec3(-t, t, 0.0)) + texture(farMap, q + vec3(t, t, 0.0)));
      }
      // For many small things, where one look is enough.
      float farShadowOnce(vec3 w, vec3 n) {
        vec3 q = (farMatrix * vec4(w + n * 0.09, 1.0)).xyz;
        return q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || q.z > 1.0 ? 1.0 : texture(farMap, q - vec3(0.0, 0.0, 0.0003));
      }`;
  }
}

export interface SurfaceOptions extends MeshStandardMaterialParameters {
  skin?: Skin;
  /** How wet the stone gets where water gathers, 0 to 1. */
  damp?: number;
  /** How overgrown it is, 0 to 1. */
  moss?: number;
  /** Leaves the joints flat, for surfaces nobody comes close to. */
  shallow?: boolean;
  /** For rocks and towers out of reach, which have no baked light and no shadow. */
  bare?: boolean;
  /** Baked light as textures over the floor instead of on the points. */
  floor?: { map: Texture; way: Texture; x: number; z: number; w: number; d: number };
}

/** Strengths that all stone shares, set from the config each frame. */
export const STONE = {
  /** All baked lamps. */
  lamps: { value: 1 },
  /** Metres from the highest to the lowest place in the relief, as the eye sees it. */
  depth: { value: 0.085 },
  /** How much of the damp shows. */
  damp: { value: 1 },
  /** What the lit ground throws back up, under ledges and into tunnels. */
  bounce: { value: new Color(0x5c6288) },
};

/** How much steeper everything in the relief is than its real shape, so that it also shows in flat light. */
const STEEP = 1.4;
/** Steps into the stone to find what the eye sees, and towards the moon to find what shades it. */
const EYE = 8;
const MOON = 4;

/*
 * Walks from the eye into the relief until it meets the stone, so that joints and cracks shift against the faces around
 * them as she moves. As in Peak Fowler, but blocks here can stand at any angle, so the way over the picture comes from
 * how it changes from pixel to pixel.
 */
const CARVED = /* glsl */ `
vec3 alongU, alongV;
vec2 laidAt;
float sunlit = 1.0;
vec2 onPicture(vec3 way) { return vec2(dot(way, alongU), dot(way, alongV)); }
// The place found in the stone jumps at the edges of joints. There, the size of picture to use has to come from the smooth
// surface. That is slow to look up, and everywhere else the usual way gives the same.
bool jumps = false;
vec4 picked(sampler2D from) {
  vec4 found = texture2D(from, laidAt);
  if (jumps) found = textureGrad(from, laidAt, dFdx(vMapUv), dFdy(vMapUv));
  return found;
}
void carve() {
  laidAt = vMapUv;
  float far = length(vViewPosition);
  float much = carvedDepth * (1.0 - smoothstep(9.0, 18.0, far));
  vec3 eye = vViewPosition / far, way = normalize(vNormal);
  // Seen almost along the surface, joints are narrower than a pixel and would break up into steps.
  much *= smoothstep(0.06, 0.32, dot(eye, way));
  if (much <= 0.0) return;
  vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
  vec3 px = -dFdx(vViewPosition), py = -dFdy(vViewPosition), a = cross(py, way), b = cross(way, px);
  float size = dot(px, a);
  if (abs(size) < 1e-12) return;
  alongU = (a * ux.x + b * uy.x) / size;
  alongV = (a * ux.y + b * uy.y) / size;
  // One size of the picture does for the whole walk, and a slightly smaller one than usual, which is quicker to read.
  vec2 spread = max(abs(ux), abs(uy));
  float lod = log2(max(0.0001, min(spread.x, spread.y) * float(textureSize(roughnessMap, 0).x))) + 0.5;
  // At a very shallow angle the steps would be too far apart to follow the stones.
  vec2 go = -onPicture(eye / max(0.24, dot(eye, way))) * much / ${EYE}.0;
  float level = 0.0, before = 0.0, last = 0.0;
  for (int i = 0; i < ${EYE}; i++) {
    float low = max(0.0, ${CREST} - textureLod(roughnessMap, laidAt, lod).a);
    if (low <= level) {
      // It went in somewhere between the last two steps.
      float over = level - low, under = last - before, back = over / max(0.0001, over + under);
      laidAt -= go * back;
      level -= back / ${EYE}.0;
      break;
    }
    before = level;
    last = low;
    level += 1.0 / ${EYE}.0;
    laidAt += go;
  }
  #if NUM_DIR_LIGHTS > 0
    vec3 moon = directionalLights[0].direction;
    float facing = dot(moon, way);
    // The faces of the stones are never in the shade of their own joints.
    if (facing <= 0.05 || level < 0.3) return;
    vec2 rise = onPicture(moon / max(0.3, facing)) * much * level / ${MOON}.0;
    float blocked = 0.0;
    for (int i = 1; i <= ${MOON}; i++) {
      float low = max(0.0, ${CREST} - textureLod(roughnessMap, laidAt + rise * float(i), lod).a);
      blocked = max(blocked, level * (1.0 - float(i) / ${MOON}.0) - low);
    }
    sunlit = 1.0 - 0.8 * smoothstep(0.02, 0.22, blocked) * much / max(0.001, carvedDepth);
  #endif
}`;

// A light behind a face only reaches the edges of its stones, where it would show as bright flecks. It is left out.
const AHEAD_ONLY = /* glsl */ `
vec3 flatFacing;
void RE_Direct_Ahead(const in IncidentLight light, const in vec3 at, const in vec3 facing, const in vec3 eye, const in vec3 coat, const in PhysicalMaterial stuff, inout ReflectedLight result) {
  float ahead = dot(flatFacing, light.direction);
  if (ahead <= -0.08) return;
  IncidentLight left = light;
  left.color *= smoothstep(-0.08, 0.04, ahead);
  RE_Direct_Physical(left, at, facing, eye, coat, stuff, result);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Ahead`;

// Lamps are baked into the stone, so the few real lamps that light her must leave it alone. The moon also has the shadow
// of the whole island, the faint light from the other side has none.
const LIGHTS = () => ShaderChunk.lights_fragment_begin
  .replace('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0')
  .replace(/(vDirectionalShadowCoord\[ i \] \) : 1\.0;)/, '$1\n directLight.color *= moonlit;')
  .replace('#if defined( RE_IndirectDiffuse )', `
    if (dot(bake.rgb, bake.rgb) > 0.0) {
      // The baked lamps shine from where most of their light comes from, so that the relief and the damp catch it.
      float sure = length(lampFrom);
      directLight.direction = normalize((viewMatrix * vec4(lampFrom + vec3(0.0, 1e-5, 0.0), 0.0)).xyz);
      directLight.color = bake.rgb * lampPower * PI * sure / max(0.22, dot(flatFacing, directLight.direction) * 0.85 + 0.15);
      directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      lampRest = bake.rgb * lampPower * (1.0 - 0.85 * sure);
    }
    $&`);

/** Stone, metal and wood of the citadel: moonlight with shadows, baked lamps, baked dark corners, depth, stains and damp. */
export function surface(o: SurfaceOptions, far: FarShadow): MeshStandardMaterial {
  const { skin, damp = 0, moss = 0, shallow = false, bare = false, floor, ...rest } = o;
  const m = new MeshStandardMaterial({
    ...(skin && { map: skin.map, normalMap: skin.normal, roughnessMap: skin.detail, normalScale: new Vector2(STEEP, STEEP), metalness: 1 }), roughness: 1, ...rest,
  });
  const f = (x: number) => x.toFixed(3);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { farMap: far.map, farMatrix: far.matrix, lampPower: STONE.lamps, wetness: STONE.damp, fromGround: STONE.bounce, weather: weatherMap() });
    s.uniforms.carvedDepth = shallow || bare ? { value: 0 } : STONE.depth;
    if (floor) Object.assign(s.uniforms, { floorMap: { value: floor.map }, floorWay: { value: floor.way } });
    if (skin && !bare) Object.assign(s.uniforms, { solidStone: SOLID.stone, solidFrom: SOLID.from, solidSpan: SOLID.span });
    if (bare) s.defines = { ...s.defines, BARE: '' };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n attribute vec4 baked; attribute vec3 lampWay; attribute float tint; varying vec4 vBaked; varying vec3 vLampWay; varying float vTint; varying vec3 vWorld; varying vec3 vFace;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n \n #ifdef BARE\n vBaked = vec4(0.0, 0.0, 0.0, 1.0); vTint = 1.0;\n #else\n vBaked = baked; vLampWay = lampWay; vTint = tint;\n #endif\n vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vFace = mat3(modelMatrix) * objectNormal;');
    const over = floor && `vec2 overFloor = vec2(vWorld.x - ${f(floor.x - floor.w / 2)}, vWorld.z - ${f(floor.z - floor.d / 2)});`;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vBaked; varying vec3 vLampWay; varying float vTint; varying vec3 vWorld; varying vec3 vFace;
        uniform float lampPower, wetness; uniform vec3 fromGround;
        ${floor ? 'uniform sampler2D floorMap, floorWay;' : ''}
        ${far.glsl}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${AHEAD_ONLY}
        #if defined(USE_MAP) && !defined(BARE)
          // Walls keep the light of spells from what is behind them.
          ${REACHED}
          #define SPELL_SHADE(way, i) reached(vWorld, normalize(vFace), way * mat3(viewMatrix), spellSpan[i].w)
        #endif`)
      .replace('#include <metalnessmap_pars_fragment>', `#include <metalnessmap_pars_fragment>
        #ifdef USE_MAP
          uniform sampler2D weather; uniform float carvedDepth;
          ${CARVED}
        #endif`)
      .replace('#include <map_fragment>', `
        ${floor ? `${over}
        vec4 bake = texture2D(floorMap, overFloor / vec2(${f(floor.w)}, ${f(floor.d)}));
        vec3 lampFrom = texture2D(floorWay, (overFloor * 2.0 + 0.5) / vec2(textureSize(floorWay, 0))).xyz;` : 'vec4 bake = vBaked; vec3 lampFrom = vLampWay;'}
        vec3 lampRest = vec3(0.0);
        float open = bake.a, moonStone = 1.0, pool = 0.0;
        diffuseColor.rgb *= vTint;
        #ifdef USE_MAP
          carve();
          vec2 torn = fwidth(laidAt - vMapUv), smoothly = fwidth(vMapUv);
          jumps = torn.x + torn.y > 0.35 * (smoothly.x + smoothly.y);
          moonStone = sunlit;
          diffuseColor *= picked(map);
          float up = normalize(vFace).y;
          // Broad stains that take no notice of the stones.
          vec2 ground = up > 0.5 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y);
          float stain = texture2D(weather, ground / 19.0).r, streak = texture2D(weather, ground / vec2(3.1, 11.0) + 0.37).r;
          diffuseColor.rgb *= 0.72 + stain * 0.56;
          vec4 texel = picked(roughnessMap);
          open *= texel.r;
          // Water lies in the hollows, and climbs a little way up the foot of a wall.
          float damp = ${damp.toFixed(2)} * wetness;
          float wet = smoothstep(0.42, 0.62, stain * 0.7 + streak * 0.3) * smoothstep(0.7, 0.9, up);
          // Its shore is at least two pixels wide, or it would break up into dashes along the joints.
          float brim = texture2D(roughnessMap, vMapUv).a;
          float deep = stain * 0.8 + streak * 0.2 - 0.395 - brim * 0.377, shore = max(0.05, fwidth(deep) * 2.0);
          pool = smoothstep(0.9, 0.995, up) * smoothstep(0.025 - shore * 0.5, 0.025 + shore * 0.5, deep) * damp;
          wet = max(wet, (1.0 - up) * smoothstep(1.5, 0.0, vWorld.y + (streak - 0.5) * 3.0)) * damp;
          diffuseColor.rgb *= 1.0 - max(0.38 * wet, 0.62 * pool);
${moss ? `          // Moss and lichen, in the joints first and then over whole stones.
          float grown = ${moss.toFixed(2)} * smoothstep(0.5, 0.78, stain * 0.55 + streak * 0.35 + (0.86 - texel.a) * 0.55 + max(0.0, up) * 0.05);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.105, 0.028) * (0.5 + streak), grown);
` : ''}        #endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
        #ifdef USE_MAP
          roughnessFactor *= texel.g;
          roughnessFactor = mix(mix(roughnessFactor, roughnessFactor * 0.55, wet), 0.07, pool);
          // Small shapes blend together with distance, so their shine has to spread out or it would flicker.
          roughnessFactor = min(1.0, roughnessFactor + 0.22 * smoothstep(0.002, 0.03, length(fwidth(vMapUv))));
        #endif`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = metalness;
        #ifdef USE_MAP
          metalnessFactor *= texel.b;
        #endif`)
      .replace('#include <normal_fragment_maps>', `${ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'picked(normalMap)')}
        normal = normalize(mix(normal, nonPerturbedNormal, pool * 0.94));
        flatFacing = nonPerturbedNormal;`)
      .replace('#include <lights_fragment_begin>', `float moonlit = ${bare ? '1.0' : 'farShadow(vWorld, normalize(vFace)) * moonStone'};
        ${LIGHTS()}
        // The lit ground throws a little light back up, under ledges and into tunnels. Walls catch some of it too.
        irradiance += fromGround * max(0.0, 0.25 - dot(normal, viewMatrix[1].xyz)) + lampRest * PI;`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= open;
        #if defined( USE_ENVMAP ) && defined( STANDARD )
          reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), open, material.roughness);
        #endif
        // A little of that shade falls on direct light too, or lamps would wash it out.
        reflectedLight.directDiffuse *= mix(1.0, open, 0.35);
        reflectedLight.directSpecular *= mix(1.0, open, 0.35);`);
  };
  // Materials with the same patch may share a program, others may not.
  m.customProgramCacheKey = () => `stone ${damp} ${moss} ${floor ? 'floor' : ''}${bare ? 'bare' : ''}`;
  return m;
}

export const color = (hex: number, k = 1): Color => new Color(hex).multiplyScalar(k);
