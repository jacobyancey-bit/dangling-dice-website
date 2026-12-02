/**
 * Dangling Beats Studio™ — Master Instrument & Physical Modeling Sound Engine
 * High-fidelity Web Audio synthesis & physical modeling for Guitars, Pianos, and Drum Kits.
 * Zero external audio file lag — 100% in-browser DSP with realistic acoustics.
 */

import { midiToFreq, NOTE_NAMES } from './theoryEngine.js';
import { sampleEngine } from './sampleEngine.js';
import { NoteScheduler } from './noteScheduler.js';
import { packs } from './engine/packs.js';
import { externals, ExternalVoice } from './engine/externals.js';
import { VoiceLimiter } from './engine/voices.js';
import { velocityGain } from './engine/zones.js';
import { softLimitCurve } from './mixer/mixer.js';

// Phones get fewer voices: every one is a decoded buffer, a filter and two gains
const VOICE_LIMIT = /iPhone|iPad|iPod|Android/i.test(globalThis.navigator?.userAgent || '') ? 32 : 96;

// ============================================================================
// INSTRUMENT CATALOG & DEFINITIONS
// Some ids are older than the sounds they play (mandolin, rhodes_mark1...). They stay as they are
// because the rest of the app uses them; the names are what people see.
// ============================================================================

export const INSTRUMENT_CATALOG = {
  // --- GUITARS & PLUCKED STRINGS ---
  classical_guitar: {
    id: 'classical_guitar',
    name: 'Nylon Guitar',
    category: 'guitar',
    icon: '',
    desc: 'General MIDI nylon guitar (FluidR3 samples, loaded on demand).',
    defaultDuration: 1.8,
  },
  steel_acoustic: {
    id: 'steel_acoustic',
    name: 'Steel Acoustic Guitar',
    category: 'guitar',
    icon: '',
    desc: 'General MIDI steel-string guitar (FluidR3 samples).',
    defaultDuration: 2.2,
  },
  electric_clean: {
    id: 'electric_clean',
    name: 'Clean Electric Guitar',
    category: 'guitar',
    icon: '',
    desc: 'General MIDI clean electric guitar (FluidR3 samples, loaded on demand).',
    defaultDuration: 2.0,
  },
  rock_overdrive: {
    id: 'rock_overdrive',
    name: 'Overdriven Guitar',
    category: 'guitar',
    icon: '',
    desc: 'General MIDI overdriven guitar (FluidR3 samples, loaded on demand).',
    defaultDuration: 2.2,
  },
  palm_mute: {
    id: 'palm_mute',
    name: 'Muted Electric Guitar',
    category: 'guitar',
    icon: '',
    desc: 'General MIDI muted electric guitar (FluidR3 samples, loaded on demand).',
    defaultDuration: 0.6,
  },
  mandolin: {
    id: 'mandolin',
    name: 'Banjo',
    category: 'guitar',
    icon: '',
    desc: 'General MIDI banjo (FluidR3 samples, loaded on demand).',
    defaultDuration: 1.4,
  },
  electric_bass: {
    id: 'electric_bass',
    name: 'Electric Bass (Finger)',
    category: 'guitar',
    icon: '',
    desc: 'General MIDI fingered bass (FluidR3 samples, loaded on demand).',
    defaultDuration: 1.6,
  },

  // --- PIANOS & KEYBOARDS ---
  grand_piano: {
    id: 'grand_piano',
    name: 'Grand Piano',
    category: 'piano',
    icon: '',
    desc: 'Salamander Grand Piano by Alexander Holm: five velocity layers and key-release sounds.',
    defaultDuration: 2.5,
  },
  upright_piano: {
    id: 'upright_piano',
    name: 'Upright Piano',
    category: 'piano',
    icon: '',
    desc: 'Knight upright piano, two velocity layers (Versilian Community Sample Library).',
    defaultDuration: 2.0,
  },
  rhodes_mark1: {
    id: 'rhodes_mark1',
    name: 'FM Electric Piano',
    category: 'piano',
    icon: '',
    desc: 'Two-operator FM synthesis; it gets brighter the harder you play.',
    defaultDuration: 2.4,
  },
  wurlitzer_200a: {
    id: 'wurlitzer_200a',
    name: 'FM Piano (sampled)',
    category: 'piano',
    icon: '',
    desc: 'A four-operator FM synthesizer, sampled in three velocity layers (Versilian Community Sample Library).',
    defaultDuration: 2.2,
  },
  harpsichord: {
    id: 'harpsichord',
    name: 'Harpsichord',
    category: 'piano',
    icon: '',
    desc: 'English-style harpsichord with its release sounds (Versilian Community Sample Library).',
    defaultDuration: 1.5,
  },
  toy_piano: {
    id: 'toy_piano',
    name: 'Music Box',
    category: 'piano',
    icon: '',
    desc: 'General MIDI music box (FluidR3 samples, loaded on demand).',
    defaultDuration: 1.8,
  },
  church_organ: {
    id: 'church_organ',
    name: 'Pipe Organ',
    category: 'piano',
    icon: '',
    desc: 'Pipe organ, full manual (Versilian Community Sample Library, recorded by Ivy Audio).',
    defaultDuration: 3.0,
  },

  // --- ORCHESTRA & MALLETS ---
  violins: { id: 'violins', name: 'Violin Section', category: 'orchestra', icon: '', desc: 'Violins with vibrato, two layers (VS Chamber Orchestra).', defaultDuration: 2.0 },
  violas: { id: 'violas', name: 'Viola Section', category: 'orchestra', icon: '', desc: 'Violas with vibrato, two layers (VS Chamber Orchestra).', defaultDuration: 2.0 },
  cellos: { id: 'cellos', name: 'Cello Section', category: 'orchestra', icon: '', desc: 'Cellos with vibrato, two layers (VS Chamber Orchestra).', defaultDuration: 2.0 },
  contrabass: { id: 'contrabass', name: 'Double Bass (Bowed)', category: 'orchestra', icon: '', desc: 'Solo bowed double bass, two layers (VS Chamber Orchestra).', defaultDuration: 2.0 },
  concert_harp: { id: 'concert_harp', name: 'Concert Harp', category: 'orchestra', icon: '', desc: 'Concert harp, two layers (Versilian Community Sample Library).', defaultDuration: 2.5 },
  flute: { id: 'flute', name: 'Flute', category: 'orchestra', icon: '', desc: 'Flute with vibrato (VS Chamber Orchestra).', defaultDuration: 1.6 },
  oboe: { id: 'oboe', name: 'Oboe', category: 'orchestra', icon: '', desc: 'Oboe with vibrato, two layers (VS Chamber Orchestra).', defaultDuration: 1.6 },
  clarinet: { id: 'clarinet', name: 'Clarinet', category: 'orchestra', icon: '', desc: 'Clarinet, three layers (VS Chamber Orchestra).', defaultDuration: 1.6 },
  bassoon: { id: 'bassoon', name: 'Bassoon', category: 'orchestra', icon: '', desc: 'Bassoon, two layers (VS Chamber Orchestra).', defaultDuration: 1.6 },
  tenor_sax: { id: 'tenor_sax', name: 'Tenor Sax', category: 'orchestra', icon: '', desc: 'Tenor saxophone with vibrato (Versilian Community Sample Library).', defaultDuration: 1.6 },
  french_horn: { id: 'french_horn', name: 'French Horn', category: 'orchestra', icon: '', desc: 'French horn, three layers (VS Chamber Orchestra).', defaultDuration: 1.8 },
  trumpet: { id: 'trumpet', name: 'Trumpet', category: 'orchestra', icon: '', desc: 'Trumpet, two layers (VS Chamber Orchestra).', defaultDuration: 1.6 },
  trombone: { id: 'trombone', name: 'Trombone', category: 'orchestra', icon: '', desc: 'Tenor trombone, three layers (VS Chamber Orchestra).', defaultDuration: 1.8 },
  tuba: { id: 'tuba', name: 'Tuba', category: 'orchestra', icon: '', desc: 'Tuba, three layers (VS Chamber Orchestra).', defaultDuration: 1.8 },
  vibraphone: { id: 'vibraphone', name: 'Vibraphone', category: 'orchestra', icon: '', desc: 'Vibraphone with soft mallets, two layers (Versilian Community Sample Library).', defaultDuration: 2.5 },
  marimba: { id: 'marimba', name: 'Marimba', category: 'orchestra', icon: '', desc: 'Marimba, three layers (Versilian Community Sample Library).', defaultDuration: 1.5 },
  glockenspiel: { id: 'glockenspiel', name: 'Glockenspiel', category: 'orchestra', icon: '', desc: 'Glockenspiel, three layers (Versilian Community Sample Library).', defaultDuration: 2.0 },
  thumb_piano: { id: 'thumb_piano', name: 'Thumb Piano', category: 'orchestra', icon: '', desc: 'Kenyan thumb piano (Versilian Community Sample Library).', defaultDuration: 1.6 },
};

// ============================================================================
// DRUM KITS & 16-PAD MAPPINGS
// ============================================================================

