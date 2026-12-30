import { Vector3 } from 'three';
import { C } from './config';
import { Animator } from './anim/animator';
import type { KestrelData } from './anim/kestrel';
import { Input } from './core/input';
import { DEG } from './core/math';
import { FixedLoop } from './core/loop';
import { DebugDraw } from './debug/draw';
import { DebugPanel } from './debug/panel';
import { Readout } from './debug/readout';
import { buildGreybox } from './level/greybox';
import { ARENA, buildPlayground } from './level/playground';
import { CollisionWorld } from './physics/world';
import { FollowCamera } from './render/camera';
import { Dagger } from './render/dagger';
import { Stage } from './render/stage';
import type { Character } from './sim/character';
import { Battle } from './sim/combat/battle';
import { View } from './sim/view';

/** Wires simulation, input, camera and drawing together. */
export class Game {
  readonly stage: Stage;
  readonly world = new CollisionWorld();
  readonly level = buildPlayground();
  readonly input: Input;
  readonly battle: Battle;
  readonly player: Character;
  readonly daggers: [Dagger, Dagger];
  readonly view = new View();
  readonly follow = new FollowCamera();
  readonly loop: FixedLoop;
  readonly animator: Animator;
  readonly options = { readout: true, 'show body and velocity': false, 'show foot locks': false, 'time scale': 1 };
  private readonly draw = new DebugDraw();
  private readonly readout: Readout;
  readonly canvas: HTMLCanvasElement;
  /** Lets tests drive the intent instead of the keyboard. */
  driver: ((dt: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, kestrel: KestrelData) {
    this.canvas = canvas;
    this.stage = new Stage(canvas);
    for (const c of this.level.colliders) this.world.add(c);
    this.animator = new Animator(kestrel);
    this.stage.scene.add(buildGreybox(this.level), this.animator.rig.object, this.draw.object);
    this.input = new Input(canvas);
    this.battle = new Battle(this.world);
    this.player = this.battle.player;
    const { grips } = this.animator.fighter;
    this.daggers = [new Dagger(grips[0]), new Dagger(grips[1])];
    this.animator.rig.bones[this.animator.sk.b.hand_l].add(this.daggers[0].object);
    this.animator.rig.bones[this.animator.sk.b.hand_r].add(this.daggers[1].object);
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
    this.battle.fill({ ...ARENA, y: 0 });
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
    this.battle.tick(dt);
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
    this.animator.update(player, view, player.events, this.world, dt);
    const { fighter } = this.animator;
    this.daggers.forEach((d, k) => d.update(fighter.daggers[k], fighter.glow));
    player.events.length = 0;
    const roll = player.state === 'wall' && player.wall!.run ? player.wall!.side * C.wall.camera * DEG : 0;
    this.follow.update({ pos: view.pos, vel: view.vel, speed: view.speed, grounded: player.ground.on, roll }, this.input, this.world, dt);
    this.stage.followShadow(view.pos);
    this.drawDebug();
    this.readout.visible = this.options.readout;
    this.readout.update(player, dt);
    this.stage.renderer.render(this.stage.scene, this.follow.camera);
  }

  private drawDebug(): void {
    const { player, view, draw, options } = this;
    if (options['show body and velocity']) {
      const r = C.body.radius;
      const p = _p.copy(view.pos);
      draw.ring(p.setY(view.pos.y + C.body.step), r, 0x66ddff);
      draw.ring(p.setY(view.pos.y + player.height), r, 0x66ddff);
      p.copy(view.pos).setY(view.pos.y + 0.9);
      draw.ray(p, view.vel, 0.15, 0xffd34d);
      if (player.ground.on) draw.ray(view.pos, player.ground.normal, 0.8, 0x7dff8a);
    }
    if (options['show foot locks']) {
      for (const f of this.animator.feet.feet) {
        draw.cross(f.shown, 0.06, f.locked ? 0x7dff8a : 0xff7a6b);
        if (f.locked) draw.cross(_p.copy(f.lock), 0.12, 0xffffff);
      }
    }
    draw.flush();
  }

  start(): void {
    this.loop.start();
  }
}

const _p = new Vector3();
