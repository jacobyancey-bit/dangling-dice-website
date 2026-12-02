// The modelled instruments: in tune, bounded, and silent once their notes have ended.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../../beats/src/engine/worklets/synthDsp.js';

const SR = 48000;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

function play(preset, note, seconds = 1, velocity = 0.85) {
  const synth = PRESETS[preset][1](SR);
  synth.noteOn(note, velocity);
  const L = new Float32Array(SR * seconds);
  const R = new Float32Array(SR * seconds);
  for (let i = 0; i < L.length; i += 100) synth.render(L, R, i, Math.min(100, L.length - i)); // not block-sized on purpose
  return { synth, L, R };
}

/** Cents from the wanted frequency, by autocorrelation. */
function cents(x, f) {
  const p = SR / f;
  const c = [];
  let at = 0;
  for (let lag = Math.floor(p * 0.9); lag <= Math.ceil(p * 1.1); lag++) {
    c[lag] = 0;
    for (let i = 0; i < 6000; i++) c[lag] += x[i] * x[i + lag];
    if (!at || c[lag] > c[at]) at = lag;
  }
  const [l, m, r] = [c[at - 1], c[at], c[at + 1]];
  return 1200 * Math.log2(SR / (at + (l - r) / (2 * (l - 2 * m + r))) / f);
}

describe('Beats modelled instruments', () => {
  it('SYN-01: plucked strings and the electric piano are in tune', () => {
    for (const preset of ['pluck-steel', 'pluck-nylon', 'pluck-bass', 'epiano']) {
      for (const note of [40, 60, 76]) {
        const { L } = play(preset, note);
        assert.ok(Math.abs(cents(L.subarray(9600), hz(note))) < 3, `${preset} ${note}`);
      }
    }
  });

  it('SYN-02: every preset sounds, stays in range, and ends after its note does', () => {
    for (const preset of Object.keys(PRESETS)) {
      const { synth, L, R } = play(preset, 60);
      const peak = Math.max(...L.map(Math.abs), ...R.map(Math.abs));
      assert.ok(peak > 0.05 && peak < 1.1, `${preset} peak ${peak}`);
      synth.noteOff(60);
      const tail = [new Float32Array(128), new Float32Array(128)];
      for (let i = 0; i < SR * 2 && synth.active; i += 128) synth.render(tail[0], tail[1], 0, 128);
      assert.equal(synth.active, false, preset);
    }
  });

  it('SYN-03: harder notes are louder, and voices are capped', () => {
    const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
    for (const preset of ['pluck-steel', 'epiano']) assert.ok(rms(play(preset, 60, 1, 1).L) > 1.5 * rms(play(preset, 60, 1, 0.4).L), preset);
    const synth = PRESETS['pluck-harp'][1](SR);
    for (let n = 20; n < 100; n++) synth.noteOn(n, 0.5);
    assert.equal(synth.voices.length, 24);
  });

  it('SYN-04: organ percussion sounds only on the first key of a phrase', () => {
    const synth = PRESETS.organ[1](SR);
    synth.noteOn(60, 1);
    synth.noteOn(64, 1);
    assert.deepEqual(synth.voices.map((v) => v.perc > 0), [true, false]);
  });
});
