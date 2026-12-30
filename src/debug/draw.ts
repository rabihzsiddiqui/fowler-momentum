import { BufferGeometry, Color, Float32BufferAttribute, LineBasicMaterial, LineSegments, Vector3 } from 'three';

const MAX = 4096;
const _a = new Vector3();
const _b = new Vector3();
const _c = new Color();

/** Immediate mode lines, drawn over everything. Fill it every frame, it empties itself. */
export class DebugDraw {
  readonly object: LineSegments;
  private readonly pos = new Float32BufferAttribute(new Float32Array(MAX * 3), 3);
  private readonly col = new Float32BufferAttribute(new Float32Array(MAX * 3), 3);
  private n = 0;

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    this.object = new LineSegments(g, new LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, fog: false }));
    this.object.frustumCulled = false;
    this.object.renderOrder = 10;
  }

  line(a: Vector3, b: Vector3, color: number): void {
    if (this.n + 2 > MAX) return;
    _c.set(color);
    for (const p of [a, b]) {
      this.pos.setXYZ(this.n, p.x, p.y, p.z);
      this.col.setXYZ(this.n, _c.r, _c.g, _c.b);
      this.n++;
    }
  }

  ray(a: Vector3, d: Vector3, scale: number, color: number): void {
    this.line(a, _a.copy(a).addScaledVector(d, scale), color);
  }

  cross(p: Vector3, size: number, color: number): void {
    for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      this.line(_a.set(p.x - x * size, p.y - y * size, p.z - z * size), _b.set(p.x + x * size, p.y + y * size, p.z + z * size), color);
    }
  }

  ring(center: Vector3, radius: number, color: number): void {
    const n = 20;
    for (let i = 0; i < n; i++) {
      const s = (i / n) * Math.PI * 2;
      const e = ((i + 1) / n) * Math.PI * 2;
      this.line(
        _a.set(center.x + Math.sin(s) * radius, center.y, center.z + Math.cos(s) * radius),
        _b.set(center.x + Math.sin(e) * radius, center.y, center.z + Math.cos(e) * radius),
        color,
      );
    }
  }

  flush(): void {
    this.object.geometry.setDrawRange(0, this.n);
    this.pos.needsUpdate = this.col.needsUpdate = true;
    this.object.visible = this.n > 0;
    this.n = 0;
  }
}
