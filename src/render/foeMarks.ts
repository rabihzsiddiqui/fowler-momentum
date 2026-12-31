import { Color, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import type { Character } from '../sim/character';
import type { Foe } from '../sim/combat/foe';
import type { Opponents } from './opponents';

/** Looking around for whom she could lock on to costs a ray for each of them, so it happens this often (s). */
const LOOKS = 0.07;
/** Above their heads (m). */
const ABOVE = 0.4;
/** How bright the mark of somebody is who is not the next, without and with a lock on somebody else. */
const QUIET = 0.62;
const ASIDE = 0.34;
/** Seconds in which an open mark closes around its opponent. */
const SHUTS = 0.16;

const plane = new PlaneGeometry(1, 1);
const _at = new Vector3();

/**
 * The mark over one opponent. Open, it is a pale point that hangs over somebody she could lock on to. When she does, the upper
 * half drops onto it: a golden diamond with a blue core, and a small arc of what the opponent has left.
 */
class FoeMark {
  readonly object: Mesh<PlaneGeometry, ShaderMaterial>;
  /** 0 to 1: how much of it is there, how far it stands out as the next one, and how far it is closed. */
  private here = 0;
  private next = 0;
  private shut = 0;
  private bright = QUIET;
  private health = 1;
  private placed = false;
  private readonly top = new Vector3();

  /** For somebody new. */
  clear(): void {
    this.here = 0;
    this.object.visible = false;
  }

  constructor() {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        here: { value: 0 }, next: { value: 0 }, shut: { value: 0 }, health: { value: 1 }, before: { value: 1 },
        pale: { value: new Color(0xb9d2ff) }, blue: { value: new Color(0x8fc0ff) }, gold: { value: new Color(0xffcf6e) }, red: { value: new Color(0xff5a30) },
      },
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
        varying vec2 p; uniform float here, next, shut, health, before; uniform vec3 pale, blue, gold, red;
        void main() {
          vec2 q = p - vec2(0.0, -0.18);
          // Open, it is smaller, but its point stays where it is.
          float size = 0.42 * mix(mix(0.72, 1.0, next), 1.0, shut);
          vec2 low = q - vec2(0.0, size - 0.42);
          float point = abs(low.x) * 1.5 + abs(low.y);
          // The upper half drops onto the lower one.
          vec2 high = low - vec2(0.0, 0.75 * (1.0 - shut) * (1.0 - shut));
          float lid = abs(high.x) * 1.5 + abs(high.y);
          // Open, its line is bold, because there is nothing else to see of it.
          float width = mix(mix(0.1, 0.13, next), 0.055, smoothstep(0.3, 1.0, shut));
          float sharp = mix(width - 0.035, 0.02, smoothstep(0.3, 1.0, shut));
          float below = smoothstep(0.03, -0.01, low.y);
          float above = smoothstep(-0.03, 0.01, high.y) * smoothstep(0.0, 0.5, shut);
          float frame = max(smoothstep(width, sharp, abs(point - size)) * below, smoothstep(width, sharp, abs(lid - size)) * above);
          float d = abs(q.x) * 1.5 + abs(q.y);
          float lit = smoothstep(0.55, 1.0, shut);
          float core = smoothstep(0.17, 0.12, d) * lit;
          float r = length(q);
          float a = atan(q.x, q.y) / 1.05;
          float on = step(abs(a), lit) * smoothstep(0.055, 0.025, abs(r - 0.84));
          float t = a * 0.5 + 0.5;
          float back = on * 0.35;
          float lost = on * step(t, before) * step(health, t);
          float full = on * step(t, health);
          vec3 edge = mix(pale, gold, smoothstep(0.2, 0.9, shut));
          vec3 c = edge * frame + mix(blue, vec3(1.0), 0.5) * core + mix(red, blue, smoothstep(0.15, 0.5, health)) * full + vec3(1.0, 0.95, 0.85) * lost;
          float alpha = max(max(frame, core), max(full, max(lost, back)));
          // Dark rim, so it reads against a bright sky as well.
          float rim = max(smoothstep(width + 0.075, width - 0.005, abs(point - size)) * smoothstep(0.1, 0.02, low.y), smoothstep(width + 0.075, width - 0.005, abs(lid - size)) * above);
          rim = max(rim, max(smoothstep(0.26, 0.14, d) * lit, step(abs(a), lit * 1.04) * smoothstep(0.1, 0.04, abs(r - 0.84)) * step(0.01, lit)));
          c = mix(vec3(0.01, 0.015, 0.04), c, smoothstep(0.2, 0.7, alpha));
          alpha = max(alpha, rim * 0.75);
          gl_FragColor = vec4(c, alpha * here);
          #include <colorspace_fragment>
        }`,
    });
    this.object = new Mesh(plane, material);
    this.object.scale.setScalar(0.7);
    this.object.frustumCulled = false;
    this.object.renderOrder = 20;
    this.object.visible = false;
  }

  /** `feet` is where the opponent is drawn. `open`: she could lock on. `next`: the button would take this one. `locked`: it did. `busy`: she has locked on to somebody else. */
  update(foe: Foe, feet: Vector3, { open, next, locked, busy }: { open: boolean; next: boolean; locked: boolean; busy: boolean }, clock: number, dt: number): void {
    const there = open || locked;
    this.here = clamp(this.here + (there ? dt / 0.12 : -dt / 0.14), 0, 1);
    this.object.visible = this.here > 0;
    if (!this.object.visible) {
      this.placed = false;
      this.shut = this.next = 0;
      return;
    }
    _at.copy(feet);
    _at.y += (foe.state === 'down' ? foe.height * 0.55 : foe.height) + ABOVE;
    if (this.placed) this.top.lerp(_at, damp(0.035, dt));
    else this.top.copy(_at);
    this.placed = true;

    const health = clamp(foe.health / Math.max(1, foe.max), 0, 1);
    // What a blow took stays white for a moment.
    this.health = this.shut > 0 ? Math.max(health, this.health - dt * 0.7) : health;
    // Somebody who is gone keeps the shape until it has faded.
    if (there) this.shut = clamp(this.shut + (locked ? dt / SHUTS : -dt / SHUTS), 0, 1);
    this.next += ((next ? 1 : 0) - this.next) * damp(0.05, dt);
    this.bright += ((locked || next ? 1 : busy ? ASIDE : QUIET) - this.bright) * damp(0.05, dt);

    this.object.position.copy(this.top);
    // The next one nods towards its opponent.
    this.object.position.y += 0.035 * Math.sin(clock * 5) * this.next * (1 - this.shut);
    const u = this.object.material.uniforms;
    u.here.value = this.here * this.bright;
    u.next.value = this.next;
    u.shut.value = smoothstep(0, 1, this.shut);
    u.health.value = health;
    u.before.value = this.health;
  }
}

/** The marks over all opponents she could lock on to, and over the one she did. */
export class FoeMarks {
  readonly object = new Group();
  private readonly marks = new Map<Foe, FoeMark>();
  private readonly spare: FoeMark[] = [];
  private readonly open = new Set<Foe>();
  private next: Foe | null = null;
  private wait = 0;
  private clock = 0;

  update(her: Character, opponents: Opponents, dt: number): void {
    const { fight } = her;
    const { target } = fight;
    this.clock += dt;
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = LOOKS;
      this.open.clear();
      for (const f of fight.foes) if (fight.targetable(her, f)) this.open.add(f);
      this.next = target ? null : fight.choice(her);
    }
    for (const [foe, mark] of this.marks) {
      if (opponents.actors.has(foe)) continue;
      mark.clear();
      this.spare.push(mark);
      this.marks.delete(foe);
    }
    for (const [foe, actor] of opponents.actors) {
      let mark = this.marks.get(foe);
      if (!mark) {
        this.marks.set(foe, (mark = this.spare.pop() ?? new FoeMark()));
        this.object.add(mark.object);
      }
      const locked = foe === target;
      mark.update(foe, actor.position, { open: this.open.has(foe) && foe.up, next: !target && foe === this.next, locked, busy: target !== null }, this.clock, dt);
    }
  }
}
