import {
  ACESFilmicToneMapping, Color, DirectionalLight, Fog, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PCFShadowMap, PMREMGenerator, type Object3D, type PerspectiveCamera, PointLight, Scene, SphereGeometry, type Texture, Vector3, WebGLRenderer,
} from 'three';
import { C } from '../config';
import { damp } from '../core/math';
import type { Lamp } from '../level/builder';
import { FarShadow, STONE } from '../level/surface';
import { lightFigures } from './dress';
import { MIST, MIST_TONE, brewFog, lookThrough } from './mist';
import { MOONLIGHT, Sky } from './night';
import { Post } from './post';
import { Shimmer } from './shimmer';
import { brewSpellLight } from './spellLight';

/** What the moonlit ground throws back up, and the mist in the moonlight. */
const BOUNCE = 0x5c6288;
const MOONLIT = new Color(0.1, 0.125, 0.3);

/** What polished metal finds in the night besides the sky. */
const GLOWS = [
  { color: 0xccd6f5, much: 9, at: MOONLIGHT, size: 1.3 },
  { color: 0xffc58a, much: 4.5, at: new Vector3(6, 2, -6), size: 1.7 },
  { color: 0x7a55ff, much: 2.5, at: new Vector3(-7, 0, -5), size: 1.45 },
];

/** Lamps that really shine at the same time. The stone has all of them baked in, these are for her and her opponents. */
const REAL = 3;

