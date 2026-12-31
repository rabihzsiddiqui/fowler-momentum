import { Bone, Vector3 } from 'three';
import type { Pose, Skeleton } from '../skeleton';

/** From the last joint of a forefinger to its tip, on her right. */
const TIP = new Vector3(-0.00339, -0.01743, -0.01358);

/**
 * Her skeleton as Peak Fowler has it, facing -z instead of +z. The joints are the same and none of them is turned at rest, so the poses
 * of that game work on it as they are. There she casts with her right hand and here with her left, so `write` turns the result round
 * and swaps the sides: what is her right arm in here is her left one in this game.
 */
export class Frame {
  readonly bones = new Map<string, Bone>();
  /** Where each bone starts and ends at rest, from between her feet. */
  readonly rest = new Map<string, { start: Vector3; end: Vector3 }>();
  private readonly list: { bone: Bone; index: number }[] = [];

  constructor(private readonly sk: Skeleton) {
    for (let i = 0; i < sk.bodyCount; i++) {
      if (i === sk.b.root) continue;
      const name = sk.names[i];
      const above = this.bones.get(sk.names[sk.parents[i]]);
      const bone = new Bone();
      const { x, y, z } = sk.restPos[i];
      bone.position.set(-x, y, -z);
      above?.add(bone);
      const start = bone.position.clone();
      if (above) start.add(this.rest.get(sk.names[sk.parents[i]])!.start);
      this.bones.set(name, bone);
      this.rest.set(name, { start, end: start.clone() });
      this.list.push({ bone, index: i });
    }
    for (const side of [1, -1]) {
      const { start, end } = this.rest.get(side > 0 ? 'index_03_r' : 'index_03_l')!;
      end.set(TIP.x * side, TIP.y, TIP.z).add(start);
    }
  }

  /** Puts every bone of her body where the one on the other side has it in here. Cloth and face stay as they are. */
  write(out: Pose): void {
    for (const { bone, index } of this.list) {
      const { x, y, z, w } = bone.quaternion;
      const other = this.sk.mirror[index];
      out.rot[other].set(-x, -y, z, w);
      out.pos[other].copy(this.sk.restPos[other]);
    }
    const { root, pelvis } = this.sk.b;
    out.rot[root].copy(this.sk.restRot[root]);
    out.pos[root].copy(this.sk.restPos[root]);
    const { x, y, z } = this.list[0].bone.position;
    out.pos[pelvis].set(x, y, -z);
  }
}
