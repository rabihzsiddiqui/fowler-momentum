import * as THREE from 'three';
import { noise } from './fire';
import { COLOURS, GOLDEN, OVERCHARGED, RADIANCE } from './radiance';

/*
 * The light of a Bolt in her hand, the one that Peak Fowler shows in first person. It is a ball of light in the palm, with bright veins
 * that wind around inside it and wisps that circle it. While it charges, threads of light stream in from all around and wind
 * themselves up into it. The hand is in front of its glow, so that every finger can be seen against it.
 *
 * All of it is one thing to draw, and the graphics card moves its parts by itself.
 */

/** Wisps that circle the light, threads that stream into it, and how many pieces each is made of. */
const WISPS = 4, THREADS = 20, STEPS = 18;
/** Seconds until a light has come up, the same for a quick cast, which leaves the hand right away, and until it is out. */
const COMES_UP = 0.28, SOON = 0.07, GOES_OUT = 0.12;
/** There it is right before the player's eyes. From behind her it has to be this much larger, and more so the further it is charged. */
const LARGER = { least: 1.7, most: 2.7, gold: 3.1 };
const GILDED = new THREE.Color(OVERCHARGED);

const VERTEX = /* glsl */ `
attribute vec4 part; // what it belongs to, and three things about it
uniform float ball, reach, behind, clock, turned, flown, gather, wind, fast, up;
varying vec2 at;
flat varying float kind;
varying float bright;
vec4 seen;
float size;
/** Where a wisp is, some way along its round. */
vec3 circling(float turn) {
  // No two of them are as far out, or go around at the same slant.
  float lean = part.z * 6.2832, tilt = 0.25 + 0.95 * part.w, out1 = 0.7 + 0.65 * fract(part.w * 2.7);
  vec2 way = vec2(cos(turn), sin(turn));
  vec3 place = vec3(way.x, way.y * cos(tilt), way.y * sin(tilt));
  place.xy = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * place.xy;
  // They stay away from the back of the hand, which would cut them short.
  place.z = min(place.z, place.z * 0.15);
  return place * (ball * 2.0 + 0.008) * out1 * (1.0 + 0.14 * sin(clock * 1.7 + part.y * 30.0)) * size;
}
/** Where a thread is on its way in, from 0 to 1. It comes from the side that the palm faces, and winds around faster the closer it gets. */
vec3 streaming(float along) {
  float turn = part.z * 6.2832 + along * (4.2 + 1.6 * part.w), left = (exp(-1.6 * along) - 0.2019) * 1.253;
  float out1 = mix(ball * 0.4, reach * (0.6 + 0.4 * part.w), left);
  return mat3(modelViewMatrix) * vec3(cos(turn) * out1, -left * reach * (0.1 + 0.4 * part.w), sin(turn) * out1);
}
void main() {
  kind = part.x;
  at = position.xy;
  bright = 1.0;
  seen = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  size = length(modelViewMatrix[0].xyz);
  if (kind < 0.5) {
    // The glow lies behind the hand, so that it never cuts through it, and is as much larger as it is further away.
    float further = 1.0 + behind / length(seen.xyz);
    seen.xyz *= further;
    seen.xy += position.xy * reach * size * further;
  } else if (kind < 1.5) {
    seen.xy += position.xy * ball * 1.2 * size;
  } else {
    vec3 place, next;
    float wide;
    if (kind < 2.5) {
      float turn = turned * (0.8 + 0.5 * part.w) + part.y * 6.2832 - (1.0 - position.y) * (0.9 + 1.3 * part.z + fast);
      place = circling(turn);
      next = circling(turn + 0.02);
      wide = 0.0024 + ball * 0.05;
      // Behind the ball it can't be seen.
      bright = up * (1.0 - smoothstep(0.0, ball * size * 0.5, -place.z) * smoothstep(1.0, 0.8, length(place.xy) / (ball * size)));
    } else {
      // One after another while it charges, or all of them once as a light comes up.
      float own = fract(part.y * 7.0), life = gather < 1.0 ? clamp(gather * 1.35 - own * 0.35, 0.0, 1.0) : fract(flown + part.y);
      float along = max(0.0, life - (1.0 - position.y) * 0.42);
      place = streaming(along);
      next = streaming(along + 0.01);
      wide = 0.0026 + ball * 0.04 * part.w;
      bright = smoothstep(0.0, 0.35, life) * smoothstep(1.0, 0.92, life) * (gather < 1.0 ? step(part.y, 0.5) : smoothstep(part.y * 0.7, part.y * 0.7 + 0.3, wind));
    }
    seen.xyz += place;
    vec2 way = next.xy - place.xy + seen.xy * (place.z - next.z) / -seen.z;
    // Round at its head and pointed at its tail, and never thinner than a pixel or so.
    float half1 = max(wide * size * position.y * sqrt(1.0 - pow(position.y, 8.0)), -seen.z * 0.0014);
    seen.xy += normalize(vec2(way.y, -way.x) + 1e-7) * position.x * half1 * step(0.003, bright);
  }
  gl_Position = projectionMatrix * seen;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D stir;
uniform vec3 color;
uniform float ball, reach, clock, turned, wind, up, burst, heat, gold;
varying vec2 at;
flat varying float kind;
varying float bright;
${RADIANCE}
vec2 spun(vec2 p, float turn) { return mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p; }
void main() {
  float much, fade = 1.0, cover = 0.75, far = length(at);
  if (kind > 1.5) {
    // Wisps and threads: a thin line in a faint glow of its own, brightest just behind its head.
    float side = at.x * at.x, head = at.y * at.y, end = smoothstep(1.0, 0.88, at.y);
    much = ((0.5 + 4.0 * head * head) * exp(-side * 14.0) + 0.3) * end;
    fade = bright * (1.0 - side) * (1.0 - side) * head * min(1.0, end * 2.0);
  } else if (kind > 0.5) {
    // The ball. Its veins are bent as if on a sphere, and wind around against each other.
    float r = far * 1.2, soft = fwidth(r), deep = sqrt(max(0.0, 1.0 - r * r));
    vec2 p = spun(at * 1.2 / (0.55 + deep), turned * 0.4 + (1.0 - r) * 2.0);
    vec3 slow = texture2D(stir, p * 0.17 + vec2(0.1, clock * 0.04)).rgb;
    vec3 quick = texture2D(stir, spun(p + (slow.rg - 0.5) * 1.3, -turned * 0.7) * 0.26 + vec2(0.6, clock * 0.05)).rgb;
    float wound = vein(quick.r, 7.0) * (0.3 + 2.0 * slow.g) + 0.6 * vein(quick.g, 5.0) * slow.r;
    much = 0.3 + 0.55 * r * r * r * r + wound * (1.1 + 0.5 * gold) + (4.0 + 3.0 * gold) * exp(-r * r * (6.5 - 3.0 * gold));
    // Gold light has no skin, only a blinding heart with veins around it.
    fade = smoothstep(1.0 + soft, 0.86 - soft - 0.7 * gold, r + (slow.b - 0.5) * 0.12) * up;
    cover = 1.0;
  } else {
    // The glow around it, as strong as light is at that distance.
    if (far > 1.0) discard;
    float edge = 1.0 - far * far, from = far * reach / ball, turn = atan(at.y, at.x) * 0.15915494, deep = log2(far + 0.02);
    // Streaks in it wind inwards as it charges.
    vec2 flow = textureLod(stir, vec2(turn * 2.0 + deep * 0.3 - turned * 0.02, deep * 0.16 + clock * (0.25 + 0.3 * wind)), 0.0).rg;
    much = (1.0 / (0.35 + from * from) + 0.09 * wind) * mix(1.0, flow.r * flow.r * 1.6 + 0.35, 0.4 + 0.6 * wind);
    if (burst > 0.0) {
      float rays = textureLod(stir, vec2(turn + clock * 0.02, 0.3 + clock * 0.03), 0.0).g;
      much += burst * 2.2 * rays * rays * rays / (0.4 + from * 0.3);
    }
    much *= 1.7;
    fade = edge * sqrt(edge) * up;
  }
  gl_FragColor = vec4(film(color, much), 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = max(vec3(0.0), gl_FragColor.rgb * fade + grain());
  gl_FragColor.a = min(1.0, max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)) * cover);
}`;

