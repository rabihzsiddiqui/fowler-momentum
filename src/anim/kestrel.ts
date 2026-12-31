import { type AnimationClip, type Bone, type Mesh, type MeshStandardMaterial, type SkinnedMesh, type Texture, Group, Vector3 } from 'three';
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import url from '../../assets/kestrel.glb?url';
import type { Cape } from './cape';
import { CapeMesh } from './capeMesh';
import { CLIPS, Clip, type ClipName, type Gait, readGait } from './clips';
import { type BoneHull, readHull } from './hull';
import { MORPHS, type Pose, Skeleton } from './skeleton';
import { WingMesh } from './wingMesh';
import type { Wings } from './wings';

export type RunName = 'Run_Forward' | 'Run_Back' | 'Run_Left' | 'Run_Right';

/** Everything read from kestrel.glb once, shared by every copy of her skeleton. */
export interface KestrelData {
  scene: Group;
  skeleton: Skeleton;
  clips: Record<ClipName, Clip>;
  gaits: Record<RunName, Gait>;
  hull: BoneHull[];
}

/** Size of kestrel.glb, for servers that do not say how much is coming (bytes). */
const SIZE = 9.15e6;

/** `progress` hears how much of her has arrived, 0 to 1. */
export async function loadKestrel(progress: (share: number) => void): Promise<KestrelData> {
  const gltf = await new GLTFLoader().loadAsync(url, ({ loaded, total }) => progress(Math.min(1, loaded / Math.max(total, SIZE))));
  progress(1);
  return readKestrel(gltf);
}

export function readKestrel(gltf: GLTF): KestrelData {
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

/** How far the picture on her eyes moves per radian. An iris is a fifth of it wide and covers about 58 degrees of an eye. */
const IRIS = 0.2;

/** One drawable Kestrel. Takes a finished pose and puts it on the bones. */
export class Rig {
  readonly object = new Group();
  readonly bones: Bone[];
  private readonly faces: { influences: number[]; order: number[] }[] = [];
  private readonly cape: CapeMesh;
  private readonly feathers: WingMesh;
  /** The picture on her eyes, iris and all. */
  private readonly irises: Texture | null = null;

  constructor(data: KestrelData, cape: Cape, private readonly wings: Wings) {
    const model = clone(data.scene);
    // The cape of the model is baked into its clips. The real one takes its place and its cloth.
    const old = model.getObjectByName('Cape') as Mesh;
    old.removeFromParent();
    model.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      // Her skirt swings outside of the bounds at rest.
      mesh.frustumCulled = false;
      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        const dictionary = mesh.morphTargetDictionary;
        this.faces.push({ influences: mesh.morphTargetInfluences, order: MORPHS.map((m) => dictionary[m] ?? -1) });
      }
    });
    this.bones = data.skeleton.names.map((n) => model.getObjectByName(n) as Bone);
    const gold = model.getObjectByName('Gold') as Mesh;
    this.cape = new CapeMesh(cape, model.getObjectByName('Bodice') as SkinnedMesh, data.skeleton, this.bones, {
      cloth: old.material as MeshStandardMaterial,
      gold: gold.material as MeshStandardMaterial,
    });
    this.feathers = new WingMesh(wings, this.cape, gold.material as MeshStandardMaterial);
    const eyes = model.getObjectByName('Eyes') as Mesh;
    const material = (eyes.material as MeshStandardMaterial).clone();
    if (material.map) {
      // Both eyes share one picture that lies the same way on them, so moving it turns them together.
      this.irises = material.map = material.map.clone();
      if (material.emissiveMap) material.emissiveMap = this.irises;
      eyes.material = material;
    }
    this.object.add(model, this.cape.object, this.feathers.object);
  }

  /** Turns her eyes to her left, in radians. */
  look(left: number): void {
    if (this.irises) this.irises.offset.x = -left * IRIS;
  }

  apply(pose: Pose): void {
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].quaternion.copy(pose.rot[i]);
      this.bones[i].position.copy(pose.pos[i]);
      this.bones[i].scale.copy(pose.scl[i]);
    }
    for (const f of this.faces) f.order.forEach((slot, m) => slot >= 0 && (f.influences[slot] = Math.min(1, Math.max(0, pose.face[m]))));
    this.cape.update(this.object.quaternion, this.wings.out);
    this.feathers.update();
  }
}
