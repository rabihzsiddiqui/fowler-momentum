import { AdditiveBlending, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';
import { clamp, smoothstep } from '../core/math';

interface Sample {
  a: Vector3;
  b: Vector3;
  age: number;
  light: number;
}

/** `blade`: brightest along its outer edge, and worn away from the inside. `tail`: a core of light that gets thinner. */
export type RibbonShape = 'blade' | 'tail';

const LOOK: Record<RibbonShape, string> = {
  blade: `
    float gone = 1.0 - life;
    float inner = smoothstep(gone - 0.12, gone * 0.86 + 0.42, x);
    float outer = 1.0 - smoothstep(0.88, 1.0, x);
    float streak = 0.84 + 0.16 * sin(x * 41.0 + sin(x * 17.0) * 2.6);
    core = smoothstep(0.66, 0.9, x) * outer * life * light;
    shine = pow(life, 1.1) * inner * outer * streak * (0.14 + 0.86 * x * x);`,
  tail: `
    float off = abs(2.0 * x - 1.0) / max(0.02, sqrt(life));
    float body = max(0.0, 1.0 - off);
    core = body * body * life;
    shine = life * body * (0.35 + 0.65 * body);`,
};

/** The light grows out of the edge, instead of starting with a hard line on it. */
const fresh = (age: number) => 0.3 + 0.7 * smoothstep(0, 0.014, age);

/** Pieces the curve between two samples is drawn with. */
const SMOOTH = 4;
/** Strips from the base to the tip. */
const COLS = 5;
const THIN = 0.015 ** 2;
const _p = new Vector3();
const _o = new Vector3();
const _d = new Vector3();
const _e = new Vector3();
const _s = new Vector3();
const _a = new Vector3();
const _b = new Vector3();

/** Smooth curve through the second and third of four points, each with the moment it was reached. It never folds back when they lie unevenly. */
function curve(p: readonly Vector3[], T: readonly number[], u: number, out: Vector3): Vector3 {
  const h = T[2] - T[1];
  if (h < 1e-6) return out.lerpVectors(p[1], p[2], u);
  const u2 = u * u;
  const u3 = u2 * u;
  const [a, b, c, d] = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, 3 * u2 - 2 * u3, u3 - u2];
  const [before, after] = [h / Math.max(h, T[2] - T[0]), h / Math.max(h, T[3] - T[1])];
  const f = (k: 'x' | 'y' | 'z') => a * p[1][k] + b * (p[2][k] - p[0][k]) * before + c * p[2][k] + d * (p[3][k] - p[1][k]) * after;
  return out.set(f('x'), f('y'), f('z'));
}

/** A band of light behind something fast: the sweep of a blade, or the tail of a spell. */
export class Ribbon {
  readonly object: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly samples: Sample[] = [];
  private readonly spare: Sample[] = [];
  private parted = false;
  private readonly pos: Float32Array;
  private readonly look: Float32Array;

