import * as THREE from 'three';
import type { SpellKind } from '../../sim/combat/shots';
import { noise } from './fire';
import { Flame } from './flame';
import type { Gathering } from './gathering';
import { COLOURS, OVERCHARGED } from './radiance';

/*
 * The spell that she holds while she aims, as others see it in Peak Fowler. Each spell has its own shape and its own way to move as well as its colour: Bolt is a ball of light
 * with sparks flying around it, Ember a flame, and Ray a small sun. It also lights up the arm and the body beside it.
 *
 * It is one thing to draw, and the graphics card moves its parts by itself.
 */

/** How far the glow of the ball and the sun reaches, in metres, and how large a flame is that isn't being fed. They fit in the hand. */
const REACH = 0.1, SIZE = 0.85, FLAME = { wide: 0.08, tall: 0.15 };
/** The least that each of those reaches takes up of the screen's height, so that its colour can be told from across the arena. */
const LEAST = { reach: 0.009, tall: 0.0095 };
/** How bright it shines on whoever holds it. */
const LAMP: Record<SpellKind, number> = { bolt: 0.42, ember: 0.5, ray: 0.42 };
/** Seconds until a spell that was just taken up burns at its full size, and until it is out after a final blow. */
const COMES_UP = 0.25, GOES_OUT = 0.2;
/** And to come up for a quick cast, which leaves the hand right away. */
const SOON = 0.09;
/** Sparks around the ball, and the pieces that each of their tails is made of. */
const SPARKS = 5, STEPS = 7;
const GILDED = new THREE.Color(OVERCHARGED);

/**
 * How large something is drawn that measures `own` metres, where `span` metres fit on the screen from top to bottom. At the distance
 * of a fight it is as large as it is in the hand. Further away it stops getting smaller on the screen at that `least` share of it.
 */
export const visible = (own: number, least: number, span: number) => Math.hypot(own, least * span);

const VERTEX = /* glsl */ `
attribute vec4 part; // 0 for the light itself. For a spark 1, where it starts, how its way around leans, and how fast it is
uniform float size, clock, ball;
varying vec2 at;
flat varying float spark;
void main() {
  at = position.xy;
  spark = part.x;
  vec4 seen = viewMatrix * vec4(modelMatrix[3].xyz, 1.0);
  // Drawn a little nearer, so that the hand doesn't cut into it. From afar, no finger does either.
  seen.xyz *= 1.0 - (0.09 + 0.15 * smoothstep(3.0, 7.0, -seen.z)) / max(0.4, -seen.z);
  if (spark > 0.5) {
    // A spark is drawn out along its way, from its head at 1 to the end of its tail at 0.
    float turn = clock * (2.6 + 2.2 * part.w) + part.y * 6.2832 - (1.0 - position.y) * 1.5, lean = part.z * 6.2832;
    mat2 leaning = mat2(cos(lean), sin(lean), -sin(lean), cos(lean));
    vec2 way = leaning * vec2(-sin(turn), cos(turn) * 0.45);
    seen.xyz += vec3(leaning * vec2(cos(turn), sin(turn) * 0.45), sin(turn) * 0.9) * size * (0.5 + 0.09 * sin(clock * 1.9 + part.y * 40.0));
    // Round at its head and pointed at the end of its tail, but never thinner than a pixel or so, or it would flicker.
    float wide = max(size * 0.04 * position.y * sqrt(1.0 - pow(position.y, 9.0)), -seen.z * 0.0011);
    seen.xy += normalize(vec2(way.y, -way.x) + 1e-5) * position.x * wide * ball;
  } else {
    seen.xy += position.xy * size;
  }
  gl_Position = projectionMatrix * seen;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D stir;
uniform vec3 color;
uniform float clock, lit, ball, sun, veil, deep, pale;
varying vec2 at;
flat varying float spark;
/** Bright threads that wind around the middle, faster there than further out. */
float threads(float far, float speed, float fine) {
  float turn = clock * speed + 4.0 * far;
  vec2 p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * at;
  float line = 1.0 - abs(2.0 * texture2D(stir, p * fine + speed * 0.13).r - 1.0);
  line *= line;
  return line * line * line;
}
void main() {
  float light, cover;
  if (spark > 0.5) {
    float head = at.y;
    light = (1.0 - at.x * at.x) * head * head * lit;
    cover = light * 0.6;
    gl_FragColor = vec4(mix(color, vec3(1.0), 0.8 * head * head * head), 1.0);
  } else {
    float far = length(at), soft = fwidth(at.x);
    if (far > 1.0) discard;
    // Gold light has no ball, only a bright heart.
    float glow = (1.0 - far) * (1.0 - far), solid = exp(-far * far * 26.0) * (1.0 - deep);
    vec3 inner = color + solid;
    if (ball > 0.0) {
      // Bolt: a round ball, deep blue at its edge and white in the middle, with threads of light winding inside it.
      float out1 = far / 0.32, wound = threads(far, 2.6, 0.62) + 0.7 * threads(far, -1.9, 0.9);
      float whole = smoothstep(1.0 + soft * 3.0, 0.86 - soft * 3.0, out1) * ball;
      inner = whole < solid ? inner : mix(color, color * color * vec3(1.0, 0.8, 1.0), smoothstep(0.25, 0.95, out1) * 0.75) + (exp(-out1 * out1 * 4.5) * 0.9 + wound * 0.5 * (1.0 - 0.4 * out1)) * pale;
      solid = max(solid, whole);
    }
    if (sun > 0.0) {
      // Ray: a small sun that turns slowly. Its rays taper to a point, and no two in a row are the same length.
      float slot = (atan(at.y, at.x + 1e-5) + clock * 0.3) * 1.7507, near = floor(slot + 0.5), own = mod(near, 11.0);
      float tip = 0.52 + 0.3 * fract(own * 0.618) + 0.04 * sin(clock * 1.7 + own * 2.4);
      float wide = 0.075 * (1.0 - far / tip), aside = abs(slot - near) * far / 1.7507;
      float disc = smoothstep(0.33 + soft, 0.22 - soft, far);
      solid = max(disc, smoothstep(-soft, 0.05 + soft, wide - aside) * (1.4 - 0.9 * far / tip)) * sun;
      inner = color + vec3(0.75, 0.75, 0.6) * exp(-far * far * 42.0) * pale;
    }
    // The glow gets deeper further out, and takes away some of what is behind it, or its colour would be lost on bright stone.
    gl_FragColor = vec4(mix(mix(color, color * color, (0.3 + 0.7 * far) * deep), min(inner, 1.0), solid), 1.0);
    light = max(solid, glow * 0.8) * lit;
    cover = max(solid, glow * veil) * lit;
  }
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * light, cover);
}`;

