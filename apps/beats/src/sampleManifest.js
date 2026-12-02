// The samples bundled in public/samples/. Anything not listed here isn't requested from our site:
// the loader goes straight to the SoundFont CDN. Tests check that this list and the folder match
// and that every file decodes (apps/api/tests/beatsSamples.test.js, e2e/beats-audio.spec.js).
// Sources and licences: packages/shared/licenses/SOUNDS.md

export const BUNDLED_NOTES = {
  'acoustic_grand_piano-mp3': {
    path: '/samples/piano/',
    notes: ['C2', 'E2', 'G2', 'C3', 'E3', 'G3', 'C4', 'E4', 'G4', 'B4', 'C5', 'E5', 'G5', 'C6'],
  },
  'acoustic_guitar_steel-mp3': {
    path: '/samples/guitar/',
    notes: ['E2', 'G2', 'B2', 'E3', 'G3', 'B3', 'E4', 'G4', 'B4', 'E5'],
  },
};

export const BUNDLED_DRUMS = [
  'kick', 'snare', 'hihat', 'openhat', 'tom1', 'tom2', 'tom3', 'ride', 'bell', 'clap', 'woodblock',
].map((name) => `/samples/drums/${name}.wav`);

/** Every bundled sample URL. */
export function bundledSampleUrls() {
  const notes = Object.values(BUNDLED_NOTES).flatMap(({ path, notes: list }) => list.map((n) => `${path}${n}.mp3`));
  return [...notes, ...BUNDLED_DRUMS];
}

/** The bundled URL of a note, or null when it isn't bundled. */
export function bundledNoteUrl(soundfont, noteName) {
  const set = BUNDLED_NOTES[soundfont];
  return set && set.notes.includes(noteName) ? `${set.path}${noteName}.mp3` : null;
}
