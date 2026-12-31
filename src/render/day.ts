import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { AIR, DAY, airUniforms } from './mood';
import { type Sky, vec } from './night';

const COLORS = { zenith: new Color(0.045, 0.13, 0.42), middle: new Color(0.2, 0.33, 0.68), peach: new Color(1.35, 0.6, 0.3), shade: new Color(0.36, 0.31, 0.5) };
const SUN = DAY.disc;

/** Late afternoon: a low sun, blue overhead, and long thin clouds that already catch the evening. */
export class DaySky implements Sky {
  readonly object: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    const material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { time: { value: 0 }, ...airUniforms },
      vertexShader: `
        varying vec3 d;
        void main() {
          d = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          // As far away as anything can be.
          gl_Position.z = gl_Position.w * 0.999999;
        }`,
      fragmentShader: `
        varying vec3 d; uniform float time;
        ${AIR}
        float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float value(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
        }
        float cloud(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * value(p); p = mat2(1.62, 1.22, -1.22, 1.62) * p + 17.0; a *= 0.5; } return s; }
        void main() {
          vec3 v = normalize(d);
          float up = max(0.0, v.y), m = dot(v, ${vec(SUN)}), ang = acos(clamp(m, -1.0, 1.0)), near = max(0.0, m);
          vec3 air = airColor(v);
          vec3 c = mix(air, ${vec(COLORS.middle)}, smoothstep(0.02, 0.4, up) * (1.0 - 0.5 * pow(near, 5.0)));
          c = mix(c, ${vec(COLORS.zenith)}, smoothstep(0.12, 0.85, up) * (1.0 - 0.3 * pow(near, 5.0)));
          // The sun, and the air around it that it lights up.
          c += vec3(1.0, 0.5, 0.18) * (0.34 * exp(-ang * 4.0) + 0.8 * exp(-ang * 15.0)) + vec3(1.0, 0.74, 0.42) * 2.6 * exp(-ang * 60.0);
          // Long streaks high up, drawn out by the wind, and small torn clouds below them.
          vec2 p = v.xz / (up + 0.13);
          vec2 along = vec2(p.x * 0.55 + p.y * 0.35, p.y * 1.5 - p.x * 0.95);
          float warp = value(p * 0.7 + 3.0);
          float streak = smoothstep(0.5, 0.86, cloud(along * 0.85 + vec2(warp * 0.9 + time * 0.0035, warp * 0.5)) + 0.16 * cloud(along * vec2(1.4, 5.0) + time * 0.005));
          float tuft = smoothstep(0.54, 0.74, cloud(p * 0.9 + vec2(7.0 - time * 0.004, 2.0))) * smoothstep(0.03, 0.16, up) * smoothstep(0.62, 0.2, up);
          float towards = pow(near, 5.0);
          vec3 bright = mix(vec3(0.9, 0.68, 0.62), ${vec(COLORS.peach)}, 0.35 + 0.65 * towards) * (0.86 + 0.9 * towards);
          c = mix(c, bright, streak * 0.55 * smoothstep(0.02, 0.2, up));
          vec3 body = mix(${vec(COLORS.shade)}, bright, smoothstep(0.5, 0.78, cloud(p * 0.9 + vec2(7.0 - time * 0.004, 2.0) + ${vec(SUN)}.xz * 0.16)) * -0.75 + 0.9);
          c = mix(c, body, tuft * 0.75);
          float disc = smoothstep(0.036, 0.031, ang);
          c = mix(c, vec3(1.0, 0.84, 0.58) * 26.0, disc);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.object = new Mesh(new SphereGeometry(10, 48, 24), material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 50;
  }

  update(dt: number): void {
    this.object.material.uniforms.time.value += dt;
  }
}
