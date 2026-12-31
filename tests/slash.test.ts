import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { C } from '../src/config';
import { type Row, Stroke } from '../src/render/slash';

const LIFE = 0.4;
const rows = (): Row[] => Array.from({ length: 300 }, () => ({ root: new Vector3(), tip: new Vector3(), life: 0, light: 0, wide: 0 }));

/** A blade of 1 m that goes three quarters around her in 0.2 s, in a hand that shakes. She runs at `speed`. */
function blade(t: number, shake: number, speed: number) {
  const a = (t / 0.2) * 1.5 * Math.PI;
  const wobble = shake * (Math.sin(t * 190) + 0.6 * Math.sin(t * 410 + 1));
  const her = new Vector3(0, 0, speed * t);
  const root = new Vector3(0.4 * Math.cos(a - 0.3), 1 + wobble * 0.12, 0.4 * Math.sin(a - 0.3)).add(her);
  const dir = new Vector3(Math.cos(a + wobble * 0.15), wobble * 0.2, Math.sin(a + wobble * 0.15)).normalize();
  return { root, tip: root.clone().add(dir), her };
}

function swing(steps: number[], shake: number, speed = 0): { arc: Row[]; tip: Vector3; her: Vector3; stroke: Stroke } {
  const stroke = new Stroke();
  let t = 0;
  let now = blade(0, shake, speed);
  for (let i = 0; t < 0.2; i++) {
    const dt = Math.min(steps[i % steps.length], 0.2 - t + 1e-9);
    t += dt;
    stroke.grow(dt, LIFE);
    // The trail asks for the moments in between, as it does in the game.
    const pieces = Math.ceil(dt / 0.004);
    for (let k = 1; k <= pieces; k++) {
      now = blade(t - dt + (dt * k) / pieces, shake, speed);
      stroke.add(now.root, now.tip, now.her, 1, dt * (1 - k / pieces), 0.02);
    }
  }
  const out = rows();
  const n = stroke.arc(now.her, LIFE, out, 0);
  return { arc: out.slice(0, n), tip: now.tip, her: now.her, stroke };
}

/** Largest corner between two pieces of the outer edge (degrees). */
function corner(points: Vector3[]): number {
  let most = 0;
  for (let i = 1; i + 1 < points.length; i++) {
    const u = points[i].clone().sub(points[i - 1]);
    const v = points[i + 1].clone().sub(points[i]);
    if (u.length() > 0.01 && v.length() > 0.01) most = Math.max(most, (u.angleTo(v) * 180) / Math.PI);
  }
  return most;
}

describe('The light behind a blade', () => {
  it('is a clean arc, however much the hand shakes', () => {
    const raw = swing([1 / 60], 0.6).stroke.marks.map((m) => m.root.clone().addScaledVector(m.dir, m.long));
    const { arc } = swing([1 / 60], 0.6);
    expect(corner(raw)).toBeGreaterThan(15);
    expect(corner(arc.map((r) => r.tip))).toBeLessThan(8);
  });

  it('ends exactly on the blade, and stays as wide as the blade is long', () => {
    const { arc, tip } = swing([1 / 60], 1);
    expect(arc[arc.length - 1].tip.distanceTo(tip)).toBeLessThan(1e-6);
    for (const r of arc) expect(r.tip.distanceTo(r.root)).toBeCloseTo(1, 5);
  });

  it('is the same arc at every frame rate', () => {
    const smooth = swing([1 / 240], 0.6).arc;
    for (const steps of [[1 / 30], [1 / 60], [1 / 144, 1 / 45, 1 / 90, 1 / 33]]) {
      for (const { tip } of swing(steps, 0.6).arc) {
        expect(Math.min(...smooth.map((r) => r.tip.distanceTo(tip)))).toBeLessThan(0.06);
      }
    }
  });

  it('goes along with her when she runs', () => {
    const still = swing([1 / 60], 0).arc;
    const { arc, her } = swing([1 / 60], 0, 12);
    const left = (1 - C.trails.carry) * 12 * 0.2;
    expect(arc.length).toBe(still.length);
    arc.forEach((r, i) => expect(r.tip.clone().sub(her).distanceTo(still[i].tip)).toBeLessThan(left + 0.02));
  });

  it('fades at its end once the swing is over, and is gone in time', () => {
    const { stroke, her } = swing([1 / 60], 0);
    stroke.over = true;
    stroke.grow(0.1, LIFE);
    const out = rows();
    const n = stroke.arc(her, LIFE, out, 0);
    expect(out[n - 1].light).toBeLessThan(0.01);
    expect(out[Math.floor(n / 2)].light).toBeGreaterThan(0.5);
    expect(stroke.grow(LIFE, LIFE)).toBe(false);
  });
});
