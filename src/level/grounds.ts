import { Color, FrontSide, Group } from 'three';
import { Baker } from './bake';
import { Citadel } from './citadel';
import { Grass } from './grass';
import type { Kit, Scenery, Watch } from './maps';
import { groundMesh, sow } from './meadow';
import { ARENA, LAND, LOOP, SPOTS } from './peak';
import { BOULDERS } from './peakRuins';
import { Skyland, cragMaterial } from './skyland';
import { boulders } from './boulders';
import { C } from '../config';

/** Warm old limestone, overgrown. */
const STONES = {
  paving: new Color(1.5, 1.24, 0.92), ashlar: new Color(1.42, 1.16, 0.84), slate: new Color(0.95, 1, 1.12), roof: new Color(3.4, 1.5, 0.8), wood: new Color(1.3, 1.15, 0.95),
  shine: 0.6, moss: 0.85,
};

/** The training grounds: a mountain top in the late afternoon, over a sea of clouds. */
export class Grounds implements Scenery {
  readonly object = new Group();
  readonly built: Group;
  private readonly ruins: Citadel;
  private readonly around: Skyland;
  private readonly grass: Grass;

  constructor({ level, world, renderer, far, env, skins }: Kit) {
    const ground = level.terrain!;
    const field = {
      land: LAND, ground, loop: LOOP, worn: [ARENA],
      short: (s: { x: number; z: number }) => (Math.hypot(s.x - SPOTS.hillMid.x, s.z - SPOTS.hillMid.z) < 24 ? 5 : 2.6),
    };
    const growth = sow(field, world);
    const baker = new Baker(world, level.lamps);
    this.ruins = new Citadel(level, world, far, env, skins, STONES);
    this.built = this.ruins.object;
    const hills = groundMesh(field, growth, skins, env, far, (p, n) => baker.open(p, n));
    this.around = new Skyland(LAND, skins, env);
    this.grass = new Grass(growth, ground, far);
    const stone = cragMaterial(skins, env, 0.35);
    stone.side = FrontSide;
    const rocks = boulders(BOULDERS.map((r) => ({ ...r, y: ground.height(r.x, r.z) })), stone);
    this.object.add(hills, rocks, this.built, this.around.object, this.grass.object);
    far.draw(renderer, [...this.ruins.solid, hills, rocks], 0, 0);
  }

  update(dt: number, real: number, watch: Watch): void {
    this.ruins.update(dt);
    this.grass.update(real, watch.eye, watch.bodies, watch.detail);
    this.around.update(real, watch.pixels, C.day.motes);
  }
}
