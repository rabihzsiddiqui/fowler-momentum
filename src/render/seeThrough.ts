import type { Material, Mesh, Object3D } from 'three';

/** Parts closer to the camera than this turn see-through (m). */
export const CLEAR = { value: 0.6 };

/** Dissolves whatever comes too close to the camera, so she never fills the picture when a wall pushes the camera onto her. Keeps what was added to the materials before. */
export function seeThrough(object: Object3D): void {
  const done = new Set<Material>();
  object.traverse((o) => {
    const { material } = o as Mesh;
    for (const m of material ? [material].flat() : []) {
      if (done.has(m)) continue;
      done.add(m);
      const before = m.onBeforeCompile;
      const key = m.customProgramCacheKey();
      m.onBeforeCompile = (s, renderer) => {
        before.call(m, s, renderer);
        s.uniforms.clearFrom = CLEAR;
        s.fragmentShader = s.fragmentShader.replace(
          'void main() {',
          `uniform float clearFrom;
          void main() {
            float seen = smoothstep(clearFrom * 0.45, clearFrom + 1e-4, length(vViewPosition));
            if (seen < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= seen) discard;`,
        );
      };
      m.customProgramCacheKey = () => `${key}|clear`;
      m.needsUpdate = true;
    }
  });
}
