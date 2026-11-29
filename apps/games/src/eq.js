/**
 * EQ formats. The bands in gameData.js are the only source; every export is derived from them so
 * the slider view, files and copy buttons can't disagree. Pure functions: tested in
 * apps/api/tests/gamesData.test.js.
 */
export const formatGain = (gain) => `${gain > 0 ? '+' : ''}${gain} dB`;

export const freqToHz = (freq) => {
  const m = String(freq).trim().match(/^([\d.]+)\s*(k?)hz$/i);
  if (!m) throw new Error(`Bad band frequency: ${freq}`);
  return Math.round(parseFloat(m[1]) * (m[2] ? 1000 : 1));
};

// Plain frequency-range names (what an engineer would call them), not claims about game sounds
export function bandLabel(freq) {
  const hz = freqToHz(freq);
  if (hz < 60) return 'Sub-bass';
  if (hz < 250) return 'Bass';
  if (hz < 500) return 'Low mids';
  if (hz < 2000) return 'Mids';
  if (hz < 4000) return 'Upper mids';
  if (hz < 6000) return 'Presence';
  if (hz < 12000) return 'Treble';
  return 'Air';
}

// Cut overall level by the largest boost so boosted bands can't clip
export const preampDb = (bands) => -Math.max(0, ...bands.map((b) => b.gain));

export const graphicEqLine = (bands) => `GraphicEQ: ${bands.map((b) => `${freqToHz(b.freq)} ${b.gain}`).join('; ')}`;

export function apoConfigText(bands) {
  return `Preamp: ${preampDb(bands).toFixed(1)} dB\n${graphicEqLine(bands)}`;
}

// Octave-spaced bands: Q of about 1.41 gives each peak a one-octave width
export const sonarValues = (bands) =>
  bands.map((b, i) => `Band ${i + 1}: ${freqToHz(b.freq)} Hz, ${b.gain > 0 ? '+' : ''}${b.gain.toFixed(1)} dB, Q 1.41`);

export const dolbyApproxValues = (bands) => bands.map((b) => `${b.freq} ${b.gain > 0 ? '+' : ''}${b.gain}`).join(' | ');
