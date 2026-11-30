/**
 * 10-band digital biquad EQ response math & Web Audio A/B preview player.
 * Uses the exact band frequencies and preamp headroom from ./eq.js so the
 * live audio preview, plotted curve, and exported APO/Sonar files match.
 */
import { freqToHz, preampDb } from './eq.js';

export const DEFAULT_PEAKING_Q = 1.41;

/**
 * Exact RBJ Audio EQ Cookbook peaking EQ digital biquad magnitude response (in dB)
 * at evaluation frequency `freqHz` for a filter centered at `centerHz` with `gainDb` and `q`.
 */
export function computePeakingBiquadGainDb(
  freqHz,
  centerHz,
  gainDb,
  q = DEFAULT_PEAKING_Q,
  sampleRate = 48000
) {
  if (!Number.isFinite(gainDb) || gainDb === 0) return 0;
  const f0 = Math.min(Math.max(centerHz, 10), sampleRate * 0.45);
  const w0 = (2 * Math.PI * f0) / sampleRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const A = Math.pow(10, gainDb / 40);
  const alpha = sinW0 / (2 * q);

  const b0 = 1 + alpha * A;
  const b1 = -2 * cosW0;
  const b2 = 1 - alpha * A;
  const a0 = 1 + alpha / A;
  const a1 = -2 * cosW0;
  const a2 = 1 - alpha / A;

  const w = (2 * Math.PI * freqHz) / sampleRate;
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cos2W = Math.cos(2 * w);
  const sin2W = Math.sin(2 * w);

  const numRe = b0 + b1 * cosW + b2 * cos2W;
  const numIm = -(b1 * sinW + b2 * sin2W);
  const denRe = a0 + a1 * cosW + a2 * cos2W;
  const denIm = -(a1 * sinW + a2 * sin2W);

  const magSq = (numRe * numRe + numIm * numIm) / (denRe * denRe + denIm * denIm);
  return 10 * Math.log10(Math.max(magSq, 1e-12));
}

/**
 * Compute composite gain (in dB) of the full 10-band chain (with preamp headroom cut)
 * at each frequency in `testFreqsHz` (defaults to each band's center frequency).
 */
export function computeCompositeResponse(bands, testFreqsHz = null, sampleRate = 48000) {
  const preamp = preampDb(bands);
  const freqs = testFreqsHz || bands.map((b) => freqToHz(b.freq));
  const points = freqs.map((f) => {
    let filterSum = 0;
    for (const b of bands) {
      filterSum += computePeakingBiquadGainDb(f, freqToHz(b.freq), b.gain, DEFAULT_PEAKING_Q, sampleRate);
    }
    return {
      freqHz: f,
      filterGainDb: Number(filterSum.toFixed(2)),
      netGainDb: Number((filterSum + preamp).toFixed(2)),
    };
  });

  let maxNetDb = -Infinity;
  let maxBoostBand = bands[0] || null;
  let maxCutBand = bands[0] || null;
  for (const p of points) {
    if (p.netGainDb > maxNetDb) maxNetDb = p.netGainDb;
  }
  for (const b of bands) {
    if (maxBoostBand && b.gain > maxBoostBand.gain) maxBoostBand = b;
    if (maxCutBand && b.gain < maxCutBand.gain) maxCutBand = b;
  }

  return {
    preampDb: preamp,
    maxNetDb: Number(maxNetDb.toFixed(2)),
    maxBoostBand,
    maxCutBand,
    points,
  };
}

/**
 * Browser Web Audio A/B preview player.
 * Synthesizes either a Pink Noise reference or a Footstep + Rumble test loop and routes it
 * through the live 10-band peaking EQ chain with instant click-free A/B bypass switching.
 */
