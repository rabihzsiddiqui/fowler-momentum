import { type Group, Texture, Vector3 } from 'three';
import { C } from './config';
import { Animator } from './anim/animator';
import type { KestrelData } from './anim/kestrel';
import { Sound } from './audio/sound';
import { Input } from './core/input';
import { DEG, dampTo, saturate, yawOf } from './core/math';
import { FixedLoop } from './core/loop';
import { HUM, hum, pulse } from './core/rumble';
import { mayTurn } from './core/screen';
import type { Command } from './core/actions';
import { DebugDraw } from './debug/draw';
import { DebugPanel } from './debug/panel';
import { Readout } from './debug/readout';
import type { LevelBuilder, Station } from './level/builder';
import { buildGreybox } from './level/greybox';
import { type GameMap, MAPS, type Scenery, chosenMap, discard, rememberMap } from './level/maps';
import { fillSolid } from './level/solid';
import type { Skins } from './level/textures';
import { coverAgain, drawn, showLoading, steer, uncover } from './loading';
import { Menu } from './menu/menu';
import { CollisionWorld } from './physics/world';
import { FollowCamera, lineTo } from './render/camera';
import { Weapon } from './render/weapon';
import { dress } from './render/dress';
import { Effects } from './render/effects';
import { Gates } from './render/gates';
import { Help } from './render/help';
import { Hud } from './render/hud/hud';
import { LapClock } from './render/lapClock';
import { Opponents } from './render/opponents';
import { CLEAR, seeThrough } from './render/seeThrough';
import { Stage } from './render/stage';
import { Stirring } from './render/stirring';
import { TouchControls, canFill, fill } from './render/touchControls';
import type { Character } from './sim/character';
import { Battle } from './sim/combat/battle';
import type { Foe } from './sim/combat/foe';
import { Course, type Lap } from './sim/course';
import type { SimEvent } from './sim/events';
import { tuck } from './sim/trick';
import { View } from './sim/view';

/** A slow machine need not get smooth before the game begins (ms). */
const PATIENCE = 2500;

