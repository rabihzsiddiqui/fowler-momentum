import { BufferAttribute, IcosahedronGeometry, Matrix4, Mesh, type MeshStandardMaterial, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { smoothstep } from '../core/math';
import { bumps } from './peakGround';
import type { Boulder } from './peakRuins';

const _p = new Vector3();

/** Rocks, each beaten into a shape of its own. All in one draw. */
export function boulders(list: readonly Boulder[], material: MeshStandardMaterial): Mesh {
  const parts = list.map(({ x, y, z, wide, high, turn, seed }) => {
    const ball = new IcosahedronGeometry(1, 5);
    ball.deleteAttribute('uv');
    ball.deleteAttribute('normal');
    const g = mergeVertices(ball, 1e-4);
    const pos = g.getAttribute('position');
    const hollow = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i);
      // Flat faces, as if planes had been cut off it.
      let cut = 1;
      for (let k = 0; k < 9; k++) {
        const a = seed * 1.7 + k * 2.4;
        const up = Math.sin(seed + k * 1.9) * 0.8;
        const flat = Math.sqrt(1 - up * up);
        const d = _p.x * Math.sin(a) * flat + _p.y * up + _p.z * Math.cos(a) * flat;
        cut = Math.min(cut, (0.72 + 0.16 * Math.sin(seed * 3 + k * 5)) / Math.max(0.3, d));
      }
      const rough = bumps(_p.x * 2.6 + seed, _p.y * 2.6 + _p.z * 2.1, 3) * 0.07 + bumps(_p.x * 7 + seed, _p.z * 7 - _p.y * 5, 4) * 0.025;
      _p.multiplyScalar(cut + rough);
      hollow[i] = 0.55 + 0.45 * smoothstep(-0.5, 0.2, _p.y);
      pos.setXYZ(i, _p.x, _p.y, _p.z);
    }
    g.setAttribute('hollow', new BufferAttribute(hollow, 1));
    g.applyMatrix4(new Matrix4().makeRotationY(turn).scale(new Vector3(wide * 1.12, high * 1.18, wide * 0.98)).setPosition(x, y - high * 0.12, z));
    g.computeVertexNormals();
    return g;
  });
  const mesh = new Mesh(mergeGeometries(parts), material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'boulders';
  return mesh;
}
