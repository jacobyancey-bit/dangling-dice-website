/**
 * Standard MIDI File writer. No imports and no browser APIs, so it can be tested in Node
 * (apps/api/tests/beatsMidi.test.js) and the files checked against an independent parser.
 *
 * Events are steps: { pitches: [midi, ...], durationTicks } plays the pitches together for that
 * long, and { pitches: [] } is a rest. Drums belong on MIDI channel 10 (index 9), the General MIDI
 * percussion channel, or DAWs and notation apps play them as piano notes.
 */

export const TICKS_PER_BEAT = 480;
export const DRUM_CHANNEL = 9; // channel 10

function varInt(value, out) {
  let buffer = value & 0x7f;
  while ((value >>= 7)) {
    buffer <<= 8;
    buffer |= (value & 0x7f) | 0x80;
  }
  for (;;) {
    out.push(buffer & 0xff);
    if (buffer & 0x80) buffer >>= 8;
    else break;
  }
}

function textMeta(type, text, out) {
  const bytes = Array.from(new TextEncoder().encode(String(text)));
  out.push(0x00, 0xff, type);
  varInt(bytes.length, out);
  out.push(...bytes);
}

// Absolute-time notes: [{ tick, duration, pitch, velocity? }]. Note-offs sort before note-ons at the same
// tick so a repeated pitch re-triggers cleanly. lengthTicks pads the end so the loop length survives.
function writeNotes(notes, ch, lengthTicks, bytes) {
  const evs = [];
  for (const n of notes) {
    const vel = Math.max(1, Math.min(127, Math.round((n.velocity ?? 0.7) * 127)));
    evs.push({ tick: n.tick, on: true, pitch: n.pitch & 0x7f, vel });
    evs.push({ tick: n.tick + Math.max(1, n.duration), on: false, pitch: n.pitch & 0x7f, vel: 0 });
  }
  evs.sort((a, b) => a.tick - b.tick || (a.on === b.on ? 0 : a.on ? 1 : -1));
  let now = 0;
  for (const e of evs) {
    varInt(e.tick - now, bytes);
    bytes.push((e.on ? 0x90 : 0x80) | ch, e.pitch, e.vel);
    now = e.tick;
  }
  varInt(Math.max(0, (lengthTicks || 0) - now), bytes);
  bytes.push(0xff, 0x2f, 0x00);
}

function trackChunk({ name, channel = 0, events = [], notes = null, lengthTicks = 0 }, bpm, withTempo) {
  const ch = Math.max(0, Math.min(15, channel | 0));
  const bytes = [];
  if (withTempo) {
    const usPerBeat = Math.round(60000000 / bpm);
    bytes.push(0x00, 0xff, 0x51, 0x03, (usPerBeat >> 16) & 0xff, (usPerBeat >> 8) & 0xff, usPerBeat & 0xff);
  }
  if (name) textMeta(0x03, name, bytes);

  if (notes) {
    writeNotes(notes, ch, lengthTicks, bytes);
    const len = bytes.length;
    return [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff, ...bytes];
  }

  let pendingDelta = 0;
  for (const ev of events) {
    const dur = ev.durationTicks || 120;
    const pitches = ev.pitches || [];
    if (pitches.length > 0) {
      pitches.forEach((midi, i) => {
        varInt(i === 0 ? pendingDelta : 0, bytes);
        bytes.push(0x90 | ch, midi & 0x7f, 0x5a); // Note On, velocity 90
      });
      pendingDelta = 0;
      pitches.forEach((midi, i) => {
        varInt(i === 0 ? dur : 0, bytes);
        bytes.push(0x80 | ch, midi & 0x7f, 0x00); // Note Off
      });
    } else {
      pendingDelta += dur;
    }
  }
  varInt(pendingDelta, bytes); // trailing rests keep the loop length
  bytes.push(0xff, 0x2f, 0x00);

  const len = bytes.length;
  return [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff, ...bytes];
}

/**
 * One track gives a format-0 file; several give format 1 with the tempo in the first track.
 * A track is either step events ({ events }) or absolute-time notes ({ notes, lengthTicks }).
 * @param {{ bpm: number, tracks: { name?: string, channel?: number, events?: object[], notes?: object[], lengthTicks?: number }[] }} spec
 */
export function encodeMidiFile({ bpm = 120, tracks }) {
  const list = tracks.length > 0 ? tracks : [{ name: '', events: [] }];
  const format = list.length > 1 ? 1 : 0;
  const header = [
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6,
    0, format,
    (list.length >> 8) & 0xff, list.length & 0xff,
    (TICKS_PER_BEAT >> 8) & 0xff, TICKS_PER_BEAT & 0xff,
  ];
  const chunks = list.map((t, i) => trackChunk(t, bpm, i === 0));
  return Uint8Array.from([...header, ...chunks.flat()]);
}

/** Single-track file (format 0). Pass { channel: DRUM_CHANNEL } for drums. */
export function encodeStandardMidiFile(events, bpm = 120, trackName = 'Dangling Beats MIDI', { channel = 0 } = {}) {
  return encodeMidiFile({ bpm, tracks: [{ name: trackName, channel, events }] });
}