/** Its shape: a square for the light, and a ribbon for each spark. */
function lightShape(): THREE.BufferGeometry {
  const position: number[] = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], part = new Array<number>(16).fill(0), index = [0, 1, 2, 0, 2, 3];
  for (let i = 0; i < SPARKS; i++) {
    for (let s = 0; s <= STEPS; s++) {
      const at = position.length / 3;
      for (const side of [-1, 1]) position.push(side, s / STEPS, 0), part.push(1, i / SPARKS, (i * 0.618) % 1, (i * 0.383) % 1);
      if (s) index.push(at - 2, at - 1, at, at, at - 1, at + 1);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('part', new THREE.Float32BufferAttribute(part, 4));
  shape.setIndex(index);
  return shape;
}

/** How she holds her spell in this frame. */
export interface Hold {
  spell: SpellKind;
  charge: number;
  over: number;
  /** How far Ray has gathered its light again since the last cast, from 0 to 1. */
  ready: number;
  /** How much of it is in the hand, from 0 to 1. */
  lit: number;
  /** How far both hands are around a light that they gather, instead of holding it out. */
  hug: number;
  /** The flash of light as it leaves the hand, and how much of that is gold. */
  flash: number;
  gilt: number;
  /** What they gather for a charged Bolt. It shines on them as well. */
  gathering: Gathering;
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
  private light: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** What it shines on her with: the colour, and how bright. */
  readonly color = { value: new THREE.Color() };
  readonly shine = new THREE.Color();
  glow = 0;
  private spell?: SpellKind;
  /** How far the spell has come up since it was taken up. */
  private up = 0;
  private clock = Math.random() * 50;

  constructor() {
    this.light = new THREE.Mesh(lightShape(), new THREE.ShaderMaterial({
      uniforms: { stir: { value: noise() }, color: this.color, clock: { value: 0 }, size: { value: 0 }, lit: { value: 0 }, ball: { value: 0 }, sun: { value: 0 }, veil: { value: 0 }, deep: { value: 0 }, pale: { value: 1 } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, premultipliedAlpha: true, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    }));
    this.light.frustumCulled = false;
    this.group.add(this.light, this.flame.mesh);
  }

  /** `on` is whether she still aims or casts. The light goes out when she stops. */
  update(on: boolean, { spell, charge, over, ready, lit, hug, flash, gilt, gathering, span, quick }: Hold, dt: number): void {
    // It warms as an overcharge nears, then turns all at once.
    const color = this.color.value.set(COLOURS[spell]).lerp(GILDED, spell === 'ember' ? 0 : over < 1 ? over * 0.4 : 1).lerp(GILDED, gilt);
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

    const { uniforms } = this.light.material;
    // Ray's light sinks after a shot, and calmly comes back.
    const back = ready ** 2, golden = Math.max(gilt, smoothstep(over, 0.75, 1));
    const bright = much * (0.4 + 0.6 * back);
    // A flame has a light of its own, so this one only shows as it leaves the hand.
    const shown = (ember ? Math.min(1, flash * 2) : 1) * much;
    this.light.visible = shown > 0.01;
    uniforms.clock!.value = this.clock;
    uniforms.lit!.value = shown * (0.85 + 0.15 * back) * (1 - 0.6 * hug);
    // Gold light pours out of the hand and leaves no ball in it.
    uniforms.ball!.value = spell === 'bolt' ? (1 - hug) * (1 - golden) : 0;
    uniforms.deep!.value = 1 - 0.8 * golden;
    uniforms.sun!.value = spell === 'ray' ? 1 : 0;
    uniforms.pale!.value = 1 - 0.65 * away;
    // It must not veil the light that they gather.
    uniforms.veil!.value = 0.6 * (1 - hug);
    uniforms.size!.value = visible(REACH * SIZE, LEAST.reach, span) * (0.6 + 0.4 * much) * (0.65 + 0.35 * back) * (1 + charge * 0.8 + (over >= 1 ? 0.5 : 0) + flash);

    const flicker = ember ? 1 + Math.sin(this.clock * 23) * 0.06 + Math.sin(this.clock * 37) * 0.05 : 1, own = LAMP[spell] * bright * flicker * (1 + flash);
    this.glow = Math.max(gathering.light, own);
    this.shine.copy(gathering.light > own ? gathering.color.value : color);
  }
}
