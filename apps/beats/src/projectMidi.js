/**
 * The project's tracks as a Standard MIDI File. No browser APIs, so it is tested in Node
 * (apps/api/tests/beatsMidi.test.js).
 */
import { encodeMidiFile, DRUM_CHANNEL } from './midiFile.js';
import { drumNote } from './drumMap.js';

const TICKS_PER_16TH = 120; // 480 ticks per beat

/**
 * Two tracks so a DAW can separate them: piano on channel 1 with each note's real length, and drums
 * on channel 10 (the General MIDI percussion channel) so they play as drums, not low piano notes.
 */
export function buildProjectMidi({ bpm, totalSteps, piano = [], drums = [] }) {
  const inLoop = (ev) => ev.step >= 0 && ev.step < totalSteps;

  const pianoNotes = piano
    .filter((n) => n.note && inLoop(n))
    .map((n) => ({
      tick: n.step * TICKS_PER_16TH,
      duration: Math.max(1, n.durationSteps || 2) * TICKS_PER_16TH,
      pitch: n.note,
      velocity: n.velocity || 0.85,
    }));

  // Two sounds can share a note (a grid kick and a pad kick); a MIDI channel plays it once
  const hits = new Map();
  drums.filter(inLoop).forEach((d) => {
    const note = {
      tick: d.step * TICKS_PER_16TH,
      duration: TICKS_PER_16TH,
      pitch: drumNote(d.type, d.note),
      velocity: d.velocity || 0.85,
    };
    const key = `${note.tick}_${note.pitch}`;
    if (!hits.has(key) || hits.get(key).velocity < note.velocity) hits.set(key, note);
  });

  const lengthTicks = totalSteps * TICKS_PER_16TH;
  return encodeMidiFile({
    bpm,
    tracks: [
      { name: 'Dangling Beats Piano', channel: 0, notes: pianoNotes, lengthTicks },
      { name: 'Dangling Beats Drums', channel: DRUM_CHANNEL, notes: [...hits.values()], lengthTicks },
    ],
  });
}
