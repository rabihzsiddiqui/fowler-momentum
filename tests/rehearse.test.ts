import { BoxGeometry, BufferGeometry, DirectionalLight, Group, InstancedBufferGeometry, InstancedMesh, Mesh, MeshBasicMaterial, type Object3D, Scene } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { C, changed, resetConfig } from '../src/config';
import { LEVELS, chooseLevel } from '../src/menu/graphics';
import { bringOut } from '../src/render/rehearse';
import { Flashes, Orbs, Shocks } from '../src/render/spells';

afterEach(resetConfig);

describe('optimizing', () => {
  const material = new MeshBasicMaterial();

  it('brings out everything for one picture, and puts it back', () => {
    const scene = new Scene();
    const hidden = new Group();
    const inside = new Mesh(new BoxGeometry(), material);
    const crowd = new InstancedMesh(new BoxGeometry(), material, 40);
    const sparks = new Mesh(new InstancedBufferGeometry(), material);
    const streak = new Mesh(new BufferGeometry(), material);
    const lamp = new DirectionalLight();
    hidden.visible = lamp.visible = false;
    crowd.count = 0;
    sparks.geometry.instanceCount = 0;
    streak.geometry.setDrawRange(0, 0);
    hidden.add(inside, crowd, sparks);
    scene.add(hidden, streak, new Mesh(streak.geometry, material), lamp);
    const look = () => [hidden.visible, inside.frustumCulled, crowd.count, sparks.geometry.instanceCount, streak.geometry.drawRange.count, lamp.visible];

    const before = look();
    const putBack = bringOut(scene);
    // A light that comes on would change every shader.
    expect(look()).toEqual([true, false, 1, 1, 3, false]);
    putBack();
    expect(look()).toEqual(before);
  });

  it('finds the lights of a fight there already, out of sight', () => {
    for (const all of [new Orbs(), new Flashes()]) {
      const meshes: Object3D[] = [];
      all.object.traverse((o) => o instanceof Mesh && meshes.push(o));
      expect(meshes.length).toBeGreaterThan(3);
      const seen = (o: Object3D | null): boolean => !o || (o.visible && seen(o.parent));
      expect(meshes.some(seen)).toBe(false);
    }
    // All but the dark one of the first picture.
    expect(new Shocks().object.children.filter((o) => o.visible).length).toBe(0);
  });

  it('is a choice of its own, which no quality level changes', () => {
    expect(C.look.optimize).toBe(false);
    C.look.optimize = true;
    for (let i = 0; i < LEVELS.length; i++) chooseLevel(i);
    expect(C.look.optimize).toBe(true);
    expect(changed()).toMatchObject({ look: { optimize: true } });
  });
});
