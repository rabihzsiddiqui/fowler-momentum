// Builds the sounds that Peak Fowler has no match for: node tools/bake-sounds.mjs, or only some: node tools/bake-sounds.mjs swing wind
// The workshop is Peak Fowler's own (its tools/bake-sounds.mjs), so these sit next to its recordings. Each is layered from filtered
// noise and dull thuds. Nothing in here rings: bare tones on things that happen all the time sound like a glass being tapped.
import { writeFileSync } from 'node:fs';

const RATE = 32000;
const OUT = new URL('../assets/sounds/', import.meta.url);
/** The game plays effects at this gain, and the loudness targets below are for what is heard. */
const GAME_GAIN = 0.25;

let seed = 1;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a, b) => a + (b - a) * random();
/** Slides from a to b, evenly to the ear. */
const slide = (a, b) => (u) => a * (b / a) ** Math.min(1, u);

const silence = (seconds) => new Float64Array(Math.round(seconds * RATE));
const make = (seconds, at) => silence(seconds).map((_, i) => at(i / RATE, i / RATE / seconds));
/** Adds layers together, each as [sound, volume, delay in seconds]. */
function mix(seconds, ...layers) {
  const out = silence(seconds);
  for (const [sound, volume = 1, delay = 0] of layers) {
    const from = Math.round(delay * RATE);
    for (let i = 0; i < sound.length && from + i < out.length; i++) out[from + i] += sound[i] * volume;
  }
  return out;
}

/** Rises over `attack` seconds, then dies away, falling to a thousandth after `decay` more. */
const swell = (attack, decay) => (t) => (t < attack ? Math.sin((t / attack) * (Math.PI / 2)) ** 2 : 10 ** ((-3 * (t - attack)) / decay));

/** Noise through a filter whose centre moves over the sound. `kind` is low, band or high. */
function air(seconds, kind, centre, sharpness, shape) {
  let low = 0, band = 0;
  return make(seconds, (t, u) => {
    // Twice per sample keeps the filter steady at high notes.
    const f = 2 * Math.sin((Math.PI * Math.min(centre(u), RATE / 5)) / (RATE * 2));
    const input = random() * 2 - 1;
    let high = 0;
    for (let k = 0; k < 2; k++) {
      low += f * band;
      high = input - low - band / sharpness;
      band += f * high;
    }
    return { low, band, high }[kind] * shape(t);
  });
}

/** Slow random wavering between 0 and 1, for flames. */
function flicker(seconds, speed) {
  const points = Array.from({ length: Math.ceil(seconds * speed) + 2 }, random);
  return (t) => {
    const i = Math.floor(t * speed), f = t * speed - i;
    return points[i] + (points[i + 1] - points[i]) * f * f * (3 - 2 * f);
  };
}

/** A deep push of air, dropping in pitch. */
function thud(seconds, from, to, drop) {
  let phase = 0;
  const shape = swell(0.003, seconds);
  return make(seconds, (t) => {
    phase += (to + (from - to) * Math.exp(-t / drop)) / RATE;
    return Math.tanh(1.6 * Math.sin(phase * 2 * Math.PI)) * shape(t);
  });
}

/** Blends the end of a sound into what comes before its last `hold` seconds, so that those can repeat. */
function seamless(sound, hold, blend) {
  const loop = Math.round(hold * RATE), last = Math.round(blend * RATE);
  const out = sound.slice(0, sound.length);
  for (let i = 0; i < last; i++) {
    const k = i / last, end = out.length - last + i;
    out[end] = sound[end] * Math.cos((k * Math.PI) / 2) + sound[end - loop] * Math.sin((k * Math.PI) / 2);
  }
  return out;
}

/** Takes out what is too low to hear, below about 30 Hz, which would otherwise use up the room for the rest. */
function clear(sound) {
  const step = 1 - Math.exp((-2 * Math.PI * 30) / RATE);
  let first = 0, second = 0;
  return sound.map((v) => {
    first += step * (v - first);
    second += step * (v - first - second);
    return v - first - second;
  });
}

