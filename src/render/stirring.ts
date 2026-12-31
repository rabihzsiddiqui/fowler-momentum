import { DataUtils, Vector3 } from 'three';
import { C } from '../config';
import type { CollisionWorld } from '../physics/world';
import type { Battle } from '../sim/combat/battle';
import type { Foe } from '../sim/combat/foe';
import type { Shot } from '../sim/combat/shots';
import type { SimEvent } from '../sim/events';
import type { View } from '../sim/view';
import { STIRRED, STIRRED_AREA } from './mist';
import { CELL, FARTHEST, MistGrid, SIDE, type Stroke } from './mistGrid';

/*
 * What stirs the mist on the ground: whoever moves through it, jumps and landings, blades and spells. It reads the game
 * and never changes it, so everything plays the same with or without it.
 */

/** What somebody leaves behind as they move: how wide, how fully the air follows, how fast it parts, and how much mist goes for each metre. */
const WAKE = { radius: 0.95, hold: 9, aside: 0.55, clear: 1.7 };
const HEAVY_WAKE = { radius: 1.3, hold: 12, aside: 0.7, clear: 2 };
/** The share of their speed that the air behind somebody takes on. */
const FOLLOW = 0.45;
/** Slower than this (m/s) somebody leaves the mist alone, and a place this many metres from the last was not reached on foot. */
const SLOWEST = 0.4;
const LEAP = 3;
/** Eddies peel off behind a runner, left and right in turn: metres between them, to the side, their size, and their speed. */
const EDDIES = { every: 1.5, aside: 0.55, radius: 1, spin: 0.3 };
/** The height where solids have to stand to be in the way of the mist. */
const SHIN = 0.35;

/** Numbers as the graphics card wants them, worked out once: from -`FARTHEST` to `FARTHEST` in small steps. */
const STEPS = 4096;
const HALVES = Uint16Array.from({ length: STEPS + 1 }, (_, i) => DataUtils.toHalfFloat((i / STEPS) * 2 * FARTHEST - FARTHEST));

interface Walker {
  last: Vector3;
  /** Metres since the last eddy, and the side of the next one. */
  gone: number;
  side: number;
}

const _p = new Vector3();
const _q = new Vector3();
const _stroke: Stroke = { from: _p, to: _q, radius: 1, dragX: 0, dragZ: 0, hold: 0, aside: 0, clear: 0 };

export class Stirring {
  /** Absent while the mist lies still, so that it costs nothing. */
  private grid: MistGrid | null = null;
  private readonly walkers = new Map<Foe | 'her', Walker>();
  private readonly tips = [new Vector3(), new Vector3()];
  private cut = false;

  constructor(private readonly world: CollisionWorld) {
    STIRRED.dispose();
    STIRRED.image = { data: new Uint16Array(SIDE * SIDE * 4), width: SIDE, height: SIDE };
  }

  private start(): MistGrid {
    const free = (x: number, z: number) => this.world.distance(_p.set(x, SHIN, z), 0.1) > 0;
    this.walkers.clear();
    return (this.grid = new MistGrid(free));
  }

  handle(e: SimEvent, view: View): void {
    const { grid } = this;
    if (!grid) return;
    switch (e.type) {
      case 'jump':
        if (!e.air) grid.burst(view.pos, { radius: 1.3, speed: 2.4, clear: 0.35 });
        return;
      case 'beat':
        return grid.burst(view.pos, e.light ? { radius: 1.4, speed: 3, clear: 0.4 } : { radius: 2.2, speed: 6, clear: 0.7 });
      case 'land':
        return grid.burst(view.pos, { radius: 1.4 + Math.min(1, e.impact * 0.05), speed: 2 + Math.min(4, e.impact * 0.22), clear: 0.55 });
      case 'dodge':
        return grid.burst(view.pos, { radius: 1.4, speed: 3, clear: 0.4 });
      case 'dive':
        if (e.landed) grid.burst(view.pos, { radius: C.dive.reach * 1.4, speed: 7, clear: 0.85 });
        return;
      case 'slam':
        return grid.burst(e.at, { radius: e.radius * 1.5, speed: 8, clear: 0.9 });
      case 'shot':
        return this.cast(e.shot);
      case 'burst': {
        const { blast } = e.shot;
        return grid.burst(e.shot.pos, blast > 0 ? { radius: blast * 1.4, speed: 8, clear: 0.95 } : { radius: 1, speed: 3, clear: 0.4 });
      }
      case 'hit':
        return grid.burst(e.at, { radius: e.weight === 'heavy' ? 1.8 : 1.1, speed: e.weight === 'heavy' ? 5 : 2.8, clear: 0.4 });
      case 'foe':
        if (e.what === 'die' || e.what === 'return') grid.burst(e.foe.pos, { radius: 2, speed: 1.8, spin: 3, clear: 0.5 });
        return;
      case 'respawn':
        this.walkers.clear();
        return;
    }
  }

