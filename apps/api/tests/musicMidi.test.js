import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildMidiBuffer } from '../engines/music.js';

/**
 * Strict reader for the files buildMidiBuffer writes: checks the chunk lengths, walks every event
 * (meta lengths as variable-length numbers), and requires End of Track to be the last bytes.
 */
function readMidi(buf) {
  assert.equal(buf.toString('latin1', 0, 4), 'MThd');
  assert.equal(buf.readUInt32BE(4), 6);
  assert.equal(buf.toString('latin1', 14, 18), 'MTrk');
  const trackLen = buf.readUInt32BE(18);
  assert.equal(22 + trackLen, buf.length, 'track chunk length must match the bytes that follow');

  let i = 22;
  const end = buf.length;
  const vlq = () => {
    let v = 0;
    for (let n = 0; n < 4; n++) {
      const b = buf[i++];
      v = (v << 7) | (b & 0x7f);
      if (!(b & 0x80)) return v;
    }
    throw new Error('variable-length number longer than 4 bytes');
  };
  const out = { name: null, tempo: null, notes: 0, endOfTrack: false };
  while (i < end) {
    vlq(); // delta time
    const status = buf[i++];
    if (status === 0xff) {
      const type = buf[i++];
      const len = vlq();
      assert.ok(i + len <= end, 'meta event runs past the end of the track');
      const data = buf.subarray(i, i + len);
      i += len;
      if (type === 0x03) out.name = data.toString('utf-8');
      if (type === 0x51) out.tempo = data.readUIntBE(0, 3);
      if (type === 0x2f) {
        out.endOfTrack = true;
        assert.equal(i, end, 'End of Track must be the last event');
      }
    } else if ((status & 0xf0) === 0x90 || (status & 0xf0) === 0x80) {
      if ((status & 0xf0) === 0x90) out.notes++;
      i += 2;
    } else {
      throw new Error(`unexpected status byte 0x${status.toString(16)} at ${i - 1}`);
    }
  }
  assert.ok(out.endOfTrack, 'missing End of Track');
  return out;
}

describe('MIDI export track names (apps/api/engines/music.js buildMidiBuffer)', () => {
  const chords = [{ pitches: [60, 64, 67] }, { pitches: [62, 65, 69] }];
  const titles = [
    ['ASCII', 'Test Beats'],
    ['a trademark sign', 'Dangling Dice Studios™'],
    ['accents', 'Café Crème — démo'],
    ['CJK and emoji', '夜のビート 🎲🎹'],
    ['empty', ''],
    ['exactly 127 bytes', 'a'.repeat(127)],
    ['128 bytes (needs a two-byte length)', 'b'.repeat(128)],
    ['over 255 bytes', 'Beat ™ '.repeat(40)],
  ];
  for (const [name, title] of titles) {
    it(`MIDI-T1: ${name} round-trips and the file stays valid`, () => {
      const file = readMidi(buildMidiBuffer({ chordEvents: chords, bpm: 128, title }));
      assert.equal(file.name, title);
      assert.equal(file.tempo, Math.round(60000000 / 128));
      assert.equal(file.notes, 6);
    });
  }

  it('MIDI-T2: a non-string title is written as text', () => {
    assert.equal(readMidi(buildMidiBuffer({ chordEvents: chords, title: 2026 })).name, '2026');
  });
});
