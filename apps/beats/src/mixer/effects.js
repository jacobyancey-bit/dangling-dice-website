/**
 * Insert effects, built from native Web Audio nodes so they run off the main thread.
 * Each entry: defaults, ranges ([min, max, unit]) and build(ctx) -> { input, output, set(params, time) }.
 */

function tanhCurve(amount) {
  const n = 2049;
  const curve = new Float32Array(n);
  const k = 1 + amount * 12;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh(((i * 2) / (n - 1) - 1) * k) / norm;
  return curve;
}

const ramp = (param, value, time) => param.setTargetAtTime(value, time, 0.01);

// `params`: the settings that are an AudioParam as they are, so automation can draw on them directly
export const EFFECTS = {
  eq: {
    name: 'EQ',
    defaults: { low: 0, mid: 0, midFreq: 1000, high: 0 },
    ranges: { low: [-18, 18, 'dB'], mid: [-18, 18, 'dB'], midFreq: [150, 8000, 'Hz'], high: [-18, 18, 'dB'] },
    build(ctx) {
      const [low, mid, high] = ['lowshelf', 'peaking', 'highshelf'].map((type) => Object.assign(ctx.createBiquadFilter(), { type }));
      low.frequency.value = 120;
      mid.Q.value = 0.9;
      high.frequency.value = 6000;
      low.connect(mid).connect(high);
      return {
        input: low, output: high,
        params: { low: low.gain, mid: mid.gain, midFreq: mid.frequency, high: high.gain },
        set(p, t) {
          ramp(low.gain, p.low, t);
          ramp(mid.gain, p.mid, t);
          ramp(mid.frequency, p.midFreq, t);
          ramp(high.gain, p.high, t);
        },
      };
    },
  },
  filter: {
    name: 'Filter',
    defaults: { cutoff: 20000, resonance: 0.7, highpass: 20 },
    ranges: { cutoff: [60, 20000, 'Hz'], resonance: [0.3, 15, ''], highpass: [20, 4000, 'Hz'] },
    build(ctx) {
      const hp = Object.assign(ctx.createBiquadFilter(), { type: 'highpass' });
      const lp = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' });
      hp.connect(lp);
      return {
        input: hp, output: lp,
        params: { cutoff: lp.frequency, resonance: lp.Q, highpass: hp.frequency },
        set(p, t) {
          ramp(lp.frequency, p.cutoff, t);
          ramp(lp.Q, p.resonance, t);
          ramp(hp.frequency, p.highpass, t);
        },
      };
    },
  },
  compressor: {
    name: 'Compressor',
    defaults: { threshold: -18, ratio: 3, attack: 0.01, release: 0.15, gain: 0 },
    ranges: { threshold: [-60, 0, 'dB'], ratio: [1, 20, ':1'], attack: [0, 0.2, 's'], release: [0.02, 1, 's'], gain: [-12, 18, 'dB'] },
    build(ctx) {
      const comp = ctx.createDynamicsCompressor();
      const out = ctx.createGain();
      comp.knee.value = 6;
      comp.connect(out);
      return {
        input: comp, output: out,
        params: { threshold: comp.threshold, ratio: comp.ratio },
        set(p, t) {
          ramp(comp.threshold, p.threshold, t);
          ramp(comp.ratio, p.ratio, t);
          ramp(comp.attack, p.attack, t);
          ramp(comp.release, p.release, t);
          ramp(out.gain, 10 ** (p.gain / 20), t);
        },
      };
    },
  },
  drive: {
    name: 'Drive',
    defaults: { amount: 0.3, tone: 12000, mix: 1 },
    ranges: { amount: [0, 1, ''], tone: [800, 18000, 'Hz'], mix: [0, 1, ''] },
    build(ctx) {
      const input = ctx.createGain();
      const shaper = ctx.createWaveShaper();
      const tone = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' });
      const wet = ctx.createGain();
      const dry = ctx.createGain();
      const output = ctx.createGain();
      shaper.oversample = '4x';
      input.connect(shaper).connect(tone).connect(wet).connect(output);
      input.connect(dry).connect(output);
      let amount = null;
      return {
        input, output,
        params: { tone: tone.frequency },
        set(p, t) {
          if (p.amount !== amount) shaper.curve = tanhCurve(p.amount);
          amount = p.amount;
          ramp(tone.frequency, p.tone, t);
          ramp(wet.gain, p.mix, t);
          ramp(dry.gain, 1 - p.mix, t);
        },
      };
    },
  },
  chorus: {
    name: 'Chorus',
    defaults: { rate: 0.8, depth: 0.4, mix: 0.4 },
    ranges: { rate: [0.05, 6, 'Hz'], depth: [0, 1, ''], mix: [0, 1, ''] },
    build(ctx) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const wet = ctx.createGain();
      const dry = ctx.createGain();
      const merger = ctx.createChannelMerger(2);
      const lfo = ctx.createOscillator();
      const depths = [1, -1].map((sign, ch) => {
        const delay = ctx.createDelay(0.05);
        const depth = ctx.createGain();
        delay.delayTime.value = 0.016 + ch * 0.004;
        lfo.connect(depth).connect(delay.delayTime);
        input.connect(delay);
        delay.connect(merger, 0, ch);
        return { depth, sign };
      });
      lfo.start();
      merger.connect(wet).connect(output);
      input.connect(dry).connect(output);
      return {
        input, output,
        params: { rate: lfo.frequency },
        set(p, t) {
          ramp(lfo.frequency, p.rate, t);
          depths.forEach(({ depth, sign }) => ramp(depth.gain, sign * p.depth * 0.005, t));
          ramp(wet.gain, p.mix, t);
          ramp(dry.gain, 1 - p.mix * 0.5, t);
        },
        dispose: () => lfo.stop(),
      };
    },
  },
};

/** An effect's parameters with defaults filled in and values inside their ranges. */
export function effectParams({ type, params = {} }) {
  const { defaults, ranges } = EFFECTS[type];
  return Object.fromEntries(Object.entries(defaults).map(([k, d]) => {
    const [min, max] = ranges[k];
    const v = params[k];
    return [k, typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d];
  }));
}
