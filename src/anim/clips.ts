import { type AnimationClip, Quaternion, Vector3 } from 'three';
import { clamp } from '../core/math';
import { MORPHS, ModelSpace, Pose, type Skeleton, nlerp } from './skeleton';

const FPS = 60;

/** Clips and timings as given in assets/kestrel-README.md. */
export const CLIPS = [
  'Idle_Bolt', 'Idle_Ember', 'Idle_Ray', 'Run_Forward', 'Run_Back', 'Run_Left', 'Run_Right', 'Jump', 'Jump_Running', 'Double_Jump',
  'Cast_Bolt_Quick', 'Cast_Bolt_Charged', 'Cast_Bolt_Gold', 'Cast_Ember', 'Cast_Ray',
] as const;
export type ClipName = (typeof CLIPS)[number];
/** Ground speed all four run clips were made for. */
export const RUN_CLIP_SPEED = 8.5;
export const JUMP_TIMES = { leave: 0.1, land: 0.83, doubleSecond: 0.46, doubleLand: 1.3 } as const;

const STRIDE = 10;
const _q = new Quaternion();


/** A baked clip resampled to evenly spaced frames, so any moment can be read cheaply and in any order. */
export class Clip {
  readonly name: ClipName;
  readonly duration: number;
  readonly loop: boolean;
  private readonly frames: number;
  private readonly data: Float32Array;
  private readonly face: Float32Array;
  private readonly bones: number;
  private readonly thighs: [number, number];
  private readonly spine: number[];

