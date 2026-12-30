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
  vault: {
    auto: [true, 'Vault without pressing jump'],
    minSpeed: [3.6, 0, 10, 0.1, 'Slowest approach (m/s)'],
    maxHeight: [1.32, 0.6, 2, 0.01, 'Highest vault (m)'],
    maxDepth: [1.75, 0.2, 4, 0.05, 'Deepest vault (m)'],
    lead: [0.17, 0.02, 0.5, 0.005, 'Starts this long before the obstacle (s)'],
    maxAngle: [62, 10, 85, 1, 'Widest approach angle (°)'],
    minTime: [0.4, 0.15, 1, 0.01, 'Shortest vault (s)'],
    maxTime: [0.62, 0.2, 1.5, 0.01, 'Longest vault (s)'],
    clearance: [0.04, -0.2, 0.5, 0.01, 'Height over the top (m)'],
    keep: [0.98, 0, 1.3, 0.01, 'Speed kept'],
    straighten: [0.3, 0, 1, 0.01, 'Turns towards straight across'],
    kongDepth: [0.8, 0.1, 3, 0.05, 'Two hands from this depth on (m)'],
  },
  ledge: {
    reach: [2.12, 1, 3, 0.01, 'Hands reach this high above her feet (m)'],
    grabDistance: [0.62, 0.3, 1.5, 0.01, 'Grab distance to the wall (m)'],
    maxFallSpeed: [15, 2, 40, 0.5, 'Too fast to grab (m/s)'],
    snapTime: [0.15, 0.02, 0.5, 0.01, 'Pull into the hang (s)'],
    hangDrop: [1.94, 1.2, 2.4, 0.01, 'Feet hang below the edge (m)'],
    wallGap: [0.36, 0.1, 0.8, 0.01, 'Hips to the wall (m)'],
    autoClimb: [0.2, 0, 1, 0.01, 'Climb after, holding forward (s)'],
    shimmy: [1.5, 0, 5, 0.1, 'Sideways along the ledge (m/s)'],
    kickOut: [5.6, 0, 14, 0.1, 'Kick off, away (m/s)'],
    kickUp: [1.35, 0, 4, 0.05, 'Kick off, height (m)'],
    dropDelay: [0.35, 0, 1, 0.01, 'No new grab after letting go (s)'],
  },
  mantle: {
    groundHeight: [2.35, 1, 3, 0.01, 'Highest wall climbed from the ground (m)'],
    lowTime: [0.36, 0.1, 1.2, 0.01, 'Hop onto something low (s)'],
    highTime: [0.66, 0.2, 2, 0.01, 'Climb at full height (s)'],
    exitSpeed: [4.6, 0, 12, 0.1, 'Speed after a full climb (m/s)'],
    lowKeep: [0.92, 0, 1.2, 0.01, 'Speed kept on low ones'],
  },
  wallRun: {
    minSpeed: [4.2, 0, 10, 0.1, 'Slowest entry along the wall (m/s)'],
    maxAngle: [58, 10, 85, 1, 'Steepest entry angle (°)'],
    reach: [0.66, 0.3, 1.2, 0.01, 'Catches walls within (m)'],
    gap: [0.36, 0.28, 0.8, 0.01, 'Body to the wall (m)'],
    speed: [9.2, 3, 16, 0.1, 'Speed (m/s)'],
    accel: [9, 0, 40, 0.5, 'Pull towards that speed (m/s²)'],
    lift: [1.5, 0, 6, 0.1, 'Upward kick on entry (m/s)'],
    maxRise: [5.2, 0, 14, 0.1, 'Fastest climb on entry (m/s)'],
    hold: [1.25, 0, 4, 0.05, 'Holds height for (s)'],
    gravity: [0.2, 0, 1, 0.01, 'Gravity scale while holding'],
    after: [0.34, 0, 1, 0.01, 'Gravity scale afterwards'],
    time: [2.2, 0.2, 6, 0.1, 'Longest wall run (s)'],
    letGo: [0.12, 0, 0.5, 0.01, 'Drops this long after steering away (s)'],
  },
  wallJump: {
    compress: [0.07, 0, 0.25, 0.005, 'Plant and compress (s)'],
    height: [1.95, 0.5, 5, 0.05, 'Jump height (m)'],
    out: [6.6, 1, 14, 0.1, 'Push away from the wall (m/s)'],
    keep: [0.92, 0, 1.2, 0.01, 'Speed kept along the wall'],
    steer: [0.35, 0, 1, 0.01, 'Stick shapes the push'],
    steerLock: [0.55, 0, 1.2, 0.01, 'Steering returns over (s)'],
    grace: [0.16, 0, 0.5, 0.01, 'Still possible after leaving the wall (s)'],
    early: [0.14, 0, 0.4, 0.01, 'Press this early before a wall (s)'],
    clingTime: [0.55, 0, 3, 0.05, 'Clings when meeting a wall head on (s)'],
    clingSlide: [1.6, 0, 10, 0.1, 'Slides down while clinging (m/s)'],
  },
  slide: {
    minSpeed: [4.6, 1, 12, 0.1, 'Slowest entry (m/s)'],
    boost: [1.6, 0, 6, 0.1, 'Entry boost (m/s)'],
    maxBoost: [13.5, 4, 24, 0.1, 'No boost above (m/s)'],
    friction: [5.2, 0, 30, 0.1, 'Friction (m/s²)'],
    slope: [26, 0, 60, 1, 'Pull on slopes (m/s²)'],
    turnRate: [80, 0, 360, 5, 'Steering (°/s)'],
    minTime: [0.38, 0, 1.5, 0.01, 'Shortest slide (s)'],
    endSpeed: [3, 0, 8, 0.1, 'Ends below (m/s)'],
    crawl: [2.6, 0, 6, 0.1, 'Speed while there is no room to stand (m/s)'],
  },
  roll: {
    time: [0.54, 0.2, 1.2, 0.01, 'Duration (s)'],
    speed: [7, 1, 14, 0.1, 'Speed (m/s)'],
    keep: [0.9, 0, 1.2, 0.01, 'Speed kept from a landing'],
    buffer: [0.3, 0, 0.8, 0.01, 'Crouch this early to roll a landing (s)'],
    minFall: [1.3, 0, 5, 0.1, 'Crouch rolls falls above (m)'],
    turnRate: [120, 0, 720, 5, 'Steering (°/s)'],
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
  gait: {
    strideShare: [0.52, 0, 1, 0.01, 'Speed taken by longer strides, the rest by cadence'],
    sprintStride: [0.1, 0, 0.6, 0.01, 'Extra stride at sprint'],
    kneeDrive: [0.09, 0, 0.3, 0.005, 'Extra knee lift at sprint (m)'],
    runBlend: [3.2, 0.5, 8, 0.1, 'Fully running above (m/s)'],
    bounce: [0.35, 0, 2, 0.05, 'Extra body bounce at sprint'],
    idleBlend: [0.16, 0.02, 0.6, 0.01, 'Idle and run blend half-life (s)'],
  },
  feet: {
    lock: [1, 0, 1, 0.01, 'Foot lock strength'],
    lockBreak: [0.24, 0.02, 0.8, 0.01, 'Lock lets go past (m)'],
    release: [0.05, 0.005, 0.3, 0.005, 'Lock release half-life (s)'],
    ground: [1, 0, 1, 0.01, 'Feet follow the ground'],
    groundHalflife: [0.035, 0.005, 0.2, 0.005, 'Swing foot height half-life (s)'],
    align: [0.85, 0, 1, 0.01, 'Feet tilt with the ground'],
    pelvisHalflife: [0.055, 0.005, 0.3, 0.005, 'Pelvis follow half-life (s)'],
    stepSmooth: [0.055, 0.005, 0.3, 0.005, 'Body height smoothing on steps (s)'],
  },
  lean: {
    turn: [0.72, 0, 2, 0.01, 'Lean into turns'],
    accel: [0.5, 0, 2, 0.01, 'Lean into acceleration'],
    sprint: [6, 0, 25, 0.5, 'Extra forward lean at sprint (°)'],
    slope: [0.35, 0, 1, 0.01, 'Lean with the slope'],
    max: [27, 0, 60, 1, 'Largest lean (°)'],
    halflife: [0.085, 0.01, 0.5, 0.005, 'Lean half-life (s)'],
    chest: [0.35, 0, 1, 0.01, 'Share of the lean taken by the spine'],
    look: [0.4, 0, 1, 0.01, 'Head looks into the turn'],
  },
  twist: {
    hips: [7, 0, 30, 0.5, 'Hip swing (°)'],
    shoulders: [11, 0, 40, 0.5, 'Shoulder counter swing (°)'],
    hipDrop: [3, 0, 15, 0.5, 'Hip drop on the free side (°)'],
    sprintGain: [1.5, 0, 3, 0.05, 'Gain at sprint'],
  },
  wall: {
    tilt: [31, 0, 70, 1, 'Body tilt away from the wall (°)'],
    halflife: [0.055, 0.005, 0.3, 0.005, 'Tilt half-life (s)'],
    soles: [0.62, 0, 1, 0.01, 'Soles turn flat onto the wall'],
    chest: [0.62, 0, 1, 0.01, 'Chest rolls back towards the wall'],
    hand: [1, 0, 1, 0.01, 'Inner hand on the wall'],
    handHeight: [1.32, 0.6, 1.8, 0.01, 'Hand height on the wall (m)'],
    crouch: [0.15, 0, 0.35, 0.005, 'Compression before a wall jump (m)'],
    camera: [7, 0, 25, 0.5, 'Camera roll (°)'],
  },
  overlap: {
    arms: [0.8, 0, 3, 0.05, 'Arms trail'],
    spine: [0.5, 0, 3, 0.05, 'Spine trails'],
    head: [0.6, 0, 3, 0.05, 'Head trails'],
    halflife: [0.09, 0.01, 0.4, 0.005, 'Settle half-life (s)'],
    bounce: [0.45, 0, 0.95, 0.01, 'Springiness'],
  },
  cloth: {
    turnLag: [0.85, 0, 2, 0.05, 'Trails behind turns'],
    accelLag: [0.55, 0, 2, 0.05, 'Trails behind acceleration'],
    airflow: [0.016, 0, 0.08, 0.001, 'Lifts in fast falls (m per m/s)'],
    hang: [0.8, 0, 1, 0.01, 'Hangs down when she tilts'],
    halflife: [0.11, 0.01, 0.5, 0.005, 'Settle half-life at the hem (s)'],
    bounce: [0.3, 0, 0.9, 0.01, 'Springiness'],
    legs: [1, 0, 1, 0.01, 'Skirt follows moved legs'],
    legRadius: [0.082, 0, 0.2, 0.001, 'Leg thickness for the skirt (m)'],
  },
  hands: {
    ik: [1, 0, 1, 0.01, 'Hand IK strength'],
    ease: [0.11, 0.01, 0.4, 0.005, 'Reaches ahead of contact (s)'],
    pull: [1, 0, 1, 0.01, 'Body moves so arms can reach'],
    palm: [0.015, -0.05, 0.08, 0.001, 'Palm distance from the surface (m)'],
    swing: [0.55, 0, 2, 0.05, 'Body swing on a ledge'],
    legGap: [0.16, 0, 0.4, 0.01, 'Ankles clear obstacles by (m)'],
  },
  blend: {
    trick: [0.06, 0.005, 0.4, 0.005, 'Into a trick, half-life (s)'],
    trickOut: [0.07, 0.005, 0.4, 0.005, 'Out of a trick, half-life (s)'],
    jump: [0.055, 0.005, 0.4, 0.005, 'Into a jump, half-life (s)'],
    land: [0.075, 0.005, 0.4, 0.005, 'Out of a landing, half-life (s)'],
    fall: [0.12, 0.005, 0.5, 0.005, 'Into a fall, half-life (s)'],
    crouch: [0.13, 0, 0.35, 0.005, 'Pelvis drop before take-off (m)'],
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
