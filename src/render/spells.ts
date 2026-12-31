import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { clamp, smoothstep } from '../core/math';
import type { Shot, ShotKind } from '../sim/combat/shots';
import { Ribbon } from './ribbon';
import type { Sparks } from './sparks';

const FORWARD = new Vector3(0, 0, 1);
const _v = new Vector3();
const _w = new Vector3();

/** Her light is blue and gold, theirs burns red. A shot can be read by its color alone. */
export const LIGHT: Record<ShotKind, { core: number; halo: number; long: number; wide: number; tail: number; life: number }> = {
  bolt: { core: 0xdfeaff, halo: 0x3a7bff, long: 0.34, wide: 0.075, tail: 0.085, life: 0.16 },
  ember: { core: 0xfff0c0, halo: 0xffa62b, long: 0.15, wide: 0.13, tail: 0.11, life: 0.28 },
  ray: { core: 0xffffff, halo: 0x6fd0ff, long: 0.95, wide: 0.035, tail: 0.045, life: 0.12 },
  orb: { core: 0xffd9b0, halo: 0xff3d14, long: 0.17, wide: 0.17, tail: 0.15, life: 0.3 },
};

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

/** A spell in flight. Leaves from the hand that threw it and joins the path of the simulation. */
class Bolt {
  readonly object = new Group();
  readonly ribbon: Ribbon;
  private readonly core: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly glow: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly offset = new Vector3();
  private time = 0;