  constructor(source: AnimationClip, sk: Skeleton, faceOrder: number[]) {
    this.name = source.name as ClipName;
    this.duration = source.duration;
    this.loop = /^(Idle|Run)/.test(source.name);
    this.bones = sk.count;
    this.thighs = [sk.b.thigh_l, sk.b.thigh_r];
    this.spine = [sk.b.root, sk.b.pelvis, sk.b.spine_01, sk.b.spine_02, sk.b.spine_03];
    this.frames = Math.max(2, Math.round(this.duration * FPS) + 1);
    this.data = new Float32Array(this.frames * this.bones * STRIDE);
    this.face = new Float32Array(this.frames * MORPHS.length);

    for (let i = 0; i < this.bones; i++) {
      const rest = [...sk.restRot[i].toArray(), ...sk.restPos[i].toArray(), 1, 1, 1];
      for (let f = 0; f < this.frames; f++) this.data.set(rest, (f * this.bones + i) * STRIDE);
    }
    for (const track of source.tracks) {
      const [node, property] = track.name.split('.');
      const read = (track as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant();
      const at = (f: number) => read.evaluate(Math.min(this.duration, (f / (this.frames - 1)) * this.duration));
      if (property === 'morphTargetInfluences') {
        if (node !== 'Head') continue;
        for (let f = 0; f < this.frames; f++) {
          const v = at(f);
          for (let m = 0; m < MORPHS.length; m++) this.face[f * MORPHS.length + m] = v[faceOrder[m]];
        }
        continue;
      }
      const i = sk.index(node);
      const offset = property === 'quaternion' ? 0 : property === 'position' ? 4 : 7;
      const size = property === 'quaternion' ? 4 : 3;
      for (let f = 0; f < this.frames; f++) {
        const v = at(f);
        for (let k = 0; k < size; k++) this.data[(f * this.bones + i) * STRIDE + offset + k] = v[k];
      }
    }
  }

  /** Reads the pose at `t` seconds. Loops wrap, one-shots hold their ends. */
  sample(t: number, out: Pose, from = 0, to = this.bones): Pose {
    const u = this.loop ? (((t / this.duration) % 1) + 1) % 1 : clamp(t / this.duration, 0, 1);
    const x = u * (this.frames - 1);
    const f0 = Math.min(Math.floor(x), this.frames - 2);
    const w = x - f0;
    const d = this.data;
    for (let i = from; i < to; i++) {
      const a = (f0 * this.bones + i) * STRIDE;
      const b = a + this.bones * STRIDE;
      nlerp(out.rot[i].fromArray(d, a), _q.fromArray(d, b), w);
      out.pos[i].set(d[a + 4] + (d[b + 4] - d[a + 4]) * w, d[a + 5] + (d[b + 5] - d[a + 5]) * w, d[a + 6] + (d[b + 6] - d[a + 6]) * w);
      out.scl[i].set(d[a + 7] + (d[b + 7] - d[a + 7]) * w, d[a + 8] + (d[b + 8] - d[a + 8]) * w, d[a + 9] + (d[b + 9] - d[a + 9]) * w);
    }
    if (from === 0) {
      const n = MORPHS.length;
      for (let m = 0; m < n; m++) out.face[m] = this.face[f0 * n + m] * (1 - w) + this.face[(f0 + 1) * n + m] * w;
      out.clothLeg[0].copy(out.rot[this.thighs[0]]);
      out.clothLeg[1].copy(out.rot[this.thighs[1]]);
      const [root, pelvis, s1, s2, s3] = this.spine;
      out.clothFrame[0].multiplyQuaternions(out.rot[root], out.rot[pelvis]);
      out.clothFrame[1].copy(out.clothFrame[0]).multiply(out.rot[s1]).multiply(out.rot[s2]).multiply(out.rot[s3]);
    }
    return out;
  }
}

/** When each foot is on the ground during a run cycle. */
export interface Gait {
  clip: Clip;
  /** Clip position, 0 to 1, at the middle of the left foot's contact. All runs are lined up on this. */
  start: number;
  /** Middle of the right contact and half length of a contact, both in cycles after `start`. */
  right: number;
  half: number;
}

/** Finds the contacts by looking for feet that move backwards at exactly ground speed. */
export function readGait(clip: Clip, direction: Vector3, sk: Skeleton): Gait {
  const N = 192;
  const pose = new Pose(sk);
  const model = new ModelSpace(sk);
  const feet = [sk.b.foot_l, sk.b.foot_r].map((bone) => {
    const path: Vector3[] = [];
    for (let i = 0; i < N; i++) {
      clip.sample((i / N) * clip.duration, pose);
      model.solve(pose);
      path.push(model.pos[bone].clone());
    }
    const down: boolean[] = [];
    const h = clip.duration / N;
    const v = new Vector3();
    for (let i = 0; i < N; i++) {
      v.subVectors(path[(i + 2) % N], path[(i + N - 2) % N]).multiplyScalar(1 / (4 * h));
      down.push(v.addScaledVector(direction, RUN_CLIP_SPEED).setY(0).length() < 2.2 && path[i].y < 0.24);
    }
    // Average position on the circle, so a contact that spans the loop point works too.
    let sx = 0;
    let sy = 0;
    let n = 0;
    down.forEach((d, i) => {
      if (!d) return;
      sx += Math.cos((i / N) * Math.PI * 2);
      sy += Math.sin((i / N) * Math.PI * 2);
      n++;
    });
    return { mid: (Math.atan2(sy, sx) / (Math.PI * 2) + 1) % 1, half: n / N / 2 };
  });
  return {
    clip,
    start: feet[0].mid,
    right: (feet[1].mid - feet[0].mid + 1) % 1,
    half: (feet[0].half + feet[1].half) / 2,
  };
}

/** Weighted sum of several poses, for blend spaces. */
export class PoseMix {
  private total = 0;
  readonly out: Pose;
  constructor(sk: Skeleton) {
    this.out = new Pose(sk);
  }
  begin(): void {
    this.total = 0;
  }
  add(p: Pose, w: number): void {
    if (w <= 1e-4) return;
    this.total += w;
    if (this.total === w) this.out.copy(p);
    else this.out.blend(p, w / this.total);
  }
}

