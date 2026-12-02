import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { encodeMidiFile, encodeStandardMidiFile, DRUM_CHANNEL, TICKS_PER_BEAT } from '../../beats/src/midiFile.js';
import { buildProjectMidi } from '../../beats/src/projectMidi.js';
import { GM_DRUM_NOTES, drumNote } from '../../beats/src/drumMap.js';
import { DRUM_KITS } from '../../beats/src/instrumentEngine.js';
import { ACOUSTIC_DRUM_SAMPLE_MAP } from '../../beats/src/sampleEngine.js';
import { calculateEuclideanPattern } from '../../beats/src/euclidean.js';
import { buildExampleMidi, EXAMPLE_FILE } from '../../../scripts/generate-example-midi.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** Minimal Standard MIDI File reader: tempo, tracks, and notes with absolute ticks and channels. */
function parseMidi(bytes) {
  const b = Buffer.from(bytes);
  let p = 0;
  const str = (n) => b.toString('latin1', p, (p += n));
  const u32 = () => ((p += 4), b.readUInt32BE(p - 4));
  const u16 = () => ((p += 2), b.readUInt16BE(p - 2));
  const vlq = () => {
    let v = 0, c;
    do { c = b[p++]; v = (v << 7) | (c & 0x7f); } while (c & 0x80);
    return v;
  };
  assert.equal(str(4), 'MThd');
  assert.equal(u32(), 6);
  const format = u16(), ntrks = u16(), division = u16();
  const tracks = [];
  for (let t = 0; t < ntrks; t++) {
    assert.equal(str(4), 'MTrk');
    const end = u32() + p;
    let tick = 0, status = 0;
    const tr = { name: null, tempo: null, notes: [], open: new Map(), endTick: 0 };
    while (p < end) {
      tick += vlq();
      let s = b[p];
      if (s & 0x80) p++; else s = status; // running status
      if (s === 0xff) {
        const type = b[p++], len = vlq();
        const data = b.subarray(p, (p += len));
        if (type === 0x51) tr.tempo = (data[0] << 16) | (data[1] << 8) | data[2];
        if (type === 0x03) tr.name = data.toString('utf8');
        if (type === 0x2f) tr.endTick = tick;
      } else {
        status = s;
        const kind = s & 0xf0, ch = s & 0x0f, a = b[p++], v = b[p++];
        const key = `${ch}:${a}`;
        if (kind === 0x90 && v > 0) tr.open.set(key, tick);
        else if (kind === 0x80 || (kind === 0x90 && v === 0)) {
          const start = tr.open.get(key);
          assert.ok(start !== undefined, `note off without note on (${key} at ${tick})`);
          tr.notes.push({ ch, pitch: a, tick: start, duration: tick - start });
          tr.open.delete(key);
        }
      }
    }
    assert.equal(tr.open.size, 0, 'every note is switched off');
    tracks.push(tr);
  }
  return { format, ntrks, division, tracks };
}

