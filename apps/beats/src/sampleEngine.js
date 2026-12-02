/**
 * ============================================================================
 * Dangling Beats Studio™ — Real Instrument Multi-Sample Engine
 * High-fidelity acoustic & electric instrument multi-sampling via Web Audio.
 * 
 * Provides studio-recorded sample playback for acoustic pianos, guitars,
 * bass, strings, and acoustic drums, while keeping 808 & 909 kits on
 * organic analog oscillator synthesis.
 * ============================================================================
 */

import { BUNDLED_NOTES, bundledNoteUrl } from './sampleManifest.js';

const SOUNDFONT_BASE_URL = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM';

// After a note fails to load, wait this long before asking for it again
const RETRY_AFTER_MS = 60000;

const ANCHOR_NOTES = [
  'C2', 'E2', 'G2', 'B2',
  'C3', 'E3', 'G3', 'B3',
  'C4', 'E4', 'G4', 'B4',
  'C5', 'E5', 'G5', 'B5',
  'C6',
];

/** Fetches one audio file and decodes it. Throws when it is missing, isn't audio or won't decode. */
export async function fetchAudio(ctx, url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const type = res.headers.get('content-type') || '';
  if (!/^(audio\/|application\/(ogg|octet-stream))/i.test(type)) throw new Error(`${type || 'no content type'} for ${url}`);
  return ctx.decodeAudioData(await res.arrayBuffer());
}

