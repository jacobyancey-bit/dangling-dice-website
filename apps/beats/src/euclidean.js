/**
 * Euclidean rhythms (Bjorklund's algorithm, as in Toussaint, "The Euclidean Algorithm Generates
 * Traditional Musical Rhythms", 2005). No browser APIs, so it's tested in Node
 * (apps/api/tests/beatsMidi.test.js).
 *
 * The pattern is rotated to start on a hit, the standard form: E(4,16) is four-on-the-floor,
 * E(3,8) is the tresillo x..x..x. and E(5,8) the cinquillo x.xx.xx.
 */
export function calculateEuclideanPattern(steps = 16, pulses = 5) {
  const safeSteps = Math.max(2, Math.min(64, Math.floor(steps) || 16));
  const safePulses = Math.max(0, Math.min(safeSteps, Math.floor(pulses) || 0));

  if (safePulses === 0) return new Array(safeSteps).fill(0);
  if (safePulses === safeSteps) return new Array(safeSteps).fill(1);

  const pattern = [];
  const counts = [];
  const remainders = [];
  let divisor = safeSteps - safePulses;
  remainders.push(safePulses);
  let level = 0;

  for (;;) {
    counts.push(Math.floor(divisor / remainders[level]));
    remainders.push(divisor % remainders[level]);
    divisor = remainders[level];
    level++;
    if (remainders[level] <= 1) break;
  }
  counts.push(divisor);

  const build = (l) => {
    if (l === -1) pattern.push(0);
    else if (l === -2) pattern.push(1);
    else {
      for (let i = 0; i < counts[l]; i++) build(l - 1);
      if (remainders[l] !== 0) build(l - 2);
    }
  };
  build(level);

  // Bjorklund's construction ends each group on its hit; rotate so the cycle starts on one
  const cycle = pattern.slice(0, safeSteps);
  const first = cycle.indexOf(1);
  return [...cycle.slice(first), ...cycle.slice(0, first)];
}
