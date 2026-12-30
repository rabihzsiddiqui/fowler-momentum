import type { Vector3 } from 'three';
import { Input } from './core/input';
import { FixedLoop } from './core/loop';
import { DebugPanel } from './debug/panel';
import { Readout } from './debug/readout';
import { buildGreybox } from './level/greybox';
import { buildPlayground } from './level/playground';
import { CollisionWorld } from './physics/world';
import { FollowCamera } from './render/camera';
import { Placeholder } from './render/placeholder';
import { Stage } from './render/stage';
import { Character } from './sim/character';
import { View } from './sim/view';

/** Wires simulation, input, camera and drawing together. */
export class Game {
  readonly stage: Stage;
  readonly world = new CollisionWorld();
  readonly level = buildPlayground();
  readonly input: Input;
  readonly player: Character;
  readonly view = new View();
  readonly follow = new FollowCamera();
  readonly loop: FixedLoop;
  readonly avatar = new Placeholder();
  readonly options = { readout: true, 'time scale': 1 };
  private readonly readout: Readout;
  private readonly canvas: HTMLCanvasElement;
  /** Lets tests drive the intent instead of the keyboard. */
  driver: ((dt: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.stage = new Stage(canvas);
    for (const c of this.level.colliders) this.world.add(c);
    this.stage.scene.add(buildGreybox(this.level), this.avatar.object);
    this.input = new Input(canvas);
    this.player = new Character(this.world);
    this.readout = new Readout(document.body);
    this.loop = new FixedLoop((dt) => this.tick(dt), (dt, alpha) => this.frame(dt, alpha));

    const panel = new DebugPanel({
      view: this.options,
      teleports: this.level.stations.map((s) => ({ name: s.name, go: () => this.goTo(s.at, s.yaw) })),
      actions: {},
    });
    this.input.onKey = (code) => {
      if (code === 'Backquote') panel.toggle();
      if (code === 'KeyR') this.goTo(this.player.spawn, this.player.spawnYaw);
    };

    const start = this.level.stations[0];
    this.goTo(start.at, start.yaw);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  goTo(at: Vector3, yaw: number): void {
    this.player.spawn.copy(at);
    this.player.spawnYaw = yaw;
    this.player.respawn();
    this.input.yaw = yaw;
    this.input.pitch = 0.22;
    this.follow.snap(at);
  }

  resize(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.stage.resize(w, h);
    this.follow.camera.aspect = w / Math.max(1, h);
    this.follow.camera.updateProjectionMatrix();
  }

  private tick(dt: number): void {
    this.driver?.(dt);
    this.player.tick(dt);
  }

  private frame(dt: number, alpha: number): void {
    if (!this.driver) this.input.sample(this.player.intent, dt);
    this.loop.timeScale = this.options['time scale'];
    const { player, view } = this;
    view.update(player, alpha);
    for (const e of player.events) {
      if (e.type === 'land') this.follow.kick(e.impact);
      if (e.type === 'respawn') this.follow.snap(e.at);
    }
    this.avatar.update(player, view, dt);
    player.events.length = 0;
    this.follow.update({ pos: view.pos, vel: view.vel, speed: view.speed, grounded: player.ground.on, roll: 0 }, this.input, this.world, dt);
    this.stage.followShadow(view.pos);
    this.readout.visible = this.options.readout;
    this.readout.update(player, dt);
    this.stage.renderer.render(this.stage.scene, this.follow.camera);
  }

  start(): void {
    this.loop.start();
  }
}
