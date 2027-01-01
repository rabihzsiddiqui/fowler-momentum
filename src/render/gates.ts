import {
  AdditiveBlending, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, ShaderMaterial, TorusGeometry, Vector3,
} from 'three';
import { damp, smoothstep } from '../core/math';
import type { Course, Gate } from '../sim/course';
import { glowMaterial } from './spells';

const BLUE = new Color(0x3f86ff);
const SEAL = new Color(0xff6a1e);
const PASSED = new Color(0xffd27a);

const plane = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
const crystal = new OctahedronGeometry(0.34).scale(0.72, 1.25, 0.72);
/** Square frame, standing on a corner. */
const frame = new TorusGeometry(0.62, 0.035, 4, 4).scale(0.8, 1.2, 1);
const halo = new PlaneGeometry(1, 1);

/** A curtain of light on the line, brightest at the floor and at both ends. */
function curtainMaterial(width: number): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { color: { value: BLUE.clone() }, light: { value: 0 }, time: { value: 0 }, width: { value: width } },
    vertexShader: 'varying vec2 p; void main() { p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 p; uniform vec3 color; uniform float light; uniform float time; uniform float width;
      void main() {
        float x = p.x * width;
        float side = min(x, width - x);
        float streaks = 0.62 + 0.38 * sin(x * 7.0 + 1.7 * sin(x * 2.3 + time * 0.9)) * sin(x * 3.1 - time * 1.3);
        float curtain = pow(1.0 - p.y, 2.6) * 0.34 * streaks;
        float post = exp(-side * 16.0) * (1.0 - smoothstep(0.55, 1.0, p.y));
        float line = exp(-p.y * 70.0);
        float a = (curtain + post * 0.9 + line * 0.8) * light;
        gl_FragColor = vec4(color + vec3(0.55) * (post + line) * 0.6, a);
        #include <colorspace_fragment>
      }`,
  });
}

/** Tall thin light that shows a gate from far away. Always turns to the camera. */
const beamMaterial = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { color: { value: BLUE.clone() }, light: { value: 0 } },
    vertexShader: 'varying vec2 p; void main() { p = vec2(uv.x * 2.0 - 1.0, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 p; uniform vec3 color; uniform float light;
      void main() {
        float core = pow(1.0 - abs(p.x), 3.0);
        gl_FragColor = vec4(color * 1.2, core * light * pow(1.0 - p.y, 1.5) * smoothstep(0.0, 0.04, p.y));
        #include <colorspace_fragment>
      }`,
  });

class GateView {
  readonly object = new Group();
  private readonly curtain: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly jewel = new Group();
  private readonly stone: Mesh<OctahedronGeometry, MeshStandardMaterial>;
  private readonly glow: Mesh<PlaneGeometry, ShaderMaterial>;
  private light = 0;
  /** Burst of light when she runs through. */
  private flash = 0;
  private readonly color = BLUE.clone();

  constructor(readonly gate: Gate, gold: MeshStandardMaterial) {
    this.object.position.copy(gate.at);
    this.object.rotation.y = gate.yaw;
    this.curtain = new Mesh(plane, curtainMaterial(gate.width));
    this.curtain.scale.set(gate.width, 3.4, 1);
    this.curtain.renderOrder = 4;
    this.stone = new Mesh(crystal, new MeshStandardMaterial({ color: 0x0c2f9a, emissive: 0x1048ff, emissiveIntensity: 1, roughness: 0.16, metalness: 0.1, flatShading: true }));
    this.glow = new Mesh(halo, glowMaterial(0x3f86ff));
    this.glow.scale.setScalar(3);
    this.jewel.add(this.stone, new Mesh(frame, gold), this.glow);
    this.jewel.position.y = Math.min(gate.height - 1.1, 3.9);
    this.object.add(this.curtain, this.jewel);
  }

  discard(): void {
    this.object.removeFromParent();
    for (const m of [this.curtain, this.stone, this.glow]) m.material.dispose();
  }

  pass(): void {
    this.flash = 1;
  }

