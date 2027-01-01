import {
  DepthTexture, HalfFloatType, LinearFilter, type Object3D, type PerspectiveCamera, type Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { bringOut } from './rehearse';
import { HOT, type Shimmer } from './shimmer';

const VERTEX = 'varying vec2 p; void main() { p = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 6;

/** Draws the scene in full brightness range, lets bright things glow and develops the picture. */
export class Post {
  private readonly scene = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4, depthTexture: new DepthTexture(4, 4) });
  private readonly steps: WebGLRenderTarget[] = [];
  private readonly down = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { map: { value: null }, texel: { value: new Vector2() }, from: { value: 0 }, first: { value: true } },
    vertexShader: VERTEX,
    // Thirteen taps, so small bright things do not flicker. The first step also takes out everything that is not bright.
    fragmentShader: `
      varying vec2 p; uniform sampler2D map; uniform vec2 texel; uniform float from; uniform bool first;
      vec3 at(float x, float y) {
        vec3 c = clamp(texture2D(map, p + vec2(x, y) * texel).rgb, 0.0, 24.0);
        if (first) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.0, 1.0, (l - from) / max(0.001, from)) / (1.0 + l * 0.25); }
        return c;
      }
      void main() {
        vec3 c = 0.125 * at(0.0, 0.0);
        c += 0.125 * (at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0));
        c += 0.0625 * (at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0) + at(0.0, 2.0));
        c += 0.03125 * (at(-2.0, -2.0) + at(2.0, -2.0) + at(-2.0, 2.0) + at(2.0, 2.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  private readonly up = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { map: { value: null }, under: { value: null }, texel: { value: new Vector2() } },
    vertexShader: VERTEX,
    fragmentShader: `
      varying vec2 p; uniform sampler2D map; uniform sampler2D under; uniform vec2 texel;
      vec3 at(float x, float y) { return texture2D(map, p + vec2(x, y) * texel).rgb; }
      void main() {
        vec3 c = 4.0 * at(0.0, 0.0) + 2.0 * (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) + at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0);
        gl_FragColor = vec4(texture2D(under, p).rgb + c / 16.0, 1.0);
      }`,
  });
  private readonly last = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { map: { value: null }, glow: { value: null }, bloom: { value: 0 }, vignette: { value: 0 }, seed: { value: 0 },
      hotSpots: { value: null as unknown }, hotForms: { value: null as unknown }, hotCount: { value: 0 }, hotTime: { value: 0 }, aspect: { value: 1 }, deep: { value: null as unknown }, lens: { value: new Vector2() },
    },
    vertexShader: VERTEX,
    fragmentShader: `
      varying vec2 p; uniform sampler2D map; uniform sampler2D glow; uniform float bloom; uniform float vignette; uniform float seed;
      ${HOT}
      float grain(vec2 q) { return fract(52.9829189 * fract(dot(q, vec2(0.06711056, 0.00583715)))); }
      void main() {
        vec3 c = texture2D(map, hotCount > 0 ? p + shimmer(p) : p).rgb + texture2D(glow, p).rgb * bloom;
        vec2 q = p - 0.5;
        c *= 1.0 - vignette * smoothstep(0.12, 0.75, dot(q, q) * 2.0);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // A night sky has long soft gradients, which would show steps without a little noise.
        gl_FragColor.rgb += (grain(gl_FragCoord.xy + seed) - 0.5) / 255.0;
      }`,
  });
  private readonly quad = new FullScreenQuad();
  private readonly back: WebGLRenderTarget[] = [];

  constructor() {
    for (let i = 0; i < LEVELS; i++) {
      const make = () => new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
      this.steps.push(make());
      if (i < LEVELS - 1) this.back.push(make());
    }
  }

  /** Builds the shaders of something hidden, so that the picture does not stop the first time it shows. */
  prepare(renderer: WebGLRenderer, object: Object3D, scene: Scene, camera: PerspectiveCamera): void {
    // They depend on where they are drawn to.
    renderer.setRenderTarget(this.scene);
    renderer.compile(object, camera, scene);
    renderer.setRenderTarget(null);
  }

  /** Builds all shaders of a scene. The page goes on meanwhile where the browser can do that. */
  compile(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): Promise<unknown> {
    renderer.setRenderTarget(this.scene);
    const built = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    return built;
  }

  /** Draws everything there is once, into a corner that nobody sees, and waits until the graphics card is done with it. */
  rehearse(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    const putBack = bringOut(scene);
    const { viewport, width, height } = this.scene;
    viewport.set(0, 0, 4, 4);
    try {
      renderer.setRenderTarget(this.scene);
      renderer.render(scene, camera);
    } finally {
      viewport.set(0, 0, width, height);
      renderer.setRenderTarget(null);
      putBack();
    }
    const gl = renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** Edges without steps cost memory and time on a weak graphics card. */
  smooth(on: boolean): void {
    const samples = on ? 4 : 0;
    if (this.scene.samples === samples) return;
    this.scene.samples = samples;
    this.scene.dispose();
  }

  /** Size in real pixels. */
  resize(w: number, h: number): void {
    this.scene.setSize(w, h);
    for (let i = 0; i < LEVELS; i++) {
      const k = 2 ** (i + 1);
      this.steps[i].setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)));
      this.back[i]?.setSize(this.steps[i].width, this.steps[i].height);
    }
  }

  private draw(renderer: WebGLRenderer, material: ShaderMaterial, to: WebGLRenderTarget | null): void {
    this.quad.material = material;
    renderer.setRenderTarget(to);
    this.quad.render(renderer);
  }

  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, shimmer: Shimmer, look: { bloom: number; bloomFrom: number; vignette: number }): void {
    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);
    const { down, up, last } = this;
    if (look.bloom > 0) {
      let from = this.scene;
      down.uniforms.from.value = look.bloomFrom;
      for (let i = 0; i < LEVELS; i++) {
        down.uniforms.first.value = i === 0;
        down.uniforms.map.value = from.texture;
        down.uniforms.texel.value.set(1 / from.width, 1 / from.height);
        this.draw(renderer, down, this.steps[i]);
        from = this.steps[i];
      }
      for (let i = LEVELS - 2; i >= 0; i--) {
        up.uniforms.map.value = from.texture;
        up.uniforms.under.value = this.steps[i].texture;
        up.uniforms.texel.value.set(1 / from.width, 1 / from.height);
        this.draw(renderer, up, this.back[i]);
        from = this.back[i];
      }
    }
    last.uniforms.map.value = this.scene.texture;
    last.uniforms.glow.value = this.back[0].texture;
    last.uniforms.bloom.value = look.bloom;
    last.uniforms.vignette.value = look.vignette;
    last.uniforms.seed.value = (last.uniforms.seed.value + 5.588) % 64;
    const { uniforms: u } = last;
    u.hotSpots.value = shimmer.spots;
    u.hotForms.value = shimmer.forms;
    u.hotCount.value = shimmer.count;
    u.hotTime.value = shimmer.seconds;
    u.aspect.value = camera.aspect;
    u.deep.value = this.scene.depthTexture;
    u.lens.value.set(camera.projectionMatrix.elements[10], camera.projectionMatrix.elements[14]);
    this.draw(renderer, last, null);
  }
}
