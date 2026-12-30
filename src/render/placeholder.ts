import { CapsuleGeometry, ConeGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { C } from '../config';
import { Spring } from '../core/math';
import type { Character } from '../sim/character';
import type { View } from '../sim/view';

/** Greybox stand-in for session 1, so movement can be judged before there is a model. */
export class Placeholder {
  readonly object = new Group();
  private readonly body = new Group();
  private readonly squash = new Spring();

  constructor() {
    const mat = new MeshStandardMaterial({ color: 0x2f5fd0, roughness: 0.6 });
    const capsule = new Mesh(new CapsuleGeometry(0.28, 1.16, 8, 20), mat);
    capsule.position.y = 0.86;
    const nose = new Mesh(new ConeGeometry(0.12, 0.35, 12), new MeshStandardMaterial({ color: 0xe8c15a }));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.35, 0.36);
    for (const m of [capsule, nose]) m.castShadow = true;
    this.body.add(capsule, nose);
    this.object.add(this.body);
  }

  update(c: Character, view: View, dt: number): void {
    this.object.position.copy(view.pos);
    this.object.rotation.y = view.yaw;
    const crouch = c.state === 'squat' ? 0.14 : 0;
    const bend = c.landing.since < 0.02 ? Math.min(C.land.kneeMax, c.landing.impact * C.land.kneeBend) : crouch;
    if (bend > this.squash.x) this.squash.set(bend);
    this.squash.update(crouch, C.land.kneeHalflife, dt);
    this.body.scale.y = 1 - this.squash.x / 1.72;
  }
}
