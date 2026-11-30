/**
 * Synthesizes the acoustic-style drum one-shots that Dangling Beats bundles in
 * apps/beats/public/samples/drums/. They replace samples with no licence (Tone.js, JavaScript30)
 * or no known source (woodblock); see packages/shared/licenses/SOUNDS.md.
 *
 *   node scripts/generate-drum-samples.js
 *
 * Every sound has its own fixed seed, so the output is byte for byte reproducible and
 * apps/api/tests/drumSamples.test.js checks the committed files are exactly what this makes.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAMPLE_RATE, makeRng, createWavBuffer, biquad, finish } from './lib/synth.js';

const TAU = 2 * Math.PI;
const len = (sec) => Math.floor(sec * SAMPLE_RATE);
const noise = (n, rand) => Float32Array.from({ length: n }, () => rand() * 2 - 1);
/** Linear attack over `ms`, so no sound starts with a click. */
const attack = (t, ms = 0.6) => Math.min(1, t / (ms / 1000));

/** A sine whose frequency changes over time (phase is accumulated, so glides stay smooth). */
function glide(n, freqAt) {
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    out[i] = Math.sin(phase);
    phase += (TAU * freqAt(i / SAMPLE_RATE)) / SAMPLE_RATE;
  }
  return out;
}

/** Sum of decaying sine partials: [{ f, a, d }] (Hz, amplitude, decay rate per second). */
function partials(n, list, rand) {
  const out = new Float32Array(n);
  for (const { f, a, d } of list) {
    const p0 = rand() * TAU;
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      out[i] += a * Math.exp(-t * d) * Math.sin(p0 + TAU * f * t);
    }
  }
  return out;
}

/** Six detuned square waves at the classic metallic hi-hat ratios, filtered to the top end. */
function metal(n, rand) {
  const freqs = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0].map((f) => f * 1.7);
  const out = new Float32Array(n);
  const phases = freqs.map(() => rand());
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let k = 0; k < freqs.length; k++) v += ((phases[k] + (freqs[k] * i) / SAMPLE_RATE) % 1) < 0.5 ? 1 : -1;
    out[i] = v / freqs.length;
  }
  return biquad(biquad(out, 'highpass', 5000, 0.7), 'bandpass', 8000, 0.7);
}

function kick() {
  const rand = makeRng(0x6b69636b);
  const n = len(0.55);
  const body = glide(n, (t) => 50 + 95 * Math.exp(-t * 32));
  const beater = biquad(noise(n, rand), 'lowpass', 3500, 0.7);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const v = body[i] * Math.exp(-t * 16) + beater[i] * 0.5 * Math.exp(-t * 160);
    out[i] = Math.tanh(v * 1.6) * attack(t);
  }
  return finish(biquad(out, 'highpass', 25, 0.7));
}

function snare() {
  const rand = makeRng(0x736e6172);
  const n = len(0.45);
  const shell1 = glide(n, (t) => 185 * (1 + 0.12 * Math.exp(-t * 40)));
  const shell2 = glide(n, (t) => 330 * (1 + 0.1 * Math.exp(-t * 40)));
  const wires = biquad(biquad(noise(n, rand), 'highpass', 1500, 0.7), 'lowpass', 6000, 0.7);
  const sizzle = biquad(noise(n, rand), 'bandpass', 7000, 1.2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const shell = (shell1[i] * 0.55 + shell2[i] * 0.3) * Math.exp(-t * 22);
    const snares = wires[i] * 0.8 * Math.exp(-t * 14) + sizzle[i] * 0.12 * Math.exp(-t * 20);
    out[i] = (shell + snares) * attack(t);
  }
  return finish(out);
}

function hat(seed, sec, decay) {
  const rand = makeRng(seed);
  const n = len(sec);
  const m = metal(n, rand);
  const air = biquad(biquad(noise(n, rand), 'highpass', 6000, 0.7), 'lowpass', 11000, 0.7);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = (m[i] * 0.7 + air[i] * 0.45) * Math.exp(-t * decay) * attack(t, 0.3);
  }
  return finish(out, 0.8, 20);
}

function tom(seed, f0, sec, decay) {
  const rand = makeRng(seed);
  const n = len(sec);
  const fund = glide(n, (t) => f0 * (1 + 0.3 * Math.exp(-t * 16)));
  const over = glide(n, (t) => f0 * 1.59 * (1 + 0.3 * Math.exp(-t * 16)));
  const stick = biquad(noise(n, rand), 'bandpass', 2200, 0.8);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const v = fund[i] * Math.exp(-t * decay) + over[i] * 0.25 * Math.exp(-t * decay * 2.2) + stick[i] * 0.3 * Math.exp(-t * 90);
    out[i] = Math.tanh(v * 1.2) * attack(t);
  }
  return finish(biquad(out, 'highpass', 30, 0.7), 0.89, 20);
}