/** The echo of a stone courtyard: eight crossing delays that lose their brightness first. Low notes stay out, or it hums. */
function echo(sound, amount, seconds, brightness = 0.55) {
  const lengths = [607, 743, 881, 1013, 1163, 1301, 1481, 1667].map((n) => Math.round((n * RATE) / 32000));
  const lines = lengths.map((n) => new Float64Array(n)), dull = new Float64Array(8);
  let rumble = 0;
  return sound.map((dry, i) => {
    rumble += 0.09 * (dry - rumble);
    const outs = lines.map((line, k) => (dull[k] += brightness * (line[i % lengths[k]] - dull[k])));
    const sum = outs.reduce((a, b) => a + b) / 4;
    lines.forEach((line, k) => (line[i % lengths[k]] = dry - rumble + (outs[k] - sum) * 10 ** ((-3 * lengths[k]) / (seconds * RATE))));
    return dry + (amount * (outs[0] - outs[1] + outs[2] - outs[3] + outs[4] - outs[5] + outs[6] - outs[7])) / 2.8;
  });
}

/** Loudness as an ear hears it (A-weighted), over the whole sound. */
function loudness(sound) {
  const size = 2 ** Math.ceil(Math.log2(sound.length)), re = new Float64Array(size), im = new Float64Array(size);
  re.set(sound);
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let n = 2; n <= size; n *= 2) {
    for (let k = 0; k < n / 2; k++) {
      const c = Math.cos((2 * Math.PI * k) / n), s = -Math.sin((2 * Math.PI * k) / n);
      for (let a = k; a < size; a += n) {
        const b = a + n / 2, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  }
  let energy = 0;
  for (let k = 1; k < size / 2; k++) {
    const f2 = ((k * RATE) / size) ** 2;
    const weight = (1.2589 * 12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
    energy += 2 * (re[k] ** 2 + im[k] ** 2) * weight ** 2;
  }
  return 10 * Math.log10(energy / size / RATE);
}

function save(name, sound, target) {
  const repeats = LOOPS.has(name);
  // Round off the highest peaks rather than cutting them, then bring the loudness back.
  let gain = 0;
  for (let round = 0; round < 12; round++) {
    gain = 10 ** ((target - loudness(sound)) / 20) / GAME_GAIN;
    const top = gain * sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    if (top < 0.98) break;
    sound = sound.map((v) => Math.tanh(v * gain * 0.9));
  }
  const fade = 0.03 * RATE;
  if (!repeats) {
    // An echo goes on long after it can be heard, and that would only take up space.
    const faint = sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0) * 0.002;
    sound = sound.slice(0, sound.findLastIndex((v) => Math.abs(v) > faint) + Math.round(fade));
  }
  let peak = 0;
  const bytes = Buffer.alloc(44 + sound.length * 2);
  sound.forEach((v, i) => {
    const value = v * gain * (repeats ? 1 : Math.min(1, (sound.length - i) / fade));
    peak = Math.max(peak, Math.abs(value));
    bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), 44 + i * 2);
  });
  bytes.write('RIFF', 0); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(sound.length * 2, 40);
  writeFileSync(new URL(`${name}.wav`, OUT), bytes);
  console.log(name.padEnd(18), `${(sound.length / RATE).toFixed(2)} s, peak ${peak.toFixed(2)}${peak > 1 ? '  TOO LOUD, clipped' : ''}`);
}

