/**
 * Headphone correction EQ maths and Equalizer APO export. Pure functions, shared by the page generator
 * (scripts/build-headphone-pages.js), the page script and the tests (apps/api/tests/headphoneEq.test.js).
 *
 * Filters use Equalizer APO's types: PK (peaking), LSC (low shelf with Q), HSC (high shelf with Q).
 * Magnitudes follow the RBJ Audio EQ Cookbook, which is what Equalizer APO implements.
 */
import { freqToHz } from './eq.js';

const SAMPLE_RATE = 48000;

function biquad({ type, fc, gain, q }, fs = SAMPLE_RATE) {
  const A = 10 ** (gain / 40);
  const w0 = (2 * Math.PI * fc) / fs;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const sqA = 2 * Math.sqrt(A) * alpha;
  if (type === 'PK') {
    return [1 + alpha * A, -2 * cos, 1 - alpha * A, 1 + alpha / A, -2 * cos, 1 - alpha / A];
  }
  if (type === 'LSC') {
    return [
      A * (A + 1 - (A - 1) * cos + sqA), 2 * A * (A - 1 - (A + 1) * cos), A * (A + 1 - (A - 1) * cos - sqA),
      A + 1 + (A - 1) * cos + sqA, -2 * (A - 1 + (A + 1) * cos), A + 1 + (A - 1) * cos - sqA,
    ];
  }
  if (type === 'HSC') {
    return [
      A * (A + 1 + (A - 1) * cos + sqA), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - sqA),
      A + 1 - (A - 1) * cos + sqA, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - sqA,
    ];
  }
  throw new Error(`Unknown filter type: ${type}`);
}

/** Gain in dB of one filter at frequency f. */
export function filterGainDb(filter, f, fs = SAMPLE_RATE) {
  const [b0, b1, b2, a0, a1, a2] = biquad(filter, fs);
  const w = (2 * Math.PI * f) / fs;
  const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const numRe = b0 + b1 * c1 + b2 * c2, numIm = -(b1 * s1 + b2 * s2);
  const denRe = a0 + a1 * c1 + a2 * c2, denIm = -(a1 * s1 + a2 * s2);
  return 10 * Math.log10((numRe ** 2 + numIm ** 2) / (denRe ** 2 + denIm ** 2));
}

/** Sum of all filters at f (dB), without preamp. */
export const filtersGainDb = (filters, f) => filters.reduce((sum, flt) => sum + filterGainDb(flt, f), 0);

/** Equalizer APO GraphicEQ: linear interpolation of dB on a log-frequency axis, held flat past the ends. */
export function graphicEqGainDb(bands, f) {
  const pts = bands.map((b) => [freqToHz(b.freq), b.gain]).sort((a, b) => a[0] - b[0]);
  if (f <= pts[0][0]) return pts[0][1];
  if (f >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 1; i < pts.length; i++) {
    const [f1, g1] = pts[i - 1];
    const [f2, g2] = pts[i];
    if (f <= f2) return g1 + ((g2 - g1) * Math.log(f / f1)) / Math.log(f2 / f1);
  }
  return 0;
}

/** Log-spaced frequencies from 20 Hz to 20 kHz. */
export function logFreqs(n = 240, lo = 20, hi = 20000) {
  return Array.from({ length: n }, (_, i) => lo * (hi / lo) ** (i / (n - 1)));
}

/** Preamp (dB, ≤ 0, rounded down to 0.1) that keeps the loudest point of a curve at or below 0 dB. */
export function headroomPreamp(curveDb) {
  const peak = Math.max(0, ...curveDb);
  return -Math.ceil(peak * 10) / 10;
}

const fmt = (n) => (Math.round(n * 100) / 100).toString();
export const apoFilterLine = (flt, i) =>
  `Filter ${i + 1}: ON ${flt.type} Fc ${fmt(flt.fc)} Hz Gain ${fmt(flt.gain)} dB Q ${flt.q.toFixed(2)}`;

/** Equalizer APO config for the headphone correction on its own. */
export function apoCorrectionText(hp) {
  const { preamp, filters } = hp.correction;
  return [
    `# ${hp.name}: measurement-based correction (AutoEQ, ${hp.source.measuredBy} measurement)`,
    `# ${hp.pageUrl}`,
    `Preamp: ${preamp.toFixed(1)} dB`,
    ...filters.map(apoFilterLine),
  ].join('\n');
}

/** Correction + a game's footstep EQ in one Equalizer APO config, with a preamp computed from the combined curve. */
export function apoCombinedText(hp, game) {
  const bands = game.audioProfile.bands;
  const curve = logFreqs(480).map((f) => filtersGainDb(hp.correction.filters, f) + graphicEqGainDb(bands, f));
  const preamp = headroomPreamp(curve);
  return [
    `# ${hp.name} correction + ${game.shortName} footstep EQ`,
    `# ${hp.pageUrl}`,
    `Preamp: ${preamp.toFixed(1)} dB`,
    ...hp.correction.filters.map(apoFilterLine),
    `GraphicEQ: ${bands.map((b) => `${freqToHz(b.freq)} ${b.gain}`).join('; ')}`,
  ].join('\n');
}

/** SVG path for a dB curve on a log-frequency axis, in a width×height box spanning ±range dB. */
export function curvePath(freqs, dbs, { width = 720, height = 220, range = 12 } = {}) {
  const x = (f) => (Math.log10(f / 20) / Math.log10(1000)) * width;
  const y = (db) => height / 2 - (Math.max(-range, Math.min(range, db)) / range) * (height / 2);
  return freqs.map((f, i) => `${i ? 'L' : 'M'}${x(f).toFixed(1)},${y(dbs[i]).toFixed(1)}`).join(' ');
}
