/**
 * Pure statistical and session helpers for blind ABX audio listening tests.
 * No DOM dependency so Node unit tests can verify exact binomial p-values and scoring.
 */

function logFactorial(n) {
  let sum = 0;
  for (let i = 2; i <= n; i++) sum += Math.log(i);
  return sum;
}

/**
 * Exact one-tailed binomial p-value P(K >= correct) under H0: p = 0.5.
 */
export function binomialTailPValue(correct, total) {
  if (!Number.isInteger(total) || total <= 0) return 1;
  const k = Math.max(0, Math.min(total, Math.floor(correct)));
  if (k === 0) return 1;

  const logTotalFact = logFactorial(total);
  const logHalfN = total * Math.log(0.5);
  let p = 0;
  for (let i = k; i <= total; i++) {
    const logComb = logTotalFact - logFactorial(i) - logFactorial(total - i);
    p += Math.exp(logComb + logHalfN);
  }
  return Math.min(1, Math.max(0, p));
}

function defaultRandomBit() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] & 1;
  }
  return Math.random() < 0.5 ? 0 : 1;
}

/**
 * Creates a randomized blind ABX trial list where each trial's hidden X is either 'A' (Flat) or 'B' (EQ).
 */
export function createAbxTrials(trialCount = 10, randomBitFn = defaultRandomBit) {
  const n = Math.max(1, Math.min(50, Math.floor(trialCount)));
  const trials = [];
  for (let i = 0; i < n; i++) {
    trials.push({
      index: i + 1,
      actual: randomBitFn() === 0 ? 'A' : 'B',
      guess: null,
    });
  }
  return trials;
}

/**
 * Summarizes completed ABX trials with accuracy and exact one-tailed binomial p-value.
 */
export function summarizeAbxSession(trials) {
  const completed = (trials || []).filter((t) => t.guess === 'A' || t.guess === 'B');
  const total = completed.length;
  const correct = completed.filter((t) => t.guess === t.actual).length;
  const accuracyPct = total > 0 ? Number(((correct / total) * 100).toFixed(1)) : 0;
  const pValue = total > 0 ? binomialTailPValue(correct, total) : 1;
  const significant = total >= 10 && pValue < 0.05;

  return {
    total,
    correct,
    accuracyPct,
    pValue: Number(pValue.toFixed(5)),
    significant,
  };
}
