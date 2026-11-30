/**
 * Small offline synthesis helpers shared by the sound generators (generate-sound-kit.js,
 * generate-drum-samples.js). Everything is deterministic: given the same seed, the output is
 * byte for byte the same, so anyone can check a published sound came from this code.
 */

export const SAMPLE_RATE = 44100;

/** Seeded PRNG (mulberry32), uniform in [0, 1). */
export function makeRng(seed) {
  let state = seed | 0;
  return function rand() {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 16-bit mono PCM WAV. */
export function createWavBuffer(samples, sampleRate = SAMPLE_RATE) {
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM fmt chunk size
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(s < 0 ? Math.floor(s * 0x8000) : Math.floor(s * 0x7fff), offset);
    offset += 2;
  }
  return buffer;
}

/**
 * RBJ cookbook biquad, applied in place to a copy. type: 'lowpass' | 'highpass' | 'bandpass'
 * (band-pass with constant 0 dB peak gain).
 */
export function biquad(input, type, f0, q, sampleRate = SAMPLE_RATE) {
  const w0 = (2 * Math.PI * f0) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  let b0, b1, b2;
  if (type === 'lowpass') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
  else if (type === 'highpass') [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  else if (type === 'bandpass') [b0, b1, b2] = [alpha, 0, -alpha];
  else throw new Error(`unknown filter ${type}`);
  const a0 = 1 + alpha;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  b0 /= a0; b1 /= a0; b2 /= a0;
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

/** Scales so the loudest sample is `peak`, and fades the last `fadeMs` to silence (no click). */
export function finish(arr, peak = 0.89, fadeMs = 5, sampleRate = SAMPLE_RATE) {
  let max = 0;
  for (const v of arr) max = Math.max(max, Math.abs(v));
  const g = max > 0 ? peak / max : 0;
  const fade = Math.min(arr.length, Math.floor((fadeMs / 1000) * sampleRate));
  for (let i = 0; i < arr.length; i++) {
    const tail = arr.length - i;
    arr[i] *= g * (tail < fade ? tail / fade : 1);
  }
  return arr;
}
