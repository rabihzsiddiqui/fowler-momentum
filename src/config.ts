/**
 * Every tuning value in the game lives here, and nowhere else.
 *
 * Each entry is [default, min, max, step, label]. Switches are [default, label].
 * The debug panel builds its sliders from this table, so a value added here
 * shows up there without any other change. Code reads the live values from `C`.
 *
 * Units: metres, seconds, degrees unless the label says otherwise.
 */

type Num = readonly [value: number, min: number, max: number, step: number, label: string];
type Bool = readonly [value: boolean, label: string];
type Entry = Num | Bool;
type Group = Readonly<Record<string, Entry>>;

const schema = {
  run: {
    speed: [7.6, 3, 12, 0.1, 'Run speed (m/s)'],
    accel: [38, 5, 120, 1, 'Acceleration (m/s²)'],
    decel: [34, 5, 120, 1, 'Braking, no input (m/s²)'],
    turnRate: [560, 60, 1440, 10, 'Turn rate at run (°/s)'],
    turnRateSprint: [250, 60, 1440, 10, 'Turn rate at sprint (°/s)'],
    turnLoss: [0.18, 0, 1, 0.01, 'Speed lost in hard turns'],
    pivotAngle: [125, 60, 180, 1, 'Plant and pivot past this angle (°)'],
    pivotBrake: [62, 10, 200, 1, 'Pivot braking (m/s²)'],
    facingHalflife: [0.055, 0.005, 0.4, 0.005, 'Facing catch-up half-life (s)'],
    slopeUphill: [0.16, 0, 0.8, 0.01, 'Uphill slowdown (at 45°)'],
    slopeDownhill: [0.14, 0, 0.8, 0.01, 'Downhill speed-up (at 45°)'],
    focusSpeed: [5.6, 2, 10, 0.1, 'Strafe speed while focused (m/s)'],
  },
  sprint: {
    speed: [11.8, 6, 18, 0.1, 'Sprint speed (m/s)'],
    accel: [15, 2, 60, 0.5, 'Acceleration past run speed (m/s²)'],
    overspeedDecay: [7, 0, 40, 0.5, 'Decay above top speed (m/s²)'],
  },
  jump: {
    height: [1.65, 0.4, 5, 0.05, 'Full jump height (m)'],
    anticipation: [0.065, 0, 0.25, 0.005, 'Crouch before take-off (s)'],
    cut: [0.45, 0, 1, 0.01, 'Speed kept when released early'],
    minRiseTime: [0.06, 0, 0.3, 0.01, 'Shortest hop before cut (s)'],
    coyote: [0.12, 0, 0.4, 0.01, 'Coyote time (s)'],
    buffer: [0.14, 0, 0.4, 0.01, 'Jump buffer (s)'],
    airJumps: [1, 0, 3, 1, 'Air jumps (Double_Jump clip)'],
    airJumpHeight: [1.25, 0.2, 4, 0.05, 'Air jump height (m)'],
    airAccel: [22, 0, 80, 1, 'Air acceleration (m/s²)'],
    airTurnRate: [150, 0, 720, 5, 'Air steering (°/s)'],
    airDrag: [3, 0, 40, 0.5, 'Air braking, no input (m/s²)'],
    slopeBoost: [0.4, 0, 1, 0.05, 'Upward speed gained from uphill'],
  },
  gravity: {
    rise: [27, 5, 80, 0.5, 'Gravity rising (m/s²)'],
    fall: [40, 5, 100, 0.5, 'Gravity falling (m/s²)'],
    hang: [0.46, 0.05, 1, 0.01, 'Apex gravity scale'],
    hangSpeed: [2.4, 0, 8, 0.1, 'Apex window, |vertical speed| (m/s)'],
    terminal: [34, 8, 80, 1, 'Terminal fall speed (m/s)'],
  },
  land: {
    softHeight: [2.4, 0.5, 8, 0.1, 'Soft landing below this fall (m)'],
    rollHeight: [4.2, 1, 12, 0.1, 'Auto roll above this fall (m)'],
    ragdollHeight: [11.5, 3, 40, 0.5, 'Knockdown above this fall (m)'],
    hardKeep: [0.72, 0, 1, 0.01, 'Speed kept on a hard landing'],
    hardTime: [0.32, 0, 1, 0.01, 'Hard landing recovery (s)'],
    kneeBend: [0.036, 0, 0.12, 0.001, 'Knee bend per m/s of impact (m)'],
    kneeMax: [0.36, 0, 0.6, 0.01, 'Deepest knee bend (m)'],
    kneeHalflife: [0.075, 0.01, 0.4, 0.005, 'Knee bend recovery half-life (s)'],
  },
  body: {
    radius: [0.28, 0.15, 0.5, 0.01, 'Capsule radius (m)'],
    height: [1.72, 1, 2.2, 0.01, 'Capsule height (m)'],
    crouchHeight: [0.72, 0.4, 1.4, 0.01, 'Slide and roll height (m)'],
    step: [0.42, 0.05, 0.8, 0.01, 'Step height (m)'],
    snap: [0.34, 0, 0.8, 0.01, 'Ground snap (m)'],
    slopeLimit: [48, 10, 80, 1, 'Steepest walkable slope (°)'],
  },
  camera: {
    distance: [4.7, 2, 12, 0.1, 'Distance (m)'],
    height: [1.42, 0.5, 3, 0.02, 'Pivot height (m)'],
    shoulder: [0.0, -1.5, 1.5, 0.05, 'Shoulder offset (m)'],
    sensitivity: [0.0023, 0.0003, 0.01, 0.0001, 'Mouse sensitivity'],
    followXZ: [0.045, 0, 0.4, 0.005, 'Follow half-life, flat (s)'],
    followY: [0.1, 0, 0.6, 0.005, 'Follow half-life, height (s)'],
    lookAhead: [0.09, 0, 0.5, 0.01, 'Look ahead (s of velocity)'],
    autoAlign: [1.1, 0, 6, 0.1, 'Swing behind her when steering'],
    fov: [62, 40, 100, 1, 'Field of view (°)'],
    sprintFov: [11, 0, 40, 0.5, 'Extra FOV at sprint (°)'],
    fovHalflife: [0.18, 0.01, 1, 0.01, 'FOV half-life (s)'],
    sprintPull: [0.7, 0, 3, 0.05, 'Extra distance at sprint (m)'],
    landDip: [0.018, 0, 0.1, 0.001, 'Landing dip per m/s (m)'],
  },
} as const satisfies Record<string, Group>;