export function createEqPreviewPlayer() {
  let ctx = null;
  let masterGain = null;
  let preampNode = null;
  let filters = [];
  let eqActive = true;
  let isPlaying = false;
  let signalMode = 'footstep';
  let currentBands = [];
  let noiseSource = null;
  let stepTimer = null;

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('Web Audio API is not supported in this browser.');
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.25;
    masterGain.connect(ctx.destination);

    preampNode = ctx.createGain();
    preampNode.gain.value = 1.0;
    preampNode.connect(masterGain);
    return ctx;
  }

  function rebuildFilterChain(bands) {
    currentBands = bands || [];
    if (!ctx) return;

    for (const f of filters) {
      try { f.disconnect(); } catch (_) {}
    }
    filters = [];

    let prev = null;
    for (const b of currentBands) {
      const node = ctx.createBiquadFilter();
      node.type = 'peaking';
      node.frequency.value = freqToHz(b.freq);
      node.Q.value = DEFAULT_PEAKING_Q;
      node.gain.value = eqActive ? b.gain : 0;
      if (prev) prev.connect(node);
      filters.push(node);
      prev = node;
    }

    if (prev) {
      prev.connect(preampNode);
    }
    applyBypassState();
  }

  function applyBypassState() {
    if (!ctx || !preampNode) return;
    const now = ctx.currentTime;
    const targetPreamp = eqActive ? Math.pow(10, preampDb(currentBands) / 20) : 1.0;
    preampNode.gain.setTargetAtTime(targetPreamp, now, 0.015);
    for (let i = 0; i < filters.length; i++) {
      const targetGain = eqActive && currentBands[i] ? currentBands[i].gain : 0;
      filters[i].gain.setTargetAtTime(targetGain, now, 0.015);
    }
  }

  function getChainInput() {
    return filters.length > 0 ? filters[0] : preampNode;
  }

  function createPinkNoiseBuffer(audioCtx, seconds = 3) {
    const length = audioCtx.sampleRate * seconds;
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  function triggerFootstepPulse() {
    if (!ctx || !isPlaying) return;
    const now = ctx.currentTime;
    const input = getChainInput();

    // Low heel thump (~115 Hz)
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    oscGain.gain.setValueAtTime(0.45, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(oscGain);
    oscGain.connect(input);
    osc.start(now);
    osc.stop(now + 0.12);

    // Upper-mid gravel/boot scuff (~3.5 kHz bandpass burst)
    const burstLen = Math.floor(ctx.sampleRate * 0.07);
    const buf = ctx.createBuffer(1, burstLen, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < burstLen; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (burstLen * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3500;
    bp.Q.value = 1.6;
    const scuffGain = ctx.createGain();
    scuffGain.gain.value = 0.42;
    src.connect(bp);
    bp.connect(scuffGain);
    scuffGain.connect(input);
    src.start(now + 0.01);
  }

  function startSource() {
    stopSource();
    if (!ctx) return;
    const input = getChainInput();

    const buf = createPinkNoiseBuffer(ctx, 3);
    noiseSource = ctx.createBufferSource();
    noiseSource.buffer = buf;
    noiseSource.loop = true;

    const bedGain = ctx.createGain();
    bedGain.gain.value = signalMode === 'pink' ? 0.9 : 0.32;
    noiseSource.connect(bedGain);
    bedGain.connect(input);
    noiseSource.start();

    if (signalMode === 'footstep') {
      triggerFootstepPulse();
      stepTimer = setInterval(triggerFootstepPulse, 460);
    }
  }

  function stopSource() {
    if (stepTimer) {
      clearInterval(stepTimer);
      stepTimer = null;
    }
    if (noiseSource) {
      try { noiseSource.stop(); } catch (_) {}
      try { noiseSource.disconnect(); } catch (_) {}
      noiseSource = null;
    }
  }

  return {
    get isPlaying() { return isPlaying; },
    get eqActive() { return eqActive; },
    get signalMode() { return signalMode; },

    async start(bands, mode = signalMode) {
      signalMode = mode;
      const audioCtx = ensureContext();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      rebuildFilterChain(bands);
      isPlaying = true;
      startSource();
    },

    stop() {
      isPlaying = false;
      stopSource();
    },

    setBands(bands) {
      currentBands = bands || [];
      if (ctx) {
        rebuildFilterChain(currentBands);
        if (isPlaying) startSource();
      }
    },

    setEqActive(active) {
      eqActive = Boolean(active);
      applyBypassState();
    },

    setSignalMode(mode) {
      signalMode = mode;
      if (isPlaying) startSource();
    },
  };
}
