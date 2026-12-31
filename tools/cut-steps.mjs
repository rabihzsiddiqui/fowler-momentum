// Cuts Kestrel's heels out of two public domain recordings: node tools/cut-steps.mjs <folder with the FLACs>. Needs ffmpeg.
// Both are from https://archive.org/details/Red_Library_Footsteps_1 (CC0), under the names below.
// An earlier heel was built from knocks with a pitch each, between 400 and 1800 Hz, and sounded like an empty cardboard tube.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RATE = 32000;
const OUT = new URL('../assets/sounds/', import.meta.url);
/** The loudness of a take is that of all its energy, as an ear hears it. In decibels. */
const TARGET = -40;
const SECONDS = 0.2;

const folder = process.argv[2];
if (!folder) throw new Error('Say where the recordings are: node tools/cut-steps.mjs <folder>');
const recording = (name) => {
  const bytes = execFileSync('ffmpeg', ['-v', 'error', '-i', join(folder, `${name}.flac`), '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1e8 });
  return new Float32Array(new Uint8Array(bytes).buffer);
};
const heels = recording('R10-16-High Heels on Wooden Floor'), dance = recording('R10-06-Dance Steps');

/** One pole of a filter that takes away what is below or above `cut`. */
const above = (sound, cut) => {
  const keep = Math.exp((-2 * Math.PI * cut) / RATE);
  let before = 0, out = 0;
  return sound.map((v) => ((out = keep * (out + v - before)), (before = v), out));
};
const below = (sound, cut) => {
  const step = 1 - Math.exp((-2 * Math.PI * cut) / RATE);
  let out = 0;
  return sound.map((v) => (out += step * (v - out)));
};

/** A hit out of a recording, starting where it strikes. It is played `speed` times as fast and is a thousandth of itself after `decay` seconds more. */
function hit(from, at, length, decay, speed) {
  // The exact moment: where it first gets to a third of its peak.
  const start = Math.round((at - 0.012) * RATE), near = from.slice(start, start + Math.round(0.03 * RATE));
  const peak = near.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  const first = start + near.findIndex((v) => Math.abs(v) > peak / 3) - Math.round(0.0008 * RATE);
  return new Float64Array(Math.round(length * RATE)).map((_, i) => {
    const x = first + i * speed, k = Math.floor(x), t = i / RATE;
    return (from[k] + (from[k + 1] - from[k]) * (x - k)) * Math.min(1, t / 0.0005) * 10 ** ((-3 * t) / decay) * Math.min(1, (length - t) / 0.01);
  });
}

/** The same sound with an energy of one, so that the layers of a step always weigh the same. */
const even = (sound) => {
  const energy = Math.sqrt(sound.reduce((sum, v) => sum + v * v, 0));
  return sound.map((v) => v / energy);
};

function mix(...layers) {
  const out = new Float64Array(Math.round(SECONDS * RATE));
  for (const [sound, volume, delay = 0] of layers) sound.forEach((v, i) => (out[i + Math.round(delay * RATE)] += v * volume));
  return out;
}

/** A-weighting as four filters in a row, then all of the energy. The filters take 2 dB from a note at 1 kHz, which should count in full. */
const loudness = (sound) => 10 * Math.log10(above(above(above(above(sound, 20.6), 20.6), 107.7), 737.9).reduce((sum, v) => sum + v * v, 0) / RATE) + 2;

function save(name, sound) {
  const gain = 10 ** ((TARGET - loudness(sound)) / 20);
  let peak = 0;
  const bytes = Buffer.alloc(44 + sound.length * 2);
  sound.forEach((v, i) => {
    peak = Math.max(peak, Math.abs(v * gain));
    bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v * gain)) * 32767), 44 + i * 2);
  });
  bytes.write('RIFF', 0); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(sound.length * 2, 40);
  writeFileSync(new URL(`${name}.wav`, OUT), bytes);
  console.log(name.padEnd(10), `peak ${peak.toFixed(2)}${peak > 1 ? '  TOO LOUD, clipped' : ''}`);
}

/**
 * Each step: where the heel strikes in the recording of high heels, a tip and a blow from the dancer, and when the sole follows.
 * The heel is the click, the tip makes it hard, the blow gives it weight. Between them lies what a hollow thing would sound with, so the
 * middle is kept low.
 */
const STEPS = [
  [4.226, 9.154, 9.22, 0.044, 1], [3.902, 12.606, 14.776, 0.05, 1.04], [14.626, 11.94, 9.564, 0.041, 0.97], [2.994, 9.154, 8.064, 0.053, 1.02],
  [4.226, 12.606, 15.872, 0.048, 1.07], [3.902, 11.94, 13.364, 0.043, 0.95], [14.626, 9.154, 15.54, 0.055, 1.05], [2.994, 12.606, 8.436, 0.046, 0.96],
];

STEPS.forEach(([heel, tip, blow, sole, speed], i) => {
  const next = STEPS[(i + 3) % STEPS.length];
  save(`step-${i + 1}`, mix(
    [even(above(above(hit(heels, heel, 0.12, 0.11, speed), 1300), 1300)), 0.8],
    [even(above(hit(dance, tip, 0.03, 0.05, speed), 1800)), 0.8],
    [even(above(hit(dance, blow, 0.08, 0.06, speed), 160)), 0.6],
    [even(below(below(hit(dance, blow, 0.08, 0.05, speed), 260), 260)), 0.35],
    [even(below(above(hit(dance, next[2], 0.08, 0.06, speed * 1.08), 300), 3500)), 0.2, sole],
  ));
});