/** Wires simulation, input, camera and drawing together. */
export class Game {
  readonly stage: Stage;
  readonly world = new CollisionWorld();
  map: GameMap = chosenMap();
  level!: LevelBuilder;
  readonly input: Input;
  readonly battle: Battle;
  readonly course = new Course(this.map.lap);
  readonly player: Character;
  readonly daggers: [Weapon, Weapon];
  readonly sword: Weapon;
  readonly view = new View();
  readonly follow = new FollowCamera();
  readonly loop: FixedLoop;
  readonly animator: Animator;
  readonly opponents: Opponents;
  readonly effects: Effects;
  readonly sound: Sound;
  private readonly gates: Gates;
  private readonly stirring: Stirring;
  private readonly lapClock: LapClock;
  readonly options = { 'all numbers while playing': false, 'show body and velocity': false, 'show foot locks': false, 'show greybox': false, 'time scale': 1 };
  private readonly draw = new DebugDraw();
  private scenery!: Scenery;
  /** Pictures that both maps use. */
  private readonly kept: ReadonlySet<Texture>;
  /** The loading screen is back, for another map or to optimize. */
  private travelling = false;
  /** What everything was last made ready for, see `optimize`. */
  private ready = '';
  private readonly menu: Menu;
  /** Seconds in which the camera goes on moving behind the menu, because a slider changed where it belongs. */
  private framing = 0;
  /** The plain level underneath, built when somebody asks for it. */
  private greybox: Group | null = null;
  private readonly readout: Readout;
  private readonly help: Help;
  readonly hud: Hud;
  private readonly panel: DebugPanel;
  private readonly glass: TouchControls;
  readonly canvas: HTMLCanvasElement;
  /** Red edge of the picture after a blow. */
  private readonly pain = document.createElement('div');
  private ache = 0;
  /** The canvas has a new size. */
  private resized = false;
  private toldAboutLaps = false;
  /** Seconds a charge is held, and when the controller last hummed with it. */
  private held = 0;
  private hummed = 0;
  /** Length of the current hitstop. */
  private stopped = 0;
  /** Who the crosshair was on in the last frame, and how high up (m). */
  private sighted: Foe | null = null;
  private chest = 1;
  /** Lets tests drive the intent instead of the keyboard. */
  driver: ((dt: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, kestrel: KestrelData, private readonly skins: Skins) {
    this.canvas = canvas;
    this.kept = new Set(Object.values(skins).flatMap((s) => Object.values(s) as Texture[]));
    this.stage = new Stage(canvas);
    this.lay();
    this.animator = new Animator(kestrel);
    this.opponents = new Opponents(kestrel);
    this.stage.scene.add(this.animator.rig.object, this.opponents.object, this.draw.object);
    this.input = new Input(canvas);
    this.battle = new Battle(this.world);
    this.player = this.battle.player;
    const { grips } = this.animator.fighter;
    this.daggers = [new Weapon('dagger', grips[0]), new Weapon('dagger', grips[1])];
    this.sword = new Weapon('sword', grips[1]);
    this.animator.rig.bones[this.animator.sk.b.hand_l].add(this.daggers[0].object);
    this.animator.rig.bones[this.animator.sk.b.hand_r].add(this.daggers[1].object, this.sword.object);
    dress(this.animator.rig.object);
    seeThrough(this.animator.rig.object);
    this.effects = new Effects(this.battle, this.animator, () => (this.player.fight.arms === 'hands' ? [null, null] : this.animator.fighter.fusion.one ? [null, this.sword] : this.daggers), this.daggers, this.sword, this.opponents, this.stage.shimmer);
    this.gates = new Gates(this.course);
    this.stirring = new Stirring(this.world);
    this.stage.scene.add(this.effects.object, this.gates.object);
    this.sound = new Sound(this.follow.camera);
    this.sound.music.set(this.map.music);
    this.input.onPad = () => this.sound.wake();
    this.input.onCommand = (command) => this.command(command);
    this.input.onLoose = () => this.pause();
    this.input.onRefused = () => this.lapClock.say('Click to take the mouse', '', 4);
    addEventListener('blur', () => this.pause());
    document.addEventListener('visibilitychange', () => document.hidden && this.pause());
    addEventListener('keydown', (e) => {
      // Without a captured mouse Esc comes as a key, and also from inside the tuning panel.
      if (e.code === 'Escape' && !e.defaultPrevented && !this.loop.paused) this.pause();
    });
    // Safari holds a page inside another one at half the frames until the first touch.
    addEventListener('pointerup', () => this.stage.remeasure(), { once: true });
    this.pain.className = 'pain';
    this.readout = new Readout(document.body);
    this.lapClock = new LapClock(document.body, this.course);
    this.course.best = loadBest(this.map);
    document.body.append(this.pain);
    this.loop = new FixedLoop((dt) => this.tick(dt), (dt, alpha, real, raw) => this.frame(dt, alpha, real, raw));

    this.panel = new DebugPanel({
      view: this.options,
      maps: { names: MAPS.map((m) => m.name), now: this.map.name, go: (name) => void this.travel(MAPS.find((m) => m.name === name)!) },
      actions: {
        'Forget the best lap': () => {
          this.course.best = null;
          saveBest(this.map, null);
        },
      },
    });
    this.signpost();
    this.help = new Help(document.body);
    this.hud = new Hud(document.body);
    const arch = () => {
      this.command('gate');
      if (!this.course.running || this.toldAboutLaps) return;
      this.toldAboutLaps = true;
      this.lapClock.say('Hold the arch for a new lap', '', 3);
    };
    this.glass = new TouchControls(document.body, this.input, { gate: arch, lap: () => this.command('lap'), menu: () => this.pause() });
    this.menu = new Menu(document.body, this.course, {
      resume: () => this.resume(),
      command: (command) => {
        // The open panel keeps the mouse free.
        if (command === 'tuning' && !this.panel.open) this.panel.toggle();
        this.resume();
        if (command !== 'tuning') this.command(command);
      },
      travel: (map) => void this.travel(map),
      bestOf: (map) => (map === this.map ? this.course.best : loadBest(map))?.time ?? null,
      look: () => (this.framing = 0.8),
      taste: (name, voice) => this.sound.taste(name, voice),
      tune: () => this.sound.music.taste(),
      fill: canFill() ? fill : null,
    });

    this.visit(this.level.stations[0]);
    // Also hears about a phone that is turned, which not every browser reports as a new window size. It is told
    // after a picture was drawn, and a new size wipes the picture, so the change waits for the next one.
    new ResizeObserver(() => (this.resized = true)).observe(canvas);
    this.resize();
    this.stage.prepare(this.effects.hers.object, this.follow.camera);
  }

  /** Builds the map: what she stands on, and what it looks like. */
  private lay(): void {
    const { map, stage, world, skins } = this;
    this.level = map.build();
    world.clear();
    for (const c of this.level.colliders) world.add(c);
    fillSolid(world);
    stage.setMood(map.mood);
    document.documentElement.dataset.light = map.mood.day ? 'day' : 'night';
    this.scenery = map.scenery({ level: this.level, world, renderer: stage.renderer, far: stage.farShadow, env: stage.skyEnv, skins });
    stage.lamps = this.level.lamps;
    stage.scene.add(this.scenery.object);
  }

  private signpost(): void {
    this.panel.moved(this.map.name, this.level.stations.map((s) => ({ name: s.name, go: () => this.visit(s) })));
  }

  /** What the player asks of the game, from a key, a button or the menu. */
  private command(command: Command): void {
    if (command === 'menu') this.pause();
    else if (command === 'gate') this.goTo(this.player.spawn, this.player.spawnYaw);
    else if (command === 'lap') this.visit(this.level.stations[0]);
    else if (command === 'map') void this.travel(MAPS[(MAPS.indexOf(this.map) + 1) % MAPS.length]);
    else if (command === 'help') this.help.toggle();
    else {
      this.panel.toggle();
      // An open panel needs the mouse.
      if (this.panel.open) this.input.loosen();
    }
  }

  /** Stands still without a menu, for as long as the loading screen is there. */
  wait(): void {
    this.loop.paused = true;
    this.input.sleep();
    this.sound.pause();
  }

  pause(): void {
    if (this.loop.paused) return;
    this.wait();
    document.documentElement.classList.add('paused');
    this.menu.show(this.map, this.input.pad);
  }

  resume(): void {
    if (this.travelling) return;
    if (C.look.optimize && this.ready !== this.needs) return void this.optimizeFirst();
    const { input } = this;
    this.menu.hide();
    document.documentElement.classList.remove('paused');
    this.loop.paused = false;
    input.wake();
    this.sound.resume();
    if (input.device === 'keys' && !this.panel.open) input.grab();
  }

  /** Resolves when the picture runs smoothly, because the first few take the longest. Gives up after a moment on a slow machine. */
  async settled(): Promise<void> {
    const start = performance.now();
    let before = start;
    for (let smooth = 0; smooth < 3 && before - start < PATIENCE; ) {
      const now = await new Promise(requestAnimationFrame);
      smooth = now - before < 50 ? smooth + 1 : 0;
      before = now;
    }
    // Those were no measure of how fast this machine is.
    this.stage.remeasure();
  }

  /** The map, and the settings that need other shaders. */
  private get needs(): string {
    return [this.map.id, C.look.shadows > 0, C.look.smooth].join();
  }

  /**
   * Loads everything that would otherwise wait until it is first needed, and hold up the picture in the middle of a run or a fight: shaders,
   * shapes, pictures and sounds. For this the loading screen has to be there. `from` is how far its wing is filled already.
   */
  async optimize(from = 0): Promise<void> {
    const step = (share: number) => {
      showLoading(from + (1 - from) * share, 'Optimizing');
      return drawn();
    };
    try {
      await step(0.1);
      await this.stage.rehearse(this.follow.camera, (share) => step(0.1 + 0.7 * share));
      // A sound that does not arrive should not keep anybody waiting.
      await Promise.race([this.sound.ready(), new Promise((late) => setTimeout(late, PATIENCE))]);
    } catch (error) {
      // The game plays fine without it.
      console.warn(error);
    }
    await step(1);
    await this.settled();
    this.ready = this.needs;
  }

  /** The player turned it on in the menu, or changed something that needs it again. */
  private async optimizeFirst(): Promise<void> {
    this.travelling = true;
    await coverAgain('Optimizing');
    await this.optimize(0.15);
    this.travelling = false;
    uncover();
    this.resume();
  }

  /** Goes to another map. It is built on the spot, which takes a moment. */
  async travel(map: GameMap): Promise<void> {
    if (map === this.map || this.travelling) return;
    this.travelling = true;
    const playing = !this.loop.paused;
    if (playing) this.wait();
    await coverAgain(`To the ${map.name}`);
    this.switchTo(map);
    showLoading(0.8, `To the ${map.name}`);
    await drawn();
    await this.settled();
    if (C.look.optimize) await this.optimize(0.8);
    else showLoading(1, `To the ${map.name}`);
    this.travelling = false;
    uncover();
    if (playing) this.resume();
    else this.menu.arrived(map);
  }

  switchTo(map: GameMap): void {
    discard(this.scenery.object, this.kept);
    if (this.greybox) discard(this.greybox, this.kept);
    this.greybox = null;
    this.ready = '';
    this.map = map;
    rememberMap(map);
    this.lay();
    this.sound.music.set(map.music);
    this.course.lay(map.lap, loadBest(map));
    this.gates.lay();
    this.signpost();
    this.visit(this.level.stations[0]);
    this.stage.remeasure();
  }

  /** Goes to a station and gives up the lap. */
  visit(s: Station): void {
    this.course.reset();
    this.lapClock.clear();
    this.goTo(s.at, s.yaw);
  }

  goTo(at: Vector3, yaw: number): void {
    this.player.spawn.copy(at);
    this.player.spawnYaw = yaw;
    this.input.rest(this.player.intent);
    this.player.respawn();
    this.battle.fill(this.map.arena);
    this.input.yaw = yaw;
    this.input.pitch = 0.22;
    this.follow.snap(at);
  }

  resize(): void {
    this.resized = false;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.stage.resize(w, h);
    this.follow.camera.aspect = w / Math.max(1, h);
    this.follow.camera.updateProjectionMatrix();
  }

  private tick(dt: number): void {
    this.driver?.(dt);
    this.battle.tick(dt);
    this.course.tick(this.player, dt);
    // R goes back to the last gate, the clock keeps running.
    const back = this.course.checkpoint;
    if (back) {
      this.player.spawn.copy(back.at);
      this.player.spawnYaw = back.yaw;
    }
    if (this.battle.stop > 0) {
      this.stopped = this.loop.hold = Math.max(this.loop.hold, this.battle.stop);
      this.battle.stop = 0;
    }
  }

  /** What a moment does to the camera. */
  private feel(e: SimEvent): void {
    const { follow, player } = this;
    const kick = C.impact.shake;
    if (e.type === 'land') follow.kick(e.impact);
    else if (e.type === 'beat') follow.surge(e.light ? 0.35 : 0.6);
    else if (e.type === 'full') follow.surge(0.55);
    else if (e.type === 'respawn') {
      follow.snap(e.at);
      this.input.rest(this.player.intent);
    } else if (e.type === 'lock' && e.on) follow.acquire();
    else if (e.type === 'hit') follow.jolt(e.dir, kick * (e.weight === 'heavy' ? 2 : e.weight === 'finisher' ? 1.6 : e.weight === 'light' ? 0.8 : 0.35) * (1 + e.drive * 0.6));
    else if (e.type === 'hurt') follow.jolt(e.dir, kick * 2);
    else if (e.type === 'guard' && e.what !== 'up') follow.jolt(_p.subVectors(player.pos, e.at).setY(0).normalize(), kick * (e.what === 'break' ? 2.2 : 1));
    else if (e.type === 'fire') {
      // A push back from the hand, as much as she put into it.
      const k = e.gold ? 1.8 : e.charge > 0 ? 0.4 + 0.9 * e.charge : e.spell === 'bolt' ? 0.12 : 0.7;
      follow.jolt(_p.copy(player.intent.look).negate(), kick * k * (e.aimed ? 1 : 0.5));
    } else if (e.type === 'burst' && e.shot.magic?.aimed && e.shot.blast > 0) follow.jolt(_p.set(0, -1, 0), (kick * 9) / Math.max(4, e.shot.pos.distanceTo(player.pos)));
    else if (e.type === 'slam') follow.jolt(_p.set(0, -1, 0), (kick * 14) / Math.max(4, e.at.distanceTo(player.pos)));
    else if (e.type === 'dive' && e.landed) follow.jolt(_p.set(0, -1, 0), kick * 1.4);
    this.shake(e);
    if (e.type === 'hurt') this.ache = Math.max(this.ache, 0.45 + 0.55 * (1 - saturate(player.fight.health / C.kestrel.health)));
  }

  /** While she aims, the crosshair stays on whoever she has locked on to. */
  private sight(foe: Foe | null, dt: number): void {
    const actor = foe && this.opponents.actors.get(foe);
    if (!foe || !actor) return this.input.lockOn(null, 0, 0, dt);
    const goal = foe.height * (foe.up ? 0.62 : 0.3);
    this.chest = this.sighted === foe ? dampTo(this.chest, goal, 0.06, dt) : goal;
    this.sighted = foe;
    _p.subVectors(actor.position, this.view.pos);
    _p.y += this.chest;
    const { yaw, pitch } = lineTo(_p, this.follow.pivot);
    this.input.lockOn(foe, yaw, pitch, dt);
  }

  /** What a moment does to the hands. */
  private shake(e: SimEvent): void {
    const { input } = this;
    const p = input.device === 'keys' ? null : pulse(e, 'at' in e ? e.at.distanceTo(this.player.pos) : 0);
    if (!p) return;
    if (input.device === 'pad') input.pad.rumble(...p);
    // A phone only has on and off, so a lighter moment is a shorter one.
    else if (C.touch.buzz > 0) navigator.vibrate?.(Math.round(C.touch.buzz * (p[2] + (p[3] ?? 0) / 2) * 400 * Math.max(p[0], p[1] * 0.5)));
  }

  /** She holds a bolt that charges, and the controller hums along with it. */
  private tremble(dt: number): void {
    const { charge, over } = this.player.fight.aiming;
    this.held = charge > 0 ? this.held + dt : 0;
    if (this.input.device !== 'pad' || this.held < this.hummed + HUM) {
      if (!charge) this.hummed = 0;
      return;
    }
    this.hummed = this.held;
    const p = hum(charge, over, this.held);
    if (p) this.input.pad.hum(p[0], p[1], p[2]);
  }

  /** The page shows the buttons of whatever the player holds. */
  private outfit(dt: number): void {
    const { input } = this;
    const root = document.documentElement;
    if (root.dataset.device !== input.device) root.dataset.device = input.device;
    root.classList.toggle('upright', !mayTurn());
    root.classList.toggle('arrow', input.arrow > 0);
    this.help.update(input.device, input.pad.brand, input.pad.refused, dt);
    this.hud.visible = C.hud.show;
    this.hud.update(this.player, input.device, input.pad.brand, this.follow.camera, this.canvas.clientHeight, dt);
    if (input.device === 'touch') this.glass.update(this.player, dt);
  }

  private frame(dt: number, alpha: number, real: number, raw: number): void {
    const { player, view } = this;
    if (this.resized) this.resize();
    this.input.facing = player.yaw;
    const { aiming } = player.fight;
    this.input.aiming = aiming.on;
    // While she aims, the crosshair takes care of the target.
    const target = aiming.on ? null : player.fight.target;
    this.input.bearing = target ? yawOf(target.pos.x - player.pos.x, target.pos.z - player.pos.z) : null;
    if (this.loop.paused) {
      this.input.idle(raw);
      if (this.menu.active) this.menu.update(this.input.device, raw);
      else steer(this.input.pad, raw);
    } else if (!this.driver) this.input.sample(player.intent, real);
    // She aims from the picture that the player sees.
    const { camera } = this.follow;
    player.intent.eye.copy(camera.position);
    camera.getWorldDirection(player.intent.look);
    this.loop.timeScale = this.options['time scale'];
    this.loop.crawl = C.impact.crawl;
    CLEAR.value = C.camera.clear;
    view.update(player, alpha);
    for (const e of player.events) {
      this.feel(e);
      if (e.type === 'hit') this.course.strike();
    }
    this.animator.update(player, view, player.events, this.world, dt);
    this.opponents.update(this.battle, this.world, view.pos, alpha, dt, this.loop.hold > 0 ? saturate(this.loop.hold / this.stopped) : 0);
    const { fighter } = this.animator;
    const { fusion } = fighter;
    const glow = Math.max(fighter.glow, fusion.light);
    this.daggers.forEach((d, k) => d.update(fighter.daggers[k], glow));
    this.sword.update(fighter.sword, glow, fusion.grown);
    for (const e of player.events) {
      this.effects.handle(e, view);
      this.stirring.handle(e, view);
      this.sound.handle(e, player);
      this.hud.handle(e, player);
    }
    player.events.length = 0;
    for (const e of this.course.events) {
      this.lapClock.handle(e);
      this.sound.lap(e);
      if (e.type === 'gate') this.gates.pass(e.index);
      if (e.type === 'finish') {
        this.gates.pass(0);
        if (e.best) saveBest(this.map, e.lap);
      }
    }
    this.course.events.length = 0;
    this.tremble(real);
    this.lapClock.update(real);
    this.sound.update(player, this.animator.footing(), dt);
    const roll = player.state === 'wall' && player.wall!.run ? player.wall!.side * C.wall.camera * DEG : 0;
    const heavy = player.state === 'charge' ? player.fight.charge : player.state === 'strike' && player.fight.strike?.series === 'heavy' ? 1 : 0;
    this.sight(aiming.on ? player.fight.target : null, real);
    // A blow freezes the fighters, the camera keeps breathing.
    const low = player.height < C.body.height;
    this.follow.update({ pos: view.pos, vel: view.vel, speed: view.speed, grounded: player.ground.on, low, roll, wall: player.state === 'wall' && player.wall!.run ? player.wall : null, tucked: player.state === 'trick' && player.trick ? tuck(player.trick, view.time, view.pos.y) : 0, bounce: player.lastWall?.how === 'jumped' ? player.lastWall.normal : null, target: target?.pos ?? null, heavy, aiming: aiming.on, charge: aiming.charge }, this.input, this.world, this.framing > 0 ? raw : real);
    this.framing = this.loop.paused ? this.framing - raw : 0;
    this.follow.camera.updateMatrixWorld();
    this.effects.update(view, this.follow.camera, this.stage.renderer.domElement.height, alpha, dt, real);
    // Only the night has mist on the ground.
    if (!this.map.mood.day) this.stirring.update(this.battle, view, this.opponents.actors, player.state === 'strike' || player.state === 'charge' ? this.effects.blades() : [], dt);
    this.gates.update(this.follow.camera.position, real);
    this.ache *= Math.exp(-real * 2.6);
    this.pain.style.opacity = this.ache < 0.01 ? '0' : this.ache.toFixed(3);
    this.scenery.update(dt, real, {
      pixels: (0.5 * this.stage.renderer.domElement.height) / Math.tan((this.follow.camera.fov * DEG) / 2),
      eye: this.follow.camera.position,
      detail: this.stage.detail,
      bodies: [view.pos, ...[...this.opponents.actors.values()].map((a) => a.position)],
    });
    this.dress();
    this.drawDebug();
    const all = this.panel.open || this.options['all numbers while playing'];
    this.readout.visible = all || C.hud.fps;
    this.outfit(real);
    const { mouse } = this.input;
    this.readout.update(player, raw, all, `\nmouse   ${!this.input.locked ? 'free' : this.input.raw ? 'direct' : 'system'}, ${mouse.dropped} false jumps dropped`);
    this.stage.render(this.follow.camera, view.pos, real, raw);
  }

  private dress(): void {
    const plain = this.options['show greybox'];
    if (plain && !this.greybox) this.stage.scene.add((this.greybox = buildGreybox(this.level)));
    if (this.greybox) this.greybox.visible = plain;
    this.scenery.built.visible = !plain;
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

/** Changes with the gates, so a best lap never survives a change of the course. */
const layout = (map: GameMap) => map.lap.map((g) => `${g.at.x},${g.at.y},${g.at.z}`).join(' ');

function loadBest(map: GameMap): Lap | null {
  try {
    const saved = JSON.parse(localStorage.getItem(map.best) ?? 'null');
    const ok = saved?.layout === layout(map) && Number.isFinite(saved.time) && saved.splits?.length === map.lap.length && saved.splits.every(Number.isFinite);
    return ok ? { time: saved.time, splits: saved.splits } : null;
  } catch {
    return null;
  }
}

function saveBest(map: GameMap, lap: Lap | null): void {
  try {
    if (lap) localStorage.setItem(map.best, JSON.stringify({ layout: layout(map), ...lap }));
    else localStorage.removeItem(map.best);
  } catch {
    /* storage can be blocked, the best lap then lasts until the page closes */
  }
}

const _p = new Vector3();
