import { BackSide, Color, Mesh, ShaderChunk, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

/** Direction of the moonlight, and where the moon stands in the sky. It hangs lower than it shines, so she can see it. */
export const MOONLIGHT = new Vector3(-0.38, 0.66, 0.65).normalize();
export const MOON = new Vector3(-0.4, 0.235, 0.89).normalize();

const COLORS = {
  /** Haze at the horizon, away from the moon and below it. */
  haze: new Color(0x2c3c6c),
  glow: new Color(0x7288c4),
  zenith: new Color(0x070b20),
  middle: new Color(0x18234f),
};

export const vec = (v: { r: number; g: number; b: number } | Vector3) => {
  const [a, b, c] = v instanceof Vector3 ? [v.x, v.y, v.z] : [v.r, v.g, v.b];
  return `vec3(${a.toFixed(5)}, ${b.toFixed(5)}, ${c.toFixed(5)})`;
};

/** Color of far away air in a direction. Sky and fog share it, so there is no seam between them. */
export const AIR = `
vec3 airColor(vec3 d) {
  float m = max(0.0, dot(normalize(d + vec3(0.0, 0.0001, 0.0)), ${vec(MOON)}));
  return mix(${vec(COLORS.haze)}, ${vec(COLORS.glow)}, 0.55 * pow(m, 4.0) + 0.35 * pow(m, 24.0));
}`;

/** Fog that glows towards the moon and thickens in the depth below the island. Goes for every material, so call it before any is used. */
export function brewFog(): void {
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vAir;\n#endif';
  // Back from view to world space, relative to the eye.
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vAir = mvPosition.xyz * mat3(viewMatrix);\n#endif';
  ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec3 vAir;
    ${AIR}
    float fogAmount() {
      float d = length(vAir);
      float y = cameraPosition.y + vAir.y;
      float deep = clamp(-(y + 1.5) / 16.0, 0.0, 3.0);
      return 1.0 - exp(-max(0.0, d - fogNear) / fogFar * (1.0 + 2.5 * deep) - deep * 0.55);
    }
  #endif`;
  ShaderChunk.fog_fragment = `#ifdef USE_FOG
    gl_FragColor.rgb = mix(gl_FragColor.rgb, airColor(vAir) * fogColor, fogAmount());
  #endif`;
}

/** Night sky with moon, stars and slow clouds. Drawn behind everything. */
export class Sky {
  readonly object: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    const material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { time: { value: 0 }, haze: { value: 1 } },
      vertexShader: `
        varying vec3 d;
        void main() {
          d = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 d; uniform float time; uniform float haze;
        ${AIR}
        float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float value(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
        }
        float cloud(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * value(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
        float stars(vec3 v, float cells, float rare) {
          vec3 q = v * cells; vec3 c = floor(q); float h = hash(c);
          if (h < rare) return 0.0;
          vec3 o = vec3(hash(c + 1.7), hash(c + 5.1), hash(c + 9.3)) * 0.6 + 0.2;
          float r = length(q - c - o);
          return smoothstep(0.17, 0.0, r) * (h - rare) / (1.0 - rare) * (0.75 + 0.25 * sin(time * (1.0 + h * 3.0) + h * 90.0));
        }
        void main() {
          vec3 v = normalize(d);
          float up = max(0.0, v.y);
          vec3 air = airColor(v) * haze;
          vec3 c = mix(air, ${vec(COLORS.middle)}, smoothstep(0.04, 0.42, up));
          c = mix(c, ${vec(COLORS.zenith)}, smoothstep(0.25, 0.9, up));
          float m = dot(v, ${vec(MOON)});
          float ang = acos(clamp(m, -1.0, 1.0));
          c += ${vec(COLORS.glow)} * (0.55 * exp(-ang * 7.0) + 0.9 * exp(-ang * 26.0));
          // Moon, a little gibbous, with darker seas
          float disc = smoothstep(0.0532, 0.0512, ang);
          vec3 side = normalize(cross(vec3(0, 1, 0), ${vec(MOON)}));
          vec2 q = vec2(dot(v, side), dot(v, cross(${vec(MOON)}, side))) / 0.052;
          float seas = cloud(q * 1.7 + 4.0);
          float shade = smoothstep(-1.15, -0.1, dot(normalize(vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))))), normalize(vec3(0.55, 0.35, 0.75))) - 0.35);
          vec3 moon = vec3(0.86, 0.92, 1.05) * (1.15 - 0.85 * smoothstep(0.38, 0.66, seas)) * (0.25 + 1.6 * shade);
          float night = smoothstep(0.02, 0.35, up) * (1.0 - disc) * (1.0 - 0.7 * exp(-ang * 5.0));
          c += vec3(0.8, 0.9, 1.1) * (stars(v, 90.0, 0.965) * 0.9 + stars(v, 38.0, 0.985) * 2.2) * night;
          c = mix(c, moon, disc);
          // Two sheets of cloud, bright around the moon
          vec2 p = v.xz / (up + 0.16);
          float thick = cloud(p * 1.1 + time * 0.006);
          float veil = smoothstep(0.46, 0.8, thick + 0.12 * cloud(p * 4.0 - time * 0.01)) * smoothstep(0.015, 0.2, up);
          vec3 lit = mix(${vec(COLORS.haze)} * 0.55, ${vec(COLORS.glow)} * 1.5, pow(max(0.0, m), 9.0));
          c = mix(c, lit, veil * 0.62);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.object = new Mesh(new SphereGeometry(10, 48, 24), material);
    this.object.frustumCulled = false;
    this.object.renderOrder = -100;
  }

  update(dt: number): void {
    this.object.material.uniforms.time.value += dt;
  }
}