function ride() {
  const rand = makeRng(0x72696465);
  const n = len(2.4);
  const shimmer = [];
  for (let k = 0; k < 48; k++) {
    shimmer.push({ f: 2400 + rand() * 7600, a: 0.3 + rand() * 0.7, d: 1.4 + rand() * 2.2 });
  }
  const ping = [
    { f: 450, a: 0.9, d: 2.6 },
    { f: 1080, a: 0.6, d: 3.0 },
    { f: 1755, a: 0.45, d: 3.4 },
    { f: 2565, a: 0.3, d: 4.0 },
  ];
  const wash = partials(n, shimmer, rand);
  const bell = partials(n, ping, rand);
  const stick = biquad(noise(n, rand), 'highpass', 4000, 0.7);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = (wash[i] * 0.05 + bell[i] * 0.25 + stick[i] * 0.6 * Math.exp(-t * 60)) * attack(t, 0.3);
  }
  return finish(out, 0.8, 60);
}

/** A struck bell (ride-bell, cowbell and tambourine pads share it): inharmonic bell partials. */
function bell() {
  const rand = makeRng(0x62656c6c);
  const n = len(0.8);
  const f0 = 880;
  const ring = partials(n, [
    { f: f0, a: 1, d: 6 },
    { f: f0 * 2.0, a: 0.45, d: 8 },
    { f: f0 * 2.76, a: 0.6, d: 9 },
    { f: f0 * 5.4, a: 0.3, d: 14 },
    { f: f0 * 8.93, a: 0.15, d: 20 },
  ], rand);
  const strike = biquad(noise(n, rand), 'bandpass', 5000, 0.9);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = (ring[i] * 0.5 + strike[i] * 0.5 * Math.exp(-t * 120)) * attack(t, 0.3);
  }
  return finish(out, 0.8, 30);
}

/** Four hands a few milliseconds apart, then the room. */
function clap() {
  const rand = makeRng(0x636c6170);
  const n = len(0.5);
  const raw = noise(n, rand);
  const hits = [0, 0.009, 0.019, 0.03];
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    let env = 0;
    for (const h of hits) if (t >= h) env = Math.max(env, Math.exp(-(t - h) * 280));
    if (t >= 0.032) env = Math.max(env, 0.6 * Math.exp(-(t - 0.032) * 11));
    raw[i] *= env * attack(t, 0.3);
  }
  const body = biquad(raw, 'bandpass', 1100, 0.9);
  const snap = biquad(biquad(raw, 'highpass', 2500, 0.7), 'lowpass', 7000, 0.7);
  const out = body.map((v, i) => v + snap[i] * 0.12);
  return finish(out, 0.89, 20);
}

/** Two damped wood resonances and a click (also used for the side-stick pad). */
function woodblock() {
  const rand = makeRng(0x776f6f64);
  const n = len(0.2);
  const tone = partials(n, [
    { f: 1650, a: 1, d: 38 },
    { f: 2640, a: 0.45, d: 55 },
    { f: 870, a: 0.25, d: 45 },
  ], rand);
  const click = biquad(noise(n, rand), 'bandpass', 3500, 1.2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = (tone[i] + click[i] * 0.6 * Math.exp(-t * 250)) * attack(t, 0.2);
  }
  return finish(out, 0.85, 10);
}

/** File name -> generator, in the order the files are listed in SOUNDS.md. */
export const DRUMS = {
  'kick.wav': kick,
  'snare.wav': snare,
  'hihat.wav': () => hat(0x68617463, 0.25, 30),
  'openhat.wav': () => hat(0x6861746f, 1.1, 4.2),
  'tom1.wav': () => tom(0x746f6d31, 150, 0.7, 8),
  'tom2.wav': () => tom(0x746f6d32, 112, 0.8, 6.5),
  'tom3.wav': () => tom(0x746f6d33, 82, 1.0, 5),
  'ride.wav': ride,
  'bell.wav': bell,
  'clap.wav': clap,
  'woodblock.wav': woodblock,
};

export function renderDrums() {
  return Object.fromEntries(Object.entries(DRUMS).map(([file, gen]) => [file, createWavBuffer(gen())]));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps/beats/public/samples/drums');
  fs.mkdirSync(dir, { recursive: true });
  const rendered = renderDrums();
  for (const f of fs.readdirSync(dir)) {
    if (!rendered[f]) {
      fs.rmSync(path.join(dir, f));
      console.log(`removed ${f}`);
    }
  }
  for (const [file, buf] of Object.entries(rendered)) {
    fs.writeFileSync(path.join(dir, file), buf);
    console.log(`${file.padEnd(14)} ${(buf.length / 1024).toFixed(0).padStart(4)} KB`);
  }
}
