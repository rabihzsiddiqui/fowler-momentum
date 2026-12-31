import { type Camera, Color, type ColorRepresentation, Frustum, Line3, Matrix4, ShaderChunk, ShaderLib, Sphere, Vector3 } from 'three';
import { C } from '../config';
import { BLUR, freeAround } from '../level/solid';
import type { CollisionWorld } from '../physics/world';
import type { ShotKind } from '../sim/combat/shots';

/*
 * Spells light up what is around them: walls, floors, opponents and her. Three.js needs new shaders whenever the number of
 * its lights changes, and works out every light for every pixel. These lights are a short list of numbers that each surface
 * goes through instead, leaving out what is too far away. With an empty list they cost next to nothing. After Peak Fowler.
 */

/** The most lights at once, and without full detail. Beyond that, those that matter least to the view are left out. */
const MOST = 8;
const FEW = 2;
/** Metres from the view where lights have faded out, as nobody could make out what they do. */
const FARTHEST = 60;

/** How bright a light is, and how many metres it reaches. The larger `soft` is, the less it stands out how bright it is close by. */
export interface Shine {
  strength: number;
  reach: number;
  soft?: number;
}
/** A light that is gone after some seconds. */
export type Flash = Shine & { seconds: number };
const SOFT = 0.35;

/** Spells in flight, and where they land. */
export const FLYING: Record<ShotKind, Shine> = {
  bolt: { strength: 20, reach: 8 }, ember: { strength: 26, reach: 9 }, ray: { strength: 24, reach: 9 }, orb: { strength: 26, reach: 9 },
};
export const LANDED: Record<ShotKind, Flash> = {
  bolt: { strength: 34, reach: 10, seconds: 0.36 }, ember: { strength: 90, reach: 14, seconds: 0.6 }, ray: { strength: 42, reach: 10, seconds: 0.4 }, orb: { strength: 46, reach: 11, seconds: 0.4 },
};

interface Light extends Shine {
  /** Lights are lines. Most have the same place for both ends. */
  from: Vector3;
  to: Vector3;
  color: Color;
}

// What the shaders receive, as seen from the camera: where each light starts and how far it reaches, the way to its other
// end and how many metres around it have no stone in them, and its colour and how soft it is. A reach of 0 ends the list.
// Three.js copies the numbers of plain arrays for each material, but not of typed ones, so every material shares these.
const starts = new Float32Array(MOST * 4);
const spans = new Float32Array(MOST * 4);
const colors = new Float32Array(MOST * 4);

let ready = false;
/** Adds the list to the lights of every material. Call it before any is used. */
export function brewSpellLight(): void {
  if (ready) return;
  ready = true;
  // It draws its standard materials with the shader called physical.
  Object.assign(ShaderLib.physical.uniforms, { spellFrom: { value: starts }, spellSpan: { value: spans }, spellColor: { value: colors } });
  ShaderChunk.lights_pars_begin += /* glsl */ `
#ifdef STANDARD
  uniform vec4 spellFrom[${MOST}], spellSpan[${MOST}], spellColor[${MOST}];
#endif`;
  ShaderChunk.lights_fragment_begin += SPELLS;
}

// SPELL_SHADE is how much of light `i` gets to a surface that knows about the walls in between.
export const SPELLS = /* glsl */ `
#if defined(STANDARD) && defined(RE_Direct)
  for (int i = 0; i < ${MOST}; i++) {
    float reach = spellFrom[i].w;
    if (reach <= 0.0) break;
    vec3 way = spellFrom[i].xyz - geometryPosition, span = spellSpan[i].xyz;
    // The nearest place on the line.
    way += span * clamp(-dot(way, span) / max(0.0001, dot(span, span)), 0.0, 1.0);
    float far = dot(way, way), edge = far / (reach * reach);
    if (edge >= 1.0) continue;
    directLight.direction = way / max(0.001, sqrt(far));
    if (dot(geometryNormal, directLight.direction) <= 0.0) continue;
    // It never gets endlessly bright up close.
    directLight.color = spellColor[i].rgb * pow(far + spellColor[i].w, -0.7) * pow2(1.0 - edge * edge);
    #ifdef SPELL_SHADE
      directLight.color *= SPELL_SHADE(way, i);
    #endif
    directLight.visible = true;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
#endif`;