describe('Beats MIDI export (apps/beats/src/midiFile.js)', () => {
  it('MIDI-01: tempo, resolution and format for a single track', () => {
    const m = parseMidi(encodeStandardMidiFile([{ pitches: [60], durationTicks: 480 }], 120, 'Test'));
    assert.equal(m.format, 0);
    assert.equal(m.ntrks, 1);
    assert.equal(m.division, TICKS_PER_BEAT);
    assert.equal(m.tracks[0].tempo, 500000, '120 BPM is 500,000 microseconds per quarter note');
    assert.equal(m.tracks[0].name, 'Test');
  });

  it('MIDI-02: a four-on-the-floor bar of 16th steps lands on the beats and keeps its length', () => {
    const events = Array.from({ length: 16 }, (_, s) => ({ pitches: s % 4 === 0 ? [36] : [], durationTicks: 120 }));
    const m = parseMidi(encodeStandardMidiFile(events, 120, 'Kick', { channel: DRUM_CHANNEL }));
    const notes = m.tracks[0].notes;
    assert.deepEqual(notes.map((n) => n.tick), [0, 480, 960, 1440]);
    assert.ok(notes.every((n) => n.ch === 9 && n.pitch === 36 && n.duration === 120));
    assert.equal(m.tracks[0].endTick, 1920, 'one bar of 4/4 is 1920 ticks, trailing rest included');
  });

  it('MIDI-03: drums use channel 10 (index 9) when asked; melodic tracks default to channel 1', () => {
    const drum = parseMidi(encodeStandardMidiFile([{ pitches: [38], durationTicks: 120 }], 90, 'D', { channel: DRUM_CHANNEL }));
    const keys = parseMidi(encodeStandardMidiFile([{ pitches: [60, 64, 67], durationTicks: 1920 }], 90, 'K'));
    assert.equal(drum.tracks[0].notes[0].ch, 9);
    assert.ok(keys.tracks[0].notes.every((n) => n.ch === 0 && n.duration === 1920), 'chord notes held for the bar');
  });

  it('MIDI-04: the project layout (piano ch 1 with real lengths, drums ch 10) round-trips', () => {
    const m = parseMidi(
      encodeMidiFile({
        bpm: 95,
        tracks: [
          { name: 'Piano', channel: 0, lengthTicks: 3840, notes: [
            { tick: 0, duration: 960, pitch: 60 },
            { tick: 480, duration: 240, pitch: 64 },
            { tick: 960, duration: 120, pitch: 60 }, // same pitch starts exactly when the first ends
          ] },
          { name: 'Drums', channel: DRUM_CHANNEL, lengthTicks: 3840, notes: [
            { tick: 0, duration: 120, pitch: 36 },
            { tick: 480, duration: 120, pitch: 38 },
          ] },
        ],
      })
    );
    assert.equal(m.format, 1);
    assert.equal(m.ntrks, 2);
    assert.equal(m.tracks[0].tempo, Math.round(60000000 / 95));
    const piano = m.tracks[0].notes.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
    assert.deepEqual(piano.map((n) => [n.tick, n.duration, n.pitch, n.ch]), [[0, 960, 60, 0], [480, 240, 64, 0], [960, 120, 60, 0]]);
    assert.ok(m.tracks[1].notes.every((n) => n.ch === 9));
    assert.equal(m.tracks[0].endTick, 3840);
    assert.equal(m.tracks[1].endTick, 3840, 'two bars long, matching the loop');
  });

  it('MIDI-05: track names longer than 127 bytes are written correctly', () => {
    const name = 'x'.repeat(200);
    assert.equal(parseMidi(encodeStandardMidiFile([], 120, name)).tracks[0].name, name);
  });

  it('MIDI-06: the example file on the Beats page is the free loop as MIDI, and is current', () => {
    const file = path.join(root, 'apps/beats/public/examples', EXAMPLE_FILE);
    const built = Buffer.from(buildExampleMidi());
    assert.ok(fs.readFileSync(file).equals(built), 'run node scripts/generate-example-midi.js');
    const m = parseMidi(built);
    assert.equal(m.format, 1);
    assert.equal(m.tracks[0].tempo, Math.round(60000000 / 85));
    assert.deepEqual(m.tracks.map((t) => t.endTick), [15360, 15360, 15360], '8 bars of 4/4');
    const [keys, bass, drums] = m.tracks;
    assert.deepEqual([keys.notes.length, bass.notes.length, drums.notes.length], [80, 12, 104]);
    assert.ok(keys.notes.every((n) => n.ch === 0) && bass.notes.every((n) => n.ch === 1));
    assert.ok(drums.notes.every((n) => n.ch === DRUM_CHANNEL && [36, 38, 42].includes(n.pitch)));
  });
});

describe('Euclidean rhythms (apps/beats/src/euclidean.js)', () => {
  const str = (n, k) => calculateEuclideanPattern(n, k).map((v) => (v ? 'x' : '.')).join('');
  const rotations = (s) => [...s].map((_, i) => s.slice(i) + s.slice(0, i));

  it('EUC-01: the common patterns start on the beat', () => {
    assert.equal(str(16, 4), 'x...x...x...x...', 'E(4,16) is four-on-the-floor');
    assert.equal(str(8, 3), 'x..x..x.', 'E(3,8) is the tresillo');
    assert.equal(str(8, 5), 'x.xx.xx.', 'E(5,8) is the cinquillo');
  });

  it("EUC-02: every pattern matches Toussaint's rhythm (up to rotation) and starts on a hit", () => {
    // From Toussaint (2005), table of Euclidean rhythms in traditional music
    const known = {
      '2,5': 'x.x..', '3,4': 'x.xx', '3,7': 'x.x.x..', '4,7': 'x.x.x.x', '4,9': 'x.x.x.x..',
      '5,9': 'x.x.x.x.x', '5,12': 'x..x.x..x.x.', '5,16': 'x..x..x..x..x...', '7,12': 'x.xx.x.xx.x.',
      '7,16': 'x..x.x.x..x.x.x.', '9,16': 'x.xx.x.x.xx.x.x.',
    };
    for (const [key, want] of Object.entries(known)) {
      const [k, n] = key.split(',').map(Number);
      const got = str(n, k);
      assert.ok(rotations(want).includes(got), `E(${key}) = ${got}, expected a rotation of ${want}`);
      assert.equal(got[0], 'x', `E(${key}) should start on a hit`);
      assert.equal([...got].filter((c) => c === 'x').length, k);
    }
  });

  it('EUC-03: edge cases', () => {
    assert.equal(str(16, 0), '.'.repeat(16));
    assert.equal(str(12, 12), 'x'.repeat(12));
    assert.equal(calculateEuclideanPattern(99, 3).length, 64, 'steps are capped at 64');
  });
});