export const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export function midiToNoteNameFlat(midi) {
  const semi = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_FLAT[semi]}${octave}`;
}

export function noteNameToMidiFlat(name) {
  const match = name.match(/^([A-G][b#]?)(-?\d+)$/);
  if (!match) return 60;
  let [, note, oct] = match;
  if (note === 'C#' || note === 'Db') note = 'Db';
  else if (note === 'D#' || note === 'Eb') note = 'Eb';
  else if (note === 'F#' || note === 'Gb') note = 'Gb';
  else if (note === 'G#' || note === 'Ab') note = 'Ab';
  else if (note === 'A#' || note === 'Bb') note = 'Bb';
  const semi = NOTE_NAMES_FLAT.indexOf(note);
  return (parseInt(oct, 10) + 1) * 12 + semi;
}

export const INSTRUMENT_SOUNDFONT_MAP = {
  // Pianos & Keyboards (rhodes_mark1 is the FM electric piano, synthesized in instrumentEngine.js)
  grand_piano: 'acoustic_grand_piano-mp3',
  acoustic_grand: 'acoustic_grand_piano-mp3',
  piano: 'acoustic_grand_piano-mp3',
  upright_piano: 'honkytonk_piano-mp3',
  wurlitzer_200a: 'electric_piano_2-mp3',
  harpsichord: 'harpsichord-mp3',
  toy_piano: 'music_box-mp3',
  church_organ: 'church_organ-mp3',

  // Guitars & Plucked Strings
  steel_acoustic: 'acoustic_guitar_steel-mp3',
  acoustic_guitar: 'acoustic_guitar_steel-mp3',
  guitar: 'acoustic_guitar_steel-mp3',
  classical_guitar: 'acoustic_guitar_nylon-mp3',
  nylon_guitar: 'acoustic_guitar_nylon-mp3',
  electric_clean: 'electric_guitar_clean-mp3',
  rock_overdrive: 'overdriven_guitar-mp3',
  palm_mute: 'electric_guitar_muted-mp3',
  mandolin: 'banjo-mp3',
  electric_bass: 'electric_bass_finger-mp3',
  bass: 'electric_bass_finger-mp3',
};

// Acoustic-style one-shots, all synthesized by scripts/generate-drum-samples.js (see
// packages/shared/licenses/SOUNDS.md). Several pads share a sound.
const D = '/samples/drums/';
export const ACOUSTIC_DRUM_SAMPLE_MAP = {
  kick_acoustic: D + 'kick.wav',
  acoustic_kick: D + 'kick.wav',
  kick: D + 'kick.wav',

  snare_acoustic: D + 'snare.wav',
  acoustic_snare: D + 'snare.wav',
  snare: D + 'snare.wav',
  snare_rim: D + 'snare.wav',
  sidestick: D + 'woodblock.wav',
  clap_acoustic: D + 'clap.wav',

  hat_closed: D + 'hihat.wav',
  hat_pedal: D + 'hihat.wav',
  hat_open: D + 'openhat.wav',

  tom_high: D + 'tom1.wav',
  tom_mid: D + 'tom2.wav',
  tom_floor: D + 'tom3.wav',

  crash_acoustic: D + 'ride.wav',
  ride_acoustic: D + 'ride.wav',
  ride_bell: D + 'bell.wav',
  china_acoustic: D + 'ride.wav',
  splash_acoustic: D + 'ride.wav',

  cowbell_real: D + 'bell.wav',
  tambourine: D + 'bell.wav',
};

class MultiSampleEngine {
  constructor() {
    this.ctx = null;
    this.sampleCache = new Map(); // key -> AudioBuffer
    this.loadingPromises = new Map(); // key -> Promise
    this.retryAt = new Map(); // key -> time (ms) before which a failed load isn't retried
    this.useRealSamples = true; // User preference toggle
    this.instrumentStatus = new Map(); // instId -> 'idle' | 'loading' | 'ready'
    this.statusListeners = new Set();
  }

  setAudioContext(ctx) {
    this.ctx = ctx;
  }

  getAudioContext() {
    if (!this.ctx) {
      if (typeof window !== 'undefined' && window.__SHARED_AUDIO_CTX__) {
        this.ctx = window.__SHARED_AUDIO_CTX__;
      } else {
        const AudioCtx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          if (typeof window !== 'undefined') window.__SHARED_AUDIO_CTX__ = this.ctx;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  onStatusChange(fn) {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  notifyStatus(instId, status) {
    this.instrumentStatus.set(instId, status);
    this.statusListeners.forEach((fn) => {
      try {
        fn(instId, status);
      } catch (e) {
        console.error(e);
      }
    });
  }

  getInstrumentStatus(instId) {
    return this.instrumentStatus.get(instId) || 'idle';
  }

  setUseRealSamples(enabled) {
    this.useRealSamples = !!enabled;
  }

  /**
   * Preloads key notes around middle C for instant responsiveness
   */
  async preloadInstrument(instId) {
    const soundfont = INSTRUMENT_SOUNDFONT_MAP[instId];
    if (!soundfont) return; // 808/909 stay on organic synthesis

    if (this.instrumentStatus.get(instId) === 'ready') return;
    this.notifyStatus(instId, 'loading');

    // Spread across the keyboard: what's bundled, or every major third from C2 to C6 from the CDN
    const anchorNotes = BUNDLED_NOTES[soundfont]?.notes || ANCHOR_NOTES;

    try {
      await Promise.allSettled(
        anchorNotes.map((note) => this.fetchAndDecodeNote(soundfont, note))
      );
      this.notifyStatus(instId, 'ready');
    } catch (err) {
      console.warn(`[MultiSampleEngine] Preload notice for ${instId}:`, err);
      this.notifyStatus(instId, 'ready');
    }
  }

  /**
   * Preloads acoustic drum one-shots
   */
  async preloadAcousticDrums() {
    const keys = Object.keys(ACOUSTIC_DRUM_SAMPLE_MAP);
    await Promise.allSettled(
      keys.map((k) => this.fetchAndDecodeDrum(k, ACOUSTIC_DRUM_SAMPLE_MAP[k]))
    );
  }

  async fetchAndDecodeDrum(soundKey, url) {
    const cacheKey = `drum:${soundKey}`;
    if (this.sampleCache.has(cacheKey)) return this.sampleCache.get(cacheKey);
    if (this.loadingPromises.has(cacheKey)) return this.loadingPromises.get(cacheKey);

    const promise = (async () => {
      try {
        const ctx = this.getAudioContext();
        const audioBuf = await fetchAudio(ctx, url);
        this.sampleCache.set(cacheKey, audioBuf);
        return audioBuf;
      } catch (err) {
        console.warn(`[MultiSampleEngine] Drum sample fetch fallback for ${soundKey}:`, err.message);
        return null;
      } finally {
        this.loadingPromises.delete(cacheKey);
      }
    })();

    this.loadingPromises.set(cacheKey, promise);
    return promise;
  }

  async fetchAndDecodeNote(soundfont, noteName) {
    const cacheKey = `${soundfont}/${noteName}`;
    if (this.sampleCache.has(cacheKey)) return this.sampleCache.get(cacheKey);
    if (this.loadingPromises.has(cacheKey)) return this.loadingPromises.get(cacheKey);
    if (Date.now() < (this.retryAt.get(cacheKey) || 0)) return null;

    const promise = (async () => {
      // Our own copy when there is one, then the SoundFont CDN
      const urls = [bundledNoteUrl(soundfont, noteName), `${SOUNDFONT_BASE_URL}/${soundfont}/${noteName}.mp3`].filter(Boolean);
      try {
        const ctx = this.getAudioContext();
        if (!ctx) return null;
        for (const url of urls) {
          try {
            const audioBuf = await fetchAudio(ctx, url);
            audioBuf.rootMidi = noteNameToMidiFlat(noteName);
            audioBuf.noteName = noteName;
            this.sampleCache.set(cacheKey, audioBuf);
            this.retryAt.delete(cacheKey);
            return audioBuf;
          } catch (err) {
            console.warn(`[MultiSampleEngine] Couldn't load ${noteName}:`, err.message);
          }
        }
        this.retryAt.set(cacheKey, Date.now() + RETRY_AFTER_MS);
        return null;
      } finally {
        this.loadingPromises.delete(cacheKey);
      }
    })();

    this.loadingPromises.set(cacheKey, promise);
    return promise;
  }

  /**
   * Retrieves the best real multi-sample for a given instrument & MIDI pitch
   * Returns: { buffer, playbackRate, isExact } or null
   */
  getSampleForNote(instId, midiNote) {
    if (!this.useRealSamples) return null;

    const soundfont = INSTRUMENT_SOUNDFONT_MAP[instId];
    if (!soundfont) return null; // 808/909 stay on organic synthesis

    const exactName = midiToNoteNameFlat(midiNote);
    const exactKey = `${soundfont}/${exactName}`;

    // 1. Exact match cached
    if (this.sampleCache.has(exactKey)) {
      return {
        buffer: this.sampleCache.get(exactKey),
        playbackRate: 1.0,
        isExact: true,
        rootMidi: midiNote,
      };
    }

    // 2. Fetch exact note in background for subsequent notes
    this.fetchAndDecodeNote(soundfont, exactName).then((buf) => {
      if (buf) this.notifyStatus(instId, 'ready');
    });

    // 3. Find closest loaded root pitch in this soundfont
    let closestBuffer = null;
    let minDistance = Infinity;

    for (const [key, buffer] of this.sampleCache.entries()) {
      if (key.startsWith(`${soundfont}/`) && buffer.rootMidi !== undefined) {
        const dist = Math.abs(buffer.rootMidi - midiNote);
        if (dist < minDistance) {
          minDistance = dist;
          closestBuffer = buffer;
        }
      }
    }

    // If a nearby sample is loaded (within 36 semitones / 3 octaves)
    if (closestBuffer && minDistance <= 36) {
      const semitoneDiff = midiNote - closestBuffer.rootMidi;
      const playbackRate = Math.pow(2, semitoneDiff / 12);
      return {
        buffer: closestBuffer,
        playbackRate,
        isExact: (minDistance === 0),
        rootMidi: closestBuffer.rootMidi,
      };
    }

    // 4. If nothing cached yet, trigger preload and return null for instant synth fallback
    this.preloadInstrument(instId);
    return null;
  }

  /**
   * Retrieves an acoustic drum one-shot buffer if loaded, with alias matching & lazy preloading
   */
  getAcousticDrumSample(soundKey) {
    if (!this.useRealSamples) return null;
    const key = (soundKey || '').toLowerCase();
    const cacheKey = `drum:${key}`;
    if (this.sampleCache.has(cacheKey)) return this.sampleCache.get(cacheKey);

    // If alias or direct key exists in ACOUSTIC_DRUM_SAMPLE_MAP
    if (ACOUSTIC_DRUM_SAMPLE_MAP[key]) {
      const targetUrl = ACOUSTIC_DRUM_SAMPLE_MAP[key];
      // Search if this URL was already cached under another key
      for (const [k, buf] of this.sampleCache.entries()) {
        if (k.startsWith('drum:')) {
          const mapKey = k.replace('drum:', '');
          if (ACOUSTIC_DRUM_SAMPLE_MAP[mapKey] === targetUrl) {
            this.sampleCache.set(cacheKey, buf);
            return buf;
          }
        }
      }
      // If not yet cached, fetch in background for future hits
      this.fetchAndDecodeDrum(key, targetUrl);
    }
    return null;
  }
}

export const sampleEngine = new MultiSampleEngine();