  /** A cast pushes the air ahead of the hand. */
  private cast(shot: Shot): void {
    const speed = Math.hypot(shot.vel.x, shot.vel.z) || 1;
    const x = shot.vel.x / speed;
    const z = shot.vel.z / speed;
    _p.copy(shot.pos).setY(shot.pos.y - 0.5);
    _q.copy(_p);
    _q.x += x * 1.5;
    _q.z += z * 1.5;
    this.grid!.stroke({ ..._stroke, radius: 1.1, dragX: x * 4, dragZ: z * 4, hold: 0.6, aside: 0.8, clear: 0.35 });
  }

  /** Follows everybody to where they are drawn now and lets the mist flow. `tips` are the points of the blades that cut right now. */
  update(battle: Battle, view: View, places: ReadonlyMap<Foe, { position: Vector3 }>, tips: readonly Vector3[], dt: number): void {
    if (!C.shading.full || !C.mist.stir || C.mist.amount <= 0) {
      if (this.grid) STIRRED_AREA.set(0, 0, 0, 0);
      this.grid = null;
      return;
    }
    const grid = this.grid ?? this.start();
    if (dt <= 0) return;
    grid.strength = C.mist.strength;
    grid.follow(view.pos.x, view.pos.z);
    this.walk('her', view.pos, WAKE, dt);
    for (const foe of this.walkers.keys()) if (foe !== 'her' && !places.has(foe)) this.walkers.delete(foe);
    for (const [foe, { position }] of places) this.walk(foe, position, foe.kind === 'brute' ? HEAVY_WAKE : WAKE, dt);
    for (const { pos, vel } of battle.shots) {
      // A spell in flight draws a thin line through the mist.
      _q.copy(pos);
      _p.copy(pos).addScaledVector(vel, -dt);
      grid.stroke({ ..._stroke, radius: 0.6, dragX: vel.x * 0.08, dragZ: vel.z * 0.08, hold: 0.5, aside: 1.5, clear: 0.5 });
    }
    tips.forEach((tip, i) => {
      if (this.cut) {
        _p.copy(this.tips[i]);
        _q.copy(tip);
        const share = 0.3 / dt;
        grid.stroke({ ..._stroke, radius: 0.7, dragX: (_q.x - _p.x) * share, dragZ: (_q.z - _p.z) * share, hold: 1 - Math.exp(-20 * dt), aside: 0.6, clear: 1 - Math.exp(-1.2 * _p.distanceTo(_q)) });
      }
      this.tips[i].copy(tip);
    });
    this.cut = tips.length > 0;
    if (grid.update(dt)) this.show(grid);
  }

  private walk(who: Foe | 'her', now: Vector3, wake: typeof WAKE, dt: number): void {
    const w = this.walkers.get(who);
    if (!w) {
      this.walkers.set(who, { last: now.clone(), gone: 0, side: 1 });
      return;
    }
    const x = now.x - w.last.x;
    const z = now.z - w.last.z;
    const gone = Math.hypot(x, z);
    const speed = gone / dt;
    if (speed >= SLOWEST && gone <= LEAP) {
      this.grid!.stroke({
        from: w.last, to: now, radius: wake.radius, dragX: (x / dt) * FOLLOW, dragZ: (z / dt) * FOLLOW,
        hold: 1 - Math.exp(-wake.hold * dt), aside: wake.aside * speed * Math.min(1, wake.hold * dt), clear: 1 - Math.exp(-wake.clear * gone),
      });
      w.gone += gone;
      if (w.gone >= EDDIES.every) {
        w.gone = 0;
        w.side *= -1;
        const off = (EDDIES.aside * w.side) / gone;
        this.grid!.burst(_p.set(now.x - z * off, now.y, now.z + x * off), { radius: EDDIES.radius, spin: -w.side * speed * EDDIES.spin });
      }
    }
    w.last.copy(now);
  }

  /** Hands the grid to the graphics card. */
  private show({ density, carriedX, carriedZ, minX, minZ }: MistGrid): void {
    const data = STIRRED.image.data as Uint16Array;
    const scale = STEPS / (2 * FARTHEST);
    for (let i = 0, at = 0; i < density.length; i++, at += 4) {
      data[at] = HALVES[((density[i] + FARTHEST) * scale + 0.5) | 0];
      data[at + 1] = HALVES[((carriedX[i] + FARTHEST) * scale + 0.5) | 0];
      data[at + 2] = HALVES[((carriedZ[i] + FARTHEST) * scale + 0.5) | 0];
    }
    STIRRED.needsUpdate = true;
    STIRRED_AREA.set(minX, minZ, 1 / (SIDE * CELL), 1 / (SIDE * CELL));
  }
}
