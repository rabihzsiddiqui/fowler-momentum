import {
  ACESFilmicToneMapping, Color, DirectionalLight, Fog, HemisphereLight, PCFShadowMap, PMREMGenerator, Scene, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Renderer, lights and sky. Knows nothing about the game. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly sun = new DirectionalLight(0xfff1dc, 2.6);
  private readonly sunDir = new Vector3(0.45, 0.8, -0.35).normalize();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: new URLSearchParams(location.search).has('manual') });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.scene.background = new Color(0xb9c6d3);
    this.scene.fog = new Fog(0xb9c6d3, 70, 240);
    const pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;

    const s = this.sun.shadow;
    this.sun.castShadow = true;
    s.mapSize.set(2048, 2048);
    s.camera.near = 1;
    s.camera.far = 90;
    s.camera.left = s.camera.bottom = -18;
    s.camera.right = s.camera.top = 18;
    s.bias = -0.0002;
    s.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target, new HemisphereLight(0xcfe0f2, 0x6a6258, 0.7));
  }

  resize(w: number, h: number, ratio = Math.min(devicePixelRatio, 2)): void {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
  }

  /** Keeps the shadow box around her, snapped to whole texels so shadows do not shimmer. */
  followShadow(p: Vector3): void {
    const texel = 36 / this.sun.shadow.mapSize.x;
    const snap = (v: number) => Math.round(v / texel) * texel;
    this.sun.target.position.set(snap(p.x), snap(p.y), snap(p.z));
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 45);
  }
}
