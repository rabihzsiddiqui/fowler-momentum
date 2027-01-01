import { InstancedBufferGeometry, InstancedMesh, type Light, type Mesh, type Object3D } from 'three';

/** One triangle is enough for the graphics card to get everything that belongs to a thing. */
const SOME = 3;

/**
 * Brings out everything in a scene for one picture: what is hidden, what nobody has thrown yet and what lies behind the camera. Lights stay as
 * they are, because shaders depend on how many there are. Gives back what puts it all back.
 */
export function bringOut(scene: Object3D): () => void {
  const undo: (() => void)[] = [];
  const set = <T extends object, K extends keyof T>(on: T, key: K, value: T[K]) => {
    const before = on[key];
    if (before === value) return;
    on[key] = value;
    undo.push(() => (on[key] = before));
  };
  const geometries = new Set<Mesh['geometry']>();
  scene.traverse((o) => {
    if ((o as Light).isLight) return;
    set(o, 'visible', true);
    set(o, 'frustumCulled', false);
    if (o instanceof InstancedMesh) set(o, 'count', 1);
    const { geometry } = o as Mesh;
    if (!geometry || geometries.has(geometry)) return;
    geometries.add(geometry);
    if (geometry instanceof InstancedBufferGeometry) set(geometry, 'instanceCount', 1);
    if (geometry.drawRange.count === 0) set(geometry.drawRange, 'count', SOME);
  });
  return () => undo.reverse().forEach((back) => back());
}