const LINE = new Line3();
const FRUSTUM = new Frustum();
const VIEW = new Matrix4();
const SPHERE = new Sphere();
const NEAR = new Vector3();
const FROM = new Vector3();
const TO = new Vector3();
const TONE = new Color();

/** Gathers what every spell gives off, and hands it to the surfaces. */
export class SpellLights {
  private flashes: (Light & { age: number; seconds: number; on: Vector3 | null })[] = [];
  private steady: Light[] = [];
  /** What lights up the island in this frame. */
  shown: readonly Light[] = [];

  constructor(private readonly world: CollisionWorld) {}

  clear(): void {
    this.flashes.length = this.steady.length = 0;
  }

  /** Lights a place for this one frame. `much` scales the light. */
  shine(at: Vector3, color: ColorRepresentation, { strength, reach, soft }: Shine, much = 1): void {
    if (much <= 0.01 || C.shading.spells <= 0) return;
    const place = at.clone();
    this.steady.push({ from: place, to: place, color: new Color(color), strength: strength * much, reach, soft });
  }

  /** Lights a place, or everything between two, and fades. */
  flash(from: Vector3, color: ColorRepresentation, { strength, reach, seconds, soft }: Flash, to: Vector3 = from): void {
    if (C.shading.spells <= 0) return;
    this.flashes.push({ from: from.clone(), to: to.clone(), color: new Color(color), strength, reach, soft, seconds, age: 0, on: null });
  }

  /** The same on a place that moves and is kept up to date, such as the point of a blade. */
  flashOn(on: Vector3, color: number, flash: Flash): void {
    const before = this.flashes.length;
    this.flash(on, color, flash);
    if (this.flashes.length > before) this.flashes[before].on = on;
  }

  /** Call once a frame, after everything that shines has said so and the camera is in place. */
  update(camera: Camera, dt: number): void {
    const eye = FROM.setFromMatrixPosition(camera.matrixWorld).clone();
    const lights = this.steady;
    this.steady = [];
    for (const f of this.flashes) {
      if (f.on) (f.from.copy(f.on), f.to.copy(f.on));
      lights.push({ ...f, strength: f.strength * (1 - f.age / f.seconds) ** 2 });
      f.age += dt;
    }
    this.flashes = this.flashes.filter((f) => f.age < f.seconds);

    // Whatever lights up nothing in view would only take time.
    FRUSTUM.setFromProjectionMatrix(VIEW.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const chosen: { light: Light; far: number; worth: number }[] = [];
    for (const light of lights) {
      SPHERE.center.lerpVectors(light.from, light.to, 0.5);
      SPHERE.radius = light.reach + light.from.distanceTo(light.to) / 2;
      const far = LINE.set(light.from, light.to).closestPointToPoint(eye, true, NEAR).distanceTo(eye);
      if (far < FARTHEST && FRUSTUM.intersectsSphere(SPHERE)) chosen.push({ light, far, worth: light.strength / (4 + far * far) });
    }
    chosen.sort((a, b) => b.worth - a.worth);
    chosen.length = Math.min(chosen.length, C.shading.full ? MOST : FEW);
    this.shown = chosen.map((c) => c.light);
    const view = camera.matrixWorldInverse;
    chosen.forEach(({ light, far }, i) => {
      FROM.copy(light.from).applyMatrix4(view).toArray(starts, i * 4);
      TO.copy(light.to).applyMatrix4(view).sub(FROM).toArray(spans, i * 4);
      starts[i * 4 + 3] = light.reach;
      // To look for walls takes long, so surfaces only do it outside of this.
      spans[i * 4 + 3] = light.from.equals(light.to) ? freeAround(this.world, light.from, Math.min(5, light.reach)) - BLUR : 0;
      const left = Math.min(1, Math.max(0, (FARTHEST - far) / (FARTHEST * 0.3)));
      TONE.copy(light.color).multiplyScalar(light.strength * left * C.shading.spells).toArray(colors, i * 4);
      colors[i * 4 + 3] = light.soft ?? SOFT;
    });
    if (chosen.length < MOST) starts[chosen.length * 4 + 3] = 0;
  }
}