type Widen<T> = T extends readonly [infer V, ...unknown[]] ? (V extends number ? number : boolean) : never;
export type Config = { -readonly [G in keyof typeof schema]: { -readonly [K in keyof (typeof schema)[G]]: Widen<(typeof schema)[G][K]> } };

function defaults(): Config {
  const out: Record<string, Record<string, number | boolean>> = {};
  for (const [group, entries] of Object.entries(schema)) {
    out[group] = {};
    for (const [key, entry] of Object.entries(entries as Group)) out[group][key] = entry[0];
  }
  return out as unknown as Config;
}

/** The live values. The debug panel writes to this object, everything else reads it. */
export const C: Config = defaults();

export interface EntryInfo {
  group: string;
  key: string;
  label: string;
  initial: number | boolean;
  min?: number;
  max?: number;
  step?: number;
}

export function entries(): EntryInfo[] {
  const out: EntryInfo[] = [];
  for (const [group, items] of Object.entries(schema)) {
    for (const [key, e] of Object.entries(items as Group)) {
      if (typeof e[0] === 'boolean') out.push({ group, key, label: e[1] as string, initial: e[0] });
      else {
        const n = e as Num;
        out.push({ group, key, label: n[4], initial: n[0], min: n[1], max: n[2], step: n[3] });
      }
    }
  }
  return out;
}

type Loose = Record<string, Record<string, number | boolean>>;

/** Values that differ from the defaults above, for saving and for pasting back into this file. */
export function changed(): Loose {
  const live = C as unknown as Loose;
  const out: Loose = {};
  for (const e of entries()) {
    const v = live[e.group][e.key];
    if (v !== e.initial) (out[e.group] ??= {})[e.key] = v;
  }
  return out;
}

export function applyChanges(values: unknown): void {
  if (!values || typeof values !== 'object') return;
  const live = C as unknown as Loose;
  for (const e of entries()) {
    const v = (values as Loose)[e.group]?.[e.key];
    if (typeof v === typeof e.initial && (typeof v !== 'number' || Number.isFinite(v))) live[e.group][e.key] = v;
  }
}

export function resetConfig(): void {
  const live = C as unknown as Loose;
  for (const e of entries()) live[e.group][e.key] = e.initial;
}
