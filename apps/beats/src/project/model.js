/**
 * The project: tempo, loop, tracks, mixer settings. Plain data, safe to JSON. No browser APIs, so it
 * is tested in Node (apps/api/tests/beatsProject.test.js).
 *
 * A note is { step, note, durationSteps, velocity }; a drum hit is { step, type, note, velocity }.
 * Steps are sixteenths from the start of the loop and may be fractional (swing, unquantized takes).
 */

export const PROJECT_FORMAT = 'dds-beats-project';
export const PROJECT_VERSION = 1;
export const MAX_TRACKS = 32;
export const MAX_NOTES = 4096; // per track
export const LOOP_BARS = [1, 2, 4, 8, 16];
export const EFFECT_TYPES = ['eq', 'filter', 'compressor', 'drive', 'chorus'];

const num = (v, min, max, fallback) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const str = (v, max, fallback) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : fallback);
const list = (v) => (Array.isArray(v) ? v : []);

let counter = 0;
/** Short id that is unique within a project. */
export const newId = (prefix = 't') => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

/** @param {{ kind?: 'instrument' | 'drums' }} over */
export function createTrack(over = {}) {
  const kind = over.kind === 'drums' ? 'drums' : 'instrument';
  return cleanTrack({ name: kind === 'drums' ? 'Drums' : 'Instrument', ...over, kind });
}

/**
 * The two tracks every project starts with. Their ids are fixed because the pads, the keyboard and the
 * step grid record into them; `instrument: null` means "whatever instrument is selected".
 */
export function createProject(over = {}) {
  return normalizeProject({
    name: 'Untitled',
    tracks: [
      { id: 'piano', name: 'Piano', kind: 'instrument', instrument: null },
      { id: 'drums', name: 'Drums', kind: 'drums' },
    ],
    ...over,
  });
}

function cleanNote(n, kind) {
  if (!n || typeof n !== 'object') return null;
  const step = num(n.step, 0, 4096, null);
  if (step === null) return null;
  const velocity = num(n.velocity, 0.01, 1, 0.85);
  if (kind === 'drums') {
    const type = str(n.type, 40, null);
    return type ? { step, type, note: num(n.note, 0, 127, 36), velocity } : null;
  }
  const note = num(n.note, 0, 127, null);
  return note === null ? null : { step, note: Math.round(note), durationSteps: num(n.durationSteps, 0.05, 4096, 2), velocity };
}

function cleanEffect(e) {
  if (!e || !EFFECT_TYPES.includes(e.type)) return null;
  const params = {};
  for (const [k, v] of Object.entries(e.params || {}).slice(0, 24)) {
    if (/^[a-zA-Z0-9]{1,24}$/.test(k) && typeof v === 'number' && Number.isFinite(v)) params[k] = v;
  }
  return { id: str(e.id, 40, null) || newId('e'), type: e.type, bypass: !!e.bypass, params };
}

function cleanAutomation(a) {
  if (!a || typeof a.target !== 'string') return null;
  const points = list(a.points).slice(0, 512)
    .map((p) => ({ step: num(p?.step, 0, 4096, null), value: num(p?.value, -100000, 100000, null) }))
    .filter((p) => p.step !== null && p.value !== null).sort((x, y) => x.step - y.step);
  return { target: a.target.slice(0, 80), points };
}

function cleanClip(c) {
  const start = num(c?.start, 0, 1023, null); // bars
  const bars = num(c?.bars, 1, 256, 1);
  return start === null ? null : { id: str(c.id, 40, null) || newId('c'), start: Math.round(start), bars: Math.round(bars) };
}

export function cleanTrack(t) {
  const kind = t?.kind === 'drums' ? 'drums' : 'instrument';
  return {
    id: str(t?.id, 40, null) || newId(),
    name: str(t?.name, 60, 'Track'),
    kind,
    instrument: kind === 'instrument' ? str(t?.instrument, 80, null) : null,
    volume: num(t?.volume, 0, 2, 1),
    pan: num(t?.pan, -1, 1, 0),
    mute: !!t?.mute,
    solo: !!t?.solo,
    sends: { reverb: num(t?.sends?.reverb, 0, 1, 0), delay: num(t?.sends?.delay, 0, 1, 0) },
    inserts: list(t?.inserts).slice(0, 8).map(cleanEffect).filter(Boolean),
    automation: list(t?.automation).slice(0, 16).map(cleanAutomation).filter(Boolean),
    clips: list(t?.clips).slice(0, 256).map(cleanClip).filter(Boolean),
    notes: list(t?.notes).slice(0, MAX_NOTES).map((n) => cleanNote(n, kind)).filter(Boolean),
  };
}

/**
 * Any saved project as a valid current one: values clamped, unknown fields dropped. Throws when the
 * data isn't a project at all, or comes from a newer version of the studio.
 */
export function normalizeProject(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('This file is not a Beats project.');
  if (data.version !== undefined && data.version > PROJECT_VERSION) throw new Error('This project was saved by a newer version of Beats.');
  const source = Array.isArray(data.tracks) ? data : { ...data, tracks: legacyTracks(data.tracks) };
  const seen = new Set();
  const tracks = source.tracks.slice(0, MAX_TRACKS).map(cleanTrack).map((t) => {
    if (seen.has(t.id)) t.id = newId();
    seen.add(t.id);
    return t;
  });
  // The pads and the step grid need these two
  if (!seen.has('drums')) tracks.unshift(createTrack({ id: 'drums', name: 'Drums', kind: 'drums' }));
  if (!seen.has('piano')) tracks.unshift(createTrack({ id: 'piano', name: 'Piano' }));
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    name: str(data.name, 80, 'Untitled'),
    bpm: Math.round(num(data.bpm, 40, 260, 90)),
    loopBars: LOOP_BARS.includes(data.loopBars) ? data.loopBars : 4,
    swing: num(data.swing, 0, 0.6, 0),
    instrument: str(data.instrument, 80, 'grand_piano'),
    master: { volume: num(data.master?.volume, 0, 1.5, 1) },
    sends: {
      reverb: { seconds: num(data.sends?.reverb?.seconds, 0.2, 8, 2), level: num(data.sends?.reverb?.level, 0, 1.5, 1) },
      delay: {
        steps: num(data.sends?.delay?.steps, 0.5, 16, 3), feedback: num(data.sends?.delay?.feedback, 0, 0.9, 0.35),
        level: num(data.sends?.delay?.level, 0, 1.5, 1),
      },
    },
    song: { enabled: !!data.song?.enabled, bars: Math.round(num(data.song?.bars, 1, 256, 16)) },
    tracks,
  };
}

/** The old transport's { piano, drums, chords } arrays. `chords` was never played. */
function legacyTracks(tracks) {
  const t = tracks && typeof tracks === 'object' ? tracks : {};
  return [
    { id: 'piano', name: 'Piano', kind: 'instrument', notes: t.piano },
    { id: 'drums', name: 'Drums', kind: 'drums', notes: t.drums },
  ];
}

/** Whether a track is heard, given every track's mute and solo. */
export function isAudible(track, tracks) {
  if (track.mute) return false;
  return track.solo || !tracks.some((t) => t.solo);
}

/** Seconds a swung step is late by: every second sixteenth, up to a triplet feel at about 0.33. */
export function swingOffset(step, swing, secondsPerStep) {
  return Math.floor(step) % 2 === 1 ? swing * secondsPerStep : 0;
}
