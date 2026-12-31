import { AdditiveBlending, BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, NormalBlending, Points, ShaderMaterial, Vector3 } from 'three';

const _c = new Color();
const _v = new Vector3();

export interface Spray {
  count: number;
  /** Speed along `dir`, and how far single sparks stray from it. */
  speed: number;
  spread: number;
  color: number;
  /** Second color, mixed in at random. */
  color2?: number;
  size: number;
  life: number;
  gravity?: number;
  drag?: number;
  /** Starts this far from the point at most. */
  radius?: number;
  /** Goes along with this place, such as the point of a blade. It has to be kept up to date. */
  on?: Vector3;
}

/** A pool of small diamond-shaped lights, or of soft dust when `glow` is off. */
export class Sparks {
  readonly object: Points<BufferGeometry, ShaderMaterial>;
  private readonly pos: Float32Array;
  private readonly tint: Float32Array;
  private readonly look: Float32Array;
  private readonly vel: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly size: Float32Array;
  private readonly gravity: Float32Array;
  private readonly drag: Float32Array;
  /** What each spark goes along with, and where that was in the last picture. */
  private readonly on: (Vector3 | null)[];
  private readonly was: Float32Array;
  private next = 0;
  private alive = 0;
  /** Drawn once while still empty, so that its shader is there before it is needed. */
  private drawn = false;

  constructor(
    private readonly max: number,
    glow: boolean,
  ) {
    const make = (n: number) => new Float32Array(max * n);
    this.pos = make(3);
    this.tint = make(3);
    this.look = make(2);
    this.vel = make(3);
    this.age = make(1).fill(9);
    this.life = make(1).fill(1);
    this.size = make(1);
    this.gravity = make(1);
    this.drag = make(1);
    this.on = new Array<Vector3 | null>(max).fill(null);
    this.was = make(3);
    const g = new BufferGeometry();
    for (const [name, array, n] of [['position', this.pos, 3], ['tint', this.tint, 3], ['look', this.look, 2]] as const) {
      const a = new Float32BufferAttribute(array, n);
      a.array = array;
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: glow ? AdditiveBlending : NormalBlending,
      uniforms: { scale: { value: 600 } },
      vertexShader: `
        attribute vec3 tint; attribute vec2 look; uniform float scale;
        varying vec3 c; varying float a;
        void main() {
          c = tint; a = look.y;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
          gl_PointSize = look.y > 0.0 ? min(260.0, look.x * scale / max(0.1, -p.z)) : 0.0;
        }`,
      fragmentShader: glow
        ? `
        varying vec3 c; varying float a;
        void main() {
          vec2 p = abs(gl_PointCoord * 2.0 - 1.0);
          float d = p.x * 1.35 + p.y;
          float core = smoothstep(0.55, 0.0, d);
          gl_FragColor = vec4(mix(c, vec3(1.0), core * 0.7) * 1.5, smoothstep(1.0, 0.1, d) * a);
          #include <colorspace_fragment>
        }`
        : `
        varying vec3 c; varying float a;
        void main() {
          float d = length(gl_PointCoord * 2.0 - 1.0);
          gl_FragColor = vec4(c, smoothstep(1.0, 0.15, d) * a * 0.5);
          #include <colorspace_fragment>
        }`,
    });
    this.object = new Points(g, material);
    this.object.frustumCulled = false;
    this.object.renderOrder = glow ? 5 : 4;
  }

  /** With `on` its speed is meant as seen from there, and it is carried along. */
  emit(p: Vector3, v: Vector3, color: number, size: number, life: number, gravity = 0, drag = 0, on: Vector3 | null = null): void {
    const i = this.next;
    this.next = (i + 1) % this.max;
    p.toArray(this.pos, i * 3);
    v.toArray(this.vel, i * 3);
    _c.set(color).toArray(this.tint, i * 3);
    this.size[i] = size;
    this.age[i] = 0;
    this.life[i] = life;
    this.gravity[i] = gravity;
    this.drag[i] = drag;
    this.on[i] = on;
    on?.toArray(this.was, i * 3);
  }

  spray(p: Vector3, dir: Vector3, s: Spray): void {
    const at = new Vector3();
    for (let i = 0; i < s.count; i++) {
      _v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      at.copy(p).addScaledVector(_v, (s.radius ?? 0) * Math.random());
      _v.multiplyScalar(s.spread * (0.3 + 0.7 * Math.random())).addScaledVector(dir, s.speed * (0.35 + 0.65 * Math.random()));
      this.emit(at, _v, s.color2 !== undefined && Math.random() < 0.45 ? s.color2 : s.color, s.size * (0.5 + 0.7 * Math.random()), s.life * (0.45 + 0.55 * Math.random()), s.gravity ?? 0, s.drag ?? 2.5, s.on);
    }
  }

  clear(): void {
    this.age.fill(9);
    this.life.fill(1);
  }

  /** `scale` turns metres at a distance of one metre into pixels. */
  update(dt: number, scale: number): void {
    this.object.material.uniforms.scale.value = scale;
    let alive = 0;
    for (let i = 0; i < this.max; i++) {
      const t = (this.age[i] += dt) / this.life[i];
      if (t >= 1) {
        this.look[i * 2 + 1] = 0;
        continue;
      }
      alive++;
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.gravity[i] * dt;
      this.vel[i * 3 + 2] *= k;
      for (let n = 0; n < 3; n++) this.pos[i * 3 + n] += this.vel[i * 3 + n] * dt;
      const on = this.on[i];
      if (on) {
        this.pos[i * 3] += on.x - this.was[i * 3];
        this.pos[i * 3 + 1] += on.y - this.was[i * 3 + 1];
        this.pos[i * 3 + 2] += on.z - this.was[i * 3 + 2];
        on.toArray(this.was, i * 3);
      }
      this.look[i * 2] = this.size[i] * (1 - 0.45 * t);
      this.look[i * 2 + 1] = 1 - t * t;
    }
    this.object.visible = alive > 0 || !this.drawn;
    this.drawn = true;
    if (alive || this.alive) for (const n of ['position', 'tint', 'look']) this.object.geometry.attributes[n].needsUpdate = true;
    this.alive = alive;
  }
}
