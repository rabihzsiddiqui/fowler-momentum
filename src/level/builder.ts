import { Euler, Quaternion, Vector3 } from 'three';
import { ArcCollider, BoxCollider, type Collider, type Surface } from '../physics/colliders';
import type { GroundCollider } from '../physics/ground';

/** Named looks. The greybox and the art pass each decide what these become. */
export type Look = 'floor' | 'stone' | 'dark' | 'trim' | 'roof' | 'wood' | 'rail' | 'accent';

export interface Turn {
  /** Degrees around y, then tilt around the local x, then the local z. */
  yaw?: number;
  pitch?: number;
  roll?: number;
}

export interface BoxPart {
  kind: 'box';
  look: Look;
  center: Vector3;
  size: Vector3;
  rotation: Quaternion;
  surface: Surface;
}
export interface ArcPart {
  kind: 'arc';
  look: Look;
  center: Vector3;
  inner: number;
  outer: number;
  height: number;
  from: number;
  sweep: number;
  surface: Surface;
}
export type Part = BoxPart | ArcPart;

export interface Label {
  text: string;
  at: Vector3;
  yaw: number;
  size: number;
  /** Lies on the ground, or stands upright. */
  flat: boolean;
}

export interface Station {
  name: string;
  at: Vector3;
  yaw: number;
}

/** Something that gives light. `glow` is only the light, without an object. */
export interface Lamp {
  kind: 'lantern' | 'brazier' | 'glow';
  at: Vector3;
  color: number;
  power: number;
  /** Metres. */
  reach: number;
}

/** Decoration nobody can touch. The greybox leaves it out. */
export type Prop =
  | { kind: 'banner'; at: Vector3; yaw: number; width: number; length: number }
  | { kind: 'arrow'; at: Vector3; yaw: number; size: number }
  | { kind: 'window'; at: Vector3; yaw: number; width: number; height: number }
  | { kind: 'circle'; at: Vector3; radius: number }
  | { kind: 'spire'; at: Vector3; radius: number; height: number }
  | { kind: 'crystal'; at: Vector3; size: number };

const RAD = Math.PI / 180;

/** Two smaller layers of stone under platforms that stick out. */
export function brackets(p: BoxPart): Pick<BoxPart, 'center' | 'size'>[] {
  const low = p.center.y - p.size.y / 2;
  if (p.look !== 'stone' || low <= 2.5 || p.size.x <= 3 || p.size.z <= 3 || Math.abs(p.rotation.x) + Math.abs(p.rotation.z) > 1e-3) return [];
  return [1, 2].map((i) => ({ center: p.center.clone().setY(low - (i - 0.5) * 0.35), size: new Vector3(p.size.x * (1 - i * 0.2), 0.35, p.size.z * (1 - i * 0.2)) }));
}

/** Collects the level as plain data. Solids and visuals come from the same parts, so they always agree. */
export class LevelBuilder {
  readonly parts: Part[] = [];
  readonly colliders: Collider[] = [];
  readonly labels: Label[] = [];
  readonly stations: Station[] = [];
  readonly lamps: Lamp[] = [];
  readonly props: Prop[] = [];
  /** Hills to stand on, instead of a flat floor. */
  terrain: GroundCollider | null = null;

  /** Lays the ground everything else stands on. */
  land(ground: GroundCollider): void {
    this.terrain = ground;
    this.colliders.push(ground);
  }

  /** A box standing on `bottom`, centred on x and z. */
  box(x: number, bottom: number, z: number, w: number, h: number, d: number, look: Look = 'stone', opts: Surface & Turn & { ghost?: boolean } = {}): void {
    const center = new Vector3(x, bottom + h / 2, z);
    const size = new Vector3(w, h, d);
    const rotation = new Quaternion().setFromEuler(new Euler((opts.pitch ?? 0) * RAD, (opts.yaw ?? 0) * RAD, (opts.roll ?? 0) * RAD, 'YXZ'));
    const surface = { climb: opts.climb ?? true, wallRun: opts.wallRun };
    const part: BoxPart = { kind: 'box', look, center, size, rotation, surface };
    this.parts.push(part);
    if (opts.ghost) return;
    this.colliders.push(new BoxCollider(center, size, rotation, surface));
    for (const k of brackets(part)) this.colliders.push(new BoxCollider(k.center, k.size, rotation, { climb: false }));
  }

  /** A platform given by its top. */
  slab(x: number, top: number, z: number, w: number, d: number, thick = 0.6, look: Look = 'stone', opts: Surface & Turn = {}): void {
    this.box(x, top - thick, z, w, thick, d, look, opts);
  }