  update(light: number, sealed: boolean, clock: number, dt: number): void {
    this.light += (light - this.light) * damp(0.09, dt);
    this.flash *= Math.exp(-dt * 5);
    const lit = this.light + this.flash * 1.3;
    this.object.visible = lit > 0.004;
    if (!this.object.visible) return;
    this.color.copy(sealed ? SEAL : BLUE).lerp(PASSED, Math.min(1, this.flash * 1.4));
    const { uniforms } = this.curtain.material;
    uniforms.light.value = lit;
    uniforms.time.value = clock;
    uniforms.color.value.copy(this.color);
    this.curtain.scale.y = 3.4 + this.flash * 1.5;
    this.glow.material.uniforms.color.value.copy(this.color);
    this.glow.material.uniforms.light.value = 0.55 * lit;
    this.stone.material.emissive.copy(this.color).multiply(this.color);
    this.stone.material.emissiveIntensity = 0.1 + 0.9 * Math.min(1.5, lit);
    this.stone.rotation.y = clock * 1.1;
    this.jewel.scale.setScalar((0.55 + 0.45 * smoothstep(0, 1, this.light)) * (1 + this.flash * 0.5));
    this.jewel.children[1].rotation.y = Math.sin(clock * 0.7) * 0.4;
    this.jewel.position.y += (Math.min(this.gate.height - 1.1, 3.9) + Math.sin(clock * 1.6) * 0.08 - this.jewel.position.y) * 0.2;
  }
}

/** The gates of the loop. The next one is lit, the one after it glows, the rest stay dark. */
export class Gates {
  readonly object = new Group();
  private views: GateView[];
  private readonly gold = new MeshStandardMaterial({ color: 0xffc766, metalness: 1, roughness: 0.28, emissive: 0x6a3f08, emissiveIntensity: 0.5 });
  private readonly beam = new Mesh(plane, beamMaterial());
  /** Shows through walls, so the way is never lost. */
  private readonly pointer = new Mesh(halo, glowMaterial(0x6fa8ff));
  private clock = 0;

  constructor(private readonly course: Course) {
    this.views = course.gates.map((g) => new GateView(g, this.gold));
    this.beam.renderOrder = 4;
    this.pointer.material.depthTest = false;
    this.pointer.material.uniforms.star.value = 1;
    this.pointer.renderOrder = 9;
    this.object.add(...this.views.map((v) => v.object), this.beam, this.pointer);
  }

  /** Another map, with gates in other places. */
  lay(): void {
    for (const v of this.views) v.discard();
    this.views = this.course.gates.map((g) => new GateView(g, this.gold));
    this.object.add(...this.views.map((v) => v.object));
  }

  pass(index: number): void {
    this.views[index].pass();
  }

  update(eye: Vector3, dt: number): void {
    const { course } = this;
    this.clock += dt;
    const after = (course.next + 1) % course.gates.length;
    this.views.forEach((v, i) => v.update(i === course.next ? 1 : course.running && i === after ? 0.28 : 0, i === course.next && course.shut, this.clock, dt));

    const g = course.gates[course.next];
    const far = Math.hypot(eye.x - g.at.x, eye.z - g.at.z);
    const color = course.shut ? SEAL : BLUE;
    this.beam.position.copy(g.at);
    this.beam.rotation.y = Math.atan2(eye.x - g.at.x, eye.z - g.at.z);
    this.beam.scale.set(0.7 + far * 0.012, 46, 1);
    this.beam.material.uniforms.color.value.copy(color);
    this.beam.material.uniforms.light.value = 0.75 * smoothstep(9, 26, far);
    this.pointer.position.copy(g.at);
    this.pointer.position.y += 2.8;
    const d = eye.distanceTo(this.pointer.position);
    this.pointer.scale.setScalar(d * 0.05);
    this.pointer.material.uniforms.color.value.copy(color);
    this.pointer.material.uniforms.light.value = course.running ? 0.55 * smoothstep(12, 24, d) : 0;
  }
}
