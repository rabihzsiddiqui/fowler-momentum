import { Group, type Material, type Mesh, type Object3D, Texture, type WebGLRenderer } from 'three';
import type { TrackName } from '../audio/music';
import type { CollisionWorld } from '../physics/world';
import { DAY, type Mood, NIGHT } from '../render/mood';
import type { Gate } from '../sim/course';
import type { Ring } from '../sim/combat/battle';
import type { LevelBuilder } from './builder';
import { Citadel } from './citadel';
import { Grounds } from './grounds';
import { ARENA as PEAK_ARENA, LAP as PEAK_LAP } from './peak';
import { buildPeak } from './peakRuins';
import { ARENA, LAP, buildPlayground } from './playground';
import { Surroundings } from './surroundings';
import type { FarShadow } from './surface';
import type { Skins } from './textures';

/** What a map needs to be drawn. */
export interface Kit {
  level: LevelBuilder;
  world: CollisionWorld;
  renderer: WebGLRenderer;
  far: FarShadow;
  /** What stone and metal reflect. */
  env: Texture;
  skins: Skins;
}

/** Who moves through the picture, for grass that bends and the like. */
export interface Watch {
  /** Pixels that one metre covers at a distance of one metre. */
  pixels: number;
  eye: { x: number; y: number; z: number };
  /** Below 1 on a machine that does not keep up, and then there is less grass. */
  detail: number;
  bodies: readonly { x: number; y: number; z: number }[];
}

export interface Scenery {
  readonly object: Object3D;
  /** The part of it that the plain level can stand in for. */
  readonly built: Object3D;
  /** `dt` is the time in the game, `real` the time that passed for the picture. */
  update(dt: number, real: number, watch: Watch): void;
}

/** A place to run: its course, its light and its look. */
export interface GameMap {
  id: string;
  name: string;
  /** What it says below the name in the menu. */
  about: string;
  mood: Mood;
  /** What plays there, or nothing. */
  music: TrackName | null;
  lap: readonly Gate[];
  arena: Ring;
  /** Where its best lap is kept. */
  best: string;
  build(): LevelBuilder;
  scenery(kit: Kit): Scenery;
}

/** The first one is where a new player starts. */
export const MAPS: readonly GameMap[] = [
  {
    id: 'peak', name: 'Training grounds', about: 'A grassy mountain top near sunset', mood: DAY, music: 'expanses', lap: PEAK_LAP, arena: PEAK_ARENA, best: 'kestrel.best.peak', build: buildPeak,
    scenery: (kit) => new Grounds(kit),
  },
  {
    id: 'citadel', name: 'Night citadel', about: 'Stone towers in the moonlight', mood: NIGHT, music: null, lap: LAP, arena: { ...ARENA, y: 0 }, best: 'kestrel.best', build: buildPlayground,
    scenery({ level, world, renderer, far, env, skins }) {
      const citadel = new Citadel(level, world, far, env, skins);
      const around = new Surroundings(skins, env, far);
      far.draw(renderer, citadel.solid, 8, 0);
      const object = new Group();
      object.add(citadel.object, around.object);
      return {
        object,
        built: citadel.object,
        update(dt, real, { pixels }) {
          citadel.update(dt);
          around.update(real, pixels);
        },
      };
    },
  },
];

const CHOICE = 'kestrel.map';

/** The map from the last visit. `?map=` in the address wins over it. */
export function chosenMap(): GameMap {
  let id = new URLSearchParams(location.search).get('map');
  try {
    id ??= localStorage.getItem(CHOICE);
  } catch {
    /* storage can be blocked */
  }
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}

export function rememberMap(map: GameMap): void {
  try {
    localStorage.setItem(CHOICE, map.id);
  } catch {
    /* storage can be blocked, the next visit then starts on the first map */
  }
}

/** Frees everything on the graphics card that only this object used. */
export function discard(object: Object3D, keep: ReadonlySet<Texture>): void {
  const drop = (value: unknown) => {
    if (value instanceof Texture && !keep.has(value)) value.dispose();
  };
  object.traverse((o) => {
    const mesh = o as Mesh;
    // Pictures that only a shader knows about are listed on the object.
    (o.userData.pictures as Texture[] | undefined)?.forEach(drop);
    mesh.geometry?.dispose();
    for (const m of mesh.material ? [mesh.material as Material | Material[]].flat() : []) {
      Object.values(m).forEach(drop);
      const { uniforms } = m as { uniforms?: Record<string, { value: unknown }> };
      if (uniforms) for (const u of Object.values(uniforms)) drop(u.value);
      m.dispose();
    }
  });
  object.removeFromParent();
}
