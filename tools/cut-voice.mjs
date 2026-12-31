// Cuts Kestrel's shouts for this game out of Rabih's recordings: node tools/cut-voice.mjs <folder with the MP3s>.
// To build only some lines, name them after the folder. Needs ffmpeg. It cuts the way Peak Fowler's tool of the same name does,
// which made the lines that are not listed here.
// Every take is as loud to the ear as the others of its kind, measured where it is loudest, because takes differ in length.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RATE = 32000;
const OUT = new URL('../assets/sounds/', import.meta.url);
/** Seconds that a take needs to come in and to go out, so that a cut never clicks. */
const IN = 0.004, OUT_FADE = 0.05;
/** The loudness of a take is that of its loudest stretch of this many seconds. */
const STRETCH = 0.2;
/** A take ends once it has stayed this many decibels below its loudest for good, because the rest only takes up space. */
const FAINT = 26;

/** What she says, how loud in decibels, and each take as [recording, start, end]. The cuts begin where the voice does, so it is on time. */
const LINES = {
  // Light strikes. They come most often, so they are among the softest.
  'voice-quick': [-23.5, ['KestrelQuick', 0.07, 0.45], ['KestrelQuick', 0.61, 0.93], ['KestrelQuick', 1.19, 1.36], ['KestrelQuick', 1.59, 1.74],
    ['KestrelQuick', 2.6, 2.95], ['KestrelQuick', 3.14, 3.32], ['KestrelQuick', 3.6, 3.95]],
  // Finishers, heavies and dives.
  'voice-power': [-19.5, ['KestrelHeavy', 0.11, 0.75], ['KestrelHeavy', 1.35, 2.2], ['KestrelHeavy', 2.51, 3.15], ['KestrelHeavy', 3.39, 4.2]],
  // Flying, sliding and spinning.
  'voice-kick': [-20.5, ['KestrelKicks', 0.15, 0.72], ['KestrelKicks', 1.12, 1.66], ['KestrelKicks', 2.05, 2.85]],
  // Coming down hard. The thump at 1.48 in the recording is no voice.
  'voice-land': [-22, ['KestrelLandings', 0.095, 0.5], ['KestrelLandings', 0.7, 1.3], ['KestrelLandings', 1.955, 2.5], ['KestrelLandings', 2.84, 3.2], ['KestrelLandings', 3.49, 3.88]],
  // Pulling herself up, and the lighter ones for going over something.
  'voice-climb': [-25, ['KestrelClimb', 0.11, 0.65], ['KestrelClimb', 2.35, 2.75], ['KestrelClimb', 3.07, 3.45]],
  'voice-vault': [-26.5, ['KestrelClimb', 0.93, 1.28], ['KestrelClimb', 1.785, 1.93]],
};

const folder = process.argv[2];
if (!folder) throw new Error('Say where the recordings are: node tools/cut-voice.mjs <folder>');
const recordings = new Map();
function recording(name) {
  if (!recordings.has(name)) {
    const bytes = execFileSync('ffmpeg', ['-v', 'error', '-i', join(folder, `${name}.mp3`), '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1e8 });
    recordings.set(name, new Float32Array(new Uint8Array(bytes).buffer));
  }
  return recordings.get(name);
}

/** How loud the loudest stretch is to an ear, which hears low notes less (A-weighting, as four filters in a row). */
function loudness(sound) {
  let heard = Float64Array.from(sound);
  for (const [cut, times] of [[20.6, 2], [107.7, 1], [737.9, 1]]) {
    const keep = Math.exp((-2 * Math.PI * cut) / RATE);
    for (let n = 0; n < times; n++) {
      let before = 0, out = 0;
      heard = heard.map((v) => {
        out = keep * (out + v - before);
        before = v;
        return out;
      });
    }
  }
  const size = Math.min(heard.length, Math.round(STRETCH * RATE));
  let energy = 0, most = 0;
  heard.forEach((v, i) => {
    energy += v * v - (i >= size ? heard[i - size] ** 2 : 0);
    most = Math.max(most, energy);
  });
  // The filters take 2 dB from a note at 1 kHz, which should count in full.
  return 10 * Math.log10(most / size) + 2;
}

/** Leaves out the end that is too faint to be heard in a match. */
function trim(sound) {
  const step = Math.round(0.01 * RATE), levels = [];
  for (let i = 0; i < sound.length; i += step) levels.push(Math.sqrt(sound.slice(i, i + step).reduce((sum, v) => sum + v * v, 0) / step));
  const last = levels.findLastIndex((v) => v > Math.max(...levels) * 10 ** (-FAINT / 20));
  return sound.slice(0, (last + 1) * step + Math.round(OUT_FADE * RATE));
}

function save(name, sound, target) {
  let gain = 0;
  // Round off the highest peaks rather than cutting them, then bring the loudness back.
  for (let round = 0; round < 12; round++) {
    gain = 10 ** ((target - loudness(sound)) / 20);
    if (gain * sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0) < 0.98) break;
    sound = sound.map((v) => Math.tanh(v * gain * 0.9));
  }
  const bytes = Buffer.alloc(44 + sound.length * 2);
  let peak = 0;
  sound.forEach((v, i) => {
    const value = v * gain * Math.min(1, i / (IN * RATE), (sound.length - i) / (OUT_FADE * RATE));
    peak = Math.max(peak, Math.abs(value));
    bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), 44 + i * 2);
  });
  bytes.write('RIFF', 0); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(sound.length * 2, 40);
  writeFileSync(new URL(`${name}.wav`, OUT), bytes);
  console.log(name.padEnd(18), `${(sound.length / RATE).toFixed(2)} s, peak ${peak.toFixed(2)}`);
}

const wanted = (name) => process.argv.length < 4 || process.argv.slice(3).includes(name);
for (const [name, [target, ...takes]] of Object.entries(LINES)) {
  if (!wanted(name)) continue;
  takes.forEach(([from, start, end], i) => {
    const take = trim(recording(from).slice(Math.round(start * RATE), Math.round(end * RATE)));
    save(`${name}-${i + 1}`, take, target);
  });
}
