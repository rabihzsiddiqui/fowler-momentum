import { Color, Vector3 } from 'three';

/*
 * The light of a map: where it comes from, its colours and what far away air looks like. The citadel lies in the night, the
 * training grounds in the late afternoon. Everything that draws looks here, so changing the map changes the light of all of it.
 */

export interface Mood {
  day: boolean;
  /** Direction towards the moon or the sun as it shines. */
  light: Vector3;
  /** Where it stands in the sky. It hangs lower than it shines, so that she can see it. */
  disc: Vector3;
  /** Far away air, away from the disc and towards it. */
  haze: Color;
  glow: Color;
  /** Colour of the main light, and of the light from above and from below. */
  key: Color;
  above: Color;
  below: Color;
  /** What the lit ground throws back up. */
  bounce: Color;
  /** Mist in that light. */
  mist: Color;
  /** Edge of light around her and her opponents, and the soft light from the other side. */
  rim: Color;
  fill: Color;
  /** What polished metal finds to reflect besides the sky. */
  glints: { color: number; much: number; at: Vector3; size: number }[];
}

const NIGHT_LIGHT = new Vector3(-0.38, 0.66, 0.65).normalize();
export const NIGHT: Mood = {
  day: false,
  light: NIGHT_LIGHT,
  disc: new Vector3(-0.4, 0.235, 0.89).normalize(),
  haze: new Color(0x2c3c6c),
  glow: new Color(0x7288c4),
  key: new Color(0xb4c8ff),
  above: new Color(0x6f8be0),
  below: new Color(0x2f2a4a),
  bounce: new Color(0x5c6288),
  mist: new Color(0.1, 0.125, 0.3),
  rim: new Color(0.16, 0.26, 0.7),
  fill: new Color(0xffdcc4),
  glints: [
    { color: 0xccd6f5, much: 9, at: NIGHT_LIGHT, size: 1.3 },
    { color: 0xffc58a, much: 4.5, at: new Vector3(6, 2, -6), size: 1.7 },
    { color: 0x7a55ff, much: 2.5, at: new Vector3(-7, 0, -5), size: 1.45 },
  ],
};

/** An hour or two before the sun goes down. It stands ahead and to her right at the start of a lap. */
const turn = (yaw: number, up: number) => new Vector3(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up));
const DAY_LIGHT = turn(-0.5, 0.42);
export const DAY: Mood = {
  day: true,
  light: DAY_LIGHT,
  disc: turn(-0.5, 0.2),
  haze: new Color(0.42, 0.52, 0.76),
  glow: new Color(1.75, 1.05, 0.52),
  key: new Color(1, 0.74, 0.46),
  above: new Color(0.42, 0.6, 1),
  below: new Color(0.3, 0.27, 0.14),
  bounce: new Color(0.36, 0.36, 0.14),
  mist: new Color(0.6, 0.5, 0.4),
  rim: new Color(0.62, 0.42, 0.2),
  fill: new Color(0.5, 0.66, 1),
  glints: [
    { color: 0xffd9a0, much: 14, at: DAY_LIGHT, size: 1.2 },
    { color: 0x9cc4ff, much: 1.6, at: new Vector3(3, 6, -5), size: 2.4 },
  ],
};

// Three.js gives every material its own copy of these. A copy that is the thing itself keeps them all in step.
const shared = <T extends Color | Vector3>(value: T): T => Object.assign(value, { clone: () => value });

/** The light of the map she is on. Read them any time, they change in place. */
export const LIGHT = shared(new Vector3().copy(NIGHT.light));
export const DISC = shared(new Vector3().copy(NIGHT.disc));
const HAZE = shared(new Color().copy(NIGHT.haze));
const GLOW = shared(new Color().copy(NIGHT.glow));

/** Uniforms for `AIR`. Every material that uses it needs them. */
export const airUniforms = { airDisc: { value: DISC }, airHaze: { value: HAZE }, airGlow: { value: GLOW } };

/** GLSL: colour of far away air in a direction. Sky and fog share it, so there is no seam between them. */
export const AIR = `
uniform vec3 airDisc, airHaze, airGlow;
vec3 airColor(vec3 d) {
  float m = max(0.0, dot(normalize(d + vec3(0.0, 0.0001, 0.0)), airDisc));
  return mix(airHaze, airGlow, 0.55 * pow(m, 4.0) + 0.35 * pow(m, 24.0));
}`;

export function setAir(mood: Mood): void {
  LIGHT.copy(mood.light);
  DISC.copy(mood.disc);
  HAZE.copy(mood.haze);
  GLOW.copy(mood.glow);
}
