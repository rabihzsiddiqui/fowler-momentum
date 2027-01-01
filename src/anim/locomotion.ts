import { Vector3 } from 'three';
import { C } from '../config';
import { TAU, clamp, damp, dampTo, lerp, saturate, smoothstep, wrapAngle } from '../core/math';
import { RUN_CLIP_SPEED } from './clips';
import type { KestrelData, RunName } from './kestrel';
import { PoseMix } from './clips';
import { Pose } from './skeleton';

const RUNS: RunName[] = ['Run_Forward', 'Run_Back', 'Run_Left', 'Run_Right'];

/**
 * Idle and the four run clips as one blend space. The clips are lined up on their
 * measured foot contacts, so any mix of directions keeps clean steps.
 */
export class Locomotion {
  /** 0 to 1. The left foot is halfway through its contact at 0. */
  phase = 0;
  /** Share of running in the current pose. */
  run = 0;
  /** Stride length relative to the clips. */
  stride = 1;
  /** Steps are longer, knees higher and the body bounces more towards 1. */
  fast = 0;
  readonly contact: [boolean, boolean] = [true, true];
  /** 0 to 1 through the swing of each foot. */
  readonly swing: [number, number] = [0, 0];
  /** Direction of travel in her own space. */
  readonly direction = new Vector3(0, 0, 1);
  private readonly data: KestrelData;
  private readonly mix: PoseMix;
  private readonly scratch: Pose;
  private readonly idlePose: Pose;
  private readonly weights: Record<RunName, number> = { Run_Forward: 1, Run_Back: 0, Run_Left: 0, Run_Right: 0 };
  private idleTime = 0;
  /** Cycles per second at the speed she has. */
  rate = 1;
  private right = 0.5;
  private half = 0.1;

  constructor(data: KestrelData) {
    this.data = data;
    this.mix = new PoseMix(data.skeleton);
    this.scratch = new Pose(data.skeleton);
    this.idlePose = new Pose(data.skeleton);
  }

  /** `forward` and `left` are speeds in her own space. `pace` makes her steps quicker or slower than they would be. */
  advance(dt: number, forward: number, left: number, pace = 1): void {
    const speed = Math.hypot(forward, left);
    const wasRunning = this.run > 0.05;
    this.idleTime += dt;
    this.run = dampTo(this.run, smoothstep(0.15, C.gait.runBlend, speed), C.gait.idleBlend * 0.35, dt);
    if (!wasRunning && speed > 0.3) this.phase = 0.96;
    this.fast = smoothstep(C.run.speed * 0.95, C.sprint.speed, speed);
    if (speed > 0.3) {
      _d.set(left / speed, 0, forward / speed);
      this.direction.lerp(_d, damp(0.05, dt)).normalize();
      if (this.direction.lengthSq() < 0.5) this.direction.copy(_d);
    }

    const d = this.direction;
    const target: Record<RunName, number> = {
      Run_Forward: Math.max(0, d.z) ** 2,
      Run_Back: Math.max(0, -d.z) ** 2,
      Run_Left: Math.max(0, d.x) ** 2,
      Run_Right: Math.max(0, -d.x) ** 2,
    };
    let duration = 0;
    let right = 0;
    let half = 0;
    for (const n of RUNS) {
      this.weights[n] = target[n];
      const g = this.data.gaits[n];
      duration += g.clip.duration * target[n];
      right += g.right * target[n];
      half += g.half * target[n];
    }
    // Speed is shared between longer strides and quicker steps.
    const ratio = Math.max(0.05, speed / RUN_CLIP_SPEED);
    this.stride = clamp(ratio ** C.gait.strideShare * (1 + C.gait.sprintStride * this.fast), 0.3, 1.6);
    this.right = right;
    // Longer strides spend less of the cycle on the ground.
    this.half = half / Math.max(1, this.stride);
    const cycle = RUN_CLIP_SPEED * duration * this.stride;
    this.rate = Math.max(0.2, speed / cycle);
    if (speed > 0.05) this.phase = (this.phase + (speed / cycle) * dt * pace) % 1;

    const mids = [0, this.right];
    for (const k of [0, 1] as const) {
      const off = wrapAngle((this.phase - mids[k]) * TAU) / TAU;
      this.contact[k] = this.run < 0.35 || Math.abs(off) < this.half;
      this.swing[k] = saturate(((off < 0 ? off + 1 : off) - this.half) / (1 - 2 * this.half));
    }
  }

  /** Clip position for the current phase, used to line other motions up with the run. */
  evaluate(out: Pose, idle: Pose | null = null): void {
    const still = (p: Pose) => (idle ? p.copy(idle) : this.data.clips.Idle_Bolt.sample(this.idleTime, p));
    if (this.run > 0.001) {
      this.mix.begin();
      for (const n of RUNS) {
        const w = this.weights[n];
        if (w < 1e-3) continue;
        const g = this.data.gaits[n];
        this.mix.add(g.clip.sample((this.phase + g.start) * g.clip.duration, this.scratch), w);
      }
      out.copy(this.mix.out);
      if (this.run < 0.999) out.blend(still(this.idlePose), 1 - this.run);
    } else {
      still(out);
    }
  }

  /** Longer or shorter steps: feet reach further along the direction of travel around the hips. */
  warp(foot: Vector3, k: 0 | 1): void {
    if (this.run < 0.001) return;
    const s = lerp(1, this.stride, this.run);
    const along = foot.x * this.direction.x + foot.z * this.direction.z;
    foot.addScaledVector(this.direction, along * (s - 1));
    // Short steps stay low, sprint steps drive the knee up.
    const lift = foot.y - ANKLE;
    if (s < 1) foot.y = ANKLE + lift * Math.sqrt(s);
    foot.y += C.gait.kneeDrive * this.fast * Math.sin(this.swing[k] * Math.PI) ** 2;
  }

  /** The foot that was the last one to come down, and how far she has moved on over it, in parts of a cycle: 0 when it is right below her. */
  get last(): { foot: 0 | 1; past: number } {
    const [left, right] = [0, this.right].map((mid) => (this.phase - mid + this.half + 2) % 1);
    return left < right ? { foot: 0, past: left - this.half } : { foot: 1, past: right - this.half };
  }

  /** Part of a cycle until a foot comes down or has pushed her off, from 0 to 1. */
  until(k: 0 | 1, what: 'down' | 'off'): number {
    return (((k === 0 ? 0 : this.right) + (what === 'off' ? this.half : -this.half) - this.phase) % 1 + 2) % 1;
  }

  /** Phase of the run that starts with the given foot forward and about to land. */
  stepInto(side: 0 | 1): void {
    this.phase = ((side === 0 ? 0 : this.right) - this.half + 1) % 1;
    this.run = 1;
  }
}

const _d = new Vector3();
/** Height of her ankle above the ground when the foot is flat, heels included. */
export const ANKLE = 0.133;
