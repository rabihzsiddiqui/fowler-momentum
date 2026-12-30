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
    footDrop: [1.7, 1.2, 2, 0.01, 'Higher foot on the wall, below the edge (m)'],
    footSplit: [0.13, 0, 0.4, 0.01, 'Other foot lower by (m)'],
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
    lowReach: [0.4, 0.1, 0.8, 0.01, 'Hand goes down this close to a low edge (m)'],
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
    steer: [0.15, 0, 1, 0.01, 'Wider when steering away'],
    steerLock: [0.55, 0, 1.2, 0.01, 'Steering returns over (s)'],
    grace: [0.25, 0, 0.5, 0.01, 'Still possible after leaving the wall (s)'],
    early: [0.2, 0, 0.4, 0.01, 'Press this early before a wall (s)'],
    clingSpeed: [3, 0, 10, 0.1, 'Catches a wall without a key from (m/s)'],
    clingTime: [1.1, 0, 3, 0.05, 'Clings when meeting a wall head on (s)'],
    clingSlide: [1.1, 0, 10, 0.1, 'Slides down while clinging (m/s)'],
    clingLetGo: [0.3, 0, 1, 0.01, 'Lets go this long after steering away (s)'],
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
    sensitivity: [0.0021, 0.0003, 0.01, 0.0001, 'Mouse sensitivity'],
    raw: [true, 'Read the mouse directly (after the next Esc and click)'],
    spikes: [2.5, 0, 10, 0.1, 'Holds back mouse jumps this many times faster than before, 0 is off'],
    followXZ: [0.045, 0, 0.4, 0.005, 'Follow half-life, flat (s)'],
    followY: [0.1, 0, 0.6, 0.005, 'Follow half-life, height (s)'],
    lookAhead: [0.09, 0, 0.5, 0.01, 'Look ahead (s of velocity)'],
    autoAlign: [0.8, 0, 6, 0.1, 'Swings behind her, half-life (s), 0 is off'],
    autoWait: [1.4, 0, 6, 0.1, 'Swings behind her after the mouse rested for (s)'],
    wallAlign: [0.26, 0.02, 1, 0.01, 'Looks along a pair of walls, half-life (s)'],
    wallWait: [0.4, 0, 6, 0.1, 'Looks along the walls after the mouse rested for (s)'],
    fov: [62, 40, 100, 1, 'Field of view (°)'],
    sprintFov: [11, 0, 40, 0.5, 'Extra FOV at sprint (°)'],
    fovHalflife: [0.18, 0.01, 1, 0.01, 'FOV half-life (s)'],
    sprintPull: [0.7, 0, 3, 0.05, 'Extra distance at sprint (m)'],
    landDip: [0.018, 0, 0.1, 0.001, 'Landing dip per m/s (m)'],
    foresee: [0.5, 0, 1, 0.02, 'Comes closer this early before something cuts the view (s)'],
    comeIn: [9, 2, 40, 0.5, 'How fast it comes closer then (m/s)'],
    clear: [0.6, 0, 2, 0.05, 'She turns see-through closer than (m)'],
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
    stepAt: [0.13, 0.03, 0.6, 0.01, 'Standing foot steps when this far off (m)'],
    stepTime: [0.17, 0.05, 0.6, 0.01, 'Time of a standing step (s)'],
    stepLift: [0.07, 0, 0.3, 0.005, 'Height of a standing step (m)'],
    touch: [0.016, 0.002, 0.1, 0.002, 'Soles meet the ground, half-life (s)'],
    clear: [0.02, 0, 0.1, 0.005, 'Swinging soles stay above the ground by (m)'],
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
  fall: {
    from: [9, 0, 30, 0.5, 'Arms come up from this fall speed (m/s)'],
    full: [24, 5, 40, 0.5, 'All the way up at (m/s)'],
    arms: [0.95, 0, 2, 0.05, 'How far the arms come up'],
    rate: [1.3, 0, 4, 0.1, 'Arm waves per second'],
  },
  cloth: {
    turnLag: [0.85, 0, 2, 0.05, 'Trails behind turns'],
    accelLag: [0.55, 0, 2, 0.05, 'Trails behind acceleration'],
    airflow: [0.016, 0, 0.08, 0.001, 'Lifts in fast falls (m per m/s)'],
    hang: [0.8, 0, 1, 0.01, 'Hangs down when she tilts'],
    halflife: [0.11, 0.01, 0.5, 0.005, 'Settle half-life at the hem (s)'],
    bounce: [0.3, 0, 0.9, 0.01, 'Springiness'],
    legs: [1, 0, 1, 0.01, 'Skirt follows moved legs'],
    legRadius: [0.11, 0, 0.2, 0.001, 'Leg thickness for the skirt (m)'],
    push: [0.012, 0.001, 0.1, 0.001, 'Gives way to a leg, half-life (s)'],
    gap: [0.03, 0, 0.1, 0.005, 'Stays off floors and walls by (m)'],
  },
  hands: {
    ik: [1, 0, 1, 0.01, 'Hand IK strength'],
    ease: [0.11, 0.01, 0.4, 0.005, 'Reaches ahead of contact (s)'],
    pull: [1, 0, 1, 0.01, 'Body moves so arms can reach'],
    pullSpeed: [7, 0.5, 30, 0.5, 'Fastest move for that (m/s)'],
    palm: [0.015, -0.05, 0.08, 0.001, 'Palm distance from the surface (m)'],
    swing: [0.55, 0, 2, 0.05, 'Body swing on a ledge'],
    legGap: [0.16, 0, 0.4, 0.01, 'Ankles clear obstacles by (m)'],
  },
  lock: {
    hold: [false, 'Hold the button instead of toggling'],
    range: [15, 3, 40, 0.5, 'Lock-on range (m)'],
    breakRange: [19, 4, 60, 0.5, 'Lets go past (m)'],
    speed: [5.6, 2, 10, 0.1, 'Strafe speed (m/s)'],
    accel: [46, 10, 120, 1, 'Strafe acceleration (m/s²)'],
    facing: [0.05, 0.005, 0.3, 0.005, 'Turns to the target, half-life (s)'],
    flick: [0.16, 0.03, 0.6, 0.01, 'Flick to switch target (rad)'],
    assist: [3.4, 0, 8, 0.1, 'Aims strikes at targets within, unlocked (m)'],
  },
  thrust: {
    startup: [7, 1, 30, 1, 'Startup (frames)'],
    active: [4, 1, 20, 1, 'Active (frames)'],
    recovery: [15, 1, 60, 1, 'Recovery (frames)'],
    damage: [8, 0, 60, 1, 'Damage'],
    knock: [2.4, 0, 14, 0.1, 'Knockback (m/s)'],
    reach: [1.55, 0.5, 4, 0.05, 'Reach (m)'],
    arc: [50, 10, 360, 5, 'Width (°)'],
    endStartup: [9, 1, 30, 1, 'Finisher startup (frames)'],
    endRecovery: [24, 1, 60, 1, 'Finisher recovery (frames)'],
    endDamage: [16, 0, 80, 1, 'Finisher damage'],
    endKnock: [7.5, 0, 20, 0.1, 'Finisher knockback (m/s)'],
  },
  chop: {
    startup: [8, 1, 30, 1, 'Startup (frames)'],
    active: [4, 1, 20, 1, 'Active (frames)'],
    recovery: [17, 1, 60, 1, 'Recovery (frames)'],
    damage: [11, 0, 60, 1, 'Damage'],
    knock: [2, 0, 14, 0.1, 'Knockback (m/s)'],
    reach: [1.4, 0.5, 4, 0.05, 'Reach (m)'],
    arc: [60, 10, 360, 5, 'Width (°)'],
    endStartup: [13, 1, 30, 1, 'Finisher startup (frames)'],
    endRecovery: [27, 1, 60, 1, 'Finisher recovery (frames)'],
    endDamage: [22, 0, 80, 1, 'Finisher damage'],
    endKnock: [6, 0, 20, 0.1, 'Finisher knockback (m/s)'],
  },
  sweep: {
    startup: [8, 1, 30, 1, 'Startup (frames)'],
    active: [5, 1, 20, 1, 'Active (frames)'],
    recovery: [15, 1, 60, 1, 'Recovery (frames)'],
    damage: [8, 0, 60, 1, 'Damage'],
    knock: [2.8, 0, 14, 0.1, 'Knockback (m/s)'],
    reach: [1.5, 0.5, 4, 0.05, 'Reach (m)'],
    arc: [170, 10, 360, 5, 'Width (°)'],
    travel: [0.15, 0, 3, 0.05, 'Travels sideways (m)'],
    endStartup: [11, 1, 30, 1, 'Finisher startup (frames)'],
    endRecovery: [25, 1, 60, 1, 'Finisher recovery (frames)'],
    endDamage: [15, 0, 80, 1, 'Finisher damage'],
    endKnock: [7, 0, 20, 0.1, 'Finisher knockback (m/s)'],
  },
  swordThrust: {
    startup: [10, 1, 30, 1, 'Startup (frames)'],
    active: [4, 1, 20, 1, 'Active (frames)'],
    recovery: [17, 1, 60, 1, 'Recovery (frames)'],
    damage: [11, 0, 60, 1, 'Damage'],
    knock: [2.4, 0, 14, 0.1, 'Knockback (m/s)'],
    reach: [1.95, 0.5, 4, 0.05, 'Reach (m)'],
    arc: [40, 10, 360, 5, 'Width (°)'],
    endStartup: [13, 1, 30, 1, 'Finisher startup (frames)'],
    endRecovery: [28, 1, 60, 1, 'Finisher recovery (frames)'],
    endDamage: [22, 0, 80, 1, 'Finisher damage'],
    endKnock: [7.5, 0, 20, 0.1, 'Finisher knockback (m/s)'],
  },
  swordChop: {
    startup: [11, 1, 30, 1, 'Startup (frames)'],
    active: [4, 1, 20, 1, 'Active (frames)'],
    recovery: [20, 1, 60, 1, 'Recovery (frames)'],
    damage: [14, 0, 60, 1, 'Damage'],
    knock: [2.6, 0, 14, 0.1, 'Knockback (m/s)'],
    reach: [1.8, 0.5, 4, 0.05, 'Reach (m)'],
    arc: [55, 10, 360, 5, 'Width (°)'],
    endStartup: [16, 1, 30, 1, 'Finisher startup (frames)'],
    endRecovery: [30, 1, 60, 1, 'Finisher recovery (frames)'],
    endDamage: [28, 0, 80, 1, 'Finisher damage'],
    endKnock: [6, 0, 20, 0.1, 'Finisher knockback (m/s)'],
  },
  swordSweep: {
    startup: [11, 1, 30, 1, 'Startup (frames)'],
    active: [5, 1, 20, 1, 'Active (frames)'],
    recovery: [18, 1, 60, 1, 'Recovery (frames)'],
    damage: [11, 0, 60, 1, 'Damage'],
    knock: [3.2, 0, 14, 0.1, 'Knockback (m/s)'],
    reach: [1.9, 0.5, 4, 0.05, 'Reach (m)'],
    arc: [190, 10, 360, 5, 'Width (°)'],
    travel: [0.15, 0, 3, 0.05, 'Travels sideways (m)'],
    endStartup: [14, 1, 30, 1, 'Finisher startup (frames)'],
    endRecovery: [28, 1, 60, 1, 'Finisher recovery (frames)'],
    endDamage: [20, 0, 80, 1, 'Finisher damage'],
    endKnock: [7, 0, 20, 0.1, 'Finisher knockback (m/s)'],
  },
  light: {
    startup: [6, 1, 30, 1, 'Startup (frames)'],
    active: [4, 1, 20, 1, 'Active (frames)'],
    recovery: [14, 1, 60, 1, 'Recovery (frames)'],
    damage: [7, 0, 60, 1, 'Damage'],
    knock: [2.6, 0, 14, 0.1, 'Knockback (m/s)'],
    reach: [1.25, 0.5, 4, 0.05, 'Reach (m)'],
    arc: [70, 10, 360, 5, 'Width (°)'],
    magnet: [4.6, 0, 10, 0.1, 'Closes the distance to targets within (m)'],
    endStartup: [10, 1, 30, 1, 'Kick startup (frames)'],
    endRecovery: [22, 1, 60, 1, 'Kick recovery (frames)'],
    endDamage: [16, 0, 80, 1, 'Kick damage'],
    endKnock: [8.5, 0, 20, 0.1, 'Kick knockback (m/s)'],
  },
  combo: {
    buffer: [0.24, 0, 0.6, 0.01, 'Attack buffer (s)'],
    chain: [4, 0, 30, 1, 'Next strike after recovery frame'],
    lunge: [1.35, 0, 4, 0.05, 'Longest step to the target (m)'],
    spacing: [0.92, 0.3, 2, 0.01, 'Ends this far from the target (m)'],
    handSpacing: [0.78, 0.3, 2, 0.01, 'Ends this far from the target with bare hands (m)'],
    swordSpacing: [1.08, 0.3, 3, 0.01, 'Ends this far from the target with the sword (m)'],
    step: [0.38, 0, 1.5, 0.01, 'Step without a target (m)'],
    carry: [0.09, 0, 0.3, 0.01, 'Longer out of a run (s of speed)'],
    leave: [0.6, 0, 1, 0.05, 'Speed kept when she runs on after it'],
    forget: [0.35, 0, 1.5, 0.05, 'Series resets after (s)'],
    dash: [17, 4, 40, 0.5, 'Fastest step to a target (m/s)'],
  },
  heavy: {
    hold: [0.2, 0.05, 1, 0.01, 'Hold this long to charge (s)'],
    charge: [0.95, 0.1, 3, 0.05, 'Time to full charge (s)'],
    move: [2.4, 0, 6, 0.1, 'Speed while charging (m/s)'],
    startup: [7, 1, 40, 1, 'Startup (frames)'],
    active: [6, 1, 20, 1, 'Active (frames)'],
    recovery: [30, 1, 90, 1, 'Recovery (frames)'],
    damage: [20, 0, 120, 1, 'Damage, small charge'],
    fullDamage: [46, 0, 200, 1, 'Damage, full charge'],
    knock: [11, 0, 30, 0.5, 'Knockback (m/s)'],
    reach: [1.9, 0.5, 5, 0.05, 'Reach (m)'],
    arc: [130, 10, 360, 5, 'Width (°)'],
  },
  swordHeavy: {
    startup: [8, 1, 40, 1, 'Startup (frames)'],
    active: [9, 1, 20, 1, 'Active (frames)'],
    recovery: [32, 1, 90, 1, 'Recovery (frames)'],
    damage: [26, 0, 120, 1, 'Damage, small charge'],
    fullDamage: [56, 0, 200, 1, 'Damage, full charge'],
    knock: [11, 0, 30, 0.5, 'Knockback (m/s)'],
    reach: [2.2, 0.5, 5, 0.05, 'Reach (m)'],
    arc: [360, 10, 360, 5, 'Width (°)'],
  },
  dive: {
    rise: [2.6, 0, 8, 0.1, 'Lift before the dive (m/s)'],
    delay: [0.13, 0, 0.5, 0.01, 'Hangs for (s)'],
    speed: [19, 5, 40, 0.5, 'Dive speed (m/s)'],
    forward: [8, 0, 20, 0.5, 'Forward speed (m/s)'],
    damage: [30, 0, 120, 1, 'Damage'],
    knock: [8, 0, 30, 0.5, 'Knockback (m/s)'],
    reach: [1.7, 0.5, 5, 0.05, 'Reach (m)'],
    swordReach: [2.2, 0.5, 5, 0.05, 'Reach with the sword (m)'],
    recovery: [0.46, 0, 1.5, 0.01, 'Landing recovery (s)'],
  },
  cast: {
    release: [0.1, 0.02, 0.6, 0.01, 'Spell leaves her hand at (s)'],
    time: [0.42, 0.1, 1.5, 0.01, 'Next cast after (s)'],
    move: [0.62, 0, 1, 0.01, 'Run speed while casting'],
    boltSpeed: [25, 5, 80, 1, 'Bolt speed (m/s)'],
    boltDamage: [7, 0, 60, 1, 'Bolt damage'],
    emberSpeed: [11.5, 4, 30, 0.5, 'Ember speed (m/s)'],
    emberDamage: [13, 0, 60, 1, 'Ember damage'],
    emberBlast: [1.5, 0.2, 5, 0.1, 'Ember blast radius (m)'],
    raySpeed: [58, 10, 150, 1, 'Ray speed (m/s)'],
    rayDamage: [10, 0, 60, 1, 'Ray damage'],
    boltKnock: [2.2, 0, 15, 0.1, 'Bolt knockback (m/s)'],
    emberKnock: [4, 0, 15, 0.1, 'Ember knockback (m/s)'],
    rayKnock: [1.2, 0, 15, 0.1, 'Ray knockback (m/s)'],
    emberGravity: [14, 0, 40, 0.5, 'Ember gravity, higher arcs (m/s²)'],
    range: [34, 5, 80, 1, 'Fades after (m)'],
  },
  guard: {
    strength: [60, 5, 300, 5, 'Absorbs before it breaks'],
    chip: [0.12, 0, 1, 0.01, 'Damage that comes through'],
    arc: [150, 30, 360, 5, 'Covers (°)'],
    speed: [2.2, 0, 6, 0.1, 'Speed while guarding (m/s)'],
    delay: [0.8, 0, 4, 0.05, 'Recovers after (s)'],
    recover: [26, 0, 120, 1, 'Recovers per second'],
    stagger: [1.1, 0.1, 3, 0.05, 'Staggered after a break (s)'],
  },
  dodge: {
    side: [2.9, 0.5, 7, 0.05, 'Side hop distance (m)'],
    sideTime: [0.34, 0.1, 1, 0.01, 'Side hop time (s)'],
    sideHeight: [0.32, 0, 1.5, 0.01, 'Side hop height (m)'],
    back: [3.3, 0.5, 7, 0.05, 'Backflip distance (m)'],
    backTime: [0.5, 0.1, 1.2, 0.01, 'Backflip time (s)'],
    backHeight: [0.62, 0, 2, 0.01, 'Backflip height (m)'],
    safeFrom: [0.02, 0, 0.5, 0.01, 'Cannot be hit from (s)'],
    safeFor: [0.24, 0, 1, 0.01, 'Cannot be hit for (s)'],
  },
  kestrel: {
    health: [100, 10, 500, 5, 'Health'],
    regen: [7, 0, 60, 1, 'Health back per second'],
    regenDelay: [5, 0, 20, 0.5, 'Starts after (s)'],
    hurt: [0.36, 0.05, 1.5, 0.01, 'Hit recovery (s)'],
    down: [0.85, 0.1, 4, 0.05, 'Stays down (s)'],
    rise: [0.62, 0.1, 2, 0.01, 'Gets up in (s)'],
    mercy: [0.7, 0, 3, 0.05, 'Cannot be hit after a hit (s)'],
    skid: [24, 1, 80, 1, 'Braking after a hit (m/s²)'],
    skidDown: [11, 1, 80, 1, 'Braking on the ground (m/s²)'],
  },
  dummy: {
    count: [3, 0, 8, 1, 'Dummies (after a restart here)'],
    health: [70, 5, 600, 5, 'Health (after a restart here)'],
    reset: [2.2, 0.5, 20, 0.1, 'Back on its feet after (s)'],
  },
  brute: {
    active: [true, 'In the arena (after a restart here)'],
    health: [130, 5, 600, 5, 'Health (after a restart here)'],
    aggression: [0.55, 0, 1, 0.01, 'Aggression'],
    sight: [11, 2, 40, 0.5, 'Notices her within (m)'],
    speed: [2.5, 0.2, 9, 0.1, 'Walk speed (m/s)'],
    range: [2.1, 0.5, 6, 0.1, 'Attacks from (m)'],
    windup: [0.92, 0.1, 3, 0.01, 'Wind-up (s)'],
    strike: [0.16, 0.05, 1, 0.01, 'Slam (s)'],
    recovery: [1.15, 0.1, 4, 0.05, 'Recovery (s)'],
    damage: [28, 0, 120, 1, 'Damage'],
    radius: [1.45, 0.3, 5, 0.05, 'Slam radius (m)'],
    knock: [9, 0, 25, 0.5, 'Knockback (m/s)'],
  },
  caster: {
    active: [true, 'In the arena (after a restart here)'],
    health: [60, 5, 600, 5, 'Health (after a restart here)'],
    aggression: [0.5, 0, 1, 0.01, 'Aggression'],
    sight: [16, 2, 40, 0.5, 'Notices her within (m)'],
    speed: [3.2, 0.2, 9, 0.1, 'Move speed (m/s)'],
    near: [6, 1, 20, 0.5, 'Backs off closer than (m)'],
    far: [11, 2, 30, 0.5, 'Closes in past (m)'],
    windup: [0.78, 0.1, 3, 0.01, 'Wind-up (s)'],
    recovery: [0.9, 0.1, 4, 0.05, 'Recovery (s)'],
    damage: [14, 0, 120, 1, 'Damage'],
    orbSpeed: [10.5, 2, 40, 0.5, 'Orb speed (m/s)'],
    orbRadius: [0.75, 0.1, 3, 0.05, 'Orb blast radius (m)'],
    orbKnock: [5, 0, 25, 0.5, 'Orb knockback (m/s)'],
    orbGravity: [9, 0, 40, 0.5, 'Orb gravity, higher arcs (m/s²)'],
  },
  enemy: {
    friction: [22, 1, 80, 1, 'Knockback friction (m/s²)'],
    stun: [0.42, 0.05, 2, 0.01, 'Stunned by a hit (s)'],
    knockdown: [8, 1, 30, 0.5, 'Knocked down from (m/s)'],
    down: [1.5, 0.2, 6, 0.1, 'Stays down (s)'],
    rise: [0.8, 0.1, 3, 0.05, 'Gets up in (s)'],
    respawn: [7, 0, 60, 0.5, 'Comes back after (s)'],
    patient: [2.8, 0, 10, 0.1, 'Pause between attacks at aggression 0 (s)'],
    eager: [0.15, 0, 10, 0.05, 'Pause between attacks at aggression 1 (s)'],
    reel: [17, 0, 45, 0.5, 'Bends away from a hit (°)'],
    reelTime: [0.13, 0.02, 0.6, 0.01, 'Bend half-life (s)'],
  },
  impact: {
    stop: [0.055, 0, 0.4, 0.005, 'Hitstop (s)'],
    stopFinisher: [0.12, 0, 0.5, 0.005, 'Hitstop on a finisher (s)'],
    stopHeavy: [0.15, 0, 0.5, 0.005, 'Hitstop on heavies and dives (s)'],
    crawl: [0.04, 0, 1, 0.01, 'Time still runs at'],
    shake: [0.05, 0, 0.3, 0.005, 'Camera kick (m)'],
  },
  trails: {
    life: [0.26, 0.02, 1, 0.01, 'Fades in (s)'],
    reach: [1.2, 0.5, 3, 0.02, 'Reaches past the blade (x its length)'],
    grow: [0.2, 0, 1, 0.05, 'Longer still in finishers and heavies by'],
    from: [0.1, 0, 0.9, 0.02, 'Starts along the blade at'],
    stab: [0.1, 0, 0.4, 0.005, 'Width behind a thrust (m)'],
    light: [1.35, 0, 5, 0.05, 'Brightness'],
  },
  weapons: {
    daggers: [0.92, 0.5, 2, 0.01, 'Size of the daggers'],
    sword: [1, 0.5, 2, 0.01, 'Size of the sword'],
    edge: [0.6, 0, 4, 0.05, 'Light along the edges'],
  },
  chain: {
    hips: [0.08, 0, 0.2, 0.002, 'Hips run ahead of the blade by (s)'],
    torso: [0.055, 0, 0.2, 0.002, 'Torso runs ahead by (s)'],
    arm: [0.03, 0, 0.2, 0.002, 'Upper arm runs ahead by (s)'],
    forearm: [0.013, 0, 0.2, 0.002, 'Forearm runs ahead by (s)'],
    twist: [1, 0, 2, 0.05, 'Hip and torso twist'],
    eyes: [0.85, 0, 1, 0.01, 'Eyes stay on the target'],
    clip: [0.35, 0, 1, 0.01, 'Baked cast shines through'],
    cloth: [1.3, 0, 3, 0.05, 'Skirt and cape whip in strikes'],
    lift: [0.06, 0, 0.3, 0.005, 'Feet rise in steps by (m)'],
  },
  ragdoll: {
    react: [1, 0, 3, 0.05, 'Push on a hit'],
    stiffness: [15, 1, 60, 0.5, 'Muscle strength standing (1/s)'],
    damping: [0.55, 0.05, 1.5, 0.05, 'Muscle damping'],
    limp: [2.6, 0, 30, 0.1, 'Muscle strength while down (1/s)'],
    gravity: [21, 2, 60, 0.5, 'Gravity (m/s²)'],
    friction: [0.72, 0, 1, 0.01, 'Ground friction'],
    recover: [0.16, 0.02, 0.6, 0.01, 'Back into animation, half-life (s)'],
    hold: [0.15, 0, 1, 0.01, 'After a hit physics leads for (s)'],
    fade: [0.42, 0.05, 2, 0.01, 'After a hit animation has her back at (s)'],
    twist: [34, 5, 120, 1, 'Spine twists at most (°)'],
  },
  lockCamera: {
    distance: [3.7, 2, 12, 0.1, 'Distance (m)'],
    spread: [0.42, 0, 1.5, 0.01, 'Extra distance per metre between them'],
    height: [1.35, 0.3, 3, 0.05, 'Pivot height (m)'],
    middle: [0.36, 0, 1, 0.01, 'Looks this far towards the target'],
    side: [18, 0, 60, 1, 'Looks past her shoulder by (°)'],
    pitch: [0.24, -0.3, 1, 0.01, 'Looks down by (rad)'],
    halflife: [0.13, 0.01, 1, 0.01, 'Swing half-life (s)'],
    returnDelay: [0.7, 0, 4, 0.05, 'Returns after orbiting (s)'],
    heavyPull: [0.9, 0, 4, 0.05, 'Pull-back on heavies (m)'],
  },
  look: {
    exposure: [1.14, 0.2, 4, 0.01, 'Exposure'],
    moon: [3.1, 0, 12, 0.05, 'Moonlight'],
    sky: [1.7, 0, 6, 0.05, 'Light from the sky'],
    shine: [2.6, 0, 8, 0.05, 'Reflections on her and her opponents'],
    lamps: [1, 0, 4, 0.05, 'Lanterns and runes'],
    bloom: [0.26, 0, 2, 0.01, 'Glow'],
    bloomFrom: [1.1, 0, 4, 0.05, 'Glow starts at this brightness'],
    vignette: [0.42, 0, 1, 0.01, 'Darker corners'],
    fogFrom: [30, 0, 200, 1, 'Haze starts at (m)'],
    fogDepth: [210, 20, 900, 5, 'Haze depth (m)'],
    motes: [0.8, 0, 3, 0.05, 'Floating lights'],
    sharpness: [2, 0.5, 2, 0.05, 'Most pixels per screen point'],
    steady: [true, 'Lower the resolution when frames get slow'],
  },
  sound: {
    volume: [0.5, 0, 1, 0.01, 'Volume'],
  },
  blend: {
    trick: [0.06, 0.005, 0.4, 0.005, 'Into a trick, half-life (s)'],
    trickOut: [0.07, 0.005, 0.4, 0.005, 'Out of a trick, half-life (s)'],
    jump: [0.055, 0.005, 0.4, 0.005, 'Into a jump, half-life (s)'],
    land: [0.075, 0.005, 0.4, 0.005, 'Out of a landing, half-life (s)'],
    fall: [0.12, 0.005, 0.5, 0.005, 'Into a fall, half-life (s)'],
    crouch: [0.13, 0, 0.35, 0.005, 'Pelvis drop before take-off (m)'],
    strike: [0.03, 0.005, 0.3, 0.005, 'Into a strike, half-life (s)'],
    strikeOut: [0.09, 0.005, 0.4, 0.005, 'Out of a fight move, half-life (s)'],
  },
  stone: {
    depth: [0.085, 0, 0.2, 0.005, 'Depth of joints and cracks (m)'],
    damp: [1, 0, 1, 0.05, 'Damp and puddles'],
    bounce: [1, 0, 5, 0.05, 'Light thrown back by the ground'],
  },
  mist: {
    amount: [0.16, 0, 1, 0.01, 'How thick (0 turns it off)'],
    height: [0.55, 0.1, 3, 0.05, 'Thins to a third over (m)'],
    cover: [0.6, 0, 1, 0.01, 'Hides at most this share of a thing'],
    light: [1, 0, 4, 0.05, 'Brightness in the moonlight'],
    lamps: [0.1, 0, 1, 0.01, 'Light it catches from lamps'],
    stir: [true, 'Parts around whoever moves'],
    strength: [1, 0, 2, 0.05, 'How strongly it is stirred'],
  },
  shading: {
    spells: [1, 0, 4, 0.05, 'Light of spells and hits on their surroundings'],
    rim: [1, 0, 4, 0.05, 'Edge of light around her and her opponents'],
    fill: [0.4, 0, 4, 0.05, 'Warm light from the side away from the moon'],
    weave: [1, 0, 3, 0.05, 'Threads in her clothes'],
    shimmer: [1, 0, 4, 0.05, 'Hot air over fires and blasts'],
  },
  beyond: {
    banks: [0.75, 0, 1.5, 0.05, 'Fog between the far towers'],
    birds: [true, 'Birds around the far towers'],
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
