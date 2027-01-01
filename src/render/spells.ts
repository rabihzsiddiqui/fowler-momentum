import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { clamp, smoothstep } from '../core/math';
import type { Shot } from '../sim/combat/shots';
import { Ribbon } from './ribbon';
import type { Sparks } from './sparks';

const FORWARD = new Vector3(0, 0, 1);
const _v = new Vector3();
const _w = new Vector3();

/** What casters throw burns red, so it can be told from her own light by its color alone. */
export const ORB = { core: 0xffd9b0, halo: 0xff3d14, long: 0.17, wide: 0.17, tail: 0.15, life: 0.3 };

const halo = new PlaneGeometry(1, 1);
const crystal = new OctahedronGeometry(1);

/** Soft round light that faces the camera. */
export function glowMaterial(color: number): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { color: { value: new Color(color) }, light: { value: 1 }, star: { value: 0 } },
    vertexShader: `
      varying vec2 p;
      void main() {
        p = uv * 2.0 - 1.0;
        vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0.0, 0.0));
      }`,
    fragmentShader: `
      varying vec2 p; uniform vec3 color; uniform float light; uniform float star;
      void main() {
        float d = length(p);
        float soft = pow(max(0.0, 1.0 - d), 2.2);
        vec2 q = abs(p);
        float rays = max(0.0, 1.0 - (q.x * 9.0 * (0.3 + q.y) + q.y)) + max(0.0, 1.0 - (q.y * 9.0 * (0.3 + q.x) + q.x));
        gl_FragColor = vec4(color * 1.4 + vec3(0.6) * pow(soft, 3.0), (soft + rays * star) * light);
        #include <colorspace_fragment>
      }`,
  });
}

/** An orb in flight. Leaves from the hand that threw it and joins the path of the simulation. */
class Orb {
  readonly object = new Group();
  readonly ribbon: Ribbon;
  private readonly core: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly glow: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly offset = new Vector3();
  private time = 0;

