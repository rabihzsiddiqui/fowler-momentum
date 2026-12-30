import { AdditiveBlending, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';
import { clamp } from '../core/math';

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
    core = smoothstep(0.66, 0.9, x) * outer * life * l.z;
    shine = pow(life, 1.1) * inner * outer * streak * (0.14 + 0.86 * x * x);`,
  tail: `
    float off = abs(2.0 * x - 1.0) / max(0.02, sqrt(life));
    float body = max(0.0, 1.0 - off);
    core = body * body * life;
    shine = life * body * (0.35 + 0.65 * body);`,
};

/** Pieces the curve between two samples is drawn with. */
const SMOOTH = 4;
const _d = new Vector3();
const _e = new Vector3();
const _s = new Vector3();
const _a = new Vector3();
const _b = new Vector3();

/** Smooth curve through four points. */
function curve(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number, out: Vector3): Vector3 {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (k: 'x' | 'y' | 'z') => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
  return out.set(f('x'), f('y'), f('z'));
}

/** A band of light behind something fast: the sweep of a blade, or the tail of a spell. */
export class Ribbon {
  readonly object: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly samples: Sample[] = [];
  private readonly spare: Sample[] = [];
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
    this.pos = new Float32Array(rows * 6);
    this.look = new Float32Array(rows * 6);
    const g = new BufferGeometry();
    for (const [name, array, n] of [['position', this.pos, 3], ['look', this.look, 3]] as const) {
      const a = new Float32BufferAttribute(array, n);
      a.array = array;
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    const index: number[] = [];
    for (let i = 0; i + 1 < rows; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(index);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { color: { value: new Color(color) }, edge: { value: new Color(edge) }, power: { value: 1 } },
      vertexShader: 'attribute vec3 look; varying vec3 l; void main() { l = look; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec3 l; uniform vec3 color; uniform vec3 edge; uniform float power;
        void main() {
          // Across from the base to the tip, what is left of its life, and how bright it was.
          float x = l.x; float life = l.y; float core; float shine;
          ${LOOK[shape]}
          gl_FragColor = vec4(mix(color, edge, core) * (0.8 + core) * power, clamp(shine * l.z, 0.0, 1.0));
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
    const put = (a: Vector3, b: Vector3, life: number, light: number) => {
      a.toArray(this.pos, row * 6);
      b.toArray(this.pos, row * 6 + 3);
      this.look.set([0, life, light, 1, life, light], row * 6);
      row++;
    };
    const at = (i: number) => S[Math.min(S.length - 1, Math.max(0, i))];
    for (let i = 0; i + 1 < S.length; i++) {
      for (let k = 0; k < SMOOTH; k++) {
        const t = k / SMOOTH;
        curve(at(i - 1).a, S[i].a, S[i + 1].a, at(i + 2).a, t, _d);
        curve(at(i - 1).b, S[i].b, S[i + 1].b, at(i + 2).b, t, _e);
        const age = S[i].age + (S[i + 1].age - S[i].age) * t;
        put(_d, _e, clamp(1 - age / this.life, 0, 1), S[i].light + (S[i + 1].light - S[i].light) * t);
      }
    }
    const last = S[S.length - 1];
    put(last.a, last.b, clamp(1 - last.age / this.life, 0, 1), last.light);
    const g = this.object.geometry;
    g.setDrawRange(0, (row - 1) * 6);
    g.attributes.position.needsUpdate = true;
    g.attributes.look.needsUpdate = true;
  }
}
