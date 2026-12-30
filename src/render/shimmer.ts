import { type PerspectiveCamera, Vector3, Vector4 } from 'three';
import { C } from '../config';
import type { Lamp } from '../level/builder';

/*
 * Hot air bends the light that passes through it, so whatever is behind a fire wavers, and a blast sends a wave through the
 * picture. The last step of the picture looks up every pixel a little out of place around a few hot spots.
 */

/** The most hot places at once. */
const MOST = 8;
/** Metres from the eye where the wavering is too small to see. */
const FARTHEST = 26;
/** Fires waver this wide and high (m), and things look out of place by this much (m). */
const FIRE = { wide: 0.42, high: 0.85, much: 0.022 };

interface Blast {
  at: Vector3;
  radius: number;
  seconds: number;
  age: number;
}

const _v = new Vector3();

export class Shimmer {
  /** Where on the screen, counted in heights of it, and how far it reaches sideways and up. */
  readonly spots = Array.from({ length: MOST }, () => new Vector4());
  /** How far things waver, how strong the wave of a blast is and how far out it is by now, and how far away all of it is (m). */
  readonly forms = Array.from({ length: MOST }, () => new Vector4());
  count = 0;
  seconds = 0;
  private blasts: Blast[] = [];
  private asked: { at: Vector3; wide: number; high: number; much: number }[] = [];

  clear(): void {
    this.blasts.length = 0;
  }

  /** Hot air around something, for this one frame. */
  warm(at: Vector3, size: number, much: number): void {
    this.asked.push({ at: at.clone(), wide: size, high: size, much });
  }

  blast(at: Vector3, radius: number, seconds: number): void {
    this.blasts.push({ at: at.clone(), radius, seconds, age: 0 });
  }

  /** Call once a frame, right before the picture is drawn. */
  update(camera: PerspectiveCamera, lamps: readonly Lamp[], dt: number): void {
    this.count = 0;
    this.seconds = (this.seconds + dt) % 1000;
    const asked = this.asked;
    this.asked = [];
    for (const b of this.blasts) b.age += dt;
    this.blasts = this.blasts.filter((b) => b.age < b.seconds);
    if (!C.shading.full || C.shading.shimmer <= 0) return;
    // Blasts and spells matter more than the fires that always burn.
    for (const b of this.blasts) {
      const out = b.age / b.seconds;
      const size = b.radius * (0.35 + 0.95 * out);
      this.put(camera, b.at, size, size, b.radius * 0.03 * (1 - out), b.radius * 0.13 * (1 - out) ** 1.5);
    }
    for (const a of asked) this.put(camera, a.at, a.wide, a.high, a.much, 0);
    const eye = _v.setFromMatrixPosition(camera.matrixWorld).clone();
    const fires = lamps.filter((l) => l.kind === 'brazier' && l.at.distanceTo(eye) < FARTHEST).sort((a, b) => a.at.distanceToSquared(eye) - b.at.distanceToSquared(eye));
    for (const l of fires) this.put(camera, _p.copy(l.at).setY(l.at.y + 0.75), FIRE.wide, FIRE.high, FIRE.much, 0);
  }

  private put(camera: PerspectiveCamera, at: Vector3, wide: number, high: number, much: number, wave: number): void {
    if (this.count >= MOST) return;
    const far = -_v.copy(at).applyMatrix4(camera.matrixWorldInverse).z;
    if (far < 0.4) return;
    // Heights of the screen that a metre takes up there.
    const scale = camera.projectionMatrix.elements[5] / far / 2;
    _v.applyMatrix4(camera.projectionMatrix);
    const [x, y] = [(_v.x * 0.5 + 0.5) * camera.aspect, _v.y * 0.5 + 0.5];
    const [w, h] = [Math.min(1, wide * scale), Math.min(1, high * scale)];
    if (x + w < 0 || y + h < 0 || x - w > camera.aspect || y - h > 1) return;
    const push = (metres: number) => Math.min(0.03, metres * scale * C.shading.shimmer);
    // Less than half a pixel is not worth the work.
    if (Math.max(push(much), push(wave)) < 0.0005) return;
    this.spots[this.count].set(x, y, w, h);
    this.forms[this.count].set(push(much), push(wave), 0.8, far - Math.min(wide, far * 0.5));
    this.count++;
  }
}

const _p = new Vector3();

/** GLSL: how far out of place the pixel at `p` looks. Things in front of the hot air stay where they are. */
export const HOT = /* glsl */ `
uniform vec4 hotSpots[${MOST}], hotForms[${MOST}];
uniform int hotCount;
uniform float hotTime, aspect;
uniform highp sampler2D deep;
/** Two numbers of the projection, to turn depth into metres. */
uniform vec2 lens;
float metres(vec2 q) { return lens.y / (texture2D(deep, q).r * 2.0 - 1.0 + lens.x); }
vec2 shimmer(vec2 q) {
  vec2 off = vec2(0.0);
  float nearest = 1e6;
  for (int i = 0; i < hotCount; i++) {
    vec4 s = hotSpots[i], f = hotForms[i];
    vec2 k = (q * vec2(aspect, 1.0) - s.xy) / s.zw;
    float r = length(k);
    if (r >= 1.0) continue;
    // The waves are as large as the fire is wide, and rise.
    vec2 g = k * vec2(1.0, s.w / s.z) * 3.1 + float(i) * 2.7;
    float t = hotTime * 5.0;
    vec2 wave = vec2(sin(g.y * 2.3 - t * 1.7 + sin(g.x * 2.9 + t * 0.6)) + 0.6 * sin(g.y * 4.9 - t * 2.9 + g.x * 2.0), 0.7 * sin(g.x * 3.7 + g.y * 1.9 - t * 2.1));
    off += wave * 0.6 * f.x * (1.0 - r * r) * (1.0 - r * r);
    off -= k / max(r, 0.01) * f.y * smoothstep(0.2, 0.0, abs(r - f.z));
    nearest = min(nearest, f.w);
  }
  if (nearest > 1e5 || metres(q) < nearest) return vec2(0.0);
  off.x /= aspect;
  return metres(q + off) < nearest ? vec2(0.0) : off;
}`;
