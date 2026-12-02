/**
 * The project's tracks as a Standard MIDI File. No browser APIs, so it is tested in Node
 * (apps/api/tests/beatsMidi.test.js).
 */
import { encodeMidiFile, DRUM_CHANNEL } from './midiFile.js';
import { drumNote } from './drumMap.js';
import { swingOffset } from './project/model.js';
import { flatten, playSteps } from './project/timeline.js';

const TICKS_PER_16TH = 120; // 480 ticks per beat

/**
 * One MIDI track per project track, so a DAW can separate them: instruments on their own channels with
 * each note's real length, and drums on channel 10 (General MIDI percussion) so they play as drums,
 * not low piano notes.
 * In song mode the arrangement is written out in full.
 */
export function buildProjectMidi(project) {
  return encode({ bpm: project.bpm, totalSteps: playSteps(project), tracks: flatten(project), swing: project.swing });
}

function encode({ bpm, totalSteps, tracks, swing = 0 }) {
  const inLoop = (ev) => ev.step >= 0 && ev.step < totalSteps;
  const tickOf = (step) => Math.round((step + swingOffset(step, swing, 1)) * TICKS_PER_16TH);
  const lengthTicks = totalSteps * TICKS_PER_16TH;
  const channels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15]; // not 9, the drums'
  let next = 0;

  const out = tracks.map((track) => {
    if (track.kind === 'drums') {
      // Two sounds can share a note (a grid kick and a pad kick); a MIDI channel plays it once
      const hits = new Map();
      track.notes.filter(inLoop).forEach((d) => {
        const note = { tick: tickOf(d.step), duration: TICKS_PER_16TH, pitch: drumNote(d.type, d.note), velocity: d.velocity || 0.85 };
        const key = `${note.tick}_${note.pitch}`;
        if (!hits.has(key) || hits.get(key).velocity < note.velocity) hits.set(key, note);
      });
      return { name: `Dangling Beats ${track.name}`, channel: DRUM_CHANNEL, notes: [...hits.values()], lengthTicks };
    }
    const notes = track.notes.filter((n) => n.note && inLoop(n)).map((n) => ({
      tick: tickOf(n.step),
      duration: Math.max(1, Math.round((n.durationSteps || 2) * TICKS_PER_16TH)),
      pitch: n.note,
      velocity: n.velocity || 0.85,
    }));
    return { name: `Dangling Beats ${track.name}`, channel: channels[next++ % channels.length], notes, lengthTicks };
  });
  return encodeMidiFile({ bpm, tracks: out });
}
