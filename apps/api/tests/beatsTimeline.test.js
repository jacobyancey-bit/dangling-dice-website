// What plays when (loop and song mode), automation values, and WAV files.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createProject, normalizeProject } from '../../beats/src/project/model.js';
import { automationValue, clipAt, flatten, patternStep, playSteps } from '../../beats/src/project/timeline.js';
import { buildProjectMidi } from '../../beats/src/projectMidi.js';
import { encodeWav } from '../../beats/src/project/wav.js';

function song() {
  const p = createProject();
  p.loopBars = 1;
  p.song = { enabled: true, bars: 4 };
  p.tracks[0].notes = [{ step: 0, note: 60, durationSteps: 4, velocity: 1 }, { step: 14.5, note: 64, durationSteps: 8, velocity: 1 }];
  p.tracks[0].clips = [{ id: 'a', start: 1, bars: 2 }];
  return p;
}

describe('Beats timeline', () => {
  it('SONG-01: loop mode plays the pattern once; song mode repeats it wherever there is a clip', () => {
    const p = song();
    const [keys, drums] = flatten(p);
    assert.deepEqual(keys.notes.map((n) => [n.step, n.note, n.durationSteps]), [[16, 60, 4], [30.5, 64, 8], [32, 60, 4], [46.5, 64, 1.5]]); // cut at the clip's end
    assert.equal(drums.notes.length, 0);
    p.song.enabled = false;
    assert.equal(playSteps(p), 16);
    assert.deepEqual(flatten(p)[0].notes.map((n) => n.step), [0, 14.5]);
  });

  it('SONG-02: live playback and the flattened song agree at every step', () => {
    const p = song();
    const track = p.tracks[0];
    const live = [];
    for (let s = 0; s < playSteps(p); s++) {
      const at = patternStep(p, track, s);
      for (const n of track.notes) if (Math.floor(n.step) === at) live.push(s + n.step - at);
    }
    assert.deepEqual(live, flatten(p)[0].notes.map((n) => n.step));
  });

  it('SONG-03: a later clip covers an earlier one, and the covered bars restart the pattern', () => {
    const track = { clips: [{ id: 'a', start: 0, bars: 4 }, { id: 'b', start: 2, bars: 1 }] };
    assert.deepEqual([0, 2, 3, 4].map((bar) => clipAt(track, bar)?.id), ['a', 'b', 'a', undefined]);
  });

  it('SONG-04: MIDI export writes the arrangement out', () => {
    const p = song();
    const ons = (project) => {
      const bytes = buildProjectMidi(project);
      let count = 0;
      for (let i = 0; i < bytes.length; i++) if (bytes[i] === 0x90 && bytes[i + 2] > 0) count++;
      return count;
    };
    const full = ons(p);
    p.song.enabled = false;
    assert.ok(full > ons(p));
  });

  it('SONG-05: clips and song settings survive saving', () => {
    const p = normalizeProject(JSON.parse(JSON.stringify(song())));
    assert.deepEqual([p.song, p.tracks[0].clips], [{ enabled: true, bars: 4 }, [{ id: 'a', start: 1, bars: 2 }]]);
  });

  it('AUTO-01: automation is straight lines, held at both ends', () => {
    const points = [{ step: 4, value: 0 }, { step: 8, value: 1 }, { step: 8, value: 0.5 }];
    assert.deepEqual([0, 4, 6, 8, 20].map((s) => automationValue(points, s)), [0, 0, 0.5, 1, 0.5]);
    assert.equal(automationValue([], 3), null);
  });

  it('WAV-01: 24- and 16-bit files have correct headers, clip cleanly and keep silence silent', () => {
    for (const bits of [24, 16]) {
      const b = Buffer.from(encodeWav([Float32Array.of(0, 1, -2), Float32Array.of(0, -0.5, 0.5)], 48000, bits));
      const bytes = bits / 8;
      assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16), 'RIFFWAVEfmt ');
      assert.deepEqual([b.readUInt16LE(22), b.readUInt32LE(24), b.readUInt16LE(34), b.readUInt32LE(40)], [2, 48000, bits, 6 * bytes]);
      assert.equal(b.length, 44 + 6 * bytes);
      const at = (i) => b.readIntLE(44 + i * bytes, bytes);
      assert.deepEqual([at(0), at(1)], [0, 0]);
      assert.ok(at(2) >= 2 ** (bits - 1) - 4);
      assert.equal(at(4), -(2 ** (bits - 1)));
      assert.ok(Math.abs(at(5) - 2 ** (bits - 2)) <= 4);
    }
  });
});