/** The glow, the light itself, its wisps and its threads, in the order they are drawn. */
let shape: THREE.BufferGeometry | undefined;
function lightShape(): THREE.BufferGeometry {
  if (shape) return shape;
  const position: number[] = [], part: number[] = [], index: number[] = [];
  /** Eight corners around a circle. Next to a square that leaves out pixels with nothing in them. */
  const round = (kind: number) => {
    const from = position.length / 3;
    for (let i = 0; i < 8; i++) {
      const angle = ((i + 0.5) / 4) * Math.PI;
      position.push(Math.cos(angle) * 1.0824, Math.sin(angle) * 1.0824, 0), part.push(kind, 0, 0, 0);
      if (i > 1) index.push(from, from + i - 1, from + i);
    }
  };
  const ribbon = (kind: number, a: number, b: number, c: number) => {
    for (let s = 0; s <= STEPS; s++) {
      const at = position.length / 3;
      for (const side of [-1, 1]) position.push(side, s / STEPS, 0), part.push(kind, a, b, c);
      if (s) index.push(at - 2, at - 1, at, at, at - 1, at + 1);
    }
  };
  round(0);
  for (let i = 0; i < THREADS; i++) ribbon(3, i / THREADS, (i * 0.618) % 1, (i * 0.383) % 1);
  round(1);
  for (let i = 0; i < WISPS; i++) ribbon(2, i / WISPS, (i * 0.618) % 1, (i * 0.383 + 0.2) % 1);
  shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('part', new THREE.Float32BufferAttribute(part, 4));
  shape.setIndex(index);
  return shape;
}

