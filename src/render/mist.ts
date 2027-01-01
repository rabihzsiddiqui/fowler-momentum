import {
  DataTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RedFormat, RepeatWrapping, ShaderChunk, ShaderLib, type Texture, Vector4,
} from 'three';
import { blotches } from '../level/relief';
import { AIR, airUniforms } from './mood';

/*
 * The night air has two parts: a haze that hides whatever is far off, and a mist that lies along the ground of the island.
 * Three.js already works out its fog for every surface, so both are added there. The mist costs a few sums for each pixel
 * that looks through it. Whoever moves through it stirs it: `mistGrid.ts` works out how, and what it finds arrives here as
 * a small picture of the ground around her, which every surface looks up along the line of sight. After Peak Fowler.
 */

/** How many places along the line of sight are looked up, with full detail and without. The same all over the picture, because an edge would show wherever the number changes. */
const LOOKS = { full: 4, light: 2 };
/** Metres for the pattern of wisps to repeat. A much larger one lies over it, so that nobody sees the repeats. */
const WISPS = 7;
const BROAD = 43;

// Three.js gives every material its own copy of these. A copy that is the thing itself keeps them all in step.
const shared = <T extends Texture | Vector4>(value: T): T => Object.assign(value, { clone: () => value });

/** What the grid holds: how thick the mist is in each cell, and how far its wisps were carried along x and z. */
export const STIRRED = shared(new DataTexture(new Uint16Array(4), 1, 1, RGBAFormat, HalfFloatType));
STIRRED.minFilter = STIRRED.magFilter = LinearFilter;
/** Where the grid is: its lowest corner along x and z, and one divided by its size. All 0 while nothing stirs the mist. */
export const STIRRED_AREA = shared(new Vector4());
/** How thick it is for each metre, metres for it to thin to a third with height, the most of a thing it may cover, and seconds that passed. */
export const MIST = shared(new Vector4(0.2, 0.55, 0.6, 0));
/** Its colour in the moonlight, and how much of the light of lamps it catches. */
export const MIST_TONE = shared(new Vector4(0.1, 0.12, 0.3, 0.1));
/** How many places are looked up. */
const PLACES = shared(new Vector4(LOOKS.full));
export const lookThrough = (full: boolean): void => void (PLACES.x = full ? LOOKS.full : LOOKS.light);
/** The ground it lies on: lowest and highest corner along x and z. */
const AREA = shared(new Vector4());
/** The light of all lamps on that ground, and in alpha how much of the sky shows there. */
const LAMPS = shared(new DataTexture(new Uint16Array(4), 1, 1, RGBAFormat, HalfFloatType));
LAMPS.minFilter = LAMPS.magFilter = LinearFilter;
const wisps = shared(new DataTexture(new Uint8Array(1), 1, 1, RedFormat));
Object.assign(wisps, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, unpackAlignment: 1 });

const uniforms = {
  stirredMist: { value: STIRRED }, stirredArea: { value: STIRRED_AREA }, mistAir: { value: MIST }, mistTone: { value: MIST_TONE }, mistPlaces: { value: PLACES },
  mistArea: { value: AREA }, mistWisps: { value: wisps }, mistLamps: { value: LAMPS },
  ...airUniforms,
};