/** Renderer, moon, sky and lamps. Knows nothing about the game. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly moon = new DirectionalLight(0xb4c8ff, 3);
  /** What polished stone and metal of the citadel reflect: the night around them. */
  readonly nightEnv: Texture;
  readonly farShadow: FarShadow;
  lamps: readonly Lamp[] = [];
  private readonly ambient = new HemisphereLight(0x6f8be0, 0x2f2a4a, 1);
  private readonly real = Array.from({ length: REAL }, () => ({ light: new PointLight(0xffffff, 0, 1, 2), lamp: null as Lamp | null }));
  private readonly sky = new Sky();
  readonly shimmer = new Shimmer();
  private readonly post = new Post();
  private readonly size = { w: 1, h: 1 };
  /** Share of the full resolution. Drops when frames get slow. */
  private quality = 1;
  /** Frame times since the last look, and the usual one before the last drop. */
  private readonly times: number[] = [];
  private seconds = 0;
  private before = 0;
  /** Fewer pixels do not help here, for example on a screen that only shows 30 frames. */
  private useless = false;
  private ratio = 1;

  constructor(canvas: HTMLCanvasElement) {
    brewFog();
    brewSpellLight();
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: new URLSearchParams(location.search).has('manual') });
    const { renderer, scene } = this;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.info.autoReset = false;

    // The baked shadows and reflections are lost with the graphics context. Best lap and tuning are saved.
    canvas.addEventListener('webglcontextrestored', () => location.reload());

    const pmrem = new PMREMGenerator(renderer);
    const outside = new Scene();
    outside.add(this.sky.object);
    this.nightEnv = pmrem.fromScene(outside, 0.02).texture;
    // Her gold and her blades need something bright to reflect, so they also get a larger moon, a fire and a violet glow.
    for (const { color, much, at, size } of GLOWS) {
      const ball = new Mesh(new SphereGeometry(size, 12, 8), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(much) }));
      ball.position.copy(at).setLength(8);
      outside.add(ball);
    }
    scene.environment = pmrem.fromScene(outside, 0.01).texture;
    pmrem.dispose();
    this.farShadow = new FarShadow(Math.min(4096, renderer.capabilities.maxTextureSize));

    scene.background = new Color(0x000000);
    scene.fog = new Fog(0xffffff, 30, 200);
    scene.add(this.sky.object);

    const s = this.moon.shadow;
    this.moon.castShadow = true;
    s.mapSize.set(2048, 2048);
    s.camera.near = 1;
    s.camera.far = 90;
    s.camera.left = s.camera.bottom = -14;
    s.camera.right = s.camera.top = 14;
    s.bias = -0.0002;
    s.normalBias = 0.03;
    scene.add(this.moon, this.moon.target, this.ambient, ...this.real.map((r) => r.light));
  }

  resize(w: number, h: number): void {
    this.size.w = w;
    this.size.h = h;
    this.ratio = Math.min(devicePixelRatio, C.look.sharpness) * this.quality;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    const { width, height } = this.renderer.domElement;
    this.post.resize(Math.max(2, width), Math.max(2, height));
  }

  /** Keeps the shadow box around her, snapped to whole texels so shadows do not shimmer. */
  private followShadow(p: Vector3): void {
    const texel = 28 / this.moon.shadow.mapSize.x;
    const snap = (v: number) => Math.round(v / texel) * texel;
    this.moon.target.position.set(snap(p.x), snap(p.y), snap(p.z));
    this.moon.position.copy(this.moon.target.position).addScaledVector(MOONLIGHT, 45);
  }

  /** Hands the few real lights to the lamps next to her. They fade over, so nobody sees them move. */
  private light(p: Vector3, dt: number): void {
    const near = this.lamps
      .map((lamp) => ({ lamp, d: lamp.at.distanceTo(p) }))
      .filter((n) => n.d < n.lamp.reach * 1.2)
      .sort((a, b) => a.d - a.lamp.power * 2 - (b.d - b.lamp.power * 2))
      .slice(0, REAL)
      .map((n) => n.lamp);
    for (const r of this.real) {
      const keep = r.lamp !== null && near.includes(r.lamp);
      const aim = keep ? r.lamp!.power * 9 * C.look.lamps : 0;
      r.light.intensity = MathUtils.lerp(r.light.intensity, aim, damp(0.08, dt));
      if (keep || r.light.intensity > 0.02) continue;
      const next = near.find((l) => !this.real.some((o) => o.lamp === l));
      r.lamp = next ?? null;
      if (!next) continue;
      r.light.position.copy(next.at);
      r.light.color.set(next.color);
      r.light.distance = next.reach * 1.2;
    }
  }

  /**
   * Fewer pixels when the machine cannot keep up. Looks at a second at a time and never goes back and
   * forth. The middle frame counts, so a few hitches on a fast machine change nothing.
   */
  private pace(dt: number): void {
    if (!C.look.steady) this.quality = 1;
    // A long pause is a hidden tab, not a slow machine.
    if (!C.look.steady || this.useless || dt > 1) {
      this.times.length = this.seconds = 0;
      return;
    }
    this.times.push(dt);
    this.seconds += dt;
    if (this.seconds < 1.2) return;
    const usual = this.times.sort((a, b) => a - b)[this.times.length >> 1];
    this.times.length = this.seconds = 0;
    if (usual < 1 / 48) {
      this.before = 0;
      return;
    }
    if (this.before && usual > this.before * 0.94) {
      this.useless = true;
      this.quality = 1;
      return;
    }
    if (this.quality <= 0.45) return;
    this.before = usual;
    this.quality = Math.max(0.45, this.quality * 0.8);
  }

  /** Finds out again how fast this machine is. */
  remeasure(): void {
    this.useless = false;
    this.quality = 1;
    this.before = this.seconds = this.times.length = 0;
  }

  /** `dt` is the time that passed for the picture, `raw` what the frame really took. */
  /** Call for things that stay hidden at first, once they are in the scene. */
  prepare(object: Object3D, camera: PerspectiveCamera): void {
    this.post.prepare(this.renderer, object, this.scene, camera);
  }

  render(camera: PerspectiveCamera, around: Vector3, dt: number, raw: number): void {
    const { look } = C;
    this.pace(raw);
    if (Math.abs(this.ratio - Math.min(devicePixelRatio, look.sharpness) * this.quality) > 1e-3) this.resize(this.size.w, this.size.h);
    this.renderer.toneMappingExposure = look.exposure;
    this.moon.intensity = look.moon;
    this.ambient.intensity = look.sky;
    this.scene.environmentIntensity = look.shine;
    STONE.lamps.value = look.lamps;
    STONE.depth.value = C.shading.full ? C.stone.depth : 0;
    lookThrough(C.shading.full);
    STONE.damp.value = C.stone.damp;
    STONE.bounce.value.set(BOUNCE).multiplyScalar(C.stone.bounce);
    MIST.set(C.mist.amount, C.mist.height, C.mist.cover, MIST.w + dt);
    MIST_TONE.set(MOONLIT.r * C.mist.light, MOONLIT.g * C.mist.light, MOONLIT.b * C.mist.light, C.mist.lamps * look.lamps);
    lightFigures();
    const fog = this.scene.fog as Fog;
    fog.near = look.fogFrom;
    fog.far = look.fogDepth;
    this.followShadow(around);
    this.light(around, dt);
    this.sky.update(dt);
    this.renderer.info.reset();
    this.shimmer.update(camera, this.lamps, dt);
    this.post.render(this.renderer, this.scene, camera, this.shimmer);
  }
}
