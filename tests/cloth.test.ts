import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { GroundSheet } from '../src/anim/groundSheet';
import { BoxCollider } from '../src/physics/colliders';
import { CollisionWorld } from '../src/physics/world';
import { Her, readModel } from './her';
import { Sim } from './sim';

const box = (at: [number, number, number], size: [number, number, number], tilt = 0) =>
  new BoxCollider(new Vector3(...at), new Vector3(...size), new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), tilt));
const floor = box([0, -0.5, 0], [20, 1, 20]);
/** A flight of steps along z that starts at z = 0. */
const stairs = Array.from({ length: 8 }, (_, i) => box([0, (i + 1) * 0.125, i * 0.33 + 5], [4, (i + 1) * 0.25, 10]));

function sheet(x: number, y: number, z: number, ...solids: BoxCollider[]): GroundSheet {
  const s = new GroundSheet();
  s.update(new Vector3(x, y, z), solids);
  return s;
}

describe('The ground as cloth feels it', () => {
  it('lies over steps like a ramp and never below them', () => {
    const s = sheet(0, 0.5, 0.4, floor, ...stairs);
    for (let z = -0.55; z < 1.3; z += 0.01) {
      const top = z < 0 ? 0 : (Math.floor(z / 0.33) + 1) * 0.25;
      // Cells are 10 cm wide, so an edge may lie between two of them.
      const near = Math.min(top, z < 0.1 ? 0 : (Math.floor((z - 0.1) / 0.33) + 1) * 0.25);
      expect(s.height(0, z)).toBeGreaterThanOrEqual(near - 1e-4);
      expect(s.height(0, z)).toBeLessThan(top + 0.3);
      expect(s.height(0, z + 0.01) - s.height(0, z)).toBeGreaterThan(-0.01);
    }
    // In front of the first step it already comes up.
    expect(s.height(0, -0.1)).toBeGreaterThan(0.1);
  });

  it('follows a slope exactly', () => {
    const s = sheet(0, 0, 0, box([0, -0.5 / Math.cos(0.4), 0], [10, 1, 10], -0.4));
    for (let z = -0.8; z < 0.8; z += 0.1) expect(s.height(0, z)).toBeCloseTo(z * Math.tan(0.4), 3);
  });

  it('leaves walls and drops to the solids themselves', () => {
    const wall = sheet(0, 0, 0, floor, box([0.9, 1.5, 0], [1, 3, 10]));
    expect(wall.height(0.3, 0)).toBeCloseTo(0, 4);
    const edge = sheet(0, 2, 0, floor, box([-5, 1, 0], [10.4, 2, 10]));
    expect(edge.height(0, 0)).toBeCloseTo(2, 4);
    expect(edge.height(0.5, 0)).toBeLessThan(0.1);
  });
});

// These draw hundreds of pictures, which takes a while on a busy machine.
describe('Her skirt', { timeout: 60_000 }, async () => {
  const model = await readModel();

  it('hangs the same on stairs at every picture rate', () => {
    // She stands on the fourth step and looks down.
    const [slow, fast] = [60, 240].map((fps) => {
      const world = new CollisionWorld();
      for (const s of [floor, ...stairs]) world.add(s);
      const sim = new Sim(world).place(0, 1, 1.15, 180);
      return new Her(model, sim).play(1.5, fps).skirt(true);
    });
    slow.forEach((y, i) => expect(Math.abs(y - fast[i])).toBeLessThan(0.02));
    // Nothing is in front of her, so it covers her thighs there.
    for (const y of [...slow, ...fast]) expect(y).toBeLessThan(-0.1);
  });

  it('lies on her when she lies, and does not jump when she gets up', () => {
    for (const fps of [60, 144]) {
      const sim = Sim.flat().place(0, 16, 0);
      const her = new Her(model, sim);
      let down = 0;
      let last = 0;
      let up = false;
      her.play(4.5, fps, () => {
        const top = Math.max(...her.skirt());
        if (sim.c.state === 'down' && sim.c.ground.on) down += 1 / fps;
        if (down > 0.8 && sim.c.state === 'down') expect(top).toBeLessThan(0.25);
        if (down > 0 && sim.c.state === 'rise' && !up) {
          up = true;
          expect(Math.abs(top - last)).toBeLessThan(0.05);
        }
        last = top;
      });
      expect(up).toBe(true);
    }
  });
});
