import { AdditiveBlending, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { C } from '../config';
import { DEG, clamp, lerp, smoothstep } from '../core/math';

/** One place of a blade on its way. Places are kept as seen from her, so that a cut stays round while she runs. */
interface Mark {
  /** Where the light begins on the blade. */
  root: Vector3;
  /** Where the blade points. */
  dir: Vector3;
  long: number;
  /** Where she was. */
  her: Vector3;
  age: number;
  light: number;
  /** Width of the line at the point (m). */
  wide: number;
  /** Way behind it, in radians the blade has turned. A metre of the hand counts as one, too. */
  way: number;
}

/** A place on the smooth arc, in the world. */
export interface Row {
  root: Vector3;
  tip: Vector3;
  life: number;
  light: number;
  wide: number;
}

/** Between two rows (rad). */
const STEP = 3.2 * DEG;
const MOST_ROWS = 420;
const MOST_MARKS = 260;
/** Marks are kept for a while after they have faded: the arc before them still leans on them. */
const KEEP = 0.12;
const COLS = 6;
/** The way of her hand is rounded off this much more than the direction of the blade. */
const HAND = 2;
/** The end of a swing that is over fades within this much of its way (rad), and it takes this long (s). */
const TIP = 40 * DEG;
const CLOSING = 0.07;

const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _d = new Vector3();
const _w = new Vector3();

/** The light grows out of the edge, instead of starting with a hard line on it. */
const fresh = (age: number) => 0.35 + 0.65 * smoothstep(0, 0.012, age);

/**
 * One swing. A blade in a hand never flies a clean curve: the arm works, the wrist turns, the hips drop, and every picture
 * adds a little of its own. Drawn as it is, that is a wobbly line. So the light shows the arc behind it: each place is the
 * middle of everything the blade did around it, weighed by the way it went and not by time, so that slow corners do not
 * count more than the fast cut. Hand and direction are smoothed on their own, which keeps the arc as wide as the blade is long.
 */
export class Stroke {
  readonly marks: Mark[] = [];
  /** No more places come. */
  over = false;
  /** How much more it is rounded off than a cut. A flourish has no line of its own to keep to. */
  loose = 1;
  /** The first mark that counts for the row being drawn. */
  private near = 0;
  /** 0 to 1 since then. */
  private closed = 0;

  add(root: Vector3, tip: Vector3, her: Vector3, light: number, age: number, wide: number): void {
    const { marks } = this;
    const m: Mark = { root: root.clone().sub(her), dir: tip.clone().sub(root), long: 0, her: her.clone(), age, light, wide, way: 0 };
    m.long = m.dir.length();
    if (m.long > 1e-4) m.dir.divideScalar(m.long);
    const last = marks[marks.length - 1];
    if (last) m.way = last.way + m.root.distanceTo(last.root) + (m.long > 1e-4 ? last.dir.angleTo(m.dir) : 0);
    marks.push(m);
    if (marks.length > MOST_MARKS) marks.shift();
  }

  /** Lets it fade. False when nothing is left. */
  grow(dt: number, life: number): boolean {
    for (const m of this.marks) m.age += dt;
    if (this.over) this.closed = Math.min(1, this.closed + dt / CLOSING);
    while (this.marks.length && this.marks[0].age > life + KEEP) this.marks.shift();
    const last = this.marks[this.marks.length - 1];
    return last !== undefined && last.age <= life;
  }

  /** The arc at one point of its way. It always ends exactly on the blade. */
  private at(way: number, sigma: number, her: Vector3, life: number, out: Row): number {
    const { marks } = this;
    const n = marks.length;
    const last = marks[n - 1];
    const root = _a.set(0, 0, 0);
    const dir = _b.set(0, 0, 0);
    const then = _c.set(0, 0, 0);
    let [sum, all, long, age, light, wide] = [0, 0, 0, 0, 0, 0];
    const reach = 3 * sigma * HAND;
    /** Past the blade the way goes on as its mirror image, so the arc ends where the blade is. Its beginning is free, and loses the last hook of the wind-up. */
    const take = (m: Mark, share: number, off: number, end: Mark | null) => {
      const far = (0.5 * off * off) / (sigma * sigma);
      // Her hand, which moves less, over a longer way
      const h = share * Math.exp(-far / (HAND * HAND));
      root.addScaledVector(m.root, end ? -h : h);
      then.addScaledVector(m.her, end ? -h : h);
      if (end) {
        root.addScaledVector(end.root, 2 * h);
        then.addScaledVector(end.her, 2 * h);
      }
      all += h;
      const w = share * Math.exp(-far);
      const s = end ? -w : w;
      dir.addScaledVector(m.dir, s);
      if (end) dir.addScaledVector(end.dir, 2 * w);
      sum += w;
      long += w * m.long;
      age += s * m.age + (end ? 2 * w * end.age : 0);
      light += w * m.light;
      wide += w * m.wide;
    };
    const share = (i: number) => 0.5 * ((i > 0 ? marks[i].way - marks[i - 1].way : 0) + (i < n - 1 ? marks[i + 1].way - marks[i].way : 0)) + 1e-6;
    while (this.near < n - 1 && marks[this.near].way < way - reach) this.near++;
    for (let i = this.near; i < n && marks[i].way < way + reach; i++) take(marks[i], share(i), marks[i].way - way, null);
    for (let i = n - 2; i >= 0; i--) {
      const ahead = 2 * last.way - marks[i].way - way;
      if (ahead >= reach) break;
      take(marks[i], share(i), ahead, last);
    }
    const k = 1 / Math.max(sum, 1e-12);
    const { carry } = C.trails;
    const j = 1 / Math.max(all, 1e-12);
    out.root.copy(root).multiplyScalar(j).addScaledVector(her, carry).addScaledVector(then, j * (1 - carry));
    out.tip.copy(dir).normalize().multiplyScalar(long * k).add(out.root);
    out.life = clamp(1 - (age * k) / life, 0, 1);
    out.light = light * k;
    out.wide = wide * k;
    return age * k;
  }

  /** The whole arc from its oldest place to the blade. `her` is where she is now. Returns how many rows it wrote. */
  arc(her: Vector3, life: number, rows: Row[], from: number): number {
    const { marks } = this;
    if (marks.length < 2) return 0;
    const [first, last] = [marks[0], marks[marks.length - 1]];
    const all = last.way - first.way;
    if (all < 0.02 || !marks.some((m) => m.light > 0.01)) return 0;
    // At the very beginning there is not enough of an arc to lean on.
    const sigma = Math.max(1e-3, Math.min(C.trails.smooth * this.loose * DEG, all / 3));
    let n = 0;
    this.near = 0;
    // The rows stay at the same places of the way, whatever comes and goes at its ends.
    for (let way = Math.ceil(first.way / STEP) * STEP; ; way += STEP) {
      const end = way > last.way - 0.35 * STEP;
      const row = rows[from + n];
      if (!row) break;
      const age = this.at(end ? last.way : way, sigma, her, life, row);
      if (age <= life) {
        row.light *= fresh(age) * lerp(1, smoothstep(0, TIP, last.way - way), this.closed);
        n++;
      }
      if (end) break;
    }
    return n;
  }
}

const VERTEX = `attribute vec4 look; centroid varying vec4 l; void main() { l = look; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
/** A crescent: as wide as the blade in front, and drawn together towards its outer edge where it fades. */
const BAND = `
  centroid varying vec4 l; uniform vec3 color; uniform vec3 edge; uniform float power;
  void main() {
    float life = clamp(l.y, 0.0, 1.0); float light = clamp(l.z, 0.0, 1.0);
    float width = mix(0.12, 1.0, pow(life, 0.65)) * mix(0.35, 1.0, smoothstep(0.0, 0.55, light));
    float e = (1.0 - clamp(l.x, 0.0, 1.0)) / width;
    float body = max(0.0, 1.0 - e);
    float outer = smoothstep(0.0, 0.012, e);
    float grain = 0.92 + 0.08 * sin(e * 23.0 + 1.7 * sin(e * 7.0));
    float core = smoothstep(0.2, 0.03, e) * outer;
    float shine = (pow(body, 1.4) * 0.72 * grain + 0.5 * core) * outer * smoothstep(0.0, 0.3, life) * (0.35 + 0.65 * life);
    gl_FragColor = vec4(mix(color, edge, core * (0.45 + 0.55 * life)) * (0.8 + core) * power, clamp(shine * light, 0.0, 1.0));
    #include <colorspace_fragment>
  }`;
/** The outer edge itself: a line that keeps its width when the arc is seen from the side. */
const LINE = `
  centroid varying vec4 l; uniform vec3 color; uniform vec3 edge; uniform float power;
  void main() {
    float life = clamp(l.y, 0.0, 1.0);
    float body = max(0.0, 1.0 - abs(2.0 * clamp(l.x, 0.0, 1.0) - 1.0));
    float core = body * body * life;
    float shine = body * (0.35 + 0.65 * body) * smoothstep(0.0, 0.3, life) * (0.35 + 0.65 * life);
    gl_FragColor = vec4(mix(color, edge, core) * (0.8 + core) * power, clamp(shine * l.z, 0.0, 1.0));
    #include <colorspace_fragment>
  }`;

/** Rows of light, `cols` strips wide. */
class Strip {
  readonly object: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly pos: Float32Array;
  private readonly look: Float32Array;
  private row = 0;

  constructor(private readonly cols: number, color: number, edge: number, fragmentShader: string) {
    const rows = MOST_ROWS;
    const n = cols + 1;
    this.pos = new Float32Array(rows * n * 3);
    this.look = new Float32Array(rows * n * 4);
    const g = new BufferGeometry();
    for (const [name, array, size] of [['position', this.pos, 3], ['look', this.look, 4]] as const) {
      const a = new Float32BufferAttribute(array, size);
      a.array = array;
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    const index: number[] = [];
    for (let i = 0; i + 1 < rows; i++) for (let k = i * n; k < i * n + cols; k++) index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n);
    g.setIndex(index);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { color: { value: new Color(color) }, edge: { value: new Color(edge) }, power: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader,
    });
    this.object = new Mesh(g, material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 4;
    this.object.visible = false;
  }

  begin(): void {
    this.row = 0;
  }

  put(a: Vector3, b: Vector3, life: number, light: number): void {
    if (this.row >= MOST_ROWS) return;
    for (let c = 0; c <= this.cols; c++) {
      const i = this.row * (this.cols + 1) + c;
      const x = c / this.cols;
      this.pos[i * 3] = a.x + (b.x - a.x) * x;
      this.pos[i * 3 + 1] = a.y + (b.y - a.y) * x;
      this.pos[i * 3 + 2] = a.z + (b.z - a.z) * x;
      this.look[i * 4] = x;
      this.look[i * 4 + 1] = life;
      this.look[i * 4 + 2] = light;
    }
    this.row++;
  }

  end(): void {
    const g = this.object.geometry;
    this.object.visible = this.row > 1;
    if (!this.object.visible) return;
    g.setDrawRange(0, (this.row - 1) * this.cols * 6);
    g.attributes.position.needsUpdate = true;
    g.attributes.look.needsUpdate = true;
  }
}

/** The light a blade, a fist or a foot leaves in the air. */
export class Slash {
  readonly object = new Group();
  private readonly strokes: Stroke[] = [];
  private readonly rows: Row[] = Array.from({ length: MOST_ROWS }, () => ({ root: new Vector3(), tip: new Vector3(), life: 0, light: 0, wide: 0 }));
  private readonly band: Strip | null;
  private readonly line: Strip;
  private parted = true;
  private loose = 1;

  constructor(color: number, edge: number, public life: number, blade: boolean) {
    this.band = blade ? new Strip(COLS, color, edge, BAND) : null;
    this.line = new Strip(2, color, edge, LINE);
    if (this.band) this.object.add(this.band.object);
    this.object.add(this.line.object);
  }

  set power(to: number) {
    for (const s of [this.band, this.line]) if (s) s.object.material.uniforms.power.value = to;
  }

  /** What comes next belongs to another swing. */
  cut(loose = 1): void {
    this.parted = true;
    this.loose = loose;
    for (const s of this.strokes) s.over = true;
  }

  add(root: Vector3, tip: Vector3, her: Vector3, light: number, age: number, wide: number): void {
    if (this.parted) {
      const s = new Stroke();
      s.loose = this.loose;
      this.strokes.push(s);
    }
    // A swing begins in the dark, so it has no hard end.
    this.strokes[this.strokes.length - 1].add(root, tip, her, this.parted ? 0 : light, age, wide);
    this.parted = false;
  }

  clear(): void {
    this.strokes.length = 0;
    this.parted = true;
  }

  get empty(): boolean {
    return this.strokes.length === 0;
  }

  age(dt: number): void {
    const { strokes } = this;
    for (let i = strokes.length - 1; i >= 0; i--) {
      if (strokes[i].grow(dt, this.life)) continue;
      if (i === strokes.length - 1) this.parted = true;
      strokes.splice(i, 1);
    }
  }

  /** `her` is where she is now. */
  draw(her: Vector3, eye: Vector3): void {
    const { rows, band, line } = this;
    band?.begin();
    line.begin();
    for (const s of this.strokes) {
      const n = s.arc(her, this.life, rows, 0);
      if (n < 2) continue;
      for (let i = 0; i < n; i++) {
        const r = rows[i];
        // Dark at both ends, so nothing joins two swings.
        if (i === 0) band?.put(r.root, r.tip, 0, 0);
        band?.put(r.root, r.tip, r.life, r.light);
        if (i === n - 1) band?.put(r.root, r.tip, 0, 0);

        _d.subVectors(rows[Math.min(n - 1, i + 1)].tip, rows[Math.max(0, i - 1)].tip);
        _w.crossVectors(_d, _a.subVectors(eye, r.tip));
        const far = _a.length();
        if (_w.lengthSq() < 1e-12) _w.set(0, 1, 0);
        const wide = Math.max(r.wide, 0.0016 * far) * lerp(0.25, 1, r.life);
        _w.normalize().multiplyScalar(wide);
        // It lies on the edge of the band, not beside it.
        _b.copy(r.tip);
        if (band) _b.addScaledVector(_c.subVectors(r.root, r.tip).normalize(), 0.6 * wide);
        _a.copy(_b).sub(_w);
        _b.add(_w);
        if (i === 0) line.put(_a, _b, 0, 0);
        line.put(_a, _b, r.life, r.light);
        if (i === n - 1) line.put(_a, _b, 0, 0);
      }
    }
    band?.end();
    line.end();
  }
}