  constructor(
    color: number,
    edge: number,
    /** Seconds until a piece has faded. */
    public life = 0.14,
    private readonly max = 22,
    shape: RibbonShape = 'tail',
  ) {
    const rows = max * SMOOTH + 1;
    this.pos = new Float32Array(rows * (COLS + 1) * 3);
    this.look = new Float32Array(rows * (COLS + 1) * 3);
    const g = new BufferGeometry();
    for (const [name, array, n] of [['position', this.pos, 3], ['look', this.look, 3]] as const) {
      const a = new Float32BufferAttribute(array, n);
      a.array = array;
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    const index: number[] = [];
    const n = COLS + 1;
    // Both halves of a piece end with the same corner. That corner says for the whole piece where across the band it is, and its life and light.
    for (let i = 0; i + 1 < rows; i++) for (let k = i * n; k < i * n + COLS; k++) index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n);
    g.setIndex(index);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { color: { value: new Color(color) }, edge: { value: new Color(edge) }, power: { value: 1 } },
      vertexShader: 'attribute vec3 look; varying float across; flat varying vec3 l; void main() { across = look.x; l = look; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying float across; flat varying vec3 l; uniform vec3 color; uniform vec3 edge; uniform float power;
        void main() {
          // Across from the base to the tip, what is left of its life, and how bright it was. Seen from the side a piece is
          // thinner than a pixel, and what is read next to it means nothing: without its limits it would sparkle.
          float x = clamp(across, l.x, l.x + ${(1 / COLS).toFixed(4)}); float life = l.y; float light = l.z; float core; float shine;
          ${LOOK[shape]}
          gl_FragColor = vec4(mix(color, edge, core) * (0.8 + core) * power, clamp(shine * light, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
    });
    this.object = new Mesh(g, material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 4;
    this.object.visible = false;
  }

  /** Adds a place of the edge, from its base to its tip. `age` is how long ago it was there. */
  add(a: Vector3, b: Vector3, light = 1, age = 0): void {
    // The first place of a new swing is dark, so nothing joins it to the last one.
    if (this.parted) (this.parted = false), this.add(a, b, 0, age);
    const s = this.spare.pop() ?? { a: new Vector3(), b: new Vector3(), age: 0, light: 1 };
    s.a.copy(a);
    s.b.copy(b);
    s.age = age;
    s.light = light;
    this.samples.push(s);
    if (this.samples.length > this.max) this.spare.push(this.samples.shift()!);
  }

  /** What comes next belongs to another swing: no light in between. */
  cut(): void {
    const last = this.samples[this.samples.length - 1];
    if (last) last.light = 0;
    this.parted = true;
  }

  /** Adds a point of a thin tail that always shows its full width to the camera. */
  tail(p: Vector3, along: Vector3, eye: Vector3, width: number, light = 1, age = 0): void {
    _s.crossVectors(along, _e.subVectors(eye, p)).normalize().multiplyScalar(width);
    this.add(_a.copy(p).sub(_s), _b.copy(p).add(_s), light, age);
  }

  clear(): void {
    this.spare.push(...this.samples.splice(0));
    this.object.visible = false;
  }

  get empty(): boolean {
    return this.samples.length < 2;
  }

  /** Lets the light fade. */
  age(dt: number): void {
    const S = this.samples;
    for (const s of S) s.age += dt;
    while (S.length && S[0].age > this.life) this.spare.push(S.shift()!);
  }

  update(dt: number): void {
    this.age(dt);
    this.draw();
  }

  draw(): void {
    const S = this.samples;
    this.object.visible = S.length >= 2;
    if (!this.object.visible) return;
    let row = 0;
    const put = (a: Vector3, b: Vector3, life: number, light: number, always = false) => {
      // Slivers thinner than this sparkle.
      if (row > 0 && !always && a.distanceToSquared(_p) < THIN && b.distanceToSquared(_o) < THIN) return;
      _p.copy(a);
      _o.copy(b);
      for (let c = 0; c <= COLS; c++) {
        const k = (row * (COLS + 1) + c) * 3;
        const x = c / COLS;
        this.pos[k] = a.x + (b.x - a.x) * x;
        this.pos[k + 1] = a.y + (b.y - a.y) * x;
        this.pos[k + 2] = a.z + (b.z - a.z) * x;
        this.look[k] = x;
        this.look[k + 1] = life;
        this.look[k + 2] = light;
      }
      row++;
    };
    const at = (i: number) => S[Math.min(S.length - 1, Math.max(0, i))];
    for (let i = 0; i + 1 < S.length; i++) {
      const four = [at(i - 1), S[i], S[i + 1], at(i + 2)];
      const times = four.map((s) => -s.age);
      for (let k = 0; k < SMOOTH; k++) {
        const t = k / SMOOTH;
        curve(four.map((s) => s.a), times, t, _d);
        curve(four.map((s) => s.b), times, t, _e);
        const age = S[i].age + (S[i + 1].age - S[i].age) * t;
        put(_d, _e, clamp(1 - age / this.life, 0, 1), (S[i].light + (S[i + 1].light - S[i].light) * t) * fresh(age));
      }
    }
    const last = S[S.length - 1];
    put(last.a, last.b, clamp(1 - last.age / this.life, 0, 1), last.light * fresh(last.age), true);
    const g = this.object.geometry;
    g.setDrawRange(0, (row - 1) * COLS * 6);
    g.attributes.position.needsUpdate = true;
    g.attributes.look.needsUpdate = true;
  }
}