/** Lays the mist on a rectangle of ground. `lamps` is the light of all lamps on it, and in alpha how much of the sky shows there. Call it before anything is drawn. */
export function layMist(x: number, z: number, w: number, d: number, lamps: DataTexture): void {
  AREA.set(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  // Materials hold on to the texture itself, so only what is in it changes.
  LAMPS.dispose();
  LAMPS.image = lamps.image;
  LAMPS.needsUpdate = true;
}

/** GLSL: what the mist adds to something that lies `way` from the eye. The colour in rgb, and how much of the thing it covers in a. */
const GROUND_MIST = /* glsl */ `
uniform highp sampler2D stirredMist; uniform sampler2D mistWisps, mistLamps;
uniform highp vec4 stirredArea, mistArea, mistAir; uniform vec4 mistTone, mistPlaces;
vec4 groundMist(vec3 way) {
  if (mistAir.x <= 0.0) return vec4(0.0);
  // The part of the way that lies over the island.
  vec2 over = 1.0 / mix(way.xz, vec2(1e-4), lessThan(abs(way.xz), vec2(1e-4)));
  vec2 a = (mistArea.xy - cameraPosition.xz) * over, b = (mistArea.zw - cameraPosition.xz) * over;
  vec2 low = min(a, b), high = max(a, b);
  float from = max(0.0, max(low.x, low.y)), to = min(1.0, min(high.x, high.y));
  if (to <= from) return vec4(0.0);
  float deep = mistAir.y, y0 = max(0.0, cameraPosition.y + way.y * from), y1 = max(0.0, cameraPosition.y + way.y * to);
  float sight = length(way), far = sight * (to - from), climb = clamp((y1 - y0) / deep, -80.0, 80.0);
  // It thins out with height, so add up how much of it lies along the way.
  float lying = far * (abs(climb) < 0.01 ? exp(-y0 / deep) : (exp(-y0 / deep) - exp(-y1 / deep)) / climb);
  if (lying * mistAir.x < 0.004) return vec4(0.0);
  // Neighbouring pixels look in slightly different places, which hides the steps between them.
  float shift = 0.2 + 0.6 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float thin = 1.0 - exp(-climb), thick = 0.0, open = 0.0;
  // Places that are far apart look at a blurred pattern, or neighbouring pixels would find something else each and look grainy.
  // Looking down into the mist, everything along the way is nearly the same place.
  float apart = length(way.xz) * (to - from) * min(1.0, 2.0 / max(0.01, abs(climb))) / mistPlaces.x;
  float blur = log2(1.0 + apart * ${(256 / WISPS * 0.3).toFixed(2)});
  vec3 lamps = vec3(0.0);
  vec2 size = mistArea.zw - mistArea.xy, drift = vec2(0.07, 0.045) * mistAir.w;
  for (float i = 0.0; i < mistPlaces.x; i++) {
    // More of the places are low down, exactly as more of the mist is.
    float u = (i + shift) / mistPlaces.x;
    float t = mix(from, to, abs(climb) < 0.01 ? u : clamp(-log(max(1e-30, 1.0 - u * thin)) / climb, 0.0, 1.0));
    vec2 place = cameraPosition.xz + way.xz * t;
    vec4 air = vec4(1.0, 0.0, 0.0, 0.0);
    if (stirredArea.z > 0.0) {
      vec2 cell = (place - stirredArea.xy) * stirredArea.zw, edge = abs(cell * 2.0 - 1.0);
      float rim = max(edge.x, edge.y);
      if (rim < 1.0) air = mix(textureLod(stirredMist, cell, 0.0), air, smoothstep(0.78, 1.0, rim));
    }
    float wisp = textureLod(mistWisps, (place - air.yz - drift) / ${WISPS.toFixed(1)}, max(blur, log2(1.0 + sight * t * 0.1))).r;
    float much = air.x * (0.1 + 2.7 * smoothstep(0.34, 0.72, wisp));
    thick += much;
    vec4 there = textureLod(mistLamps, (place - mistArea.xy) / size, 0.0);
    lamps += much * there.rgb;
    open += much * there.a;
  }
  vec2 middle = cameraPosition.xz + way.xz * mix(from, to, 0.5 + 0.5 * step(climb, 0.0));
  float broad = 0.35 + 1.3 * smoothstep(0.3, 0.7, textureLod(mistWisps, (middle + drift * 2.0) / ${BROAD.toFixed(1)}, 0.0).r);
  lamps /= max(0.001, thick);
  // The moon does not get under roofs, and less of the mist drifts in there.
  open = smoothstep(0.05, 0.7, open / max(0.001, thick));
  thick *= broad / mistPlaces.x * (0.3 + 0.7 * open);
  // Thick wisps catch the light, so that the gaps between them stand out.
  float towards = max(0.0, dot(way / sight, airDisc));
  vec3 color = mistTone.rgb * (0.12 + 0.88 * open) * (1.0 + 0.45 * smoothstep(0.4, 1.8, thick)) * (1.0 + 0.9 * towards * towards * towards) + lamps * mistTone.a;
  return vec4(color, (1.0 - exp(-lying * thick * mistAir.x)) * mistAir.z);
}`;

let ready = false;
/** Puts haze and mist in place of the fog of three.js. Goes for every material, so call it before any is used. */
export function brewFog(): void {
  if (ready) return;
  ready = true;
  const size = 256;
  wisps.image = { data: Uint8Array.from(blotches(size, 5, 5, 5, 407), (x) => x * 255), width: size, height: size };
  wisps.needsUpdate = true;
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vAir;\n#endif';
  // Back from view to world space, relative to the eye.
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vAir = mvPosition.xyz * mat3(viewMatrix);\n#endif';
  ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec3 vAir;
    ${AIR}
    // Glows towards the moon and thickens in the depth below the island.
    float hazeAmount() {
      float d = length(vAir);
      float y = cameraPosition.y + vAir.y;
      float deep = clamp(-(y + 1.5) / 16.0, 0.0, 3.0);
      return 1.0 - exp(-max(0.0, d - fogNear) / fogFar * (1.0 + 2.5 * deep) - deep * 0.55);
    }
    ${GROUND_MIST}
  #endif`;
  ShaderChunk.fog_fragment = `#ifdef USE_FOG
    vec4 mist = groundMist(vAir);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mist.rgb, mist.a);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, airColor(vAir) * fogColor, hazeAmount());
  #endif`;
  for (const lib of Object.values(ShaderLib)) if (lib.uniforms.fogColor) Object.assign(lib.uniforms, uniforms);
}