export const DRUM_KITS = {
  studio_acoustic: {
    id: 'studio_acoustic',
    name: 'Studio Acoustic Kit',
    desc: 'Punchy birch kick, crisp wooden snare with wire rattle, brass cymbals, and tuned toms.',
    pads: {
      1: { name: 'Acoustic Kick', sound: 'kick_acoustic' },
      2: { name: 'Side Stick / Rim', sound: 'sidestick' },
      3: { name: 'Maple Snare', sound: 'snare_acoustic' },
      4: { name: 'Room Clap', sound: 'clap_acoustic' },
      5: { name: 'Snare Rimshot', sound: 'snare_rim' },
      6: { name: 'Floor Tom', sound: 'tom_floor' },
      7: { name: 'Closed Hat', sound: 'hat_closed' },
      8: { name: 'Mid Tom', sound: 'tom_mid' },
      9: { name: 'Pedal Hat', sound: 'hat_pedal' },
      10: { name: 'High Tom', sound: 'tom_high' },
      11: { name: 'Open Hat', sound: 'hat_open' },
      12: { name: 'Ride Bell', sound: 'ride_bell' },
      13: { name: 'Crash Cymbal', sound: 'crash_acoustic' },
      14: { name: 'Ride Cymbal', sound: 'ride_acoustic' },
      15: { name: 'Cowbell', sound: 'cowbell_real' },
      16: { name: 'Tambourine', sound: 'tambourine' },
    },
  },
  trap_808: {
    id: 'trap_808',
    name: '808 Trap & Drill Kit',
    desc: 'Booming tuned sub bass drops, snappy high-frequency trap snares, and sizzling hi-hats.',
    pads: {
      1: { name: '808 Sub Boom', sound: '808_sub' },
      2: { name: '808 Rimshot', sound: '808_rim' },
      3: { name: '808 Trap Snare', sound: '808_snare' },
      4: { name: '808 Handclap', sound: '808_clap' },
      5: { name: '808 High Snare', sound: '808_snare_hi' },
      6: { name: '808 Low Tom', sound: '808_tom_low' },
      7: { name: '808 Closed Hat', sound: '808_hat_closed' },
      8: { name: '808 Mid Tom', sound: '808_tom_mid' },
      9: { name: '808 Open Hat', sound: '808_hat_open' },
      10: { name: '808 High Tom', sound: '808_tom_hi' },
      11: { name: '808 Sizzle Hat', sound: '808_hat_roll' },
      12: { name: '808 Clave', sound: '808_clave' },
      13: { name: '808 Crash', sound: '808_crash' },
      14: { name: '808 Cowbell', sound: '808_cowbell' },
      15: { name: '808 Shaker', sound: '808_shaker' },
      16: { name: '808 Reverse Cym', sound: '808_reverse' },
    },
  },
  dance_909: {
    id: 'dance_909',
    name: '909 Dance & House Kit',
    desc: 'Punchy analog kick punch, snappy pitched 909 snare, resonant open hats, and club claps.',
    pads: {
      1: { name: '909 Punch Kick', sound: '909_kick' },
      2: { name: '909 Rimshot', sound: '909_rim' },
      3: { name: '909 Club Snare', sound: '909_snare' },
      4: { name: '909 Stereo Clap', sound: '909_clap' },
      5: { name: '909 Low Tom', sound: '909_tom_low' },
      6: { name: '909 Mid Tom', sound: '909_tom_mid' },
      7: { name: '909 Closed Hat', sound: '909_hat_closed' },
      8: { name: '909 High Tom', sound: '909_tom_hi' },
      9: { name: '909 Pedal Hat', sound: '909_hat_pedal' },
      10: { name: '909 Open Hat', sound: '909_hat_open' },
      11: { name: '909 Ride Bell', sound: '909_ride' },
      12: { name: '909 Crash', sound: '909_crash' },
      13: { name: 'Synth Zap', sound: 'synth_zap' },
      14: { name: 'Sub Drop', sound: 'sub_drop' },
      15: { name: 'House Shaker', sound: 'house_shaker' },
      16: { name: 'Club Cowbell', sound: 'club_cowbell' },
    },
  },
  lofi_vinyl: {
    id: 'lofi_vinyl',
    name: 'Lofi Vinyl & Hip-Hop Kit',
    desc: 'Tape-saturated kicks, muted paper snares, dusty vinyl crackle hats, and finger snaps.',
    pads: {
      1: { name: 'Dusty Tape Kick', sound: 'lofi_kick' },
      2: { name: 'Finger Snap', sound: 'lofi_snap' },
      3: { name: 'Muted Paper Snare', sound: 'lofi_snare' },
      4: { name: 'Lofi Rim Click', sound: 'lofi_rim' },
      5: { name: 'Lofi Snare Brush', sound: 'lofi_brush' },
      6: { name: 'Muted Tom Low', sound: 'lofi_tom_low' },
      7: { name: 'Vinyl Crackle Hat', sound: 'lofi_hat_closed' },
      8: { name: 'Muted Tom High', sound: 'lofi_tom_hi' },
      9: { name: 'Warm Open Hat', sound: 'lofi_hat_open' },
      10: { name: 'Lofi Shaker', sound: 'lofi_shaker' },
      11: { name: 'Kalimba Pluck', sound: 'lofi_kalimba' },
      12: { name: 'Lofi Bell Chime', sound: 'lofi_bell' },
      13: { name: 'Soft Clave', sound: 'lofi_clave' },
      14: { name: 'Tape Stop Hit', sound: 'tape_stop' },
      15: { name: 'Water Drop', sound: 'water_drop' },
      16: { name: 'Vinyl Noise Burst', sound: 'vinyl_burst' },
    },
  },
  latin_perc: {
    id: 'latin_perc',
    name: 'Latin & World Percussion Kit',
    desc: 'Authentic congas, bongos, timbales, guiro, maracas, and Brazilian agogo bells.',
    pads: {
      1: { name: 'Conga Low Open', sound: 'conga_low' },
      2: { name: 'Conga High Open', sound: 'conga_high' },
      3: { name: 'Conga Slap', sound: 'conga_slap' },
      4: { name: 'Conga Mute', sound: 'conga_mute' },
      5: { name: 'Bongo Low', sound: 'bongo_low' },
      6: { name: 'Bongo High', sound: 'bongo_high' },
      7: { name: 'Timbale Low', sound: 'timbale_low' },
      8: { name: 'Timbale High', sound: 'timbale_high' },
      9: { name: 'Timbale Rimshot', sound: 'timbale_rim' },
      10: { name: 'Guiro Scrape Short', sound: 'guiro_short' },
      11: { name: 'Guiro Scrape Long', sound: 'guiro_long' },
      12: { name: 'Maracas Shaker', sound: 'maracas' },
      13: { name: 'Agogo Bell Low', sound: 'agogo_low' },
      14: { name: 'Agogo Bell High', sound: 'agogo_high' },
      15: { name: 'Wood Clave', sound: 'latin_clave' },
      16: { name: 'Solid Woodblock', sound: 'woodblock' },
    },
  },
};

// ============================================================================
// MASTER INSTRUMENT & DSP SYNTHESIS ENGINE
// ============================================================================


/**
 * ============================================================================
 * Polyphonic Instrument Voice with Hold Sustain, Legato Glide & ADSR Damping
 * ============================================================================
 */
export // The sample packs play louder than the sounds they replaced. This brings the default output back to the
// level the site had before them: the same phrase measured -20.2 LUFS then and -17.5 with the packs.
const OUTPUT_TRIM = 10 ** (-2.7 / 20);

class InstrumentVoice {
  /** startTime: audio-clock time the note begins (now, or ahead for sequenced notes). */
  constructor(ctx, midiNote, instId, velocity, destination, settings, engine, startTime = ctx.currentTime) {
    this.ctx = ctx;
    this.midiNote = midiNote;
    this.instId = instId;
    this.velocity = Math.max(0.05, Math.min(1.0, velocity));
    this.destination = destination;
    this.settings = settings;
    this.engine = engine;
    this.startTime = Math.max(startTime, ctx.currentTime);

    this.f0 = midiToFreq(midiNote);
    this.oscillators = [];
    this.filters = [];
    this.nodesToDisconnect = [];
    this.gainNode = ctx.createGain();
    // The release has its own gain, so it can be scheduled ahead without knowing where the envelope
    // will be by then
    this.releaseNode = ctx.createGain();
    this.gainNode.connect(this.releaseNode);
    this.releaseNode.connect(destination);

    this.isReleased = false;
    this.sustainedByPedal = false;
    this.keyHeld = true;
    this.customReleaseTime = settings.releaseTime || 0.22;

    this.initVoice();
    engine.admitVoice(this);
  }

  glideTo(newMidi, glideTime = 0.05, when = this.ctx.currentTime) {
    const now = Math.max(when, this.ctx.currentTime);
    const ahead = now > this.ctx.currentTime; // a parameter's value is only known for the present
    const oldFreq = this.f0;
    const oldMidi = this.midiNote;
    const newFreq = midiToFreq(newMidi);
    this.midiNote = newMidi;
    this.f0 = newFreq;

    const glide = Math.max(0.001, glideTime);

    // Sampled voices glide by playback rate
    if (this.isSampledVoice) {
      this.sampleSources.forEach((src) => {
        const rate = src.playbackRate;
        rate.cancelScheduledValues(now);
        rate.setValueAtTime(ahead ? Math.pow(2, (oldMidi - src._rootMidi) / 12) : rate.value, now);
        rate.exponentialRampToValueAtTime(Math.max(0.05, Math.pow(2, (newMidi - src._rootMidi) / 12)), now + glide);
      });
      return;
    }

    this.oscillators.forEach((osc) => {
      if (osc.frequency) {
        const ratio = osc._ratio || 1.0;
        osc.frequency.cancelScheduledValues(now);
        osc.frequency.setValueAtTime(ahead ? oldFreq * ratio : osc.frequency.value, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(10, newFreq * ratio), now + glide);
      }
    });

    this.filters.forEach((flt) => {
      if (flt._trackRatio) {
        flt.frequency.cancelScheduledValues(now);
        flt.frequency.setValueAtTime(ahead ? Math.max(50, oldFreq * flt._trackRatio) : flt.frequency.value, now);
        flt.frequency.exponentialRampToValueAtTime(Math.max(50, newFreq * flt._trackRatio), now + glide);
      }
    });
  }

  /** when: audio-clock time of the release (now, or ahead for sequenced notes). */
  release(releaseTime = null, when = this.ctx.currentTime) {
    this.keyHeld = false;
    if (this.isReleased) return;

    // If damper pedal is active, sustain through pedal hold
    if (this.engine.settings.sustainPedal) {
      this.sustainedByPedal = true;
      return;
    }

    this.performRelease(releaseTime, when);
  }

  /** Never sounds: for a voice scheduled ahead. */
  cancel() {
    this.isReleased = true;
    this.cleanup();
  }

  performRelease(releaseTime = null, when = this.ctx.currentTime) {
    if (this.isReleased) return;
    this.isReleased = true;
    this.sustainedByPedal = false;

    const now = Math.max(when, this.ctx.currentTime);
    const rel = releaseTime || this.customReleaseTime || this.engine.settings.releaseTime || 0.22;
    if (this.packSampler) this.playReleaseSample(now);

    this.releaseNode.gain.setValueAtTime(1, now);
    this.releaseNode.gain.exponentialRampToValueAtTime(0.0001, now + rel);

    const end = now + rel + 0.06;
    this.oscillators.forEach((osc) => {
      try { osc.stop(end); } catch (e) {}
    });
    if (this.engine.isOffline) return; // the context goes as a whole
    // Frees the nodes once they're silent; a late timer changes nothing you can hear
    setTimeout(() => this.cleanup(), (end - this.ctx.currentTime) * 1000);
  }