/** How she holds it in this frame. */
export interface Conjuring {
  /** She has a Bolt in her hand, and whether she only just casts it. */
  held: boolean;
  quick: boolean;
  /** How far it is charged, how far past that it is, and how much of it is swollen to its strongest, from 0 to 1. */
  charge: number;
  over: number;
  swell: number;
  /** How far her hand has closed round it to let it go, from 0 to 1. */
  closing: number;
  /** The burst of light as one leaves the hand, how much of that is gold, and how much of the light went with it. */
  star: number;
  gilt: number;
  recoil: number;
}

const { clamp, smoothstep } = THREE.MathUtils;

export class Conjured {
  /** Lies in her hand: x across it, y out of its back, z towards the wrist. */
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** How bright it shines on what is around it, and its colour. */
  glow = 0;
  readonly shine = new THREE.Color();
  /** How far it has come up since it was taken up. */
  private up = 0;
  /** The burst of light as it turns to gold. */
  private pop = 0;
  private gold = false;
  private readonly uniforms: Record<string, THREE.IUniform>;

  constructor() {
    const value = (value: unknown) => ({ value });
    this.uniforms = {
      stir: value(noise()), color: value(new THREE.Color()), ball: value(0.01), reach: value(0.05), behind: value(0), clock: value(0), turned: value(0), flown: value(0),
      gather: value(1), wind: value(0), fast: value(0), up: value(0), burst: value(0), heat: value(0), gold: value(0),
    };
    this.mesh = new THREE.Mesh(lightShape(), new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, premultipliedAlpha: true, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = this.mesh.visible = false;
  }

  update({ held, quick, charge, over, swell, closing, star, gilt, recoil }: Conjuring, dt: number): void {
    const { uniforms: u } = this;
    if (over >= 1 && !this.gold) this.pop = 1;
    this.gold = over >= 1;
    this.pop *= Math.exp(-dt * 7);
    this.up = clamp(this.up + (held ? dt / (quick ? SOON : COMES_UP) : -dt / GOES_OUT), 0, 1);
    this.mesh.visible = this.up > 0;
    this.glow = 0;
    if (!this.mesh.visible) return;
    const { pop } = this;
    const shown = smoothstep(this.up, held ? 0.35 : 0, 1);
    const gold = Math.max(swell, gilt);
    // It warms as an overcharge nears, then turns all at once.
    this.shine.set(COLOURS.bolt).lerp(GILDED, over < 1 ? over * 0.4 : 1).lerp(GILDED, gilt);
    u.color!.value.copy(this.shine).lerp(GOLDEN, gold);
    this.mesh.scale.setScalar(THREE.MathUtils.lerp(THREE.MathUtils.lerp(LARGER.least, LARGER.most, charge), LARGER.gold, gold));
    // Fingers that close round it press it together before it goes.
    const ball = (0.0145 + charge * 0.0195 + swell * 0.007 + pop * 0.01) * (1 - recoil * 0.75) * (1 - closing * 0.3);
    u.ball!.value = Math.max(0.001, ball * (0.35 + 0.65 * shown));
    u.reach!.value = (0.055 + charge * 0.065 + swell * 0.03 + pop * 0.045 + star * 0.11) * (0.6 + 0.4 * shown) * (1 - closing * 0.45);
    u.behind!.value = 0.12;
    u.up!.value = shown;
    u.gather!.value = held ? this.up : 1;
    u.wind!.value = charge;
    u.heat!.value = Math.max(swell, pop);
    u.fast!.value = Math.min(1, charge + u.heat!.value);
    u.burst!.value = swell * 0.5 + star * 1.6 + pop;
    u.gold!.value = gold;
    u.clock!.value = (u.clock!.value + dt) % 1000;
    u.turned!.value += dt * (2.6 + charge * 5 + u.heat!.value * 2);
    u.flown!.value = (u.flown!.value + dt * (0.7 + charge * 1.1)) % 1;
    this.glow = shown * (1 - recoil * 0.4) * (1 + pop * 0.5 + star);
  }
}