  constructor() {
    const l = ORB;
    this.core = new Mesh(crystal, new MeshBasicMaterial({ color: l.core, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    this.core.scale.set(l.wide, l.wide * 1.2, l.long);
    this.glow = new Mesh(halo, glowMaterial(l.halo));
    this.glow.scale.setScalar(Math.max(0.5, l.wide * 7));
    this.ribbon = new Ribbon(l.halo, l.core, l.life, 26);
    this.object.add(this.core, this.glow);
    this.core.frustumCulled = this.glow.frustumCulled = false;
  }

  begin(shot: Shot, hand: Vector3): void {
    // The shot may have flown for a tick already. Measured from where it began, or it is drawn behind her hand at first.
    this.offset.subVectors(hand, shot.prev).clampLength(0, 1.2);
    this.time = 0;
    this.object.visible = true;
    this.ribbon.clear();
  }

  update(shot: Shot, alpha: number, eye: Vector3, dt: number): void {
    this.time += dt;
    const l = ORB;
    const p = _v.lerpVectors(shot.prev, shot.pos, alpha).addScaledVector(this.offset, 1 - smoothstep(0, 0.14, this.time));
    const dir = _w.copy(shot.vel).normalize();
    this.object.position.copy(p);
    this.object.quaternion.setFromUnitVectors(FORWARD, dir);
    this.core.rotation.z = this.time * 9;
    const pulse = 1 + 0.12 * Math.sin(this.time * 40);
    this.glow.scale.setScalar(Math.max(0.5, l.wide * 7) * pulse);
    this.ribbon.tail(p, dir, eye, l.tail);
    this.ribbon.update(dt);
  }

  end(): void {
    this.object.visible = false;
  }
}

/** As many as there usually are at a time. They are made ahead, because that takes a moment. */
const AHEAD = { orbs: 4, flashes: 15, shocks: 4 };

/** All orbs on screen. */
export class Orbs {
  readonly object = new Group();
  private readonly flying = new Map<Shot, Orb>();
  private readonly pool: Orb[] = [];
  /** Tails that still fade after their shot is gone. */
  private readonly fading: Orb[] = [];

  constructor() {
    for (let i = 0; i < AHEAD.orbs; i++) this.pool.push(this.make());
  }

  private make(): Orb {
    const orb = new Orb();
    orb.end();
    this.object.add(orb.object, orb.ribbon.object);
    return orb;
  }

  launch(shot: Shot, hand: Vector3): void {
    const orb = this.pool.pop() ?? this.make();
    orb.begin(shot, hand);
    this.flying.set(shot, orb);
  }

  land(shot: Shot): void {
    const orb = this.flying.get(shot);
    if (!orb) return;
    this.flying.delete(shot);
    orb.end();
    this.fading.push(orb);
  }

  clear(): void {
    for (const shot of [...this.flying.keys()]) this.land(shot);
  }

  /** Where each of them is drawn. */
  *places(): Generator<Vector3> {
    for (const { object } of this.flying.values()) yield object.position;
  }

  update(alpha: number, eye: Vector3, sparks: Sparks, dt: number): void {
    for (const [shot, orb] of this.flying) {
      orb.update(shot, alpha, eye, dt);
      if (dt > 0 && Math.random() < dt * 70) {
        _w.copy(shot.vel).multiplyScalar(0.12).add(_v.set(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(1.3));
        sparks.emit(orb.object.position, _w, ORB.halo, 0.07, 0.5, 2, 1.5);
      }
    }
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const b = this.fading[i];
      b.ribbon.update(dt);
      if (b.ribbon.empty) {
        b.ribbon.clear();
        this.pool.push(b);
        this.fading.splice(i, 1);
      }
    }
  }
}

/** The ward behind her crossed daggers: a curved shield of diamonds that lights up where it is hit. */
export class Ward {
  readonly object: Mesh<SphereGeometry, ShaderMaterial>;
  private here = 0;
  private hit = 9;
  private readonly at = new Vector3(0, 0, 1);

  constructor() {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { here: { value: 0 }, left: { value: 1 }, time: { value: 0 }, hit: { value: 9 }, at: { value: this.at }, blue: { value: new Color(0x2a6dff) }, gold: { value: new Color(0xffc45a) } },
      vertexShader: 'varying vec3 p; varying vec3 n; varying vec3 e; void main() { p = position; vec4 m = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = -m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: `
        varying vec3 p; varying vec3 n; varying vec3 e;
        uniform float here; uniform float left; uniform float time; uniform float hit; uniform vec3 at; uniform vec3 blue; uniform vec3 gold;
        void main() {
          vec3 d = normalize(p);
          float off = acos(clamp(d.z, -1.0, 1.0));
          float rim = 1.18;
          // Opens from the middle.
          float edge = rim * here;
          float body = smoothstep(edge, edge - 0.08, off);
          vec2 g = vec2(atan(d.x, d.z), d.y) * 6.5;
          vec2 q = abs(fract(vec2(g.x + g.y * 0.62, g.x - g.y * 0.62)) - 0.5);
          float line = smoothstep(0.42, 0.495, max(q.x, q.y));
          float border = smoothstep(0.07, 0.0, abs(off - edge + 0.05));
          float fresnel = pow(1.0 - abs(dot(normalize(n), normalize(e))), 1.6);
          float wave = distance(d, at);
          float ring = exp(-hit * 5.0) * smoothstep(0.13, 0.0, abs(wave - hit * 5.5));
          float flash = exp(-hit * 10.0) * smoothstep(0.62, 0.0, wave);
          float weak = mix(0.55 + 0.45 * sin(time * 31.0 + wave * 20.0), 1.0, smoothstep(0.0, 0.5, left));
          float light = (line * 0.34 + 0.06 + fresnel * 0.3) * weak + border * 0.9 + ring * 0.9 + flash * 0.8;
          vec3 c = mix(blue, gold, clamp(border * 0.8 + ring + flash + line * 0.25 * (1.0 - left), 0.0, 1.0));
          gl_FragColor = vec4(c * 1.3, light * body);
          #include <colorspace_fragment>
        }`,
    });
    this.object = new Mesh(new SphereGeometry(0.98, 40, 28), material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 6;
    this.object.visible = false;
  }

  strike(world: Vector3): void {
    this.at.copy(this.object.worldToLocal(_v.copy(world))).normalize();
    this.hit = 0;
  }

  update(pos: Vector3, yaw: number, up: boolean, dt: number): void {
    this.here = clamp(this.here + (up ? dt / 0.12 : -dt / 0.1), 0, 1);
    this.hit += dt;
    this.object.visible = this.here > 0;
    if (!this.object.visible) return;
    this.object.position.copy(pos);
    this.object.position.y += 0.98;
    this.object.quaternion.setFromAxisAngle(_v.set(0, 1, 0), yaw);
    const u = this.object.material.uniforms;
    u.here.value = 1 - (1 - this.here) ** 2;
    u.hit.value = this.hit;
    u.time.value += dt;
  }

  /** What is left of it, 0 to 1. */
  set left(v: number) {
    this.object.material.uniforms.left.value = v;
  }
}

/** Short lights: hits, casts and blasts. */
export class Flashes {
  readonly object = new Group();
  private readonly pool: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; age: number; life: number; size: number; vel: Vector3; on: Vector3 | null }[] = [];

  constructor() {
    for (let i = 0; i < AHEAD.flashes; i++) {
      const mesh = new Mesh(halo, glowMaterial(0xffffff));
      mesh.frustumCulled = mesh.visible = false;
      mesh.renderOrder = 7;
      this.pool.push({ mesh, age: 1, life: 1, size: 1, vel: new Vector3(), on: null });
      this.object.add(mesh);
    }
  }

  /** `vel` for a flash on something that moves, `on` for one that stays on a place that is kept up to date. */
  add(at: Vector3, color: number, size: number, life: number, star = 0, vel: Vector3 | null = null, on: Vector3 | null = null): void {
    // With all of them in use, the one that is nearly over makes room.
    const f = this.pool.find((f) => f.age >= f.life) ?? this.pool.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    f.age = 0;
    f.life = life;
    f.size = size;
    if (vel) f.vel.copy(vel);
    else f.vel.set(0, 0, 0);
    f.on = on;
    f.mesh.position.copy(at);
    f.mesh.material.uniforms.color.value.set(color);
    f.mesh.material.uniforms.star.value = star;
  }

  update(dt: number): void {
    for (const f of this.pool) {
      f.age += dt;
      const t = f.age / f.life;
      f.mesh.visible = t < 1;
      if (t >= 1) continue;
      if (f.on) f.mesh.position.copy(f.on);
      else f.mesh.position.addScaledVector(f.vel, dt);
      f.mesh.scale.setScalar(f.size * (0.55 + 0.45 * Math.min(1, t * 4)) * (1 - 0.35 * t));
      f.mesh.material.uniforms.light.value = (1 - t) ** 1.5;
    }
  }
}

export interface Shock {
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  age: number;
  life: number;
  /** How far it runs (m). */
  size: number;
}

/** Rings that run outwards over the ground. */
export class Shocks {
  readonly object = new Group();
  private readonly pool: Shock[] = [];
  private readonly plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

  constructor() {
    for (let i = 0; i < AHEAD.shocks; i++) this.make();
    // A black one that nobody sees, so that the shader is made with the first picture and not in the middle of a jump.
    this.add(new Vector3(), 0, 0, 0.5);
  }

  private make(): Shock {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { color: { value: new Color() }, t: { value: 0 } },
      vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 p; uniform vec3 color; uniform float t;
        void main() {
          float d = length(p);
          float r = 1.0 - (1.0 - t) * (1.0 - t);
          float ring = smoothstep(0.16, 0.0, abs(d - r * 0.95)) * step(d, 1.0);
          gl_FragColor = vec4(color * 1.6, (ring + 0.25 * smoothstep(r, 0.0, d)) * (1.0 - t) * (1.0 - t));
          #include <colorspace_fragment>
        }`,
    });
    const shock: Shock = { mesh: new Mesh(this.plane, material), age: 1, life: 1, size: 1 };
    shock.mesh.renderOrder = 3;
    shock.mesh.frustumCulled = shock.mesh.visible = false;
    this.pool.push(shock);
    this.object.add(shock.mesh);
    return shock;
  }

  add(at: Vector3, color: number, size: number, life: number): Shock {
    const f = this.pool.find((f) => f.age >= f.life) ?? this.make();
    f.age = 0;
    f.life = life;
    f.size = size;
    f.mesh.position.copy(at);
    f.mesh.position.y += 0.04;
    f.mesh.material.uniforms.color.value.set(color);
    return f;
  }

  update(dt: number): void {
    for (const f of this.pool) {
      f.age += dt;
      const t = f.age / f.life;
      f.mesh.visible = t < 1;
      f.mesh.scale.setScalar(f.size);
      f.mesh.material.uniforms.t.value = Math.min(1, t);
    }
  }
}

/** A shot of the caster while it still grows in its hand. */
export class HeldOrb {
  readonly object = new Group();
  private readonly core: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly glow: Mesh<PlaneGeometry, ShaderMaterial>;
  private size = 0;

  constructor() {
    const l = ORB;
    this.core = new Mesh(crystal, new MeshBasicMaterial({ color: l.core, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    this.glow = new Mesh(halo, glowMaterial(l.halo));
    this.object.add(this.core, this.glow);
    this.object.visible = false;
  }

  /** `size` 0 to 1 is how far it has grown. */
  update(at: Vector3, size: number, time: number): void {
    this.size = size;
    this.object.visible = size > 0.02;
    if (!this.object.visible) return;
    this.object.position.copy(at);
    this.core.scale.setScalar(ORB.wide * size);
    this.core.rotation.set(time * 3, time * 5, 0);
    this.glow.scale.setScalar(1.25 * size * (1 + 0.1 * Math.sin(time * 30)));
  }

  get grown(): number {
    return this.size;
  }
}
