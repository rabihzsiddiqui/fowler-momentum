import {
  Color, DepthTexture, FloatType, LessEqualCompare, LinearFilter, Matrix4, MeshBasicMaterial, MeshStandardMaterial, type MeshStandardMaterialParameters, type Object3D,
  OrthographicCamera, Scene, ShaderChunk, type Texture, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { MOONLIGHT } from '../render/night';
import type { Skin } from './textures';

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
    this.camera.position.set(8, 0, 0).addScaledVector(MOONLIGHT, 170);
    this.camera.lookAt(8, 0, 0);
    this.camera.updateMatrixWorld();
    this.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.camera.projectionMatrix).multiply(this.camera.matrixWorldInverse);
  }

  draw(renderer: WebGLRenderer, objects: Object3D[]): void {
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
      }`;
  }
}

export interface SurfaceOptions extends MeshStandardMaterialParameters {
  skin?: Skin;
  /** Roughness in the joints and on the raised parts. */
  rough?: [number, number];
  /** Baked light as a texture over the floor instead of on the points. */
  floor?: { map: Texture; x: number; z: number; w: number; d: number };
}

// Lamps are baked into the stone, so the few real lamps that light her must leave it alone.
const LIGHTS = ShaderChunk.lights_fragment_begin
  .replace('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0')
  .replace(/(vDirectionalShadowCoord\[ i \] \) : 1\.0;\s*#endif)/, '$1\n directLight.color *= moonlit;');

/** Stone, metal and wood of the citadel: moonlight with shadows, baked lamps, baked dark corners. */
export function surface(o: SurfaceOptions, far: FarShadow): MeshStandardMaterial {
  const { skin, rough, floor, ...rest } = o;
  const m = new MeshStandardMaterial({ ...(skin && { map: skin.map, normalMap: skin.normal }), roughness: 1, ...rest });
  const [low, high] = rough ?? [0.95, 0.7];
  m.onBeforeCompile = (s) => {
    s.uniforms.farMap = far.map;
    s.uniforms.farMatrix = far.matrix;
    if (floor) s.uniforms.floorMap = { value: floor.map };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n attribute vec4 baked; attribute float tint; varying vec4 vBaked; varying float vTint; varying vec3 vWorld; varying vec3 vFace;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vBaked = baked; vTint = tint; vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vFace = mat3(modelMatrix) * objectNormal;');
    const bake = floor
      ? `texture2D(floorMap, vec2((vWorld.x - ${(floor.x - floor.w / 2).toFixed(3)}) / ${floor.w.toFixed(3)}, (vWorld.z - ${(floor.z - floor.d / 2).toFixed(3)}) / ${floor.d.toFixed(3)}))`
      : 'vBaked';
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n varying vec4 vBaked; varying float vTint; varying vec3 vWorld; varying vec3 vFace; ${floor ? 'uniform sampler2D floorMap;' : ''} ${far.glsl}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec4 bake = ${bake};
        float broad = 1.0;
        #ifdef USE_MAP
          // The same stone much larger, so repeats do not show from afar.
          broad = 0.6 + 0.9 * texture2D(map, vec2(vWorld.x + vWorld.y * 0.7, vWorld.z - vWorld.y * 0.4) * 0.021, 3.0).b;
        #endif
        diffuseColor.rgb *= vTint * broad;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
        #ifdef USE_MAP
          roughnessFactor *= mix(${low.toFixed(3)}, ${high.toFixed(3)}, sampledDiffuseColor.a);
        #endif`)
      .replace('#include <lights_fragment_begin>', `float moonlit = farShadow(vWorld, normalize(vFace));\n${LIGHTS}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= bake.a;
        reflectedLight.indirectSpecular *= bake.a * bake.a;
        reflectedLight.directDiffuse *= 0.55 + 0.45 * bake.a;
        reflectedLight.indirectDiffuse += bake.rgb * lampPower * material.diffuseColor;
        reflectedLight.indirectSpecular += bake.rgb * lampPower * material.specularColorBlended * 0.35;`)
      .replace('void main() {', 'uniform float lampPower;\nvoid main() {');
    s.uniforms.lampPower = LAMPS;
  };
  // Materials with the same patch may share a program, others may not.
  m.customProgramCacheKey = () => `stone ${low} ${high} ${floor ? 'floor' : ''}`;
  return m;
}

/** Strength of all baked lamps, set from the config each frame. */
export const LAMPS = { value: 1 };

export const color = (hex: number, k = 1): Color => new Color(hex).multiplyScalar(k);
export const DOWN = new Vector3(0, -1, 0);
