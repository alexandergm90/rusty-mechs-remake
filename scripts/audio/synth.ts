/// <reference types="node" />
/**
 * Synthesizes the game's sound effects as small WAV files (22.05 kHz, mono,
 * 16-bit) into assets/audio/. Procedural placeholders in a clanky scrap-metal
 * style: replace any file with a recorded or bought sound of the same name and
 * the game picks it up. Deterministic, so re-running produces identical files.
 *
 *   npm run audio:synth
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RATE = 22_050;
const OUT = join(__dirname, '..', '..', 'assets', 'audio');

// Deterministic noise.
let seed = 0x1234567;
const rand = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const noise = () => rand() * 2 - 1;

type Buf = Float32Array;
const buf = (seconds: number): Buf => new Float32Array(Math.ceil(seconds * RATE));
const TAU = Math.PI * 2;

/** Exponential decay envelope with a short linear attack. */
const env = (t: number, attack: number, decay: number) => (t < attack ? t / attack : Math.exp(-(t - attack) / decay));

/** Adds `src` into `dst` starting at `at` seconds, scaled by `gain`. */
function mix(dst: Buf, src: Buf, at = 0, gain = 1) {
  const o = Math.floor(at * RATE);
  for (let i = 0; i < src.length && o + i < dst.length; i++) dst[o + i] += src[i] * gain;
  return dst;
}

/** One-pole low-pass; `cutoff` may vary over time. */
function lowpass(b: Buf, cutoff: number | ((t: number) => number)) {
  let y = 0;
  for (let i = 0; i < b.length; i++) {
    const fc = typeof cutoff === 'number' ? cutoff : cutoff(i / RATE);
    const a = 1 - Math.exp((-TAU * fc) / RATE);
    y += a * (b[i] - y);
    b[i] = y;
  }
  return b;
}

function highpass(b: Buf, cutoff: number) {
  const lp = lowpass(Float32Array.from(b), cutoff);
  for (let i = 0; i < b.length; i++) b[i] -= lp[i];
  return b;
}

/** Sine with a pitch sweep from f0 to f1 (exponential), shaped by an envelope. */
function tone(seconds: number, f0: number, f1: number, shape: (t: number) => number, wave: 'sine' | 'square' | 'tri' = 'sine') {
  const b = buf(seconds);
  let phase = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE;
    const f = f0 * Math.pow(f1 / f0, t / seconds);
    phase += f / RATE;
    const p = phase % 1;
    const v = wave === 'sine' ? Math.sin(TAU * p) : wave === 'square' ? (p < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(p - 0.5);
    b[i] = v * shape(t);
  }
  return b;
}

function noiseBurst(seconds: number, shape: (t: number) => number) {
  const b = buf(seconds);
  for (let i = 0; i < b.length; i++) b[i] = noise() * shape(i / RATE);
  return b;
}

/** Inharmonic metal partials: clangs, bells, rings. */
function metal(seconds: number, base: number, ratios: number[], decay: number) {
  const b = buf(seconds);
  ratios.forEach((r, k) => {
    const d = decay / (1 + k * 0.35);
    mix(b, tone(seconds, base * r, base * r * 0.995, (t) => env(t, 0.002, d) / (1 + k * 0.6)));
  });
  return b;
}

function normalize(b: Buf, peak = 0.85) {
  let max = 0;
  for (const v of b) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < b.length; i++) b[i] *= peak / max;
  // Short fade-out so nothing clicks at the end.
  const fade = Math.min(b.length, Math.floor(0.01 * RATE));
  for (let i = 0; i < fade; i++) b[b.length - 1 - i] *= i / fade;
  return b;
}

function wav(b: Buf): Buffer {
  const data = Buffer.alloc(b.length * 2);
  for (let i = 0; i < b.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b[i])) * 32767), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const thump = (seconds: number, f0: number, f1: number, decay: number) => tone(seconds, f0, f1, (t) => env(t, 0.003, decay));
const crack = (seconds: number, cutoff: number, decay: number) => lowpass(noiseBurst(seconds, (t) => env(t, 0.001, decay)), cutoff);

