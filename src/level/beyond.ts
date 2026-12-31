import {
  BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, RedFormat,
  RepeatWrapping, ShaderMaterial, type Vector3,
} from 'three';
import { C } from '../config';
import { AIR, airUniforms } from '../render/mood';
import { blotches, scatter } from './relief';

/*
 * What lies between the far towers, so that the place feels lived in: banks of fog that drift at three distances, and birds
 * that circle the towers. The fog and the birds are one thing to draw each. After Peak Fowler.
 */

/** Rings around the island. The furthest comes first, because the nearer ones are drawn over it. All in metres. */
const BANKS = [
  { radius: 236, low: -44, height: 104, strength: 0.9, repeat: 6, drift: 0.0011 },
  { radius: 178, low: -40, height: 74, strength: 0.75, repeat: 5, drift: -0.0019 },
  { radius: 136, low: -36, height: 50, strength: 0.6, repeat: 4, drift: 0.003 },
];
const SIDES = 64;
const BIRDS = 26;

/** Soft fog that repeats without a seam. */
function puffs(): DataTexture {
  const size = 256;
  const t = new DataTexture(Uint8Array.from(blotches(size, 4, 5, 5, 131), (v) => v * 255), size, size, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export class Beyond {
  readonly object = new Group();
  private readonly time = { value: 0 };
  private readonly much = { value: 1 };
  private readonly fog: Mesh | null;
  private readonly birds: Mesh;

  /** `towers` are the tops of the towers that birds circle. */
  constructor(home: Vector3, towers: readonly Vector3[], foggy = true) {
    this.fog = foggy ? this.banks(home) : null;
    this.birds = this.flock(towers);
    if (this.fog) this.object.add(this.fog);
    this.object.add(this.birds);
  }

  update(dt: number): void {
    this.time.value += dt;
    this.much.value = C.beyond.banks;
    if (this.fog) this.fog.visible = C.beyond.banks > 0;
    this.birds.visible = C.beyond.birds;
  }

  private banks(home: Vector3): Mesh {
    const position: number[] = [];
    const place: number[] = [];
    const look: number[] = [];
    const index: number[] = [];
    for (const { radius, low, height, strength, repeat, drift } of BANKS) {
      const first = position.length / 3;
      for (let i = 0; i <= SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2;
        for (const up of [0, 1]) {
          position.push(home.x + Math.cos(a) * radius, low + up * height, home.z + Math.sin(a) * radius);
          place.push((i / SIDES) * repeat, up);
          look.push(strength, drift);
        }
        const k = first + i * 2;
        if (i < SIDES) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(position, 3));
    g.setAttribute('place', new Float32BufferAttribute(place, 2));
    g.setAttribute('look', new Float32BufferAttribute(look, 2));
    g.setIndex(index);
    const m = new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: { time: this.time, much: this.much, puffs: { value: puffs() }, ...airUniforms },
      vertexShader: `
        attribute vec2 place, look; varying vec2 at, how; varying vec3 d;
        void main() { at = place; how = look; d = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float time, much; uniform sampler2D puffs; varying vec2 at, how; varying vec3 d;
        ${AIR}
        void main() {
          // Two layers that slide over each other, so that it billows and never just turns.
          float broad = texture2D(puffs, vec2(at.x + time * how.y, at.y * 0.55 + time * how.y * 0.4)).r;
          float fine = texture2D(puffs, vec2(at.x * 2.0 - time * how.y * 1.3 + 0.3, at.y * 1.3 - time * how.y * 0.7)).r;
          float cloud = broad * 0.65 + fine * 0.35;
          // Thick at the foot, and torn along the top.
          float thick = smoothstep(0.0, 0.5, 1.0 - at.y + (cloud - 0.5) * 1.9 - 0.22) * (1.0 - smoothstep(0.7, 1.0, at.y));
          float moon = pow(max(0.0, dot(normalize(d.xz), normalize(airDisc.xz))), 3.0);
          vec3 c = airColor(d) * (0.72 + (0.35 + 0.7 * moon) * smoothstep(0.3, 0.75, cloud));
          gl_FragColor = vec4(c, clamp(thick * how.x * much, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new Mesh(g, m);
    // Behind the sea of mist and everything on the island.
    mesh.renderOrder = -6;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Birds that circle the towers, each on a path of its own. */
  private flock(towers: readonly Vector3[]): Mesh {
    const random = scatter(211);
    const middle: number[] = [];
    const path: number[] = [];
    for (let i = 0; i < BIRDS; i++) {
      const top = towers[i % towers.length];
      middle.push(top.x + (random() - 0.5) * 12, top.y * (0.6 + random() * 0.45), top.z + (random() - 0.5) * 12);
      path.push(15 + random() * 17, (0.16 + random() * 0.08) * (i % 4 < 2 ? 1 : -1), random() * 7, 1.1 + random() * 0.6);
    }
    const g = new InstancedBufferGeometry();
    // Beak, tail, and for each wing the joint and the tip. The last number is how much it beats.
    const [beak, chest, tail, left, right, tipL, tipR] = [[0, 0.55, 0], [0, -0.12, 0], [0, -0.55, 0], [-0.62, 0.2, 0.45], [0.62, 0.2, 0.45], [-1.5, -0.25, 1], [1.5, -0.25, 1]];
    g.setAttribute('position', new Float32BufferAttribute([beak, chest, left, left, chest, tipL, beak, right, chest, right, tipR, chest, [0.1, 0, 0], [-0.1, 0, 0], tail].flat(), 3));
    g.setAttribute('middle', new InstancedBufferAttribute(new Float32Array(middle), 3));
    g.setAttribute('path', new InstancedBufferAttribute(new Float32Array(path), 4));
    g.instanceCount = BIRDS;
    const mesh = new Mesh(g, new ShaderMaterial({
      side: DoubleSide,
      uniforms: { time: this.time, ...airUniforms },
      vertexShader: `
        uniform float time; attribute vec3 middle; attribute vec4 path; varying vec3 d;
        void main() {
          float turn = time * path.y + path.z, way = sign(path.y);
          vec3 outward = vec3(cos(turn), 0.0, sin(turn)), ahead = vec3(-outward.z, 0.0, outward.x) * way;
          // They beat their wings for a while and then glide.
          float beat = smoothstep(-0.2, 0.5, sin(time * 0.7 + path.z * 3.0));
          float lift = position.z * mix(0.25, sin(time * 9.0 + path.z * 5.0) * 0.75, beat);
          vec3 side = normalize(outward + vec3(0.0, 0.35, 0.0));
          vec3 at = middle + outward * path.x + vec3(0.0, sin(time * 0.4 + path.z) * 1.8, 0.0);
          at += (side * position.x + ahead * position.y + vec3(0.0, lift, 0.0)) * path.w;
          d = at - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: `
        varying vec3 d;
        ${AIR}
        void main() { gl_FragColor = vec4(airColor(d) * 0.22, 1.0); }`,
    }));
    mesh.frustumCulled = false;
    return mesh;
  }
}
