import { type AnimationClip, type Bone, type Mesh, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import url from '../../assets/kestrel.glb?url';
import { CLIPS, Clip, type ClipName, type Gait, readGait } from './clips';
import { type BoneHull, readHull } from './hull';
import { MORPHS, type Pose, Skeleton } from './skeleton';

export type RunName = 'Run_Forward' | 'Run_Back' | 'Run_Left' | 'Run_Right';

/** Everything read from kestrel.glb once, shared by every copy of her skeleton. */
export interface KestrelData {
  scene: Group;
  skeleton: Skeleton;
  clips: Record<ClipName, Clip>;
  gaits: Record<RunName, Gait>;
  hull: BoneHull[];
}

export async function loadKestrel(): Promise<KestrelData> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene.getObjectByName('root') as Bone;
  const skeleton = new Skeleton(root);
  const head = gltf.scene.getObjectByName('Head') as Mesh;
  const order = MORPHS.map((m) => {
    const i = head.morphTargetDictionary?.[m];
    if (i === undefined) throw new Error(`kestrel.glb has no face shape "${m}"`);
    return i;
  });
  const clips = {} as Record<ClipName, Clip>;
  for (const name of CLIPS) {
    const source = gltf.animations.find((a: AnimationClip) => a.name === name);
    if (!source) throw new Error(`kestrel.glb has no animation "${name}"`);
    clips[name] = new Clip(source, skeleton, order);
  }
  const gaits = {
    Run_Forward: readGait(clips.Run_Forward, new Vector3(0, 0, 1), skeleton),
    Run_Back: readGait(clips.Run_Back, new Vector3(0, 0, -1), skeleton),
    Run_Left: readGait(clips.Run_Left, new Vector3(1, 0, 0), skeleton),
    Run_Right: readGait(clips.Run_Right, new Vector3(-1, 0, 0), skeleton),
  };
  return { scene: gltf.scene as Group, skeleton, clips, gaits, hull: readHull(gltf.scene, skeleton) };
}

/** One drawable Kestrel. Takes a finished pose and puts it on the bones. */
export class Rig {
  readonly object = new Group();
  readonly bones: Bone[];
  private readonly faces: { influences: number[]; order: number[] }[] = [];

  constructor(data: KestrelData) {
    const model = clone(data.scene);
    model.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      // Her cape swings outside of the bounds at rest.
      mesh.frustumCulled = false;
      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        const dictionary = mesh.morphTargetDictionary;
        this.faces.push({ influences: mesh.morphTargetInfluences, order: MORPHS.map((m) => dictionary[m] ?? -1) });
      }
    });
    this.bones = data.skeleton.names.map((n) => model.getObjectByName(n) as Bone);
    this.object.add(model);
  }

  apply(pose: Pose): void {
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].quaternion.copy(pose.rot[i]);
      this.bones[i].position.copy(pose.pos[i]);
      this.bones[i].scale.copy(pose.scl[i]);
    }
    for (const f of this.faces) f.order.forEach((slot, m) => slot >= 0 && (f.influences[slot] = Math.min(1, Math.max(0, pose.face[m]))));
  }
}
