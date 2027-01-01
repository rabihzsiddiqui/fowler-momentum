import {
  ACESFilmicToneMapping, Color, DirectionalLight, Fog, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PCFShadowMap, PMREMGenerator, type Object3D, type PerspectiveCamera, PointLight, Scene, SphereGeometry, type Texture, Vector3, WebGLRenderer,
} from 'three';
import { C } from '../config';
import { damp } from '../core/math';
import type { Lamp } from '../level/builder';
import { FarShadow, STONE } from '../level/surface';
import { DaySky } from './day';
import { lightFigures } from './dress';
import { MIST, MIST_TONE, brewFog, lookThrough } from './mist';
import { LIGHT, type Mood, NIGHT, setAir } from './mood';
import { NightSky, type Sky } from './night';
import { Post } from './post';
import { Shimmer } from './shimmer';
import { brewSpellLight } from './spellLight';

/** Lamps that really shine at the same time. The stone has all of them baked in, these are for her and her opponents. */
const REAL = 3;

/** The sky of a mood, and what it looks like in stone and in polished metal. */
interface Heaven {
  sky: Sky;
  stone: Texture;
  metal: Texture;
}

/** Renderer, moon or sun, sky and lamps. Knows nothing about the game. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  /** The moon, or by day the sun. */
  readonly beam = new DirectionalLight(0xffffff, 3);
  mood: Mood = NIGHT;
  readonly farShadow: FarShadow;
  lamps: readonly Lamp[] = [];
  private readonly ambient = new HemisphereLight(0xffffff, 0xffffff, 1);
  private readonly real = Array.from({ length: REAL }, () => ({ light: new PointLight(0xffffff, 0, 1, 2), lamp: null as Lamp | null }));
  private readonly heavens = new Map<Mood, Heaven>();
  readonly shimmer = new Shimmer();
  private readonly post = new Post();
  private readonly size = { w: 1, h: 1 };
  /** Share of the full sharpness that this machine keeps up with. */
  private quality = 1;
  /** Frame times since the last look, and the usual one before the last drop. */
  private readonly times: number[] = [];
  private seconds = 0;
  private before = 0;
  /** Fewer pixels do not help here, for example on a screen that only shows 30 frames. */
  private useless = false;
  /** The shadows as they are set up now, see `look.shadows`. */
  private shadows = 2;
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

    this.farShadow = new FarShadow(Math.min(4096, renderer.capabilities.maxTextureSize));

    scene.background = new Color(0x000000);
    scene.fog = new Fog(0xffffff, 30, 200);

    const s = this.beam.shadow;
    this.beam.castShadow = true;
    s.mapSize.set(2048, 2048);
    s.camera.near = 1;
    s.camera.far = 90;
    s.camera.left = s.camera.bottom = -14;
    s.camera.right = s.camera.top = 14;
    s.bias = -0.0002;
    s.normalBias = 0.03;
    scene.add(this.beam, this.beam.target, this.ambient, ...this.real.map((r) => r.light));
    this.setMood(NIGHT);
  }

  /** What polished stone and metal of a map reflect: the sky around them. */
  get skyEnv(): Texture {
    return this.heaven.stone;
  }

  private get heaven(): Heaven {
    const { mood } = this;
    let h = this.heavens.get(mood);
    if (h) return h;
    const sky = mood.day ? new DaySky() : new NightSky();
    const pmrem = new PMREMGenerator(this.renderer);
    const outside = new Scene();
    outside.add(sky.object);
    const stone = pmrem.fromScene(outside, 0.02).texture;
    // Her gold and her blades need something bright to reflect, so they also get a larger moon or sun, and glows around it.
    const balls = mood.glints.map(({ color, much, at, size }) => {
      const ball = new Mesh(new SphereGeometry(size, 12, 8), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(much) }));
      ball.position.copy(at).setLength(8);
      return ball;
    });
    outside.add(...balls);
    h = { sky, stone, metal: pmrem.fromScene(outside, 0.01).texture };
    pmrem.dispose();
    for (const { geometry, material } of balls) {
      geometry.dispose();
      material.dispose();
    }
    this.heavens.set(mood, h);
    return h;
  }

  /** Night or day, for everything that is drawn from now on. */
  setMood(mood: Mood): void {
    const before = this.heavens.get(this.mood)?.sky.object;
    if (before) this.scene.remove(before);
    this.mood = mood;
    setAir(mood);
    this.beam.color.copy(mood.key);
    this.ambient.color.copy(mood.above);
    this.ambient.groundColor.copy(mood.below);
    this.scene.add(this.heaven.sky.object);
    this.scene.environment = this.heaven.metal;
  }

  /** Real pixels for each pixel of the page. */
  private get sharpness(): number {
    return Math.min(devicePixelRatio, C.look.sharpness) * C.look.scale * this.quality;
  }

  resize(w: number, h: number): void {
    this.size.w = w;
    this.size.h = h;
    this.ratio = this.sharpness;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    const { width, height } = this.renderer.domElement;
    this.post.resize(Math.max(2, width), Math.max(2, height));
  }

  /** The moving shadows as the player wants them. What stands still has its own, which stay. */
  private castShadows(level: number): void {
    if (level === this.shadows) return;
    this.shadows = level;
    const { beam } = this;
    beam.castShadow = level > 0;
    const size = level > 1 ? 2048 : 1024;
    if (beam.shadow.mapSize.x === size) return;
    beam.shadow.mapSize.set(size, size);
    beam.shadow.map?.dispose();
    beam.shadow.map = null;
  }

  /** Keeps the shadow box around her, snapped to whole texels so shadows do not shimmer. */
  private followShadow(p: Vector3): void {
    const texel = 28 / this.beam.shadow.mapSize.x;
    const snap = (v: number) => Math.round(v / texel) * texel;
    this.beam.target.position.set(snap(p.x), snap(p.y), snap(p.z));
    this.beam.position.copy(this.beam.target.position).addScaledVector(LIGHT, 45);
  }

  /** Hands the few real lights to the lamps next to her. They fade over, so nobody sees them move. */
  private light(p: Vector3, lamps: number, dt: number): void {
    const near = this.lamps
      .map((lamp) => ({ lamp, d: lamp.at.distanceTo(p) }))
      .filter((n) => n.d < n.lamp.reach * 1.2)
      .sort((a, b) => a.d - a.lamp.power * 2 - (b.d - b.lamp.power * 2))
      .slice(0, REAL)
      .map((n) => n.lamp);
    for (const r of this.real) {
      const keep = r.lamp !== null && near.includes(r.lamp);
      const aim = keep ? r.lamp!.power * 9 * lamps : 0;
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

  /** How much of everything small there may be on this machine, 0 to 1. */
  get detail(): number {
    return this.quality;
  }

  /** Finds out again how fast this machine is. */
  remeasure(): void {
    this.useless = false;
    this.quality = 1;
    this.before = this.seconds = this.times.length = 0;
  }

  /** Call for things that stay hidden at first, once they are in the scene. */
  prepare(object: Object3D, camera: PerspectiveCamera): void {
    this.post.prepare(this.renderer, object, this.scene, camera);
  }

  /** Makes everything in the scene ready, so that nothing of it has to be made the first time it shows. In between it says how far it is, 0 to 1. */
  async rehearse(camera: PerspectiveCamera, step: (share: number) => Promise<void>): Promise<void> {
    await this.post.compile(this.renderer, this.scene, camera);
    await step(0.6);
    this.post.rehearse(this.renderer, this.scene, camera);
    await step(1);
  }

  /** `dt` is the time that passed for the picture, `raw` what the frame really took. */
  render(camera: PerspectiveCamera, around: Vector3, dt: number, raw: number): void {
    const { mood } = this;
    const look = mood.day ? C.day : C.look;
    const mist = mood.day ? 0 : C.mist.amount;
    this.pace(raw);
    if (Math.abs(this.ratio - this.sharpness) > 1e-3) this.resize(this.size.w, this.size.h);
    this.post.smooth(C.look.smooth);
    this.castShadows(C.look.shadows);
    this.renderer.toneMappingExposure = look.exposure * C.look.brightness;
    this.beam.intensity = mood.day ? C.day.sun : C.look.moon;
    this.ambient.intensity = look.sky;
    this.scene.environmentIntensity = look.shine;
    STONE.lamps.value = look.lamps;
    STONE.depth.value = C.shading.full ? C.stone.depth : 0;
    lookThrough(C.shading.full);
    STONE.damp.value = mood.day ? 0 : C.stone.damp;
    STONE.bounce.value.copy(mood.bounce).multiplyScalar(C.stone.bounce);
    MIST.set(mist, C.mist.height, C.mist.cover, MIST.w + dt);
    MIST_TONE.set(mood.mist.r * C.mist.light, mood.mist.g * C.mist.light, mood.mist.b * C.mist.light, C.mist.lamps * look.lamps);
    lightFigures(mood);
    const fog = this.scene.fog as Fog;
    fog.near = look.fogFrom;
    fog.far = look.fogDepth;
    this.followShadow(around);
    this.light(around, look.lamps, dt);
    this.heaven.sky.update(dt);
    this.renderer.info.reset();
    this.shimmer.update(camera, this.lamps, dt);
    this.post.render(this.renderer, this.scene, camera, this.shimmer, C.look.glow ? look : { ...look, bloom: 0 });
  }
}