describe('Beats project MIDI: every drum keeps its identity', () => {
  const tracksOf = (drums, piano = []) => parseMidi(buildProjectMidi({
    bpm: 120, loopBars: 4, song: { enabled: false }, swing: 0,
    tracks: [{ name: 'Piano', kind: 'instrument', notes: piano }, { name: 'Drums', kind: 'drums', notes: drums }],
  }));

  it('MIDI-07: every pad of every kit, and every sampled drum, is in the General MIDI map', () => {
    const sounds = Object.values(DRUM_KITS).flatMap((kit) => Object.values(kit.pads).map((p) => p.sound));
    for (const s of [...sounds, ...Object.keys(ACOUSTIC_DRUM_SAMPLE_MAP)]) {
      assert.ok(Object.hasOwn(GM_DRUM_NOTES, s), `${s} has no General MIDI note`);
      assert.ok(GM_DRUM_NOTES[s] >= 35 && GM_DRUM_NOTES[s] <= 81, `${s} is outside the GM percussion range`);
    }
  });

  it('MIDI-08: round trip: each kit exports and reads back as the same sounds', () => {
    for (const kit of Object.values(DRUM_KITS)) {
      const pads = Object.values(kit.pads).map((p) => p.sound);
      // As the recorder stores pad hits: the sound, with a placeholder note of 36
      const drums = pads.map((type, i) => ({ step: i * 2, type, note: 36, velocity: 0.8 }));
      const { tracks } = tracksOf(drums);
      const notes = [...tracks[1].notes].sort((a, b) => a.tick - b.tick);
      assert.equal(notes.length, pads.length, kit.id);
      notes.forEach((n, i) => {
        assert.equal(n.tick, i * 2 * 120);
        // Back from the note to the kit's sounds: only the conga slap and mute may share one
        const back = pads.filter((p) => GM_DRUM_NOTES[p] === n.pitch);
        assert.ok(back.includes(pads[i]), `${kit.id}: ${pads[i]} came back as ${back}`);
        const shared = back.filter((p) => !/^conga_(slap|mute)$/.test(p));
        assert.ok(shared.length <= 1, `${kit.id}: ${back} share note ${n.pitch}`);
      });
    }
  });

  it('MIDI-09: toms, cymbals and 808 hits are their General MIDI notes, not kicks', () => {
    const expected = { tom_floor: 41, tom_mid: 47, tom_high: 50, ride_acoustic: 51, crash_acoustic: 49, '808_snare': 38, '808_hat_open': 46, '909_clap': 39, conga_low: 64 };
    for (const [sound, note] of Object.entries(expected)) assert.equal(drumNote(sound, 36), note, sound);
    assert.equal(drumNote('not_a_sound', 60), 60);
    assert.equal(drumNote('constructor'), 37);
  });

  it('MIDI-10: two sounds on one note and step export once, and steps outside the loop are dropped', () => {
    const { tracks } = tracksOf(
      [{ step: 0, type: 'kick', velocity: 0.4 }, { step: 0, type: 'kick_acoustic', velocity: 0.9 }, { step: 64, type: 'kick' }],
      [{ step: 4, note: 60, durationSteps: 3, velocity: 0.5 }],
    );
    assert.equal(tracks[1].notes.length, 1);
    assert.equal(tracks[0].notes.length, 1);
    assert.equal(tracks[0].notes[0].pitch, 60);
  });
});
