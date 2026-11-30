/**
 * Controller stick-drift, deadzone, and circularity math.
 * Pure functions (no DOM / Gamepad dependency) so every calculation is unit-tested in
 * apps/api/tests/gamesDiagnostics.test.js.
 */

export function radialMagnitude(x, y) {
  const nx = Number.isFinite(x) ? x : 0;
  const ny = Number.isFinite(y) ? y : 0;
  return Math.hypot(nx, ny);
}

/**
 * Analyze untouched resting samples [{ x, y }, ...] from a thumbstick.
 * Recommends a deadzone rounded up to 0.01 with a 0.02 safety margin above peak resting drift.
 */
export function analyzeRestingSamples(samples) {
  const valid = (Array.isArray(samples) ? samples : []).filter(
    (s) => s && Number.isFinite(s.x) && Number.isFinite(s.y)
  );
  if (valid.length === 0) {
    return {
      sampleCount: 0,
      meanX: 0,
      meanY: 0,
      meanRadial: 0,
      peakRadial: 0,
      jitter: 0,
      recommendedDeadzone: 0.03,
      severity: 'minimal',
    };
  }

  let sumX = 0;
  let sumY = 0;
  let sumR = 0;
  let peakR = 0;

  for (const s of valid) {
    sumX += s.x;
    sumY += s.y;
    const r = radialMagnitude(s.x, s.y);
    sumR += r;
    if (r > peakR) peakR = r;
  }

  const n = valid.length;
  const meanX = sumX / n;
  const meanY = sumY / n;
  const meanRadial = sumR / n;

  let sumSq = 0;
  for (const s of valid) {
    const dx = s.x - meanX;
    const dy = s.y - meanY;
    sumSq += dx * dx + dy * dy;
  }
  const jitter = Math.sqrt(sumSq / n);

  // Add a 0.02 margin above measured peak drift, round up to the next 0.01, clamp [0.02, 0.35]
  const rawRec = Math.ceil((peakR + 0.02) * 100) / 100;
  const recommendedDeadzone = Math.min(0.35, Math.max(0.02, Number(rawRec.toFixed(2))));

  let severity = 'minimal';
  if (peakR > 0.16) severity = 'severe';
  else if (peakR > 0.09) severity = 'moderate';
  else if (peakR > 0.04) severity = 'mild';

  return {
    sampleCount: n,
    meanX: Number(meanX.toFixed(4)),
    meanY: Number(meanY.toFixed(4)),
    meanRadial: Number(meanRadial.toFixed(4)),
    peakRadial: Number(peakR.toFixed(4)),
    jitter: Number(jitter.toFixed(4)),
    recommendedDeadzone,
    severity,
  };
}

/**
 * Analyze outer-rim circularity from samples [{ x, y }, ...] while rotating a stick 360 degrees.
 * Divides the circle into 36 ten-degree bins and records the maximum radial reach per bin.
 * Returns average error vs. a unit circle (r = 1.0) in percent, plus angular coverage %.
 */
export function analyzeCircularitySamples(samples, binCount = 36) {
  const bins = new Array(binCount).fill(0);
  const valid = (Array.isArray(samples) ? samples : []).filter(
    (s) => s && Number.isFinite(s.x) && Number.isFinite(s.y)
  );

  for (const s of valid) {
    const r = radialMagnitude(s.x, s.y);
    // Ignore near-center resting samples so they don't skew outer-rim reach
    if (r < 0.5) continue;
    let angle = Math.atan2(s.y, s.x);
    if (angle < 0) angle += Math.PI * 2;
    const idx = Math.min(binCount - 1, Math.floor((angle / (Math.PI * 2)) * binCount));
    if (r > bins[idx]) bins[idx] = r;
  }

  let covered = 0;
  let errorSum = 0;
  for (let i = 0; i < binCount; i++) {
    if (bins[i] > 0) {
      covered++;
      errorSum += Math.abs(bins[i] - 1.0);
    }
  }

  const coveragePct = Number(((covered / binCount) * 100).toFixed(1));
  const avgErrorPct = covered > 0 ? Number(((errorSum / covered) * 100).toFixed(2)) : null;

  return {
    binCount,
    coveredBins: covered,
    coveragePct,
    avgErrorPct,
  };
}

/**
 * Parse a game's baseline deadzone string (e.g. "0.03 (3%)" or "3%") into a decimal 0..1.
 */
export function parseGameDeadzone(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1 ? raw / 100 : raw;
  }
  const str = String(raw || '').trim();
  const decMatch = str.match(/\b(0\.\d+)\b/);
  if (decMatch) return parseFloat(decMatch[1]);
  const pctMatch = str.match(/\b(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) return parseFloat(pctMatch[1]) / 100;
  return null;
}

/**
 * Compare a measured stick deadzone against a game's suggested baseline.
 */
export function compareDeadzoneToGame(recommendedDeadzone, gameBaselineRaw) {
  const baseline = parseGameDeadzone(gameBaselineRaw);
  const pct = Math.round(recommendedDeadzone * 100);
  if (baseline === null) {
    return `Set inner deadzone to ${recommendedDeadzone.toFixed(2)} (${pct}%) to clear measured resting drift.`;
  }
  const basePct = Math.round(baseline * 100);
  if (recommendedDeadzone <= baseline) {
    return `Your stick is clean enough for this game's ${baseline.toFixed(2)} (${basePct}%) baseline.`;
  }
  return `Raise inner deadzone from ${baseline.toFixed(2)} (${basePct}%) to ${recommendedDeadzone.toFixed(2)} (${pct}%) so this stick won't drift.`;
}
