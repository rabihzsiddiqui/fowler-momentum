import {
  AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from '../config';
import { smoothstep } from '../core/math';
import { FoeActor } from '../anim/foeActor';
import type { KestrelData } from '../anim/kestrel';
import type { CollisionWorld } from '../physics/world';
import type { Battle } from '../sim/combat/battle';
import type { Foe } from '../sim/combat/foe';
import { dress } from './dress';

const FAR = 70;

/** Marks the spot where a slam is going to land. Fills up as the fists go up. */
class Warning {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor() {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      uniforms: { fill: { value: 0 }, light: { value: 0 }, color: { value: new Color(0xff5a1f) } },
      vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 p; uniform float fill; uniform float light; uniform vec3 color;
        void main() {
          float d = length(p);
          float a = atan(p.y, p.x);
          float edge = smoothstep(0.05, 0.0, abs(d - 0.94));
          float inner = step(d, 0.94 * fill) * (0.1 + 0.32 * d);
          float front = smoothstep(0.045, 0.0, abs(d - 0.94 * fill));
          float marks = step(0.8, d) * step(d, 0.94) * step(0.72, cos(a * 8.0));
          gl_FragColor = vec4(color * 1.6, (edge * 0.75 + inner + front * 0.8 + marks * 0.4) * light);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material);
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
  }

  update(foe: Foe): void {
    const on = foe.kind === 'brute' && (foe.state === 'windup' || foe.state === 'strike');
    this.mesh.visible = on;
    if (!on) return;
    this.mesh.position.copy(foe.aim).setY(foe.aim.y + 0.03);
    this.mesh.scale.setScalar(C.brute.radius);
    const { fill, light } = this.mesh.material.uniforms;
    fill.value = foe.warning;
    light.value = smoothstep(0, 0.25, foe.warning) * 0.7;
  }
}

/** Puts the opponents of a battle on screen and keeps their bodies for the next round. */
export class Opponents {
  readonly object = new Group();
  readonly actors = new Map<Foe, FoeActor>();
  private readonly pool: FoeActor[] = [];
  private readonly bases = new Map<FoeActor, Mesh>();
  private readonly warnings = new Map<FoeActor, Warning>();
  private readonly data: KestrelData;
  private readonly stand = { shape: base(), material: new MeshStandardMaterial({ vertexColors: false, color: 0x6e4a2a, roughness: 0.75 }) };

  constructor(data: KestrelData) {
    this.data = data;
  }

  /** Matches the bodies to the opponents that are there now. */
  private cast(foes: readonly Foe[]): void {
    for (const [foe, actor] of this.actors) {
      if (foes.includes(foe)) continue;
      this.actors.delete(foe);
      this.show(actor, false);
      this.pool.push(actor);
    }
    for (const foe of foes) {
      if (this.actors.has(foe)) continue;
      const i = this.pool.findIndex((a) => a.foe.kind === foe.kind);
      let actor: FoeActor;
      if (i >= 0) {
        actor = this.pool.splice(i, 1)[0];
        actor.assign(foe);
      } else {
        actor = new FoeActor(this.data, foe);
        dress(actor.object, 0.7);
        this.object.add(actor.object);
        if (foe.kind === 'dummy') {
          const mesh = new Mesh(this.stand.shape, this.stand.material);
          mesh.castShadow = mesh.receiveShadow = true;
          this.bases.set(actor, mesh);
          this.object.add(mesh);
        }
        if (foe.kind === 'brute') {
          const w = new Warning();
          this.warnings.set(actor, w);
          this.object.add(w.mesh);
        }
      }
      this.actors.set(foe, actor);
      this.show(actor, true);
    }
  }

  private show(actor: FoeActor, on: boolean): void {
    actor.object.visible = on;
    const stand = this.bases.get(actor);
    if (stand) stand.visible = on;
    if (!on) this.warnings.get(actor)?.mesh.traverse((o) => (o.visible = false));
  }

  /** `held` is 0 to 1 while a blow freezes time: whoever was hit trembles. */
  update(battle: Battle, world: CollisionWorld, eye: Vector3, alpha: number, dt: number, held: number): void {
    if (battle.foes.length !== this.actors.size || battle.foes.some((f) => !this.actors.has(f))) this.cast(battle.foes);
    for (const [foe, actor] of this.actors) {
      const near = foe.pos.distanceTo(eye) < FAR;
      this.show(actor, near);
      if (!near) continue;
      actor.update(world, alpha, dt);
      if (held > 0 && foe.time < 0.05 && (foe.state === 'stun' || foe.state === 'down')) {
        const wave = Math.sin(performance.now() * 0.13) * 0.022 * held;
        actor.object.position.x += foe.hit.dir.x * wave;
        actor.object.position.z += foe.hit.dir.z * wave;
      }
      this.bases.get(actor)?.position.copy(actor.position);
      this.warnings.get(actor)?.update(foe);
    }
  }
}

/** Wooden disc with an iron rim that the dummies slide around on. */
function base() {
  const disc = new CylinderGeometry(0.3, 0.34, 0.035, 28).translate(0, 0.0175, 0);
  const rim = new TorusGeometry(0.335, 0.014, 6, 32).rotateX(Math.PI / 2).translate(0, 0.016, 0);
  for (const g of [disc, rim]) g.deleteAttribute('uv');
  return mergeGeometries([disc.toNonIndexed(), rim.toNonIndexed()])!;
}
