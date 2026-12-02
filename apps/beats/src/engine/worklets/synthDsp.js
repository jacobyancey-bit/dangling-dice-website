/**
 * Modelled instruments, written from the published techniques: plucked strings (extended Karplus-Strong),
 * a two-pair FM electric piano, and a nine-drawbar organ into a rotary speaker. No browser APIs, so it
 * is tested in Node. Each synth: noteOn(note, velocity), noteOff(note), render(L, R, start, count), active.
 */
const TAU = Math.PI * 2;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const noise = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2147483648 - 1;

/** Voices with a cap: the oldest released one goes first, then the oldest. */
class Poly {
  constructor(sampleRate, max) {
    this.sr = sampleRate;
    this.max = max;
    this.voices = [];
  }

  get active() {
    return this.voices.length > 0;
  }

  add(v) {
    if (this.voices.length >= this.max) {
      const i = this.voices.findIndex((x) => x.released);
      this.voices.splice(Math.max(0, i), 1);
    }
    this.voices.push(v);
  }

  noteOff(note) {
    for (const v of this.voices) if (v.note === note && !v.released) v.released = true;
  }

  render(L, R, start, count) {
    for (const v of this.voices) this.voice(v, L, R, start, count);
    this.voices = this.voices.filter((v) => !v.done);
  }
}

/** Plucked string. decay: seconds to -60 dB for A2; bright: 0-1; pick: position along the string, 0-0.5. */
export class Pluck extends Poly {
  constructor(sampleRate, { decay = 5, bright = 0.6, pick = 0.18, body = 0.25, drive = 0, level = 0.5 } = {}) {
    super(sampleRate, 24);
    Object.assign(this, { decay, bright, pick, body, drive, level });
    this.rand = noise(22222);
  }

  noteOn(note, velocity) {
    const f = hz(note);
    const period = this.sr / f;
    const damp = 0.5 * (1 - this.bright) * 0.9 + 0.02; // loop lowpass: y = (1-d)x + d*x[-1]; delays by about d
    // The lowpass delays low partials by d samples, the allpass by its fraction
    const delay = period - damp;
    let n = Math.floor(delay - 0.1);
    const frac = delay - n;
    const line = new Float32Array(n);
    // Harder picking is brighter: a lowpassed noise burst, with a notch where the pick sits
    const soft = 0.02 + 0.9 * (0.25 + 0.75 * velocity) ** 1.5 * (0.35 + 0.65 * this.bright);
    let low = 0;
    let mean = 0;
    for (let i = 0; i < n; i++) {
      low += soft * (this.rand() - low);
      line[i] = low;
      mean += low / n;
    }
    const gap = Math.max(1, Math.round(n * this.pick));
    const picked = line.map((x, i) => x - mean - 0.85 * (line[(i - gap + n) % n] - mean));
    let peak = 1e-6;
    for (const x of picked) peak = Math.max(peak, Math.abs(x));
    const g = (velocity ** 1.2 * this.level) / peak;
    for (let i = 0; i < n; i++) line[i] = picked[i] * g;
    const t60 = this.decay * (110 / f) ** 0.6;
    this.add({
      note, line, n, pos: 0, damp, frac, ap: (1 - frac) / (1 + frac), apX: 0, apY: 0, last: 0, body: 0,
      keep: 10 ** (-3 / (t60 * f)), muted: 10 ** (-3 / (0.12 * f)), pan: (note - 60) / 160, age: 0, released: false, done: false, quiet: 0,
    });
  }

  voice(v, L, R, start, count) {
    const { line, n } = v;
    const keep = v.released ? v.muted : v.keep;
    const gl = Math.cos((0.5 + v.pan) * Math.PI / 2) * Math.SQRT2;
    const gr = Math.sin((0.5 + v.pan) * Math.PI / 2) * Math.SQRT2;
    let peak = 0;
    for (let i = start; i < start + count; i++) {
      const x = line[v.pos];
      const f = ((1 - v.damp) * x + v.damp * v.last) * keep;
      v.last = x;
      const y = v.ap * (f - v.apY) + v.apX; // fractional delay
      v.apX = f;
      v.apY = y;
      line[v.pos] = y;
      if (++v.pos === n) v.pos = 0;
      v.body += 0.06 * (x - v.body);
      let out = x + this.body * v.body;
      if (this.drive) out = Math.tanh(out * (1 + this.drive * 12)) / (1 + this.drive * 2.5);
      const fade = Math.min(1, v.age++ / 24);
      L[i] += out * gl * fade;
      R[i] += out * gr * fade;
      const a = Math.abs(x);
      if (a > peak) peak = a;
    }
    v.quiet = peak < 2e-5 ? v.quiet + count : 0;
    if (v.quiet > this.sr / 20) v.done = true;
  }
}

/** FM electric piano: a body pair (1:1) and a tine pair (1:14), with velocity opening both, and slow stereo tremolo. */
export class ElectricPiano extends Poly {
  constructor(sampleRate, { tremolo = 0.25, rate = 4.6, bark = 1, tine = 1, level = 0.32 } = {}) {
    super(sampleRate, 32);
    Object.assign(this, { tremolo, rate, bark, tine, level });
    this.lfo = 0;
  }

