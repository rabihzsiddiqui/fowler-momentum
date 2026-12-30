import { AdditiveBlending, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';

interface Sample {
  a: Vector3;
  b: Vector3;
  age: number;
  light: number;
}

const SMOOTH = 5;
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
  ) {
    const rows = max * SMOOTH + 1;
    this.pos = new Float32Array(rows * 6);
    this.look = new Float32Array(rows * 4);
    const g = new BufferGeometry();
    for (const [name, array, n] of [['position', this.pos, 3], ['look', this.look, 2]] as const) {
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
      vertexShader: 'attribute vec2 look; varying vec2 l; void main() { l = look; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 l; uniform vec3 color; uniform vec3 edge; uniform float power;
        void main() {
          // l.x runs across from the base to the tip, l.y is what is left of the light.
          float rim = smoothstep(0.72, 1.0, l.x);
          gl_FragColor = vec4(mix(color, edge, rim) * (0.9 + rim) * power, l.y * l.y * (0.12 + 0.88 * l.x * l.x));
          #include <colorspace_fragment>
        }`,
    });
    this.object = new Mesh(g, material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 4;
    this.object.visible = false;
  }

  /** Adds the current place of the edge, from its base to its tip. */
  add(a: Vector3, b: Vector3, light = 1): void {
    const s = this.spare.pop() ?? { a: new Vector3(), b: new Vector3(), age: 0, light: 1 };
    s.a.copy(a);
    s.b.copy(b);
    s.age = 0;
    s.light = light;
    this.samples.push(s);
    if (this.samples.length > this.max) this.spare.push(this.samples.shift()!);
  }

  /** Adds a point of a thin tail that always shows its full width to the camera. */
  tail(p: Vector3, along: Vector3, eye: Vector3, width: number, light = 1): void {
    _s.crossVectors(along, _e.subVectors(eye, p)).normalize().multiplyScalar(width);
    this.add(_a.copy(p).sub(_s), _b.copy(p).add(_s), light);
  }

  clear(): void {
    this.spare.push(...this.samples.splice(0));
    this.object.visible = false;
  }

  get empty(): boolean {
    return this.samples.length < 2;
  }

  update(dt: number): void {
    const S = this.samples;
    for (const s of S) s.age += dt;
    while (S.length && S[0].age > this.life) this.spare.push(S.shift()!);
    this.object.visible = S.length >= 2;
    if (!this.object.visible) return;
    let row = 0;
    const put = (a: Vector3, b: Vector3, light: number) => {
      a.toArray(this.pos, row * 6);
      b.toArray(this.pos, row * 6 + 3);
      this.look.set([0, light, 1, light], row * 4);
      row++;
    };
    const at = (i: number) => S[Math.min(S.length - 1, Math.max(0, i))];
    for (let i = 0; i + 1 < S.length; i++) {
      for (let k = 0; k < SMOOTH; k++) {
        const t = k / SMOOTH;
        curve(at(i - 1).a, S[i].a, S[i + 1].a, at(i + 2).a, t, _d);
        curve(at(i - 1).b, S[i].b, S[i + 1].b, at(i + 2).b, t, _e);
        const age = S[i].age + (S[i + 1].age - S[i].age) * t;
        put(_d, _e, Math.max(0, 1 - age / this.life) * (S[i].light + (S[i + 1].light - S[i].light) * t));
      }
    }
    const last = S[S.length - 1];
    put(last.a, last.b, Math.max(0, 1 - last.age / this.life) * last.light);
    const g = this.object.geometry;
    g.setDrawRange(0, (row - 1) * 6);
    g.attributes.position.needsUpdate = true;
    g.attributes.look.needsUpdate = true;
  }
}