  /** Silences the voice quickly to make room for another. */
  steal(when) {
    const now = Math.max(when, this.ctx.currentTime);
    this.isReleased = true;
    this.releaseNode.gain.cancelScheduledValues(now);
    this.releaseNode.gain.setTargetAtTime(0, now, 0.006);
    this.oscillators.forEach((osc) => {
      try { osc.stop(now + 0.05); } catch (e) {}
    });
    setTimeout(() => this.cleanup(), (now + 0.06 - this.ctx.currentTime) * 1000);
  }

  /** The pack's key-up sound, quieter the longer the note has been ringing. */
  playReleaseSample(when) {
    const parts = this.packSampler.select(this.midiNote, this.velocity, 'release');
    if (!parts) return;
    const held = Math.max(0, when - this.startTime);
    parts.forEach((p) => {
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = p.buffer;
      src.playbackRate.value = p.rate;
      gain.gain.value = p.gain * this.velocity * Math.exp(-held / 3);
      src.connect(gain);
      gain.connect(this.destination);
      src.onended = () => gain.disconnect();
      src.start(when, p.offset);
    });
  }

  /** Starts the pack's layers for this note. False when the pack has nothing loaded near enough. */
  initPackVoice(sampler) {
    const parts = sampler.select(this.midiNote, this.velocity);
    if (!parts) return false;
    const { ctx, startTime: t } = this;
    const { attack = 0.002, release = 0.22 } = sampler.pack.manifest.envelope || {};
    this.isSampledVoice = true;
    this.packSampler = sampler;
    this.sampleSources = [];

    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    const damp = this.settings.guitarDamp || 0;
    const open = this.settings.guitarTone && this.settings.guitarTone < 14000 && sampler.pack.manifest.tone === 'guitar' ? this.settings.guitarTone : 20000;
    tone.frequency.setValueAtTime(Math.max(450, open * (1.0 - damp * 0.7)), t);
    tone.connect(this.gainNode);
    this.filters.push(tone);

    parts.forEach((p) => {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = p.buffer;
      src.playbackRate.setValueAtTime(p.rate, t);
      src._rootMidi = p.root;
      if (p.loop) {
        src.loop = true;
        [src.loopStart, src.loopEnd] = p.loop;
      }
      gain.gain.value = p.gain;
      src.connect(gain);
      gain.connect(tone);
      src.start(t, p.offset);
      this.oscillators.push(src);
      this.sampleSources.push(src);
      this.nodesToDisconnect.push(gain);
    });

    const peak = velocityGain(this.velocity, sampler.pack.manifest.dynamics);
    const g = this.gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + attack);
    // The recording decays by itself; the decay and damping controls can only shorten it
    const decay = (this.settings.sustainDecay || 4) * (1.0 - damp * 0.75);
    if (decay < 4) g.exponentialRampToValueAtTime(0.0001, t + decay);
    this.customReleaseTime = this.settings.releaseTime !== 0.22 ? this.settings.releaseTime : release;
    return true;
  }

  cleanup() {
    this.oscillators.forEach((osc) => {
      try { osc.stop(); } catch (e) {}
      try { osc.disconnect(); } catch (e) {}
    });
    this.nodesToDisconnect.forEach((n) => {
      try { n.disconnect(); } catch (e) {}
    });
    try { this.gainNode.disconnect(); } catch (e) {}
    try { this.releaseNode.disconnect(); } catch (e) {}
    this.engine.removeActiveVoice(this.midiNote, this);
  }

  initVoice() {
    const ctx = this.ctx;
    const t = this.startTime;
    const f0 = this.f0;
    const vel = this.velocity;
    const gain = this.gainNode;

    // An instrument pack, then the General MIDI samples, then synthesis
    const packSampler = sampleEngine.useRealSamples && packs.samplerFor(this.instId);
    if (packSampler && this.initPackVoice(packSampler)) return;

    const sample = packs.isLoading(this.instId) ? null : sampleEngine.getSampleForNote(this.instId, this.midiNote);
    if (sample && sample.buffer) {
      this.isSampledVoice = true;
      const source = ctx.createBufferSource();
      source.buffer = sample.buffer;
      source.playbackRate.setValueAtTime(sample.playbackRate, t);
      source._rootMidi = sample.rootMidi;
      this.sampleSources = [source];
      this.oscillators.push(source);

      // Route through wideband presence filter (preserves full 20kHz sparkle of real studio recordings)
      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      const damp = this.settings.guitarDamp || 0;
      const baseTone = (this.settings.guitarTone && this.settings.guitarTone < 14000) ? this.settings.guitarTone : 20000;
      toneFilter.frequency.setValueAtTime(Math.max(450, baseTone * (1.0 - damp * 0.7)), t);
      this.filters.push(toneFilter);

      source.connect(toneFilter);
      toneFilter.connect(gain);

      // Authentic Acoustic Envelope & Hold Sustain:
      const peakGain = 1.05 * vel;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peakGain, t + 0.004);
      // Ring naturally through sustain decay:
      const holdDecay = (this.settings.sustainDecay || 6.5) * (1.0 - damp * 0.75);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

      source.start(t);
      this.customReleaseTime = this.settings.releaseTime || 0.22;
      return;
    }

    switch (this.instId) {
      // 1. CLASSICAL GUITAR (Nylon string + soundboard body)
      case 'classical_guitar': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const bodyFilter = ctx.createBiquadFilter();
        const dampFilter = ctx.createBiquadFilter();

        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(f0, t);
        osc1._ratio = 1.0;

        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(f0 * 2.001, t);
        osc2._ratio = 2.001;

        bodyFilter.type = 'peaking';
        bodyFilter.frequency.setValueAtTime(110, t);
        bodyFilter.Q.setValueAtTime(2.0, t);
        bodyFilter.gain.setValueAtTime(5.0, t);

        const damp = this.settings.guitarDamp || 0;
        dampFilter.type = 'lowpass';
        const startCutoff = Math.max(300, 2800 * vel * (1.0 - damp * 0.7));
        dampFilter.frequency.setValueAtTime(startCutoff, t);
        dampFilter.frequency.exponentialRampToValueAtTime(Math.max(120, 320 * (1.0 - damp * 0.5)), t + 0.7);
        dampFilter._trackRatio = 4.0;

        const peakGain = 0.38 * vel;
        const sustainGain = peakGain * 0.35 * (1.0 - damp * 0.6);
        const holdDecay = (this.settings.sustainDecay || 3.5) * (1.0 - damp * 0.75);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.15);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(dampFilter);
        osc2.connect(dampFilter);
        dampFilter.connect(bodyFilter);
        bodyFilter.connect(gain);

        osc1.start(t);
        osc2.start(t);
        this.oscillators.push(osc1, osc2);
        this.filters.push(dampFilter, bodyFilter);
        this.customReleaseTime = 0.16;
        break;
      }

      // 2. STEEL-STRING ACOUSTIC GUITAR
      case 'steel_acoustic': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const pickNoise = ctx.createBufferSource();
        const pickGain = ctx.createGain();
        const pickFilter = ctx.createBiquadFilter();
        const toneFilter = ctx.createBiquadFilter();
        const bodyFilter = ctx.createBiquadFilter();

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(f0, t);
        osc1._ratio = 1.0;

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(f0 * 1.002, t);
        osc2._ratio = 1.002;

        const noiseLen = Math.floor(ctx.sampleRate * 0.025);
        const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
        const noiseData = noiseBuf.getChannelData(0);
        for (let i = 0; i < noiseLen; i++) {
          noiseData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.25));
        }
        pickNoise.buffer = noiseBuf;

        pickFilter.type = 'bandpass';
        pickFilter.frequency.setValueAtTime(3200, t);
        pickFilter.Q.setValueAtTime(1.5, t);

        pickGain.gain.setValueAtTime(0.18 * vel, t);
        pickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);

        pickNoise.connect(pickFilter);
        pickFilter.connect(pickGain);
        pickGain.connect(gain);

        const damp = this.settings.guitarDamp || 0;
        toneFilter.type = 'lowpass';
        toneFilter.frequency.setValueAtTime(Math.max(500, (this.settings.guitarTone || 4500) * (1.0 - damp * 0.6)), t);
        toneFilter._trackRatio = 5.5;

        bodyFilter.type = 'peaking';
        bodyFilter.frequency.setValueAtTime(180, t);
        bodyFilter.Q.setValueAtTime(1.8, t);
        bodyFilter.gain.setValueAtTime(4.0, t);

        const peakGain = 0.42 * vel;
        const sustainGain = peakGain * 0.38 * (1.0 - damp * 0.65);
        const holdDecay = (this.settings.sustainDecay || 4.0) * (1.0 - damp * 0.75);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(toneFilter);
        osc2.connect(toneFilter);
        toneFilter.connect(bodyFilter);
        bodyFilter.connect(gain);

        pickNoise.start(t);
        osc1.start(t);
        osc2.start(t);
        this.oscillators.push(osc1, osc2);
        this.filters.push(toneFilter, bodyFilter);
        this.nodesToDisconnect.push(pickGain, pickFilter);
        this.customReleaseTime = 0.18;
        break;
      }

      // 3. CLEAN ELECTRIC GUITAR
      case 'electric_clean': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const stratPickup = ctx.createBiquadFilter();
        const cabFilter = ctx.createBiquadFilter();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(f0, t);
        osc1._ratio = 1.0;

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(f0 * 1.0015, t);
        osc2._ratio = 1.0015;

        stratPickup.type = 'peaking';
        stratPickup.frequency.setValueAtTime(2400, t);
        stratPickup.Q.setValueAtTime(2.2, t);
        stratPickup.gain.setValueAtTime(4.5, t);

        cabFilter.type = 'lowpass';
        cabFilter.frequency.setValueAtTime(this.settings.guitarTone || 4800, t);

        const peakGain = 0.40 * vel;
        const sustainGain = peakGain * 0.42;
        const holdDecay = this.settings.sustainDecay || 4.5;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.007);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.22);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(stratPickup);
        osc2.connect(stratPickup);
        stratPickup.connect(cabFilter);
        cabFilter.connect(gain);

        osc1.start(t);
        osc2.start(t);
        this.oscillators.push(osc1, osc2);
        this.filters.push(stratPickup, cabFilter);
        this.customReleaseTime = 0.20;
        break;
      }

      // 4. ROCK OVERDRIVE GUITAR (Crunched humbucker + cabinet)
      case 'rock_overdrive': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const preDistFilter = ctx.createBiquadFilter();
        const shaper = ctx.createWaveShaper();
        const cabFilter = ctx.createBiquadFilter();

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(f0, t);
        osc1._ratio = 1.0;

        osc2.type = 'square';
        osc2.frequency.setValueAtTime(f0 * 0.5, t);
        osc2._ratio = 0.5;

        preDistFilter.type = 'peaking';
        preDistFilter.frequency.setValueAtTime(1400, t);
        preDistFilter.gain.setValueAtTime(6.0, t);

        shaper.curve = this.engine.makeDistortionCurve(this.settings.driveGain || 45);
        shaper.oversample = '4x';

        cabFilter.type = 'lowpass';
        cabFilter.frequency.setValueAtTime(Math.min(5000, Math.max(1200, this.settings.guitarTone || 3400)), t);
        cabFilter.Q.setValueAtTime(2.2, t);

        const peakGain = 0.35 * vel;
        const sustainGain = peakGain * 0.48;
        const holdDecay = this.settings.sustainDecay || 5.0;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(preDistFilter);
        osc2.connect(preDistFilter);
        preDistFilter.connect(shaper);
        shaper.connect(cabFilter);
        cabFilter.connect(gain);

        osc1.start(t);
        osc2.start(t);
        this.oscillators.push(osc1, osc2);
        this.filters.push(preDistFilter, cabFilter);
        this.nodesToDisconnect.push(shaper);
        this.customReleaseTime = 0.22;
        break;
      }

      // 5. PALM-MUTED ROCK CHUG
      case 'palm_mute': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const lowpass = ctx.createBiquadFilter();

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(f0, t);
        osc1._ratio = 1.0;

        osc2.type = 'square';
        osc2.frequency.setValueAtTime(f0 * 0.5, t);
        osc2._ratio = 0.5;

        lowpass.type = 'lowpass';
        lowpass.frequency.setValueAtTime(650, t);
        lowpass.Q.setValueAtTime(3.0, t);

        const peakGain = 0.48 * vel;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

        osc1.connect(lowpass);
        osc2.connect(lowpass);
        lowpass.connect(gain);

        osc1.start(t);
        osc2.start(t);
        this.oscillators.push(osc1, osc2);
        this.filters.push(lowpass);
        this.customReleaseTime = 0.07;
        break;
      }

      // 6. BANJO stand-in (id is still 'mandolin'): detuned string pair + body
      case 'mandolin': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const osc3 = ctx.createOscillator();
        const body1 = ctx.createBiquadFilter();
        const body2 = ctx.createBiquadFilter();

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(f0 * 0.998, t);
        osc1._ratio = 0.998;

        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(f0 * 1.002, t);
        osc2._ratio = 1.002;

        osc3.type = 'triangle';
        osc3.frequency.setValueAtTime(f0 * 2.0, t);
        osc3._ratio = 2.0;

        body1.type = 'peaking';
        body1.frequency.setValueAtTime(420, t);
        body1.Q.setValueAtTime(3.0, t);
        body1.gain.setValueAtTime(6.0, t);

        body2.type = 'peaking';
        body2.frequency.setValueAtTime(850, t);
        body2.Q.setValueAtTime(2.5, t);
        body2.gain.setValueAtTime(4.0, t);

        const peakGain = 0.38 * vel;
        const sustainGain = peakGain * 0.28;
        const holdDecay = this.settings.sustainDecay || 3.0;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(body1);
        osc2.connect(body1);
        osc3.connect(body1);
        body1.connect(body2);
        body2.connect(gain);

        osc1.start(t);
        osc2.start(t);
        osc3.start(t);
        this.oscillators.push(osc1, osc2, osc3);
        this.filters.push(body1, body2);
        this.customReleaseTime = 0.14;
        break;
      }

      // 7. ELECTRIC BASS (Finger / Slap)
      case 'electric_bass': {
        const oscSub = ctx.createOscillator();
        const oscSaw = ctx.createOscillator();
        const punchFilter = ctx.createBiquadFilter();
        const toneFilter = ctx.createBiquadFilter();

        oscSub.type = 'sine';
        oscSub.frequency.setValueAtTime(f0, t);
        oscSub._ratio = 1.0;

        oscSaw.type = 'sawtooth';
        oscSaw.frequency.setValueAtTime(f0, t);
        oscSaw._ratio = 1.0;

        punchFilter.type = 'peaking';
        punchFilter.frequency.setValueAtTime(80, t);
        punchFilter.Q.setValueAtTime(1.5, t);
        punchFilter.gain.setValueAtTime(6.0, t);

        toneFilter.type = 'lowpass';
        toneFilter.frequency.setValueAtTime(Math.min(3500, Math.max(400, this.settings.guitarTone || 1200)), t);

        const peakGain = 0.52 * vel;
        const sustainGain = peakGain * 0.44;
        const holdDecay = this.settings.sustainDecay || 4.2;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        oscSub.connect(punchFilter);
        oscSaw.connect(punchFilter);
        punchFilter.connect(toneFilter);
        toneFilter.connect(gain);

        oscSub.start(t);
        oscSaw.start(t);
        this.oscillators.push(oscSub, oscSaw);
        this.filters.push(punchFilter, toneFilter);
        this.customReleaseTime = 0.18;
        break;
      }

      // 8. CONCERT GRAND PIANO (Triple unisons + soundboard resonance)
      case 'grand_piano': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const osc3 = ctx.createOscillator();
        const body1 = ctx.createBiquadFilter();
        const body2 = ctx.createBiquadFilter();

        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(f0 * 0.9985, t);
        osc1._ratio = 0.9985;

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(f0, t);
        osc2._ratio = 1.0;

        osc3.type = 'sine';
        osc3.frequency.setValueAtTime(f0 * 1.0015, t);
        osc3._ratio = 1.0015;

        body1.type = 'peaking';
        body1.frequency.setValueAtTime(220, t);
        body1.Q.setValueAtTime(1.8, t);
        body1.gain.setValueAtTime(4.0, t);

        body2.type = 'peaking';
        body2.frequency.setValueAtTime(880, t);
        body2.Q.setValueAtTime(2.2, t);
        body2.gain.setValueAtTime(3.0, t);

        const hammerH = this.settings.hammerHardness || 0.6;
        const peakGain = (0.40 + hammerH * 0.12) * vel;
        const sustainGain = peakGain * 0.38;
        const holdDecay = this.settings.sustainDecay || 5.0;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.24);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(body1);
        osc2.connect(body1);
        osc3.connect(body1);
        body1.connect(body2);
        body2.connect(gain);

        osc1.start(t);
        osc2.start(t);
        osc3.start(t);
        this.oscillators.push(osc1, osc2, osc3);
        this.filters.push(body1, body2);
        this.customReleaseTime = this.settings.releaseTime || 0.22;
        break;
      }

      // 9. HONKY-TONK PIANO
      case 'upright_piano': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const bodyFilter = ctx.createBiquadFilter();

        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(f0 * 0.996, t);
        osc1._ratio = 0.996;

        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(f0 * 1.004, t);
        osc2._ratio = 1.004;

        bodyFilter.type = 'peaking';
        bodyFilter.frequency.setValueAtTime(440, t);
        bodyFilter.Q.setValueAtTime(1.5, t);
        bodyFilter.gain.setValueAtTime(3.5, t);

        const peakGain = 0.44 * vel;
        const sustainGain = peakGain * 0.36;
        const holdDecay = this.settings.sustainDecay || 4.2;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.22);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(bodyFilter);
        osc2.connect(bodyFilter);
        bodyFilter.connect(gain);

        osc1.start(t);
        osc2.start(t);
        this.oscillators.push(osc1, osc2);
        this.filters.push(bodyFilter);
        this.customReleaseTime = this.settings.releaseTime || 0.22;
        break;
      }

      // 10. FM ELECTRIC PIANO: two carrier/modulator pairs, brighter the harder it's played
      case 'rhodes_mark1': {
        const pair = (carrierRatio, modRatio, index, indexDecay, level) => {
          const carrier = ctx.createOscillator();
          const mod = ctx.createOscillator();
          const modDepth = ctx.createGain();
          const out = ctx.createGain();

          carrier.frequency.setValueAtTime(f0 * carrierRatio, t);
          carrier._ratio = carrierRatio;
          mod.frequency.setValueAtTime(f0 * modRatio, t);
          mod._ratio = modRatio;
          modDepth.gain.setValueAtTime(Math.max(0.001, f0 * modRatio * index), t);
          modDepth.gain.exponentialRampToValueAtTime(0.001, t + indexDecay);
          out.gain.setValueAtTime(level, t);

          mod.connect(modDepth);
          modDepth.connect(carrier.frequency);
          carrier.connect(out);
          out.connect(gain);
          carrier.start(t);
          mod.start(t);
          this.oscillators.push(carrier, mod);
          this.nodesToDisconnect.push(modDepth, out);
        };
        pair(1, 1, 0.3 + 1.6 * vel * vel, 2.5, 0.85); // body and bark
        pair(1, 14, 0.12 * vel, 0.35, 0.3); // tine strike

        const peakGain = 0.42 * vel;
        const holdDecay = this.settings.sustainDecay || 5.5;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peakGain * 0.4), t + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);
        this.customReleaseTime = 0.25;
        break;
      }

      // 11. ELECTRIC PIANO 2
      case 'wurlitzer_200a': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();

        osc1.type = 'square';
        osc1.frequency.setValueAtTime(f0, t);
        osc1._ratio = 1.0;

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(f0, t);
        osc2._ratio = 1.0;

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800, t);
        filter.Q.setValueAtTime(1.8, t);

        const peakGain = 0.40 * vel;
        const sustainGain = peakGain * 0.36;
        const holdDecay = this.settings.sustainDecay || 4.5;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.007);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.28);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);

        osc1.start(t);
        osc2.start(t);
        this.oscillators.push(osc1, osc2);
        this.filters.push(filter);
        this.customReleaseTime = 0.22;
        break;
      }

      // 12. HARPSICHORD
      case 'harpsichord': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const brightFilter = ctx.createBiquadFilter();

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(f0, t);
        osc1._ratio = 1.0;

        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(f0 * 2.0, t);
        osc2._ratio = 2.0;

        brightFilter.type = 'highpass';
        brightFilter.frequency.setValueAtTime(120, t);

        const peakGain = 0.38 * vel;
        const sustainGain = peakGain * 0.25;
        const holdDecay = this.settings.sustainDecay || 3.0;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.16);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(brightFilter);
        osc2.connect(brightFilter);
        brightFilter.connect(gain);

        osc1.start(t);
        osc2.start(t);
        this.oscillators.push(osc1, osc2);
        this.filters.push(brightFilter);
        this.customReleaseTime = 0.12;
        break;
      }

      // 13. MUSIC BOX
      case 'toy_piano': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const osc3 = ctx.createOscillator();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(f0, t);
        osc1._ratio = 1.0;

        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(f0 * 2.76, t);
        osc2._ratio = 2.76;

        osc3.type = 'sine';
        osc3.frequency.setValueAtTime(f0 * 5.4, t);
        osc3._ratio = 5.4;

        const peakGain = 0.36 * vel;
        const sustainGain = peakGain * 0.22;
        const holdDecay = this.settings.sustainDecay || 3.2;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainGain), t + 0.16);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + holdDecay);

        osc1.connect(gain);
        osc2.connect(gain);
        osc3.connect(gain);

        osc1.start(t);
        osc2.start(t);
        osc3.start(t);
        this.oscillators.push(osc1, osc2, osc3);
        this.customReleaseTime = 0.18;
        break;
      }

      // 14. CHURCH ORGAN (Continuous, endless air column sustain)
      case 'church_organ': {
        const ranks = [
          { mult: 1.0, gain: 0.35 },
          { mult: 2.0, gain: 0.25 },
          { mult: 3.0, gain: 0.15 },
          { mult: 4.0, gain: 0.12 },
          { mult: 5.0, gain: 0.08 },
        ];

        ranks.forEach((r) => {
          const osc = ctx.createOscillator();
          const rGain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f0 * r.mult, t);
          osc._ratio = r.mult;
          rGain.gain.setValueAtTime(r.gain, t);
          osc.connect(rGain);
          rGain.connect(gain);
          osc.start(t);
          this.oscillators.push(osc);
          this.nodesToDisconnect.push(rGain);
        });

        // Endless pipe organ sustain: remains singing indefinitely until key release
        const peakGain = 0.45 * vel;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.04);

        this.customReleaseTime = 0.35;
        break;
      }

      default: {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f0, t);
        osc._ratio = 1.0;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.4 * vel, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + (this.settings.sustainDecay || 3.5));
        osc.connect(gain);
        osc.start(t);
        this.oscillators.push(osc);
        this.customReleaseTime = 0.2;
        break;
      }
    }
  }
}

class InstrumentEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.activeInstrumentId = 'grand_piano';
    this.activeDrumKitId = 'studio_acoustic';
    this.distortionCurve = this.makeDistortionCurve(50);

    // Active voice tracking for polyphonic sustain & legato portamento
    this.activeVoices = new Map(); // midiNote -> InstrumentVoice (keys held live)
    // Timed notes that aren't on a mixer track: which are sounding, and the last one for legato glides
    this.live = { sequenced: new Map(), last: null };
    this.targets = new Set([this.live]); // every set of timed voices, so the pedal reaches them all
    this.unlocked = false; // set by the first gesture
    this.drumOutput = null; // where drums go while a track plays them
    this.scheduler = new NoteScheduler(() => (this.ctx ? this.ctx.currentTime : 0));
    this.lastPlayedMidi = null;
    this.limiter = new VoiceLimiter(VOICE_LIMIT);
    this.choked = new Map(); // choke group -> the gain of its last hit
    packs.getContext = () => this.getAudioContext();
    // No pack (offline, blocked): the General MIDI samples take over
    packs.onChange((folder, { status }) => {
      const id = this.activeInstrumentId;
      if (status === 'failed' && packs.folderFor(id) === folder) sampleEngine.preloadInstrument(id);
    });

    // Studio Instrument Performance & Articulation Settings
    this.settings = {
      // Sustain / Damper Pedal
      sustainPedal: false,
      sustainDecay: 4.0,   // seconds of natural acoustic decay when held or pedaled
      releaseTime: 0.22,   // seconds to dampen string/reed on key release without pedal

      // Articulation & Legato
      playMode: 'poly',    // 'poly' or 'legato'
      glideTime: 0.055,    // portamento slide time in seconds (0.0 to 0.25)

      // Guitar / String controls
      guitarDamp: 0.0,     // 0.0 (open ringing) to 0.9 (palm mute chug)
      driveGain: 25,       // Overdrive distortion amount (0 to 100)
      guitarTone: 4500,    // Tone filter cutoff in Hz (1000 to 10000)
      vibratoDepth: 0.0,   // Vibrato depth (0.0 to 1.0)
      vibratoRate: 5.5,    // Vibrato speed in Hz

      // Keyboard / Piano controls
      hammerHardness: 0.6, // Attack brightness / hardness (0.1 soft felt to 1.0 bright)
      chorusDepth: 0.0,    // Stereo chorus / detune shimmer (0.0 to 1.0)
      reverbWet: 0.25,     // Ambience
    };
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
      // No Web Audio in this browser: callers get null and stay silent (main.js shows a notice)
      if (!this.ctx) return null;
      this.setupMasterBus();
      sampleEngine.setAudioContext(this.ctx);
    }
    if (!this.masterGain && this.ctx) {
      this.setupMasterBus();
    }
    if (this.ctx && this.ctx.state !== 'running') {
      if (typeof navigator !== 'undefined' && navigator.audioSession) {
        try { navigator.audioSession.type = 'playback'; } catch {}
      }
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setupMasterBus() {
    const ctx = this.ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.75, ctx.currentTime);

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    this.compressor.knee.setValueAtTime(6, ctx.currentTime);
    this.compressor.ratio.setValueAtTime(3.5, ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    this.compressor.release.setValueAtTime(0.2, ctx.currentTime);

    // Keeps overs from clipping harshly, with no added delay. The shaper takes -1 to 1, so a quarter in
    const quarter = ctx.createGain();
    quarter.gain.value = 0.25 * OUTPUT_TRIM;
    this.masterOut = ctx.createWaveShaper();
    this.masterOut.curve = softLimitCurve();

    this.masterGain.connect(this.compressor).connect(quarter).connect(this.masterOut).connect(ctx.destination);
  }

  /**
   * This engine on an offline context: same instruments, samples and settings, its own voices. Notes are
   * all scheduled before rendering starts, so releases are scheduled at once. Without `master`, it
   * plays straight out.
   */
  offline(ctx, { master = true } = {}) {
    const e = Object.create(this);
    Object.assign(e, {
      ctx, isOffline: true, masterGain: null, drumOutput: null, activeVoices: new Map(), choked: new Map(), targets: new Set(),
      settings: { ...this.settings, sustainPedal: false },
      scheduler: { at: (t, fn) => fn(t), cancel() {} },
      getAudioContext: () => ctx,
      admitVoice() {},
      removeActiveVoice() {},
      startVoice: (target, midiNote, velocity, t) => {
        const id = e.instrumentOf(target);
        if (!externals.is(id)) return new InstrumentVoice(ctx, midiNote, id, velocity, target.output, e.settings, e, t);
        target.externalEvents ||= [];
        return new ExternalVoice(e, { port: { postMessage: (m) => target.externalEvents.push(m) } }, midiNote, velocity, t);
      },
    });
    e.setupMasterBus();
    if (!master) {
      e.masterGain.disconnect();
      e.masterGain.connect(ctx.destination);
    }
    return e;
  }

  get drumOut() {
    return this.drumOutput || this.masterGain;
  }

  /** A track's own set of timed voices. Pass it to playNoteScheduled; dispose() when the track goes. */
  createTarget(output, instId = null) {
    const target = { sequenced: new Map(), last: null, output, instId };
    this.targets.add(target);
    return target;
  }

  disposeTarget(target) {
    target.sequenced.forEach((v) => v.performRelease(0.05));
    target.disposed = true;
    externals.drop(target);
    this.targets.delete(target);
  }

  /** Where every instrument and tool plays to, so takes hear all of it. */
  getOutput() {
    const ctx = this.getAudioContext();
    return ctx ? this.masterGain : null;
  }

  setInstrument(id) {
    const aliasMap = {
      piano: 'grand_piano',
      acoustic_grand: 'grand_piano',
      guitar: 'steel_acoustic',
      acoustic_guitar: 'steel_acoustic',
      classical: 'classical_guitar',
      nylon: 'classical_guitar',
      electric: 'electric_clean',
      bass: 'electric_bass',
    };
    const targetId = aliasMap[id] || id;
    if (this.isInstrument(targetId)) {
      this.activeInstrumentId = targetId;
      this.preload(targetId);
      if (this.unlocked) this.targets.forEach((x) => !x.instId && this.prepareTarget(x));
      return true;
    }
    return false;
  }

  /** Takes back a voice that hasn't started sounding. */
  cancelVoice(voice) {
    if (voice.startTime <= this.ctx.currentTime) return;
    this.scheduler.cancel(voice.releaseId);
    voice.cancel();
  }

  /** Starts loading an instrument's sounds. Nothing loads before the first gesture. */
  preload(id) {
    if (!this.unlocked) return;
    if (externals.is(id)) externals.load(id, this.ctx).catch(() => {});
    else if (packs.folderFor(id)) packs.samplerFor(id);
    else sampleEngine.preloadInstrument(id);
  }

  isInstrument(id) {
    return !!INSTRUMENT_CATALOG[id] || externals.is(id);
  }

  /** The instrument a set of voices plays: its own, or the selected one. */
  instrumentOf(target) {
    return target.instId && this.isInstrument(target.instId) ? target.instId : this.activeInstrumentId;
  }

  /** Gets a worklet instrument's node ready, so that the first note finds it. */
  prepareTarget(target) {
    const id = this.instrumentOf(target);
    if (externals.is(id)) externals.node(target, id, this.ctx, target.output || this.masterGain);
    else externals.drop(target);
  }

  /** Starts a note. Null while a worklet instrument is still loading. */
  startVoice(target, midiNote, velocity, t) {
    const id = this.instrumentOf(target);
    const output = target.output || this.masterGain;
    if (!externals.is(id)) return new InstrumentVoice(this.ctx, midiNote, id, velocity, output, this.settings, this, t);
    const node = externals.node(target, id, this.ctx, output);
    return node ? new ExternalVoice(this, node, midiNote, velocity, t) : null;
  }

  setMasterVolume(volume) {
    this.masterGain?.gain.setTargetAtTime(0.75 * volume, this.ctx.currentTime, 0.01);
  }

  getInstrument() {
    if (externals.is(this.activeInstrumentId)) return externals.info(this.activeInstrumentId);
    return INSTRUMENT_CATALOG[this.activeInstrumentId] || INSTRUMENT_CATALOG.grand_piano;
  }

  setDrumKit(id) {
    if (DRUM_KITS[id]) {
      this.activeDrumKitId = id;
      return true;
    }
    return false;
  }

  getDrumKit() {
    return DRUM_KITS[this.activeDrumKitId] || DRUM_KITS.studio_acoustic;
  }

  makeDistortionCurve(amount = 50) {
    const n_samples = 44100;
    const curve = new Float32Array(n_samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  // -------------------------------------------------------------
  // SUSTAIN PEDAL & ARTICULATION SETTINGS
  // -------------------------------------------------------------

  setSustainPedal(val) {
    this.settings.sustainPedal = !!val;
    if (!this.settings.sustainPedal) {
      // Damper pedal lifted: immediately release any voices whose keys are no longer held
      const liftPedal = (voice) => {
        if (!voice.keyHeld && !voice.isReleased) voice.performRelease();
      };
      this.activeVoices.forEach(liftPedal);
      this.targets.forEach((x) => x.sequenced.forEach(liftPedal));
    }
  }

  setPlayMode(mode) {
    this.settings.playMode = mode === 'legato' ? 'legato' : 'poly';
  }

  setGlideTime(seconds) {
    this.settings.glideTime = Math.max(0, Math.min(0.3, Number(seconds) || 0.055));
  }

  setSetting(key, val) {
    if (this.settings.hasOwnProperty(key)) {
      this.settings[key] = val;
    }
  }

  /** Counts a new voice, silencing others when there are too many. */
  admitVoice(voice) {
    this.limiter.add(voice).forEach((v) => v.steal(voice.startTime));
  }

  removeActiveVoice(midiNote, voice) {
    this.limiter.remove(voice);
    if (this.activeVoices.get(midiNote) === voice) {
      this.activeVoices.delete(midiNote);
    }
    this.targets.forEach((x) => {
      x.sequenced.forEach((v, note) => {
        if (v === voice) x.sequenced.delete(note);
      });
      if (x.last === voice) x.last = null;
    });
  }

  // -------------------------------------------------------------
  // INSTRUMENT PLAYBACK ROUTERS
  // -------------------------------------------------------------

  /**
   * Starts a note that sustains continuously for as long as key is held
   */
  noteOn(midiNote, velocity = 0.85) {
    const ctx = this.getAudioContext();
    if (!ctx) return null;

    // Legato check: In mono legato mode with an active voice, slide pitch seamlessly!
    if (this.settings.playMode === 'legato' && this.activeVoices.size > 0) {
      const activeVoice = Array.from(this.activeVoices.values())[0];
      if (activeVoice && !activeVoice.isReleased) {
        activeVoice.glideTo(midiNote, this.settings.glideTime);
        activeVoice.keyHeld = true;
        this.lastPlayedMidi = midiNote;
        return activeVoice;
      }
    }

    // Polyphonic: Release any previous voice on this exact pitch
    if (this.activeVoices.has(midiNote)) {
      const existing = this.activeVoices.get(midiNote);
      existing.performRelease(0.04);
    }

    const voice = this.startVoice(this.live, midiNote, velocity, ctx.currentTime);
    if (!voice) return null;
    this.activeVoices.set(midiNote, voice);
    this.lastPlayedMidi = midiNote;
    return voice;
  }

  /**
   * Releases a note (dampens unless sustain pedal is held)
   */
  noteOff(midiNote) {
    const voice = this.activeVoices.get(midiNote);
    if (voice) {
      voice.release();
    }
  }

  /**
   * Plays a note for a set duration, starting now
   */
  playNote(midiNote, duration = null, velocity = 0.85) {
    const ctx = this.getAudioContext();
    if (!ctx) return null;
    return this.playNoteScheduled(midiNote, ctx.currentTime, duration || this.getInstrument().defaultDuration, velocity);
  }

  playChord(midiNotes, duration = null, velocity = 0.85, when = undefined) {
    const ctx = this.getAudioContext();
    if (!ctx) return;
    const inst = this.getInstrument();
    const dur = duration || inst.defaultDuration;
    const strumSpeed = inst.category === 'guitar' ? 0.024 : 0.012;
    this.playStrum(midiNotes, dur, strumSpeed, () => velocity * (0.9 + Math.random() * 0.15), when);
  }

  /** Notes `gap` seconds apart from `when` (default now). Returns scheduler ids for scheduler.cancel(). */
  playStrum(midiNotes, duration, gap, velocityOf, when = undefined) {
    const ctx = this.getAudioContext();
    if (!ctx) return [];
    const t0 = Math.max(when ?? ctx.currentTime, ctx.currentTime);
    return midiNotes.map((midi, i) =>
      this.scheduler.at(t0 + i * gap, (t) => this.playNoteScheduled(midi, t, duration, velocityOf(i)))
    );
  }

  // -------------------------------------------------------------
  // REALISTIC DRUM KIT SYNTHESIS (Every Single Pad Authentically Modeled)
  // -------------------------------------------------------------

  playDrumPad(padNumber, velocity = 0.9) {
    const kit = this.getDrumKit();
    const padConfig = kit.pads[padNumber];
    if (padConfig) {
      this.playDrumSound(padConfig.sound, velocity);
      return padConfig.name;
    }
    return `Pad ${padNumber}`;
  }

  /**
   * Schedule drum sound at an exact Web Audio timeline timestamp
   * Essential for 0-jitter sequencer playback and metronome sync
   */
  playDrumSoundScheduled(soundKey, scheduledTime, velocity = 0.9, output = null) {
    this.drumOutput = output;
    try {
      return this.scheduleDrum(soundKey, scheduledTime, velocity);
    } finally {
      this.drumOutput = null;
    }
  }

  scheduleDrum(soundKey, scheduledTime, velocity) {
    const ctx = this.getAudioContext();
    if (!ctx) return null;
    const t = scheduledTime !== undefined ? scheduledTime : ctx.currentTime;
    const vel = Math.max(0.1, Math.min(1.0, velocity));

    // Map common drum aliases
    let key = (soundKey || 'kick').toLowerCase();
    if (key === 'kick' || key === 'kick_acoustic') key = 'kick_punchy';
    else if (key === 'snare') key = 'snare_acoustic';
    else if (key === 'hat' || key === 'hihat') key = 'hat_closed';
    else if (key === 'perc') key = 'woodblock';

    if (this.playPackDrum(key, t, vel)) return;
    const drumBuf = sampleEngine.getAcousticDrumSample(key);
    if (drumBuf) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = drumBuf;
      gain.gain.setValueAtTime(vel * 0.95, t);
      src.connect(gain);
      gain.connect(this.drumOut);
      src.start(t);
      return;
    }

    // Direct synthesized sound fallback at scheduled time t
    this.playDrumSoundAtTime(key, t, vel);
  }

  /**
   * Schedules a note on the audio clock: it starts at scheduledTime and releases `duration` later
   * (or when the sustain pedal lifts, if it is down at that point). `target` is a track's voices, from
   * createTarget; without one it plays the selected instrument to the master bus.
   */
  playNoteScheduled(midiNote, scheduledTime, duration = 0.4, velocity = 0.85, target = this.live) {
    const ctx = this.getAudioContext();
    if (!ctx) return null;
    const t = Math.max(scheduledTime ?? ctx.currentTime, ctx.currentTime);

    // Mono legato: slide the note that's still sounding instead of starting another
    const { last, sequenced } = target;
    if (this.settings.playMode === 'legato' && last && !last.isReleased) {
      last.glideTo(midiNote, this.settings.glideTime, t);
      sequenced.forEach((v, note) => {
        if (v === last) sequenced.delete(note);
      });
      sequenced.set(midiNote, last);
      last.keyHeld = true;
      this.scheduler.cancel(last.releaseId);
      last.releaseId = this.scheduler.at(t + duration, (at) => last.release(null, at));
      return last;
    }

    const sounding = sequenced.get(midiNote);
    if (sounding) sounding.performRelease(0.04, t);

    const voice = this.startVoice(target, midiNote, velocity, t);
    if (!voice) return null;
    sequenced.set(midiNote, voice);
    target.last = voice;
    this.lastPlayedMidi = midiNote;
    voice.releaseId = this.scheduler.at(t + duration, (at) => voice.release(null, at));
    return voice;
  }

  /** Plays drum events ({ sound, time, vel }, seconds from `when`). Returns scheduler ids. */
  playDrumEvents(events, when = undefined, speed = 1) {
    const ctx = this.getAudioContext();
    if (!ctx) return [];
    const t0 = when ?? ctx.currentTime;
    return events.map((e) =>
      this.scheduler.at(t0 + e.time / speed, (t) => this.playDrumSoundAtTime(e.sound, Math.max(t, ctx.currentTime), e.vel || 0.95))
    );
  }

  /** Plays a drum from the kit's pack. False when the pack doesn't have it, or not yet. */
  playPackDrum(soundKey, t, velocity) {
    if (!sampleEngine.useRealSamples) return false;
    const alias = { snare: 'snare_acoustic', acoustic_snare: 'snare_acoustic' };
    const key = alias[(soundKey || '').toLowerCase()] || (soundKey || '').toLowerCase();
    const sampler = packs.drumSamplerFor(key);
    const note = sampler?.pack.manifest.drums?.[key];
    if (note === undefined) return false;
    const parts = sampler.select(note, velocity);
    if (!parts) return false;
    const ctx = this.ctx;
    parts.forEach((p) => {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = p.buffer;
      src.playbackRate.value = p.rate;
      gain.gain.setValueAtTime(p.gain * velocityGain(velocity, sampler.pack.manifest.dynamics), t);
      if (p.choke) {
        // A closed hat cuts off the open one
        this.choked.get(p.choke)?.gain.setTargetAtTime(0, t, 0.015);
        this.choked.set(p.choke, gain);
      }
      src.connect(gain);
      gain.connect(this.drumOut);
      src.onended = () => gain.disconnect();
      src.start(t, p.offset);
    });
    return true;
  }

  playDrumSound(soundKey, velocity = 0.9) {
    const ctx = this.getAudioContext();
    if (!ctx) return null;
    this.playDrumSoundAtTime(soundKey, ctx.currentTime, velocity);
  }

  playDrumSoundAtTime(soundKey, t, velocity = 0.9) {
    const ctx = this.getAudioContext();
    if (!ctx) return null;
    const vel = Math.max(0.1, Math.min(1.0, velocity));

    if (this.playPackDrum(soundKey, t, vel)) return;
    // Check if real acoustic drum sample is available
    const drumBuf = sampleEngine.getAcousticDrumSample(soundKey);
    if (drumBuf) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = drumBuf;
      gain.gain.setValueAtTime(vel * 0.95, t);
      src.connect(gain);
      gain.connect(this.drumOut);
      src.start(t);
      return;
    }

    // Helper: Generate White Noise Buffer
    const makeNoise = (durationSec) => {
      const len = Math.floor(ctx.sampleRate * durationSec);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      return src;
    };

    // Normalize soundKey aliases so any genre beat sound maps to an authentic synthesized drum
    let key = (soundKey || 'snare_acoustic').toLowerCase();
    if (key.includes('808_sub') || key.includes('sub_drop') || key.includes('808_slide') || key.includes('808_gliss')) {
      key = '808_sub';
    } else if (key.includes('808') && key.includes('kick')) {
      key = '808_sub';
    } else if (key.includes('808') && key.includes('snare')) {
      key = '808_snare';
    } else if (key.includes('808') && key.includes('clap')) {
      key = '808_clap';
    } else if (key.includes('808') && key.includes('hat')) {
      key = '808_hat_closed';
    } else if (key.includes('china') || key.includes('crash') || key.includes('splash')) {
      key = 'crash_acoustic';
    } else if (key.includes('ride') && (key.includes('bell') || key.includes('ping'))) {
      key = 'ride_bell';
    } else if (key.includes('ride') || key.includes('sizzle')) {
      key = 'ride_acoustic';
    } else if (key.includes('open') && key.includes('hat')) {
      key = 'hat_open';
    } else if (key.includes('pedal') && key.includes('hat')) {
      key = 'hat_pedal';
    } else if (key.includes('hat') || key.includes('laser')) {
      key = 'hat_closed';
    } else if (key.includes('clap')) {
      key = 'clap_acoustic';
    } else if (key.includes('rim') || key.includes('stick') || key.includes('knock') || key.includes('cross')) {
      key = 'sidestick';
    } else if (key.includes('cowbell')) {
      key = 'cowbell_real';
    } else if (key.includes('shaker') || key.includes('tamb') || key.includes('maraca')) {
      key = 'tambourine';
    } else if (key.includes('tom') && (key.includes('low') || key.includes('floor') || key.includes('bomb'))) {
      key = 'tom_floor';
    } else if (key.includes('tom') && (key.includes('hi') || key.includes('high') || key.includes('rack'))) {
      key = 'tom_high';
    } else if (key.includes('tom') || key.includes('conga')) {
      key = 'tom_mid';
    } else if (key.includes('snare') || key.includes('brush') || key.includes('crack') || key.includes('stutter') || key.includes('buzz')) {
      key = key.includes('rim') ? 'snare_rim' : 'snare_acoustic';
    } else if (key.includes('kick') || key.includes('thump') || key.includes('stomp') || key.includes('blast') || key.includes('gallop')) {
      key = 'kick_acoustic';
    }

    switch (key) {
      // =========================================================
      // ACOUSTIC DRUM KIT
      // =========================================================

      // 1. Kick: Heavy pitch sweep + beater click
      case 'kick_acoustic': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(160, t);
        osc.frequency.exponentialRampToValueAtTime(45, t + 0.08);

        gain.gain.setValueAtTime(0.95 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        // Click transient
        const click = makeNoise(0.015);
        const cFilter = ctx.createBiquadFilter();
        cFilter.type = 'bandpass';
        cFilter.frequency.setValueAtTime(1400, t);
        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(0.4 * vel, t);
        cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.015);

        click.connect(cFilter);
        cFilter.connect(cGain);
        cGain.connect(this.drumOut);
        click.start(t);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.3);
        break;
      }

      // 2. Sidestick: Clean wooden stick-on-metal rim crack
      case 'sidestick':
      case 'lofi_rim': {
        const tone = ctx.createOscillator();
        const toneGain = ctx.createGain();
        tone.type = 'triangle';
        tone.frequency.setValueAtTime(1800, t);
        tone.frequency.exponentialRampToValueAtTime(450, t + 0.018);

        toneGain.gain.setValueAtTime(0.85 * vel, t);
        toneGain.gain.exponentialRampToValueAtTime(0.001, t + 0.025);

        tone.connect(toneGain);
        toneGain.connect(this.drumOut);
        tone.start(t);
        tone.stop(t + 0.03);
        break;
      }

      // 3. Maple Snare: Dual layer (shell tone + snare wire rattle)
      case 'snare_acoustic': {
        const tone = ctx.createOscillator();
        const toneGain = ctx.createGain();
        tone.type = 'triangle';
        tone.frequency.setValueAtTime(190, t);
        tone.frequency.exponentialRampToValueAtTime(125, t + 0.08);

        toneGain.gain.setValueAtTime(0.6 * vel, t);
        toneGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

        tone.connect(toneGain);
        toneGain.connect(this.drumOut);
        tone.start(t);
        tone.stop(t + 0.18);

        const noise = makeNoise(0.22);
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(1400, t);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.55 * vel, t);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      // 4. Snare Rimshot: Piercing rimshot crack with high ring (distinct from normal snare)
      case 'snare_rim':
      case '808_rim':
      case '909_rim': {
        const rimTone = ctx.createOscillator();
        const rimGain = ctx.createGain();
        rimTone.type = 'triangle';
        rimTone.frequency.setValueAtTime(450, t);
        rimTone.frequency.exponentialRampToValueAtTime(260, t + 0.04);

        rimGain.gain.setValueAtTime(0.75 * vel, t);
        rimGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

        rimTone.connect(rimGain);
        rimGain.connect(this.drumOut);
        rimTone.start(t);
        rimTone.stop(t + 0.1);

        const crackNoise = makeNoise(0.06);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(3200, t);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.65 * vel, t);
        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

        crackNoise.connect(hp);
        hp.connect(nGain);
        nGain.connect(this.drumOut);
        crackNoise.start(t);
        break;
      }

      // 5. Acoustic Room Clap: Multi-burst claps with natural room delay
      case 'clap_acoustic':
      case '808_clap':
      case '909_clap': {
        const times = [0, 0.012, 0.024];
        times.forEach((offset) => {
          const src = makeNoise(0.018);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.38 * vel, t + offset);
          src.connect(g);
          g.connect(this.drumOut);
          src.start(t + offset);
        });

        const tail = makeNoise(0.24);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1150, t);
        const tailGain = ctx.createGain();
        tailGain.gain.setValueAtTime(0.55 * vel, t + 0.03);
        tailGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

        tail.connect(bp);
        bp.connect(tailGain);
        tailGain.connect(this.drumOut);
        tail.start(t + 0.03);
        break;
      }

      // 6. Floor Tom (16" Deep Floor Tom, boomy 65Hz)
      case 'tom_floor':
      case '808_tom_low':
      case '909_tom_low':
      case 'lofi_tom_low': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(110, t);
        osc.frequency.exponentialRampToValueAtTime(65, t + 0.16);

        gain.gain.setValueAtTime(0.85 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.35);
        break;
      }

      // 7. Mid Tom (12" Rack Tom, warm 95Hz)
      case 'tom_mid':
      case '808_tom_mid':
      case '909_tom_mid': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(155, t);
        osc.frequency.exponentialRampToValueAtTime(95, t + 0.14);

        gain.gain.setValueAtTime(0.8 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.3);
        break;
      }

      // 8. High Tom (10" Rack Tom, snappy 140Hz)
      case 'tom_high':
      case '808_tom_hi':
      case '909_tom_hi':
      case 'lofi_tom_hi': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(215, t);
        osc.frequency.exponentialRampToValueAtTime(140, t + 0.12);

        gain.gain.setValueAtTime(0.75 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.26);
        break;
      }

      // 9. Closed Hi-Hat: Tight metallic brass choke (9.5kHz)
      case 'hat_closed':
      case '808_hat_closed':
      case '909_hat_closed':
      case 'lofi_hat_closed': {
        const noise = makeNoise(0.045);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(8500, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.42 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

        noise.connect(hp);
        hp.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      // 10. Pedal Hat: Dark foot "chick" (bandpass at 5.5kHz, soft attack)
      case 'hat_pedal':
      case '909_hat_pedal': {
        const noise = makeNoise(0.06);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(5500, t);
        bp.Q.setValueAtTime(2.0, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.35 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

        noise.connect(bp);
        bp.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      // 11. Open Hi-Hat: Long sizzling brass wash (450ms)
      case 'hat_open':
      case '808_hat_open':
      case '909_hat_open':
      case 'lofi_hat_open': {
        const noise = makeNoise(0.45);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(9000, t);
        bp.Q.setValueAtTime(1.8, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.45 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

        noise.connect(bp);
        bp.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      // 12. Ride Bell: High metallic ping on heavy cymbal bell (1850Hz & 3200Hz)
      case 'ride_bell':
      case '909_ride': {
        const b1 = ctx.createOscillator();
        const b2 = ctx.createOscillator();
        const bGain = ctx.createGain();

        b1.type = 'sine';
        b1.frequency.setValueAtTime(1850, t);
        b2.type = 'sine';
        b2.frequency.setValueAtTime(3200, t);

        bGain.gain.setValueAtTime(0.6 * vel, t);
        bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);

        b1.connect(bGain);
        b2.connect(bGain);
        bGain.connect(this.drumOut);

        b1.start(t);
        b2.start(t);
        b1.stop(t + 0.7);
        b2.stop(t + 0.7);
        break;
      }

      // 13. Crash Cymbal: 16" explosive shimmering brass wash (1.4s)
      case 'crash_acoustic':
      case '808_crash':
      case '909_crash': {
        const noise = makeNoise(1.4);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(4500, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.65 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 1.4);

        noise.connect(hp);
        hp.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      // 14. Ride Cymbal: Stick ping + sustained brass shimmer
      case 'ride_acoustic': {
        const ping = ctx.createOscillator();
        const pGain = ctx.createGain();
        ping.type = 'triangle';
        ping.frequency.setValueAtTime(2600, t);
        pGain.gain.setValueAtTime(0.4 * vel, t);
        pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        ping.connect(pGain);
        pGain.connect(this.drumOut);
        ping.start(t);
        ping.stop(t + 0.15);

        const shimmer = makeNoise(1.1);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(6500, t);
        bp.Q.setValueAtTime(1.5, t);
        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(0.35 * vel, t);
        sGain.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
        shimmer.connect(bp);
        bp.connect(sGain);
        sGain.connect(this.drumOut);
        shimmer.start(t);
        break;
      }

      // 15. Cowbell: Latin metal cowbell (560Hz & 845Hz)
      case 'cowbell_real':
      case '808_cowbell':
      case 'club_cowbell': {
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        o1.type = 'square';
        o1.frequency.setValueAtTime(560, t);
        o2.type = 'square';
        o2.frequency.setValueAtTime(845, t);

        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(800, t);
        bp.Q.setValueAtTime(4.5, t);

        gain.gain.setValueAtTime(0.55 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

        o1.connect(bp);
        o2.connect(bp);
        bp.connect(gain);
        gain.connect(this.drumOut);

        o1.start(t);
        o2.start(t);
        o1.stop(t + 0.35);
        o2.stop(t + 0.35);
        break;
      }

      // 16. Tambourine: Multi-burst jingle cluster (7kHz-12kHz)
      case 'tambourine':
      case '808_shaker':
      case 'house_shaker':
      case 'lofi_shaker':
      case 'maracas': {
        const n1 = makeNoise(0.025);
        const g1 = ctx.createGain();
        g1.gain.setValueAtTime(0.35 * vel, t);
        n1.connect(g1);
        g1.connect(this.drumOut);
        n1.start(t);

        const n2 = makeNoise(0.08);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(7500, t);
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.5 * vel, t + 0.012);
        g2.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

        n2.connect(hp);
        hp.connect(g2);
        g2.connect(this.drumOut);
        n2.start(t + 0.012);
        break;
      }

      // =========================================================
      // 808 TRAP & DRILL SOUNDS
      // =========================================================

      case '808_sub': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(135, t);
        osc.frequency.exponentialRampToValueAtTime(36, t + 0.12);

        gain.gain.setValueAtTime(0.98 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 1.4);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 1.45);
        break;
      }

      case '808_snare':
      case '808_snare_hi': {
        const isHi = soundKey === '808_snare_hi';
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(isHi ? 340 : 250, t);
        osc.frequency.exponentialRampToValueAtTime(isHi ? 180 : 135, t + 0.06);

        gain.gain.setValueAtTime(0.65 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.15);

        const noise = makeNoise(0.18);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(isHi ? 4500 : 3200, t);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.6 * vel, t);
        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

        noise.connect(hp);
        hp.connect(nGain);
        nGain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      case '808_hat_roll': {
        const rollTimes = [0, 0.025, 0.05];
        rollTimes.forEach((offset) => {
          const noise = makeNoise(0.035);
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(9500, t + offset);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.4 * vel, t + offset);
          g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.035);
          noise.connect(hp);
          hp.connect(g);
          g.connect(this.drumOut);
          noise.start(t + offset);
        });
        break;
      }

      case '808_reverse': {
        const noise = makeNoise(0.6);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(7000, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.7 * vel, t + 0.55);
        gain.gain.setValueAtTime(0.0001, t + 0.6);
        noise.connect(bp);
        bp.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      // =========================================================
      // 909 DANCE & CLUB SOUNDS
      // =========================================================

      case '909_kick': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(200, t);
        osc.frequency.exponentialRampToValueAtTime(52, t + 0.06);

        gain.gain.setValueAtTime(0.98 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.28);
        break;
      }

      case '909_snare': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(140, t + 0.07);
        gain.gain.setValueAtTime(0.7 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.18);

        const noise = makeNoise(0.24);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2400, t);
        bp.Q.setValueAtTime(1.2, t);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.65 * vel, t);
        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      case 'synth_zap': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1800, t);
        osc.frequency.exponentialRampToValueAtTime(160, t + 0.14);

        gain.gain.setValueAtTime(0.6 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.16);
        break;
      }

      case 'sub_drop': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(95, t);
        osc.frequency.exponentialRampToValueAtTime(28, t + 0.7);

        gain.gain.setValueAtTime(0.9 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.75);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.8);
        break;
      }

      // =========================================================
      // LOFI VINYL SOUNDS
      // =========================================================

      case 'lofi_kick': {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.frequency.setValueAtTime(130, t);
        osc.frequency.exponentialRampToValueAtTime(48, t + 0.09);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(650, t);

        gain.gain.setValueAtTime(0.85 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.3);
        break;
      }

      case 'lofi_snap': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1750, t);
        osc.frequency.exponentialRampToValueAtTime(420, t + 0.02);

        gain.gain.setValueAtTime(0.7 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.04);
        break;
      }

      case 'lofi_snare': {
        const noise = makeNoise(0.14);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1600, t);
        filter.Q.setValueAtTime(1.8, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.65 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      case 'lofi_brush': {
        const noise = makeNoise(0.28);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(3200, t);
        filter.Q.setValueAtTime(1.0, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.4 * vel, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      case 'lofi_kalimba': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, t); // C5

        gain.gain.setValueAtTime(0.75 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.5);
        break;
      }

      case 'lofi_bell': {
        const b1 = ctx.createOscillator();
        const b2 = ctx.createOscillator();
        const gain = ctx.createGain();
        b1.type = 'sine';
        b1.frequency.setValueAtTime(880, t);
        b2.type = 'sine';
        b2.frequency.setValueAtTime(2430, t);

        gain.gain.setValueAtTime(0.6 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);

        b1.connect(gain);
        b2.connect(gain);
        gain.connect(this.drumOut);
        b1.start(t);
        b2.start(t);
        b1.stop(t + 0.65);
        b2.stop(t + 0.65);
        break;
      }

      case 'water_drop': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(350, t);
        osc.frequency.exponentialRampToValueAtTime(1250, t + 0.06);

        gain.gain.setValueAtTime(0.85 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.14);
        break;
      }

      case 'tape_stop': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(380, t);
        osc.frequency.exponentialRampToValueAtTime(55, t + 0.35);

        gain.gain.setValueAtTime(0.6 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.38);
        break;
      }

      case 'vinyl_burst': {
        const noise = makeNoise(0.08);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(2500, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.45 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

        noise.connect(hp);
        hp.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      // =========================================================
      // LATIN PERCUSSION SOUNDS
      // =========================================================

      case 'conga_low': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(200, t);
        osc.frequency.exponentialRampToValueAtTime(155, t + 0.05);

        gain.gain.setValueAtTime(0.75 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.42);
        break;
      }

      case 'conga_high': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(310, t);
        osc.frequency.exponentialRampToValueAtTime(245, t + 0.04);

        gain.gain.setValueAtTime(0.75 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.38);
        break;
      }

      case 'conga_slap': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(210, t + 0.025);

        gain.gain.setValueAtTime(0.85 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.12);
        break;
      }

      case 'conga_mute': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(180, t);
        gain.gain.setValueAtTime(0.6 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.07);
        break;
      }

      case 'bongo_low': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(260, t);
        osc.frequency.exponentialRampToValueAtTime(195, t + 0.035);

        gain.gain.setValueAtTime(0.7 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.3);
        break;
      }

      case 'bongo_high': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, t);
        osc.frequency.exponentialRampToValueAtTime(340, t + 0.03);

        gain.gain.setValueAtTime(0.75 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.25);
        break;
      }

      case 'timbale_low': {
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(250, t);
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(250, t);
        bp.Q.setValueAtTime(6.0, t);

        gain.gain.setValueAtTime(0.65 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        osc.connect(bp);
        bp.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.3);
        break;
      }

      case 'timbale_high': {
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(360, t);
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(360, t);
        bp.Q.setValueAtTime(6.0, t);

        gain.gain.setValueAtTime(0.65 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        osc.connect(bp);
        bp.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.3);
        break;
      }

      case 'timbale_rim': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(2800, t);

        gain.gain.setValueAtTime(0.7 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.06);
        break;
      }

      case 'guiro_short': {
        const noise = makeNoise(0.06);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2400, t);
        bp.Q.setValueAtTime(3.0, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.6 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

        noise.connect(bp);
        bp.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      case 'guiro_long': {
        const noise = makeNoise(0.22);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2600, t);
        bp.Q.setValueAtTime(2.5, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.55 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

        noise.connect(bp);
        bp.connect(gain);
        gain.connect(this.drumOut);
        noise.start(t);
        break;
      }

      case 'agogo_low': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(720, t);
        gain.gain.setValueAtTime(0.7 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.38);
        break;
      }

      case 'agogo_high': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1150, t);
        gain.gain.setValueAtTime(0.7 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.35);
        break;
      }

      case 'latin_clave':
      case '808_clave':
      case 'lofi_clave': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2400, t);
        gain.gain.setValueAtTime(0.75 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.06);
        break;
      }

      case 'woodblock': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(820, t);
        gain.gain.setValueAtTime(0.75 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.07);
        break;
      }

      default: {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(140, t);
        osc.frequency.exponentialRampToValueAtTime(45, t + 0.08);
        gain.gain.setValueAtTime(0.7 * vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(gain);
        gain.connect(this.drumOut);
        osc.start(t);
        osc.stop(t + 0.2);
        break;
      }
    }
  }
}

export const instrumentEngine = new InstrumentEngine();