  noteOn(note, velocity) {
    const f = hz(note);
    const high = Math.max(0, Math.min(1, (note - 30) / 70));
    this.add({
      note, f, c: 0, m: 0, tc: 0, tm: 0, age: 0, released: false, done: false, rel: 1,
      amp: velocity ** 1.4 * this.level * (1 - 0.35 * high),
      index: (0.25 + 1.9 * velocity ** 1.8 * (1 - 0.6 * high)) * this.bark,
      tineAmp: (0.04 + 0.22 * velocity ** 2) * this.tine * (1 - 0.7 * high),
      decay: Math.exp(-1 / (this.sr * (3.2 - 2.4 * high))),
      fall: Math.exp(-1 / (this.sr * (0.9 - 0.6 * high))),
      tineFall: Math.exp(-1 / (this.sr * 0.09)),
      relFall: Math.exp(-1 / (this.sr * 0.07)),
      env: 1, idx: 1, tEnv: 1,
    });
  }

  render(L, R, start, count) {
    this.at = this.lfo;
    super.render(L, R, start, count);
    this.lfo = (this.lfo + (count * this.rate) / this.sr) % 1;
  }

  voice(v, L, R, start, count) {
    const step = v.f / this.sr;
    const tineStep = Math.min(0.45, step * 14);
    for (let k = 0; k < count; k++) {
      v.m = (v.m + step) % 1;
      v.c = (v.c + step) % 1;
      v.tm = (v.tm + tineStep) % 1;
      v.tc = (v.tc + step) % 1;
      const body = Math.sin(TAU * v.c + v.index * v.idx * Math.sin(TAU * v.m));
      const tine = Math.sin(TAU * v.tc + 1.6 * v.tEnv * Math.sin(TAU * v.tm));
      const attack = Math.min(1, v.age++ / (0.0015 * this.sr));
      const out = attack * v.rel * v.amp * (v.env * body + v.tineAmp * v.tEnv * 3 * tine);
      v.env *= v.decay;
      v.idx = 0.12 + (v.idx - 0.12) * v.fall;
      v.tEnv *= v.tineFall;
      if (v.released) v.rel *= v.relFall;
      const t = this.tremolo * Math.sin(TAU * (this.at + (k * this.rate) / this.sr));
      L[start + k] += out * (1 + t);
      R[start + k] += out * (1 - t);
    }
    if (v.env * v.rel < 1e-4) v.done = true;
  }
}

// Semitones above the 8' for 16', 5 1/3', 8', 4', 2 2/3', 2', 1 3/5', 1 1/3', 1'
const DRAWBARS = [-12, 7, 0, 12, 19, 24, 28, 31, 36];

/** Horn and drum turning in front of two microphones: Doppler, loudness and tone change with the angle. */
class Rotary {
  constructor(sampleRate, fast) {
    this.sr = sampleRate;
    this.speed = [fast ? 6.7 : 0.8, fast ? 5.7 : 0.7]; // horn, drum: turns per second
    this.phase = [0, 0.3];
    this.low = 0;
    this.low2 = 0;
    this.cut = 1 - Math.exp((-TAU * 800) / sampleRate);
    this.size = 2048;
    this.lines = [new Float32Array(this.size), new Float32Array(this.size)];
    this.pos = 0;
    this.tail = 0;
  }

  read(line, delay) {
    const p = this.pos - delay + this.size * 2;
    const i = Math.floor(p);
    const f = p - i;
    return line[i % this.size] * (1 - f) + line[(i + 1) % this.size] * f;
  }

  run(x) {
    this.low += this.cut * (x - this.low);
    this.low2 += this.cut * (this.low - this.low2);
    this.lines[0][this.pos] = x - this.low2;
    this.lines[1][this.pos] = this.low2;
    const out = [0, 0];
    for (let r = 0; r < 2; r++) {
      this.phase[r] = (this.phase[r] + this.speed[r] / this.sr) % 1;
      const depth = (r === 0 ? 0.0005 : 0.0003) * this.sr; // the path length swings by this many samples
      const am = r === 0 ? 0.35 : 0.2;
      for (let ch = 0; ch < 2; ch++) {
        const a = Math.cos(TAU * (this.phase[r] + ch * 0.25)); // microphones a quarter turn apart
        out[ch] += this.read(this.lines[r], depth * (1.2 - a) + 2) * (1 - am + am * a);
      }
    }
    this.pos = (this.pos + 1) % this.size;
    return out;
  }
}

