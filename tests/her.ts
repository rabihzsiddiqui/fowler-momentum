import fs from 'node:fs';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Animator } from '../src/anim/animator';
import { type KestrelData, readKestrel } from '../src/anim/kestrel';
import { FixedLoop } from '../src/core/loop';
import { View } from '../src/sim/view';
import type { Sim } from './sim';

/** Paint that goes nowhere, for textures drawn in code. */
const brush: object = new Proxy({}, { get: () => () => brush, set: () => true });
Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => brush }) } });

/** Reads her model without its pictures, because there is no screen here to decode them for. */
export async function readModel(): Promise<KestrelData> {
  const file = fs.readFileSync(new URL('../assets/kestrel.glb', import.meta.url));
  const size = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + size));
  delete json.images;
  delete json.textures;
  json.materials = json.materials.map((m: { name: string }) => ({ name: m.name }));
  let text = JSON.stringify(json);
  while (Buffer.byteLength(text) % 4) text += ' ';
  const head = Buffer.from(file.subarray(0, 20));
  const all = Buffer.concat([head, Buffer.from(text), file.subarray(20 + size)]);
  all.writeUInt32LE(all.length, 8);
  all.writeUInt32LE(Buffer.byteLength(text), 12);
  return readKestrel(await new GLTFLoader().parseAsync(new Uint8Array(all).buffer, ''));
}

/** Her drawn body, moved by the same loop as in the game. */
export class Her {
  readonly animator: Animator;
  private readonly view = new View();
  private readonly loop: FixedLoop;

  constructor(data: KestrelData, sim: Sim) {
    this.animator = new Animator(data);
    this.loop = new FixedLoop(
      (dt) => sim.battle.tick(dt),
      (dt, alpha) => {
        this.view.update(sim.c, alpha);
        this.animator.update(sim.c, this.view, sim.c.events, sim.world, dt);
        sim.c.events.length = 0;
      },
    );
  }

  /** Draws `seconds` at a picture rate. */
  play(seconds: number, fps: number, each?: () => void): this {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      this.loop.advance(1 / fps);
      each?.();
    }
    return this;
  }

  /** Height of every bone of the skirt over her hips, from the belt down or only at the hem. */
  skirt(hem = false): number[] {
    const { rig, sk } = this.animator;
    rig.object.updateMatrixWorld(true);
    const hips = rig.bones[sk.b.pelvis].getWorldPosition(new Vector3()).y;
    const bones = sk.garment.filter((g) => g.kind === 'skirt' && (!hem || g.along > 0.99));
    return bones.map((g) => rig.bones[g.index].getWorldPosition(new Vector3()).y - hips);
  }
}
