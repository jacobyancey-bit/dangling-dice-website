import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES_CATALOG } from '../../games/src/gameData.js';
import { freqToHz, preampDb } from '../../games/src/eq.js';
import {
  radialMagnitude,
  analyzeRestingSamples,
  analyzeCircularitySamples,
  parseGameDeadzone,
  compareDeadzoneToGame,
} from '../../games/src/stickDrift.js';
import {
  computePeakingBiquadGainDb,
  computeCompositeResponse,
} from '../../games/src/eqAudio.js';

describe('Games diagnostics: Stick Drift & Deadzone Engine (apps/games/src/stickDrift.js)', () => {
  it('DRIFT-01: computes resting offset, peak radial drift, jitter, and deadzone recommendation', () => {
    const cleanSamples = [
      { x: 0.005, y: -0.004 },
      { x: 0.008, y: -0.002 },
      { x: 0.006, y: -0.005 },
    ];
    const clean = analyzeRestingSamples(cleanSamples);
    assert.equal(clean.sampleCount, 3);
    assert.equal(clean.severity, 'minimal');
    assert.ok(clean.peakRadial < 0.01);
    assert.equal(clean.recommendedDeadzone, 0.03);

    const driftedSamples = [
      { x: 0.08, y: 0.06 }, // r = 0.10
      { x: 0.09, y: 0.06 }, // r = 0.1082
    ];
    const drifted = analyzeRestingSamples(driftedSamples);
    assert.equal(drifted.severity, 'moderate');
    assert.ok(drifted.peakRadial >= 0.108 && drifted.peakRadial <= 0.109);
    // peak 0.1082 + 0.02 margin = 0.1282 -> rounded up to 0.13
    assert.equal(drifted.recommendedDeadzone, 0.13);
  });

  it('DRIFT-02: clamps extreme drift deadzone recommendations to [0.02, 0.35]', () => {
    const severe = analyzeRestingSamples([{ x: 0.5, y: 0.5 }]);
    assert.equal(severe.severity, 'severe');
    assert.equal(severe.recommendedDeadzone, 0.35);

    const zero = analyzeRestingSamples([{ x: 0, y: 0 }]);
    assert.equal(zero.recommendedDeadzone, 0.02);
  });

  it('DRIFT-03: circularity test reports ~0% error on a unit circle and detects square-clamped sticks', () => {
    const circle = [];
    const square = [];
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const cx = Math.cos(rad);
      const cy = Math.sin(rad);
      circle.push({ x: cx, y: cy });
      // Square outer boundary: scale so max(|x|, |y|) = 1
      const scale = 1 / Math.max(Math.abs(cx), Math.abs(cy));
      square.push({ x: cx * scale, y: cy * scale });
    }

    const circleRes = analyzeCircularitySamples(circle);
    assert.equal(circleRes.coveragePct, 100);
    assert.ok(circleRes.avgErrorPct < 0.05, `Expected ~0% error, got ${circleRes.avgErrorPct}%`);

    const squareRes = analyzeCircularitySamples(square);
    assert.equal(squareRes.coveragePct, 100);
    assert.ok(squareRes.avgErrorPct > 8 && squareRes.avgErrorPct < 15, `Expected ~11% square error, got ${squareRes.avgErrorPct}%`);
  });

  it('DRIFT-04: parses game baseline deadzone formats and compares measured drift accurately', () => {
    assert.equal(parseGameDeadzone('0.03 (3%)'), 0.03);
    assert.equal(parseGameDeadzone('5%'), 0.05);
    assert.equal(radialMagnitude(0.3, 0.4), 0.5);

    const okMsg = compareDeadzoneToGame(0.03, '0.03 (3%)');
    assert.match(okMsg, /clean enough/i);

    const raiseMsg = compareDeadzoneToGame(0.08, '0.03 (3%)');
    assert.match(raiseMsg, /Raise inner deadzone from 0\.03 \(3%\) to 0\.08 \(8%\)/);
  });
});

describe('Games diagnostics: 10-Band Peaking EQ DSP Verification (apps/games/src/eqAudio.js)', () => {
  it('EQ-DSP-01: single peaking biquad hits exact target gain at center frequency and 0 dB at DC/far away', () => {
    const atCenter = computePeakingBiquadGainDb(1000, 1000, 6, 1.41, 48000);
    assert.ok(Math.abs(atCenter - 6) < 0.05, `Expected ~6 dB at 1 kHz, got ${atCenter}`);

    const cutAtCenter = computePeakingBiquadGainDb(250, 250, -4, 1.41, 48000);
    assert.ok(Math.abs(cutAtCenter - -4) < 0.05, `Expected ~-4 dB at 250 Hz, got ${cutAtCenter}`);

    const farAway = computePeakingBiquadGainDb(16000, 64, 6, 1.41, 48000);
    assert.ok(Math.abs(farAway) < 0.1, `Expected ~0 dB far from center, got ${farAway}`);
  });

  it('EQ-DSP-02: verifies all 20 GAMES_CATALOG 10-band EQ profiles produce finite, valid biquad curves with preamp headroom', () => {
    assert.ok(GAMES_CATALOG.length >= 20);
    for (const game of GAMES_CATALOG) {
      const bands = game.audioProfile?.bands;
      assert.ok(Array.isArray(bands) && bands.length === 10, `${game.id} must have 10 EQ bands`);

      const resp = computeCompositeResponse(bands);
      assert.equal(resp.preampDb, preampDb(bands));
      assert.equal(resp.points.length, 10);

      for (const pt of resp.points) {
        assert.ok(Number.isFinite(pt.filterGainDb), `${game.id} @ ${pt.freqHz}Hz must be finite`);
        assert.ok(Number.isFinite(pt.netGainDb), `${game.id} @ ${pt.freqHz}Hz net gain must be finite`);
      }

      // Highest boosted band should produce higher filter gain than deepest cut band
      const boostPt = resp.points.find((p) => p.freqHz === freqToHz(resp.maxBoostBand.freq));
      const cutPt = resp.points.find((p) => p.freqHz === freqToHz(resp.maxCutBand.freq));
      assert.ok(
        boostPt.filterGainDb > cutPt.filterGainDb,
        `${game.id}: expected boost (${boostPt.filterGainDb} dB) > cut (${cutPt.filterGainDb} dB)`
      );
    }
  });
});
