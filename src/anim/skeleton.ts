import { type Bone, Quaternion, Vector3 } from 'three';

/** Body bones promised by assets/kestrel-README.md. */
const BODY = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] as const;
const LIMBS = ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot'] as const;
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
export const BONE_COUNT = 159;
export const MORPHS = ['smirk', 'stare', 'wince', 'cry', 'blink', 'shout'] as const;
export type Morph = (typeof MORPHS)[number];

export type Side = 'l' | 'r';
type Core = (typeof BODY)[number] | `${(typeof LIMBS)[number]}_${Side}`;

function expectedNames(): string[] {
  const out: string[] = [...BODY];
  for (const s of ['l', 'r']) {
    for (const l of LIMBS) out.push(`${l}_${s}`);
    for (const f of FINGERS) for (const n of ['01', '02', '03']) out.push(`${f}_${n}_${s}`);
  }
  return out;
}

/** One bone of the skirt or cape. They all hang directly from the pelvis or from spine_03. */
export interface GarmentBone {
  index: number;
  kind: 'skirt' | 'cape';
  column: number;
  /** 0 at the seam, 1 at the hem. */
  along: number;
  /** The bone above it in the same column, or -1 at the seam. */
  above: number;
}

/** Bone names, parents and rest pose. Parents always come before their children. */
export class Skeleton {
  readonly names: string[] = [];
  readonly parents: number[] = [];
  readonly restPos: Vector3[] = [];
  readonly restRot: Quaternion[] = [];
  /** Bones 0 to bodyCount - 1 are her body, the rest are cloth. */
  readonly bodyCount: number;
  readonly garment: GarmentBone[] = [];
  /** Partner of each bone on the other side. */
  readonly mirror: number[] = [];
  private readonly byName = new Map<string, number>();
  readonly b: Record<Core, number>;

  constructor(root: Bone) {
    const body: Bone[] = [];
    const cloth: Bone[] = [];
    root.traverse((o) => {
      if (!(o as Bone).isBone) return;
      (/^(skirt|cape)_/.test(o.name) ? cloth : body).push(o as Bone);
    });
    for (const bone of [...body, ...cloth]) {
      this.byName.set(bone.name, this.names.length);
      this.names.push(bone.name);
      this.parents.push(bone === root ? -1 : (this.byName.get(bone.parent!.name) ?? -1));
      this.restPos.push(bone.position.clone());
      this.restRot.push(bone.quaternion.clone());
    }
    this.bodyCount = body.length;
    this.verify();

    this.b = Object.fromEntries([...BODY, ...LIMBS.flatMap((l) => [`${l}_l`, `${l}_r`])].map((n) => [n, this.index(n)])) as Record<Core, number>;
    this.names.forEach((n) => this.mirror.push(this.index(mirrorName(n))));

    const columns = new Map<string, { index: number; row: number }[]>();
    for (let i = this.bodyCount; i < this.names.length; i++) {
      const [kind, column, row] = this.names[i].split('_');
      const key = `${kind}_${column}`;
      if (!columns.has(key)) columns.set(key, []);
      columns.get(key)!.push({ index: i, row: Number(row) });
    }
    for (const [key, rows] of columns) {
      const [kind, column] = key.split('_');
      rows.sort((a, b) => a.row - b.row);
      const last = rows[rows.length - 1].row;
      rows.forEach((r, k) =>
        this.garment.push({
          index: r.index,
          kind: kind as 'skirt' | 'cape',
          column: Number(column),
          along: (r.row - rows[0].row) / (last - rows[0].row),
          above: k ? rows[k - 1].index : -1,
        }),
      );
    }
  }

  get count(): number {
    return this.names.length;
  }

  /** The same bones in a body of other proportions. `change` moves the joints, measured from their parents. */
  reshape(change: (name: string, p: Vector3) => void): Skeleton {
    const other = Object.create(this) as Skeleton;
    const restPos = this.restPos.map((p) => p.clone());
    this.names.forEach((n, i) => change(n, restPos[i]));
    return Object.defineProperty(other, 'restPos', { value: restPos });
  }
  index(name: string): number {
    const i = this.byName.get(name);
    if (i === undefined) throw new Error(`Bone "${name}" is missing from the model`);
    return i;
  }

  /** The names in the file have to match the README, or every pose below would be wrong. */
  private verify(): void {
    const missing = expectedNames().filter((n) => !this.byName.has(n));
    if (missing.length) throw new Error(`kestrel.glb does not match its README, missing bones: ${missing.join(', ')}`);
    if (this.count !== BONE_COUNT) throw new Error(`kestrel.glb has ${this.count} bones, its README says ${BONE_COUNT}`);
  }
}