/** Nine-drawbar organ. bars: nine levels 0-8; percussion: level of the decaying second harmonic. */
export class Organ extends Poly {
  constructor(sampleRate, { bars = '888000000', percussion = 0, fast = false, drive = 0.15, level = 0.1 } = {}) {
    super(sampleRate, 24);
    this.bars = [...bars].map((b, i) => [DRAWBARS[i], b === '0' ? 0 : 10 ** ((-3 * (8 - b)) / 20)]).filter(([, g]) => g);
    Object.assign(this, { percussion, drive, level });
    this.rotary = new Rotary(sampleRate, fast);
    this.rand = noise(777);
    this.mix = new Float32Array(128);
    this.silent = Infinity;
  }

  get active() {
    return this.voices.length > 0 || this.silent < this.sr / 10;
  }

  noteOn(note, velocity) {
    const partials = this.bars.map(([semi, gain]) => {
      let n = note + semi;
      while (hz(n) > 5920) n -= 12; // the top tonewheels fold back an octave
      while (n < 24) n += 12;
      return { step: hz(n) / this.sr, gain, phase: ((n * 0.37) % 1 + 1) % 1 };
    });
    // Percussion sounds only on the first key of a phrase, as on the original
    const first = !this.voices.some((v) => !v.released);
    this.add({ note, partials, age: 0, rel: 1, released: false, done: false, perc: first ? this.percussion : 0, percPhase: 0, percStep: hz(note + 12) / this.sr, vel: 0.75 + 0.25 * velocity });
  }

  render(L, R, start, count) {
    if (this.mix.length < count) this.mix = new Float32Array(count);
    this.mix.fill(0, 0, count);
    super.render(L, R, start, count);
    this.silent = this.voices.length ? 0 : this.silent + count;
    const g = 1 + this.drive * 4;
    for (let i = 0; i < count; i++) {
      const x = Math.tanh(this.mix[i] * this.level * g * 2) / (g * 1.5);
      const [l, r] = this.rotary.run(x);
      L[start + i] += l;
      R[start + i] += r;
    }
  }

  voice(v, _L, _R, _start, count) {
    const up = 0.004 * this.sr;
    const down = 1 / (0.008 * this.sr);
    const fall = Math.exp(-1 / (0.25 * this.sr));
    for (let i = 0; i < count; i++) {
      let s = 0;
      for (const p of v.partials) {
        p.phase += p.step;
        if (p.phase >= 1) p.phase -= 1;
        s += Math.sin(TAU * p.phase) * p.gain;
      }
      if (v.perc > 1e-4) {
        v.percPhase = (v.percPhase + v.percStep) % 1;
        s += Math.sin(TAU * v.percPhase) * v.perc;
        v.perc *= fall;
      }
      // Key click: contacts closing at slightly different moments
      const click = v.age < 0.006 * this.sr ? this.rand() * 0.25 * (1 - v.age / (0.006 * this.sr)) : 0;
      const env = Math.min(1, v.age++ / up);
      if (v.released) v.rel = Math.max(0, v.rel - down);
      this.mix[i] += (s * env + click) * v.rel * v.vel;
    }
    if (v.rel <= 0) v.done = true;
  }
}

/** Every preset: what it's called, and how to make it. */
export const PRESETS = {
  'epiano': ['FM electric piano', (sr) => new ElectricPiano(sr)],
  'epiano-bark': ['FM electric piano, driven', (sr) => new ElectricPiano(sr, { bark: 1.7, tine: 1.2, tremolo: 0.1 })],
  'epiano-tremolo': ['FM electric piano, tremolo', (sr) => new ElectricPiano(sr, { tremolo: 0.6, rate: 5.4, bark: 0.8 })],
  'organ': ['Drawbar organ, slow rotary', (sr) => new Organ(sr, { bars: '888000000', percussion: 0.8 })],
  'organ-fast': ['Drawbar organ, fast rotary', (sr) => new Organ(sr, { bars: '888600000', fast: true, drive: 0.3 })],
  'organ-full': ['Drawbar organ, all drawbars', (sr) => new Organ(sr, { bars: '888888888', fast: true, drive: 0.45, level: 0.06 })],
  'organ-ballad': ['Drawbar organ, ballad', (sr) => new Organ(sr, { bars: '808000006' })],
  'pluck-nylon': ['Plucked nylon string', (sr) => new Pluck(sr, { decay: 4, bright: 0.3, pick: 0.25, body: 0.5 })],
  'pluck-steel': ['Plucked steel string', (sr) => new Pluck(sr, { decay: 7, bright: 0.8, pick: 0.14, body: 0.3 })],
  'pluck-electric': ['Plucked electric string', (sr) => new Pluck(sr, { decay: 8, bright: 0.65, pick: 0.2, body: 0.1, drive: 0.15 })],
  'pluck-overdriven': ['Plucked electric string, overdriven', (sr) => new Pluck(sr, { decay: 10, bright: 0.6, pick: 0.2, body: 0.1, drive: 1 })],
  'pluck-bass': ['Plucked bass string', (sr) => new Pluck(sr, { decay: 6, bright: 0.35, pick: 0.12, body: 0.7, level: 0.6 })],
  'pluck-harp': ['Plucked harp string', (sr) => new Pluck(sr, { decay: 9, bright: 0.55, pick: 0.45, body: 0.2 })],
};