  /** A slope whose top surface runs from one point to another. */
  ramp(from: [number, number, number], to: [number, number, number], width: number, look: Look = 'stone', thick = 0.5): void {
    const a = new Vector3(...from);
    const b = new Vector3(...to);
    const flat = Math.hypot(b.x - a.x, b.z - a.z);
    const length = a.distanceTo(b);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const pitch = -Math.atan2(b.y - a.y, flat);
    const rotation = new Quaternion().setFromEuler(new Euler(pitch, yaw, 0, 'YXZ'));
    const center = a.add(b).multiplyScalar(0.5).addScaledVector(new Vector3(0, 1, 0).applyQuaternion(rotation), -thick / 2);
    const size = new Vector3(width, thick, length);
    this.parts.push({ kind: 'box', look, center, size, rotation, surface: { climb: false } });
    this.colliders.push(new BoxCollider(center, size, rotation, { climb: false }));
  }

  /** Steps climbing along `yaw` from (x, y, z), which is the foot of the first riser. */
  stairs(x: number, y: number, z: number, yawDeg: number, width: number, count: number, rise: number, run: number, look: Look = 'stone'): void {
    const s = Math.sin(yawDeg * RAD);
    const c = Math.cos(yawDeg * RAD);
    for (let i = 0; i < count; i++) {
      const mid = (i + 0.5) * run;
      this.box(x + s * mid, y, z + c * mid, width, rise * (i + 1), run, look, { yaw: yawDeg, climb: false });
    }
  }

  /** A bent wall. Angles are yaws in degrees. */
  arc(x: number, bottom: number, z: number, inner: number, outer: number, h: number, from: number, sweep: number, look: Look = 'stone', surface: Surface = {}): void {
    const center = new Vector3(x, bottom, z);
    this.parts.push({ kind: 'arc', look, center, inner, outer, height: h, from: from * RAD, sweep: sweep * RAD, surface });
    this.colliders.push(new ArcCollider(center, inner, outer, h, from * RAD, sweep * RAD, surface));
  }

  label(text: string, x: number, y: number, z: number, yawDeg: number, size = 1, flat = true): void {
    this.labels.push({ text, at: new Vector3(x, y, z), yaw: yawDeg * RAD, size, flat });
  }

  lamp(kind: Lamp['kind'], x: number, y: number, z: number, power = 1, color = kind === 'glow' ? 0x3f7dff : 0xffa04a, reach = 9): void {
    this.lamps.push({ kind, at: new Vector3(x, y, z), color, power, reach });
  }

  /** Cloth hanging from its top edge, facing `yaw`. */
  banner(x: number, y: number, z: number, yawDeg: number, width = 1.4, length = 3.6): void {
    this.props.push({ kind: 'banner', at: new Vector3(x, y, z), yaw: yawDeg * RAD, width, length });
  }

  /** Glowing arrow on the ground that shows the way. */
  arrow(x: number, y: number, z: number, yawDeg: number, size = 1.5): void {
    this.props.push({ kind: 'arrow', at: new Vector3(x, y, z), yaw: yawDeg * RAD, size });
  }

  /** Lit window on a wall that faces `yaw`. */
  window(x: number, y: number, z: number, yawDeg: number, width = 0.7, height = 1.5): void {
    this.props.push({ kind: 'window', at: new Vector3(x, y, z), yaw: yawDeg * RAD, width, height });
  }

  circle(x: number, y: number, z: number, radius: number): void {
    this.props.push({ kind: 'circle', at: new Vector3(x, y, z), radius });
  }

  spire(x: number, y: number, z: number, radius: number, height: number): void {
    this.props.push({ kind: 'spire', at: new Vector3(x, y, z), radius, height });
  }

  crystal(x: number, y: number, z: number, size: number): void {
    this.props.push({ kind: 'crystal', at: new Vector3(x, y, z), size });
    this.pillar(x, y - size * 1.28, z, size * 0.23, size * 2.56);
    this.pillar(x, y - size * 0.77, z, size * 0.58, size * 1.54);
  }

  /** Something round to bump into, for decoration that is drawn elsewhere. */
  pillar(x: number, bottom: number, z: number, radius: number, h: number): void {
    this.colliders.push(new ArcCollider(new Vector3(x, bottom, z), 0, radius, h, 0, Math.PI * 2, { climb: false }));
  }

  station(name: string, x: number, y: number, z: number, yawDeg: number): void {
    this.stations.push({ name, at: new Vector3(x, y, z), yaw: yawDeg * RAD });
  }
}