/** These go on for as long as she does, so their end runs into their beginning. */
const LOOPS = new Set(['slide', 'wind']);
/** Cuts a loop of `hold` seconds out of a sound that is `blend` longer. */
const loop = (sound, hold, blend) => seamless(sound, hold, blend).slice(Math.round(blend * RATE));
/** Louder and louder up to `at`, then gone within `off` seconds. Above 1, `bend` keeps it low for longer. */
const gather = (at, off, bend) => (t) => (t < at ? (t / at) ** bend : 10 ** ((-3 * (t - at)) / off));
/** Feathers sliding over each other: a flutter of `from` beats a second that gets to `to` after `seconds`. */
const flutter = (from, to, seconds) => (t) => 0.625 - 0.375 * Math.cos(2 * Math.PI * (from * t + ((to - from) * t * t) / (2 * seconds)));
/** Up to the middle and back down, as something that comes past does. */
const pass = (low, high, back) => (u) => (u < 0.45 ? low * (high / low) ** (u / 0.45) : high * (back / high) ** ((u - 0.45) / 0.55));

/** Name, how many takes, loudness to the ear, and the recipe. Sounds heard often get more takes. */
const SOUNDS = [
  // A knife through the air: a short, wide rush with no note in it.
  ['swing', 5, -51, () => {
    const root = between(0.9, 1.1);
    return mix(0.26,
      [air(0.22, 'band', pass(700 * root, 2100 * root, 800), 0.6, swell(0.07, 0.13)), 1],
      [air(0.2, 'band', pass(1800 * root, 4200 * root, 2200), 0.5, swell(0.075, 0.09)), 0.35],
      [air(0.18, 'low', slide(420, 240), 0.6, swell(0.05, 0.12)), 0.5]);
  }],
  // The long blade moves far more air: lower, slower, with a push behind it.
  ['swing-sword', 4, -49, () => {
    const root = between(0.9, 1.1);
    return mix(0.42,
      [air(0.38, 'band', pass(340 * root, 1150 * root, 380), 0.6, swell(0.11, 0.24)), 1.1],
      [air(0.32, 'band', pass(1100 * root, 3000 * root, 1300), 0.5, swell(0.115, 0.15)), 0.32],
      [air(0.36, 'low', slide(300 * root, 130), 0.6, swell(0.08, 0.26)), 1.3]);
  }],
  // Janah becomes Janahayn, "two wings": feathers rush in from both sides, one soft, deep beat where the blades meet, and the long blade
  // takes the air along. No metal in it, because a clang is what Rabih did not like. `TOUCH` in src/audio/sound.ts is when they meet.
  ['join', 2, -43, () => {
    const root = between(0.95, 1.05), meet = 0.36, near = flutter(9, 26, meet), far = flutter(7, 23, meet), rush = gather(meet, 0.1, 1.7);
    return echo(mix(1.1,
      [air(0.5, 'band', slide(480 * root, 1700 * root), 0.6, (t) => rush(t) * near(t)), 1.1],
      [air(0.5, 'band', slide(900 * root, 3000 * root), 0.55, (t) => rush(t) * far(t)), 0.4],
      [air(0.5, 'low', slide(200, 420), 0.6, rush), 0.9],
      [thud(0.3, 105 * root, 46, 0.035), 1.25, meet - 0.004],
      [air(0.24, 'low', slide(900 * root, 170), 0.65, swell(0.006, 0.2)), 2.2, meet - 0.004],
      [air(0.42, 'band', pass(420 * root, 1250 * root, 420), 0.6, swell(0.17, 0.26)), 0.95, meet + 0.1],
      [air(0.36, 'band', pass(1200 * root, 3000 * root, 1300), 0.5, swell(0.18, 0.16)), 0.2, meet + 0.1]), 0.16, 0.45);
  }],
  // And back: a short breath, a lighter beat, and the feathers scatter to both sides.
  ['part', 2, -48, () => {
    const root = between(0.95, 1.05), meet = 0.2, feathers = flutter(24, 8, 0.45), breath = gather(meet, 0.06, 1.6);
    return echo(mix(0.95,
      [air(0.3, 'low', slide(260, 620), 0.6, breath), 0.9],
      [air(0.3, 'band', slide(600 * root, 1500 * root), 0.6, breath), 0.5],
      [thud(0.18, 130 * root, 62, 0.025), 0.8, meet - 0.004],
      [air(0.18, 'low', slide(1100 * root, 260), 0.65, swell(0.005, 0.15)), 1.7, meet - 0.004],
      [air(0.5, 'band', slide(2100 * root, 620 * root), 0.6, (t) => swell(0.02, 0.45)(t) * feathers(t)), 1.1, meet],
      [air(0.5, 'band', slide(3400 * root, 1300 * root), 0.55, (t) => swell(0.03, 0.4)(t) * feathers(t + 0.02)), 0.35, meet + 0.01]), 0.16, 0.4);
  }],
  // Boots that lose their hold: a rough scrape that catches and gives way.
  ['skid', 3, -46, () => {
    const root = between(0.9, 1.1), grip = flicker(0.45, 55), drag = flicker(0.45, 18);
    const rough = (shape) => (t) => shape(t) * (0.35 + 0.65 * grip(t)) * (0.6 + 0.4 * drag(t));
    return echo(mix(0.5,
      [air(0.42, 'band', slide(2100 * root, 1000), 0.7, rough(swell(0.03, 0.42))), 1],
      [air(0.4, 'low', slide(620 * root, 260), 0.7, rough(swell(0.015, 0.36))), 1.8],
      [air(0.4, 'band', slide(4300, 2600), 0.6, rough(swell(0.05, 0.36))), 0.25]), 0.2, 0.4);
  }],
  // Two great wings press the air down under her: a short, dull blow and the gust that runs off over the ground.
  ['flap', 3, -43, () => {
    const root = between(0.93, 1.07);
    return echo(mix(0.45,
      [thud(0.24, 118 * root, 44, 0.03), 1.5],
      [air(0.2, 'low', slide(760 * root, 150), 0.7, swell(0.006, 0.18)), 3],
      [air(0.3, 'band', slide(1300 * root, 380), 0.55, swell(0.022, 0.27)), 0.6],
      [air(0.16, 'band', slide(3000, 1500), 0.5, swell(0.012, 0.13)), 0.16]), 0.18, 0.4);
  }],
  // Going on along the ground: cloth and leather over stone. Repeats.
  ['slide', 1, -40, () => {
    const hold = 2, blend = 0.3, total = hold + blend, grain = flicker(total, 48), drag = flicker(total, 7);
    const rough = (low) => (t) => (low + (1 - low) * grain(t)) * (0.7 + 0.3 * drag(t));
    return loop(mix(total,
      [air(total, 'band', () => 1250, 0.55, rough(0.45)), 1],
      [air(total, 'low', () => 380, 0.6, rough(0.55)), 1.7],
      [air(total, 'band', () => 3400, 0.6, rough(0.3)), 0.28]), hold, blend);
  }],
  // The air past her ears when she is really fast, in slow gusts. Repeats.
  ['wind', 1, -34, () => {
    const hold = 5, blend = 0.8, total = hold + blend, gust = flicker(total, 1.6), turn = flicker(total, 2.3), flutter = flicker(total, 11);
    const at = (low, high, waver) => (u) => low * (high / low) ** waver(Math.min(u, 0.999) * total);
    return loop(clear(mix(total,
      [air(total, 'low', at(260, 520, gust), 0.6, (t) => 0.6 + 0.4 * gust(t)), 1.6],
      [air(total, 'band', at(520, 1000, turn), 0.8, (t) => 0.45 + 0.55 * turn(t)), 0.8],
      [air(total, 'band', at(1700, 2800, gust), 0.5, (t) => (0.35 + 0.65 * gust(t)) * (0.8 + 0.2 * flutter(t))), 0.22]))
      , hold, blend);
  }],
];

for (const [name, takes, target, recipe] of SOUNDS) {
  if (process.argv.length > 2 && !process.argv.includes(name)) continue;
  // Each sound has its own seed, so changing one leaves the others alone.
  seed = [...name].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 7);
  for (let take = 1; take <= takes; take++) save(takes > 1 ? `${name}-${take}` : name, recipe(), target);
}