function mirrorName(n: string): string {
  const garment = /^(skirt|cape)_(\d\d)_(\d+)$/.exec(n);
  if (garment) {
    const c = Number(garment[2]);
    const other = garment[1] === 'cape' ? 9 - c : c === 1 ? 1 : 26 - c;
    return `${garment[1]}_${String(other).padStart(2, '0')}_${garment[3]}`;
  }
  if (n.endsWith('_l')) return `${n.slice(0, -2)}_r`;
  if (n.endsWith('_r')) return `${n.slice(0, -2)}_l`;
  return n;
}

/** Local transforms of every bone, plus her face. */
export class Pose {
  readonly rot: Quaternion[];
  readonly pos: Vector3[];
  readonly scl: Vector3[];
  readonly face = new Float32Array(MORPHS.length);
  /**
   * Thigh rotations the cloth in this pose was made for. The garment layer compares
   * them with the final thighs, so cloth follows legs that were moved afterwards.
   */
  readonly clothLeg: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  /** Model space rotation of the pelvis and spine_03 that the cloth was made for. */
  readonly clothFrame: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  /** Every rotation above in one list. */
  readonly allRot: Quaternion[];

  constructor(sk: Skeleton) {
    this.rot = sk.restRot.map((q) => q.clone());
    this.allRot = [...this.rot, ...this.clothLeg, ...this.clothFrame];
    this.pos = sk.restPos.map((p) => p.clone());
    this.scl = sk.names.map(() => new Vector3(1, 1, 1));
  }

  copy(o: Pose, count = this.rot.length): this {
    for (let i = 0; i < count; i++) {
      this.rot[i].copy(o.rot[i]);
      this.pos[i].copy(o.pos[i]);
      this.scl[i].copy(o.scl[i]);
    }
    this.face.set(o.face);
    this.copyCloth(o);
    return this;
  }

  /** What the cloth expects from the body, without the cloth itself. */
  copyCloth(o: Pose): void {
    for (const k of [0, 1] as const) {
      this.clothLeg[k].copy(o.clothLeg[k]);
      this.clothFrame[k].copy(o.clothFrame[k]);
    }
  }

  /** Moves this pose towards `o`. */
  blend(o: Pose, w: number, from = 0, to = this.rot.length): this {
    if (w <= 0) return this;
    for (let i = from; i < to; i++) {
      nlerp(this.rot[i], o.rot[i], w);
      this.pos[i].lerp(o.pos[i], w);
      this.scl[i].lerp(o.scl[i], w);
    }
    for (let i = 0; i < this.face.length; i++) this.face[i] += (o.face[i] - this.face[i]) * w;
    for (const k of [0, 1] as const) {
      nlerp(this.clothLeg[k], o.clothLeg[k], w);
      nlerp(this.clothFrame[k], o.clothFrame[k], w);
    }
    return this;
  }

  /** Swaps left and right. Her skeleton is symmetrical, so this is exact. */
  mirrorFrom(o: Pose, sk: Skeleton): this {
    for (let i = 0; i < this.rot.length; i++) {
      const m = sk.mirror[i];
      const q = o.rot[m];
      this.rot[i].set(q.x, -q.y, -q.z, q.w);
      const p = o.pos[m];
      this.pos[i].set(-p.x, p.y, p.z);
      this.scl[i].copy(o.scl[m]);
    }
    this.face.set(o.face);
    for (const k of [0, 1] as const) {
      const q = o.clothLeg[1 - k];
      this.clothLeg[k].set(q.x, -q.y, -q.z, q.w);
      const f = o.clothFrame[k];
      this.clothFrame[k].set(f.x, -f.y, -f.z, f.w);
    }
    return this;
  }
}

/** Normalised linear blend, the short way round. */
export function nlerp(a: Quaternion, b: Quaternion, w: number): Quaternion {
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -w : w;
  const k = 1 - w;
  return a.set(a.x * k + b.x * s, a.y * k + b.y * s, a.z * k + b.z * s, a.w * k + b.w * s).normalize();
}

/** Bone transforms relative to the point between her feet. Only the body, cloth is placed by its own layer. */
export class ModelSpace {
  readonly rot: Quaternion[];
  readonly pos: Vector3[];
  private readonly sk: Skeleton;

  constructor(sk: Skeleton) {
    this.sk = sk;
    this.rot = sk.names.map(() => new Quaternion());
    this.pos = sk.names.map(() => new Vector3());
  }

  /** Forward kinematics for the body from bone `from` on. Children always follow their parents in the list. */
  solve(pose: Pose, from = 0): void {
    for (let i = from; i < this.sk.bodyCount; i++) this.solveOne(pose, i);
  }

  solveOne(pose: Pose, i: number): void {
    const p = this.sk.parents[i];
    if (p < 0) {
      this.rot[i].copy(pose.rot[i]);
      this.pos[i].copy(pose.pos[i]);
    } else {
      this.rot[i].multiplyQuaternions(this.rot[p], pose.rot[i]);
      this.pos[i].copy(pose.pos[i]).applyQuaternion(this.rot[p]).add(this.pos[p]);
    }
  }
}
