import * as THREE from 'three';
import type { SpellKind } from '../../sim/combat/shots';
import { Flame } from './flame';
import { COLOURS } from './radiance';

/*
 * An Ember or a Ray in her hand, as others see it in Peak Fowler. Each has its own shape and its own way to move as well as its colour: Ember is
 * a flame, and Ray a small sun. It also lights up the arm and the body beside it. A Bolt is in `conjured.ts`.
 *
 * It is one thing to draw, and the graphics card moves its parts by itself.
 */

/** How far the glow of the sun reaches, in metres, and how large a flame is that isn't being fed. They fit in the hand. */
const REACH = 0.1, SIZE = 0.85, FLAME = { wide: 0.08, tall: 0.15 };
/** The least that each of those reaches takes up of the screen's height, so that its colour can be told from across the arena. */
const LEAST = { reach: 0.009, tall: 0.0095 };
/** How bright it shines on whoever holds it. */
const LAMP = { ember: 0.5, ray: 0.42 };
/** Seconds until a spell that was just taken up burns at its full size, and until it is out after a final blow. */
const COMES_UP = 0.25, GOES_OUT = 0.2;
/** And to come up for a quick cast, which leaves the hand right away. */
const SOON = 0.09;

/**
 * How large something is drawn that measures `own` metres, where `span` metres fit on the screen from top to bottom. At the distance
 * of a fight it is as large as it is in the hand. Further away it stops getting smaller on the screen at that `least` share of it.
 */
export const visible = (own: number, least: number, span: number) => Math.hypot(own, least * span);

const VERTEX = /* glsl */ `
uniform float size;
varying vec2 at;
void main() {
  at = position.xy;
  vec4 seen = viewMatrix * vec4(modelMatrix[3].xyz, 1.0);
  // Drawn a little nearer, so that the hand doesn't cut into it. From afar, no finger does either.
  seen.xyz *= 1.0 - (0.09 + 0.15 * smoothstep(3.0, 7.0, -seen.z)) / max(0.4, -seen.z);
  seen.xy += position.xy * size;
  gl_Position = projectionMatrix * seen;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 color;
uniform float clock, lit, pale;
varying vec2 at;
void main() {
  float far = length(at), soft = fwidth(at.x);
  if (far > 1.0) discard;
  float glow = (1.0 - far) * (1.0 - far);
  // A small sun that turns slowly. Its rays taper to a point, and no two in a row are the same length.
  float slot = (atan(at.y, at.x + 1e-5) + clock * 0.3) * 1.7507, near = floor(slot + 0.5), own = mod(near, 11.0);
  float tip = 0.52 + 0.3 * fract(own * 0.618) + 0.04 * sin(clock * 1.7 + own * 2.4);
  float wide = 0.075 * (1.0 - far / tip), aside = abs(slot - near) * far / 1.7507;
  float disc = smoothstep(0.33 + soft, 0.22 - soft, far);
  float solid = max(disc, smoothstep(-soft, 0.05 + soft, wide - aside) * (1.4 - 0.9 * far / tip));
  vec3 inner = color + vec3(0.75, 0.75, 0.6) * exp(-far * far * 42.0) * pale;
  // The glow gets deeper further out, and takes away some of what is behind it, or its colour would be lost on bright stone.
  gl_FragColor = vec4(mix(mix(color, color * color, 0.3 + 0.7 * far), min(inner, 1.0), solid), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * max(solid, glow * 0.8) * lit, max(solid, glow * 0.6) * lit);
}`;

/** How she holds her spell in this frame. */
export interface Hold {
  spell: Exclude<SpellKind, 'bolt'>;
  /** How far Ray has gathered its light again since the last cast, from 0 to 1. */
  ready: number;
  /** How much of it is in the hand, from 0 to 1. */
  lit: number;
  /** How many metres fit on the screen from top to bottom where she stands. */
  span: number;
  /** She casts without aiming, so the light has to be there at once. */
  quick: boolean;
}

const { clamp, smoothstep } = THREE.MathUtils;

export class Held {
  /** Belongs where spells leave the hand. */
  readonly group = new THREE.Group();
  readonly flame = new Flame();
  private sun: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** What it shines on her with, and how bright. */
  readonly shine = new THREE.Color();
  glow = 0;
  private spell?: SpellKind;
  /** How far the spell has come up since it was taken up. */
  private up = 0;
  private clock = Math.random() * 50;

  constructor() {
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { color: { value: this.shine }, clock: { value: 0 }, size: { value: 0 }, lit: { value: 0 }, pale: { value: 1 } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, premultipliedAlpha: true, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    }));
    this.sun.frustumCulled = false;
    this.group.add(this.sun, this.flame.mesh);
  }

  /** `on` is whether she still aims or casts. The light goes out when she stops. */
  update(on: boolean, { spell, ready, lit, span, quick }: Hold, dt: number): void {
    this.shine.set(COLOURS[spell]);
    if (spell !== this.spell) this.up = 0;
    this.spell = spell;
    this.up = clamp(this.up + (on ? dt / (quick ? SOON : COMES_UP) : -dt / GOES_OUT), 0, 1);
    this.clock = (this.clock + dt) % 1000;
    this.group.visible = this.up > 0;
    const much = lit * smoothstep(this.up, 0, 1), ember = spell === 'ember';

    const wide = FLAME.wide * SIZE, tall = FLAME.tall * SIZE;
    const larger = visible(tall, LEAST.tall, span) / tall;
    // From afar there is more colour and less white in it, or every small light would look the same.
    const away = smoothstep(span, 5, 14);
    this.flame.update(dt, ember ? wide * larger * much : 0, ember ? tall * larger * much : 0, -1.4 * away);
    // Fingers stand out before the fire up close. From afar they would only darken the brightest part of it.
    this.flame.mesh.material.uniforms.nearer!.value = 0.2 * away;

    const { uniforms } = this.sun.material;
    // Ray's light sinks after a shot, and calmly comes back.
    const back = ready ** 2;
    this.sun.visible = !ember && much > 0.01;
    uniforms.clock!.value = this.clock;
    uniforms.lit!.value = much * (0.85 + 0.15 * back);
    uniforms.pale!.value = 1 - 0.65 * away;
    uniforms.size!.value = visible(REACH * SIZE, LEAST.reach, span) * (0.6 + 0.4 * much) * (0.65 + 0.35 * back);

    const flicker = ember ? 1 + Math.sin(this.clock * 23) * 0.06 + Math.sin(this.clock * 37) * 0.05 : 1;
    this.glow = LAMP[spell] * much * (0.4 + 0.6 * back) * flicker;
  }
}
