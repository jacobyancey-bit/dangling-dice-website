/**
 * Writes the example MIDI file offered on the Beats page: the free 8-bar lo-fi loop
 * (scripts/generate-sound-kit.js) as MIDI, so a producer can rebuild it with their own sounds.
 *
 *   node scripts/generate-example-midi.js
 *
 * It uses the same MIDI writer as the app's own exports (apps/beats/src/midiFile.js).
 * apps/api/tests/beatsMidi.test.js checks the committed file is exactly what this makes.
 *
 * Same notes and timing as the audio loop, with two MIDI-only changes: a chord stops where the next
 * one starts (the audio lets it ring 2.2 beats, but in MIDI a held note would cut off its own repeat),
 * and the bass is an octave up from the 808 sub, so it's audible on any patch.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { encodeMidiFile, DRUM_CHANNEL, TICKS_PER_BEAT } from '../apps/beats/src/midiFile.js';

export const EXAMPLE_FILE = 'dangling-beats-lofi-loop-85bpm.mid';
const BPM = 85;
const BARS = 8;
const BAR = 4 * TICKS_PER_BEAT;
const at = (beats) => Math.round(beats * TICKS_PER_BEAT);

// Dm9, G13, Cmaj9, Am9 (the voicings in generate-sound-kit.js), two bars each
const CHORDS = [
  { name: 'Dm9', keys: [50, 53, 57, 60, 64], root: 38 },
  { name: 'G13', keys: [43, 47, 53, 57, 64], root: 43 },
  { name: 'Cmaj9', keys: [48, 52, 55, 59, 62], root: 36 },
  { name: 'Am9', keys: [45, 48, 52, 55, 59], root: 45 },
];
const KICK = 36, SNARE = 38, CLOSED_HAT = 42;

export function buildExampleMidi() {
  const keys = [], bass = [], drums = [];
  for (let bar = 0; bar < BARS; bar++) {
    const start = bar * BAR;
    const chord = CHORDS[Math.floor(bar / 2)];

    // Keys hit on beat 1 and the "and" of beat 3
    for (const [from, to] of [[0, 2.5], [2.5, 4]]) {
      for (const pitch of chord.keys) {
        keys.push({ tick: start + at(from), duration: at(Math.min(2.2, to - from)), pitch, velocity: 0.6 });
      }
    }

    // Bass on beat 1; every second bar adds a push up a fourth on the "and" of 3
    const push = bar % 2 === 1;
    bass.push({ tick: start, duration: at(push ? 2.5 : 2.83), pitch: chord.root, velocity: 0.85 });
    if (push) bass.push({ tick: start + at(2.5), duration: at(1.5), pitch: chord.root + 5, velocity: 0.65 });

    // Boom-bap: kicks on 1, the "and" of 2, and 3; snares on 2 and 4; swung 8th-note hats
    drums.push({ tick: start, duration: at(0.25), pitch: KICK, velocity: 0.85 });
    drums.push({ tick: start + at(1.5), duration: at(0.25), pitch: KICK, velocity: 0.7 });
    drums.push({ tick: start + at(2), duration: at(0.25), pitch: KICK, velocity: 0.65 });
    for (const b of [1, 3]) drums.push({ tick: start + at(b), duration: at(0.25), pitch: SNARE, velocity: 0.8 });
    for (let b = 0; b < 4; b++) {
      drums.push({ tick: start + at(b), duration: at(0.2), pitch: CLOSED_HAT, velocity: 0.45 });
      drums.push({ tick: start + at(b + 0.54), duration: at(0.2), pitch: CLOSED_HAT, velocity: 0.28 });
    }
  }
  const lengthTicks = BARS * BAR;
  return encodeMidiFile({
    bpm: BPM,
    tracks: [
      { name: 'Keys (Dm9 G13 Cmaj9 Am9)', channel: 0, notes: keys, lengthTicks },
      { name: 'Bass', channel: 1, notes: bass, lengthTicks },
      { name: 'Drums', channel: DRUM_CHANNEL, notes: drums, lengthTicks },
    ],
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps/beats/public/examples');
  fs.mkdirSync(dir, { recursive: true });
  const bytes = buildExampleMidi();
  fs.writeFileSync(path.join(dir, EXAMPLE_FILE), bytes);
  console.log(`${EXAMPLE_FILE}: ${bytes.length} bytes`);
}