const SOUNDS: Record<string, () => Buf> = {
  punch: () => mix(mix(buf(0.22), thump(0.22, 150, 45, 0.06)), crack(0.08, 2500, 0.015), 0, 0.6),
  hammer: () => mix(mix(mix(buf(0.6), thump(0.4, 110, 32, 0.12)), crack(0.12, 1800, 0.03), 0, 0.7), metal(0.6, 410, [1, 2.43, 3.71, 5.2], 0.18), 0.01, 0.35),
  rivet: () => mix(mix(buf(0.09), highpass(noiseBurst(0.06, (t) => env(t, 0.0005, 0.01)), 1500)), tone(0.03, 1400, 700, (t) => env(t, 0.001, 0.008), 'square'), 0, 0.25),
  hook: () => mix(mix(buf(0.35), lowpass(noiseBurst(0.25, (t) => Math.sin((Math.PI * t) / 0.25) * 0.6), (t) => 600 + t * 9000)), metal(0.2, 1250, [1, 2.1, 3.3], 0.05), 0.2, 0.5),
  mortar: () => mix(mix(buf(0.45), thump(0.35, 95, 40, 0.1)), crack(0.3, 900, 0.08), 0, 0.8),
  blast: () => mix(mix(buf(0.9), lowpass(noiseBurst(0.9, (t) => env(t, 0.004, 0.22)), (t) => 3500 * Math.exp(-t * 4) + 200)), thump(0.6, 70, 30, 0.2), 0, 0.9),
  hit: () => mix(mix(buf(0.2), crack(0.1, 3000, 0.02)), metal(0.2, 700, [1, 2.6, 4.1], 0.04), 0, 0.5),
  heavyHit: () => mix(mix(mix(buf(0.4), crack(0.2, 2200, 0.05)), thump(0.3, 90, 40, 0.08)), metal(0.4, 520, [1, 2.37, 3.9, 5.6], 0.1), 0, 0.45),
  block: () => mix(metal(0.7, 820, [1, 2.32, 3.79, 5.1], 0.22), crack(0.05, 4000, 0.008), 0, 0.4),
  break: () => {
    const b = buf(0.5);
    for (let k = 0; k < 7; k++) mix(b, crack(0.07, 1500 + rand() * 3000, 0.012), k * 0.04 + rand() * 0.02, 1 - k * 0.1);
    return mix(b, metal(0.5, 300, [1, 2.9, 4.4], 0.12), 0, 0.5);
  },
  steam: () => highpass(noiseBurst(1.0, (t) => Math.min(1, t / 0.08) * Math.exp(-Math.max(0, t - 0.4) / 0.25) * 0.7), 2500),
  overheat: () => {
    const b = buf(0.75);
    for (let k = 0; k < 3; k++) mix(b, lowpass(tone(0.18, k % 2 ? 330 : 440, k % 2 ? 330 : 440, (t) => env(t, 0.005, 0.2), 'square'), 2200), k * 0.22, 0.5);
    return b;
  },
  ko: () => mix(mix(mix(buf(1.4), SOUNDS.blast()), metal(1.4, 260, [1, 2.2, 3.6, 5.3], 0.35), 0.02, 0.6), SOUNDS.break(), 0.05, 0.5),
  bell: () => mix(mix(buf(1.6), metal(1.3, 950, [1, 2.76, 5.4], 0.4)), metal(1.3, 950, [1, 2.76, 5.4], 0.4), 0.28, 0.8),
  walls: () => {
    const b = lowpass(noiseBurst(1.3, (t) => Math.min(1, t / 0.2) * Math.exp(-Math.max(0, t - 0.9) / 0.15) * (0.6 + 0.4 * Math.sin(TAU * 18 * t))), 700);
    return mix(b, tone(1.3, 55, 50, (t) => Math.min(1, t / 0.2) * Math.exp(-Math.max(0, t - 0.9) / 0.15) * 0.4, 'tri'));
  },
  cheer: () => {
    const b = buf(1.4);
    for (let v = 0; v < 24; v++) {
      const start = rand() * 0.25;
      const f = 500 + rand() * 1400;
      const voice = lowpass(highpass(noiseBurst(1.1, (t) => Math.min(1, t / 0.1) * Math.exp(-Math.max(0, t - 0.5) / 0.3) * (0.5 + 0.5 * Math.sin(TAU * (3 + rand() * 4) * t))), f * 0.6), f * 1.4);
      mix(b, voice, start, 0.3);
    }
    return b;
  },
  clank: () => mix(mix(buf(0.45), thump(0.25, 130, 50, 0.06)), metal(0.45, 600, [1, 2.5, 4.2], 0.1), 0, 0.5),
  tick: () => highpass(noiseBurst(0.02, (t) => env(t, 0.0005, 0.004)), 2000),
  win: () => {
    const b = buf(1.2);
    [523, 659, 784, 1046].forEach((f, k) => mix(b, tone(k === 3 ? 0.6 : 0.16, f, f, (t) => env(t, 0.005, k === 3 ? 0.25 : 0.1), 'square'), k * 0.13, 0.3));
    return lowpass(b, 3500);
  },
  lose: () => {
    const b = buf(1.2);
    [392, 311, 262].forEach((f, k) => mix(b, tone(k === 2 ? 0.6 : 0.22, f, f * (k === 2 ? 0.94 : 1), (t) => env(t, 0.005, k === 2 ? 0.3 : 0.14), 'tri'), k * 0.22, 0.5));
    return lowpass(b, 2500);
  },
};

mkdirSync(OUT, { recursive: true });
let bytes = 0;
for (const [name, make] of Object.entries(SOUNDS)) {
  const data = wav(normalize(make()));
  writeFileSync(join(OUT, `${name}.wav`), data);
  bytes += data.length;
}
console.log(`wrote ${Object.keys(SOUNDS).length} sounds to assets/audio (${Math.round(bytes / 1024)} KB)`);