  constructor(readonly kind: ShotKind) {
    const l = LIGHT[kind];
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
    const l = LIGHT[this.kind];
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

/** All spells on screen. */
export class Spells {
  readonly object = new Group();
  private readonly flying = new Map<Shot, Bolt>();
  private readonly pool: Bolt[] = [];
  /** Tails that still fade after their shot is gone. */
  private readonly fading: Bolt[] = [];

  launch(shot: Shot, hand: Vector3): void {
    const i = this.pool.findIndex((b) => b.kind === shot.kind);
    const bolt = i >= 0 ? this.pool.splice(i, 1)[0] : new Bolt(shot.kind);
    if (i < 0) this.object.add(bolt.object, bolt.ribbon.object);
    bolt.begin(shot, hand);
    this.flying.set(shot, bolt);
  }

  land(shot: Shot): void {
    const bolt = this.flying.get(shot);
    if (!bolt) return;
    this.flying.delete(shot);
    bolt.end();
    this.fading.push(bolt);
  }

  clear(): void {
    for (const shot of [...this.flying.keys()]) this.land(shot);
  }

  /** Where each spell in flight is drawn. */
  *places(): Generator<[ShotKind, Vector3]> {
    for (const [{ kind }, { object }] of this.flying) yield [kind, object.position];
  }

  update(alpha: number, eye: Vector3, sparks: Sparks, dt: number): void {
    for (const [shot, bolt] of this.flying) {
      bolt.update(shot, alpha, eye, dt);
      if ((shot.kind === 'ember' || shot.kind === 'orb') && dt > 0 && Math.random() < dt * 70) {
        _w.copy(shot.vel).multiplyScalar(0.12).add(_v.set(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(1.3));
        sparks.emit(bolt.object.position, _w, LIGHT[shot.kind].halo, 0.07, 0.5, 2, 1.5);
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

/** Diamond over the locked target, with a small arc of what it has left. */
export class LockMark {
  readonly object: Mesh<PlaneGeometry, ShaderMaterial>;
  private age = 9;
  private shown = 0;
  private health = 1;
  private readonly at = new Vector3();

  constructor() {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { here: { value: 0 }, health: { value: 1 }, before: { value: 1 }, snap: { value: 0 }, blue: { value: new Color(0x8fc0ff) }, gold: { value: new Color(0xffcf6e) }, red: { value: new Color(0xff5a30) } },
      vertexShader: `
        varying vec2 p;
        void main() {
          p = uv * 2.0 - 1.0;
          vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          // Nearly the same size on screen at any distance
          float s = length(modelMatrix[0].xyz) * mix(1.0, -c.z / 6.0, 0.75);
          gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0.0, 0.0));
        }`,
      fragmentShader: `
        varying vec2 p; uniform float here; uniform float health; uniform float before; uniform float snap; uniform vec3 blue; uniform vec3 gold; uniform vec3 red;
        void main() {
          vec2 q = p - vec2(0.0, -0.18);
          float d = abs(q.x) * 1.5 + abs(q.y);
          float size = 0.42 + snap * 0.5;
          float frame = smoothstep(0.055, 0.02, abs(d - size));
          float core = smoothstep(0.17, 0.12, d) * (1.0 - snap);
          float r = length(q);
          float a = atan(q.x, q.y) / 1.05;
          float on = step(abs(a), 1.0) * smoothstep(0.055, 0.025, abs(r - 0.84));
          float t = a * 0.5 + 0.5;
          float back = on * 0.35;
          float lost = on * step(t, before) * step(health, t);
          float full = on * step(t, health);
          vec3 c = gold * frame + mix(blue, vec3(1.0), 0.5) * core + mix(red, blue, smoothstep(0.15, 0.5, health)) * full + vec3(1.0, 0.95, 0.85) * lost;
          float alpha = max(max(frame, core), max(full, max(lost, back)));
          // Dark rim, so it reads against a bright sky as well.
          float rim = max(smoothstep(0.13, 0.05, abs(d - size)), max(smoothstep(0.26, 0.14, d) * (1.0 - snap), step(abs(a), 1.04) * smoothstep(0.1, 0.04, abs(r - 0.84))));
          c = mix(vec3(0.01, 0.015, 0.04), c, smoothstep(0.2, 0.7, alpha));
          alpha = max(alpha, rim * 0.75);
          gl_FragColor = vec4(c, alpha * here);
          #include <colorspace_fragment>
        }`,
    });
    this.object = new Mesh(new PlaneGeometry(1, 1), material);
    this.object.scale.setScalar(0.7);
    this.object.frustumCulled = false;
    this.object.renderOrder = 20;
    this.object.visible = false;
  }

  acquire(): void {
    this.age = 0;
  }

  /** `at` is the top of the target's head, null without a target. */
  update(at: Vector3 | null, health: number, dt: number): void {
    this.age += dt;
    this.shown = clamp(this.shown + (at ? dt / 0.09 : -dt / 0.14), 0, 1);
    this.object.visible = this.shown > 0;
    if (at) {
      this.at.copy(at);
      this.health = this.age < 0.05 ? health : Math.max(health, this.health - dt * 0.7);
    }
    if (!this.object.visible) return;
    this.object.position.copy(this.at);
    this.object.position.y += 0.4;
    const u = this.object.material.uniforms;
    u.here.value = this.shown;
    u.health.value = at ? health : 0;
    u.before.value = this.health;
    u.snap.value = 1 - smoothstep(0, 0.16, this.age);
  }
}

/** Short lights: hits, casts and blasts. */
export class Flashes {
  readonly object = new Group();
  private readonly pool: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; age: number; life: number; size: number; vel: Vector3; on: Vector3 | null }[] = [];

  /** `vel` for a flash on something that moves, `on` for one that stays on a place that is kept up to date. */
  add(at: Vector3, color: number, size: number, life: number, star = 0, vel: Vector3 | null = null, on: Vector3 | null = null): void {
    let f = this.pool.find((f) => f.age >= f.life);
    if (!f) {
      if (this.pool.length > 14) f = this.pool.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
      else {
        f = { mesh: new Mesh(halo, glowMaterial(color)), age: 0, life: 1, size: 1, vel: new Vector3(), on: null };
        f.mesh.frustumCulled = false;
        f.mesh.renderOrder = 7;
        this.pool.push(f);
        this.object.add(f.mesh);
      }
    }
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
    // A black one that nobody sees, so that the shader is made with the first picture and not in the middle of a jump.
    this.add(new Vector3(), 0, 0, 0.5);
  }

  add(at: Vector3, color: number, size: number, life: number): Shock {
    let f = this.pool.find((f) => f.age >= f.life);
    if (!f) {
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
      f = { mesh: new Mesh(this.plane, material), age: 0, life: 1, size: 1 };
      f.mesh.renderOrder = 3;
      f.mesh.frustumCulled = false;
      this.pool.push(f);
      this.object.add(f.mesh);
    }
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
    const l = LIGHT.orb;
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
    this.core.scale.setScalar(LIGHT.orb.wide * size);
    this.core.rotation.set(time * 3, time * 5, 0);
    this.glow.scale.setScalar(1.25 * size * (1 + 0.1 * Math.sin(time * 30)));
  }

  get grown(): number {
    return this.size;
  }
}
