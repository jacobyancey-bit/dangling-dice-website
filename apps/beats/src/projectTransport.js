/**
 * ============================================================================
 * Dangling Beats Studio™ — Unified Project Transport & Web Audio Clock
 * Single source of truth for Project Tempo (BPM), 4/4 Timing, Loop Bounds,
 * Metronome Click, Count-in, Multitrack Sequencer, and Event Scheduling.
 * ============================================================================
 */

import { instrumentEngine } from './instrumentEngine.js';
import { downloadMidiFile } from './theoryEngine.js';
import { buildProjectMidi } from './projectMidi.js';
import { createProject, createTrack, isAudible, normalizeProject, swingOffset, MAX_NOTES, MAX_TRACKS } from './project/model.js';
import { patternStep, playSteps } from './project/timeline.js';
import { Mixer } from './mixer/mixer.js';
import { packs } from './engine/packs.js';

class ProjectTransport {
  constructor() {
    this.timeSignature = [4, 4];
    this.isPlaying = false;
    this.isRecording = false;
    this.isCountIn = false;
    this.countInBars = 1; // 1-bar count-in before recording
    this.metronomeEnabled = false;
    this.metronomeVolume = 0.6;

    this.project = createProject();
    this.mixer = null; // built with the audio context
    this.startStep = 0; // where playback begins
    packs.getRange = (folder) => {
      const keys = this.project.tracks.filter((t) => t.kind !== 'drums' && packs.folderFor(t.instrument || instrumentEngine.activeInstrumentId) === folder)
        .flatMap((t) => t.notes.map((n) => n.note));
      return keys.length ? [Math.min(...keys), Math.max(...keys)] : null;
    };
    this.voices = new Map(); // track id -> its engine target

    // High-precision Web Audio Lookahead Scheduling state
    this.lookaheadMs = 25.0; // Interval for check timer (ms)
    // How far ahead notes are handed to Web Audio: a main thread busy for less than this makes none late.
    // What is handed over and hasn't started yet is in `upcoming`, so that stopping takes it back.
    this.scheduleAheadTime = 0.25;
    this.upcoming = []; // { time, cancel }
    this.firstStepTime = 0; // when step one of this run sounds, after any count-in
    this.schedulerTimer = null;
    this.next16thNoteTime = 0.0;
    this.current16thStep = 0; // 0 to (loopBars * 16 - 1)
    this.countInStep = 0;

    // The two tracks the pads, the keyboard and the step grid use, by name
    const project = () => this.project;
    const notes = (id) => ({
      enumerable: true,
      get: () => project().tracks.find((t) => t.id === id).notes,
      set: (list) => void (project().tracks.find((t) => t.id === id).notes = list),
    });
    this.tracks = Object.defineProperties({}, { piano: notes('piano'), drums: notes('drums') });

    // Active real-time armed track for recording
    this.armedTrack = 'piano'; // 'piano' | 'drums'

    // Subscribed UI listeners
    this.listeners = new Set();
  }

  get bpm() {
    return this.project.bpm;
  }

  set bpm(value) {
    this.project.bpm = value;
  }

  get loopBars() {
    return this.project.loopBars;
  }

  set loopBars(value) {
    this.project.loopBars = value;
  }

  // ---------------------------------------------------------------------------
  // Project, tracks and mixer
  // ---------------------------------------------------------------------------

  /** Replaces the whole project (a load, or an undo). */
  loadProject(data) {
    this.project = normalizeProject(data);
    if (this.current16thStep >= this.playSteps) this.current16thStep = 0;
    instrumentEngine.setInstrument(this.project.instrument);
    this.syncMixer();
    this.notify('bpm', { bpm: this.bpm });
    this.notify('loopBars', { loopBars: this.loopBars, totalSteps: this.totalSteps });
    this.notify('trackUpdated', { track: 'all' });
    this.notify('projectLoaded', { project: this.project });
  }

  /** Tells listeners the project changed and brings the mixer up to date. */
  changed(what = {}) {
    this.syncMixer();
    this.notify('projectChanged', what);
  }

  getTrack(id) {
    return this.project.tracks.find((t) => t.id === id) || null;
  }

  addTrack(over = {}) {
    if (this.project.tracks.length >= MAX_TRACKS) return null;
    const track = createTrack(over);
    this.project.tracks.push(track);
    this.changed({ track: track.id });
    this.notify('trackUpdated', { track: track.id });
    return track;
  }

  removeTrack(id) {
    if (id === 'piano' || id === 'drums') return false; // the pads and the grid record into these
    const i = this.project.tracks.findIndex((t) => t.id === id);
    if (i === -1) return false;
    this.project.tracks.splice(i, 1);
    if (this.armedTrack === id) this.setArmedTrack('piano');
    this.changed({ track: id });
    this.notify('trackUpdated', { track: id });
    return true;
  }

  /** Changes a track's settings: name, instrument, volume, pan, mute, solo, sends, inserts. */
  updateTrack(id, patch) {
    const track = this.getTrack(id);
    if (!track) return null;
    Object.assign(track, patch);
    this.changed({ track: id });
    return track;
  }

  syncMixer() {
    const ctx = instrumentEngine.ctx;
    if (!ctx || !instrumentEngine.masterGain) return;
    this.mixer ||= new Mixer(ctx, instrumentEngine.masterGain);
    this.mixer.sync(this.project);
    instrumentEngine.setMasterVolume(this.project.master.volume);
    const ids = new Set(this.project.tracks.map((t) => t.id));
    this.voices.forEach((v, id) => {
      if (ids.has(id)) return;
      instrumentEngine.disposeTarget(v);
      this.voices.delete(id);
    });
    for (const t of this.project.tracks) {
      if (t.kind !== 'instrument') continue;
      if (!this.voices.has(t.id)) this.voices.set(t.id, instrumentEngine.createTarget(this.mixer.strip(t.id).input));
      const voice = this.voices.get(t.id);
      voice.instId = t.instrument;
      if (t.instrument) instrumentEngine.preload(t.instrument);
      if (instrumentEngine.unlocked) instrumentEngine.prepareTarget(voice);
    }
  }

  get totalSteps() {
    return this.loopBars * 16;
  }

  /** Steps until playback starts over: the loop, or the song. */
  get playSteps() {
    return playSteps(this.project);
  }

  get secondsPer16th() {
    return 60.0 / this.bpm / 4.0;
  }

  get secondsPerBeat() {
    return 60.0 / this.bpm;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(event, payload) {
    this.listeners.forEach((fn) => {
      try {
        fn(event, payload);
      } catch (e) {
        console.error('[ProjectTransport listener error]', e);
      }
    });
  }

  setBpm(newBpm) {
    const safe = Math.max(40, Math.min(260, Math.round(Number(newBpm) || 90)));
    this.bpm = safe;
    this.syncMixer(); // the delay follows the tempo
    this.notify('bpm', { bpm: safe });
  }

  setLoopBars(bars) {
    const valid = [1, 2, 4, 8, 16].includes(Number(bars)) ? Number(bars) : 4;
    this.loopBars = valid;
    // Constrain steps within new loop boundary
    if (this.current16thStep >= this.playSteps) {
      this.current16thStep = 0;
    }
    this.notify('loopBars', { loopBars: valid, totalSteps: this.totalSteps });
  }

  setArmedTrack(trackId) {
    if (this.getTrack(trackId)) {
      this.armedTrack = trackId;
      this.notify('armedTrack', { armedTrack: trackId });
    }
  }

  toggleMetronome() {
    this.metronomeEnabled = !this.metronomeEnabled;
    this.notify('metronome', { enabled: this.metronomeEnabled });
    return this.metronomeEnabled;
  }

  start(record = false) {
    const ctx = instrumentEngine.getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    this.syncMixer();

    if (this.isPlaying) {
      if (record && !this.isRecording) {
        this.isRecording = true;
        this.notify('recordState', { isRecording: true });
      }
      return;
    }

    this.isPlaying = true;
    this.isRecording = record;

    if (record && this.countInBars > 0) {
      this.isCountIn = true;
      this.countInStep = 0;
    } else {
      this.isCountIn = false;
    }

    this.current16thStep = this.startStep < this.playSteps ? this.startStep : 0;
    this.mixer.setPlaying(true, this.project);
    this.next16thNoteTime = ctx.currentTime + 0.05;
    this.firstStepTime = this.next16thNoteTime;

    this.schedulerTimer = setInterval(() => this.schedulerLoop(), this.lookaheadMs);
    this.notify('playState', {
      isPlaying: true,
      isRecording: this.isRecording,
      isCountIn: this.isCountIn,
    });
    this.schedulerLoop(); // the first notes don't wait for the timer
  }

  stop() {
    this.isPlaying = false;
    this.isRecording = false;
    this.isCountIn = false;
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    const now = instrumentEngine.getAudioContext()?.currentTime ?? 0;
    this.upcoming.forEach((x) => x.time > now && x.cancel());
    this.upcoming = [];
    this.current16thStep = 0;
    this.countInStep = 0;
    this.mixer?.setPlaying(false, this.project);
    this.notify('playState', { isPlaying: false, isRecording: false, isCountIn: false, currentStep: 0 });
  }

  togglePlay() {
    if (this.isPlaying) {
      this.stop();
    } else {
      this.start(false);
    }
  }

  toggleRecord() {
    if (this.isRecording) {
      this.isRecording = false;
      this.notify('recordState', { isRecording: false });
    } else {
      if (!this.isPlaying) {
        this.start(true);
      } else {
        this.isRecording = true;
        this.notify('recordState', { isRecording: true });
      }
    }
  }

  schedulerLoop() {
    const ctx = instrumentEngine.getAudioContext();
    this.upcoming = this.upcoming.filter((x) => x.time > ctx.currentTime);
    // Catch-up safeguard: if tab was throttled/minimized and clock drifted > 250ms, fast-forward to now
    if (ctx.currentTime - this.next16thNoteTime > 0.25) {
      this.next16thNoteTime = ctx.currentTime;
    }

    let iterations = 0;
    while (this.next16thNoteTime < ctx.currentTime + this.scheduleAheadTime && iterations < 32) {
      iterations++;
      if (this.isCountIn) {
        this.scheduleCountInStep(this.next16thNoteTime, this.countInStep);
        this.advanceCountIn();
      } else {
        this.schedule16thStep(this.next16thNoteTime, this.current16thStep);
        this.advance16th();
      }
    }
  }

  advanceCountIn() {
    this.next16thNoteTime += this.secondsPer16th;
    this.countInStep++;
    // 1 bar count-in = 16 sixteenths
    if (this.countInStep >= this.countInBars * 16) {
      this.isCountIn = false;
      this.current16thStep = this.startStep < this.playSteps ? this.startStep : 0;
      this.firstStepTime = this.next16thNoteTime;
      this.notify('countInFinished', {});
    }
  }

  advance16th() {
    this.next16thNoteTime += this.secondsPer16th;
    this.current16thStep = (this.current16thStep + 1) % this.playSteps;
  }

  scheduleCountInStep(time, stepIdx) {
    // Click only on quarter note beats (every 4 sixteenths)
    if (stepIdx % 4 === 0) {
      const beatNum = Math.floor(stepIdx / 4) + 1;
      this.playMetronomeClick(time, beatNum === 1);
      setTimeout(() => {
        this.notify('countInTick', { beat: beatNum, total: this.countInBars * 4 });
      }, Math.max(0, (time - instrumentEngine.getAudioContext().currentTime) * 1000));
    }
  }

  schedule16thStep(time, stepIdx) {
    // 1. Metronome click on beat if enabled or recording
    const isQuarterBeat = stepIdx % 4 === 0;
    if (isQuarterBeat && (this.metronomeEnabled || this.isRecording)) {
      const isDownbeat = stepIdx % 16 === 0;
      this.playMetronomeClick(time, isDownbeat);
    }

    // 2. Every track's events in this sixteenth, at their exact place in it
    for (const track of this.project.tracks) {
      if (!isAudible(track, this.project.tracks)) continue;
      this.mixer.automate(track, stepIdx, time, this.secondsPer16th);
      const pattern = patternStep(this.project, track, stepIdx);
      if (pattern < 0) continue;
      for (const ev of track.notes) {
        if (Math.floor(ev.step) !== pattern) continue;
        const at = time + (ev.step - pattern) * this.secondsPer16th + swingOffset(ev.step, this.project.swing, this.secondsPer16th);
        this.playEvent(track, ev, at);
      }
    }

    // 3. Notify UI of current playhead position
    const delayMs = Math.max(0, (time - instrumentEngine.getAudioContext().currentTime) * 1000);
    setTimeout(() => {
      if (this.isPlaying && !this.isCountIn) {
        this.notify('step', {
          step: stepIdx % this.totalSteps, // in the pattern
          songStep: stepIdx,
          bar: Math.floor(stepIdx / 16) + 1,
          beat: Math.floor((stepIdx % 16) / 4) + 1,
          totalSteps: this.totalSteps,
        });
      }
    }, delayMs);
  }

  playMetronomeClick(time, isAccent = false) {
    const ctx = instrumentEngine.getAudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isAccent ? 1600 : 800, time);

    const baseVol = this.metronomeVolume;
    gain.gain.setValueAtTime(isAccent ? baseVol : baseVol * 0.6, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(time);
    osc.stop(time + 0.05);
    this.upcoming.push({ time, cancel: () => gain.disconnect() });
  }

  /** Plays one event of a track at an audio-clock time, through the track's mixer strip. */
  playEvent(track, ev, time) {
    if (track.kind === 'drums') {
      const gate = instrumentEngine.ctx.createGain(); // drums are many nodes: this one takes a hit back
      gate.connect(this.mixer.strip(track.id).input);
      instrumentEngine.playDrumSoundScheduled(ev.type || ev.note, time, ev.velocity || 0.85, gate);
      this.upcoming.push({ time, cancel: () => gate.disconnect() });
    } else {
      const seconds = (ev.durationSteps || 2) * this.secondsPer16th * 0.95;
      const voice = instrumentEngine.playNoteScheduled(ev.note, time, seconds, ev.velocity || 0.85, this.voices.get(track.id));
      if (voice?.startTime === time) this.upcoming.push({ time, cancel: () => instrumentEngine.cancelVoice(voice) });
    }
  }

  /** The sixteenth nearest to what is sounding now (the scheduler is further on), or -1 before the first. */
  heardStep() {
    const now = instrumentEngine.getAudioContext().currentTime;
    if (now < this.firstStepTime - this.secondsPer16th / 2) return -1;
    const behind = Math.round((this.next16thNoteTime - now) / this.secondsPer16th);
    return (((this.current16thStep - behind) % this.playSteps) + this.playSteps) % this.playSteps;
  }

  // Real-time Event Recording methods
  recordLiveEvent(trackId, data) {
    if (!this.isRecording || this.isCountIn || !this.isPlaying) return;
    // Keys record into whichever instrument track is armed
    const armed = this.getTrack(this.armedTrack);
    const target = trackId === 'piano' && armed?.kind === 'instrument' ? armed : this.getTrack(trackId || this.armedTrack);
    if (!target) return;

    // Quantize to nearest sixteenth step
    const played = this.heardStep();
    if (played < 0) return; // still counting in
    const heard = patternStep(this.project, target, played);
    const currentStep = heard < 0 ? played % this.totalSteps : heard;

    if (target.kind === 'drums') {
      const type = data.type || data.padId || 'kick';
      // Overdub without creating duplicates on the exact same step
      const existingIdx = target.notes.findIndex((d) => d.step === currentStep && d.type === type);
      if (existingIdx === -1 && target.notes.length < MAX_NOTES) {
        target.notes.push({
          step: currentStep,
          type: type,
          note: data.note || 36,
          velocity: data.velocity || 0.85,
        });
        this.notify('trackUpdated', { track: target.id, items: target.notes });
      }
    } else {
      const note = data.note;
      if (!note) return;
      // Overdub without stacking duplicate notes on the exact same step & pitch
      const existingIdx = target.notes.findIndex((n) => n.step === currentStep && n.note === note);
      if (existingIdx !== -1) {
        target.notes[existingIdx] = {
          step: currentStep,
          note: note,
          durationSteps: data.durationSteps || 2,
          velocity: data.velocity || 0.85,
        };
      } else {
        // Enforce maximum event count ceiling to prevent unbounded memory growth
        if (target.notes.length < MAX_NOTES) {
          target.notes.push({
            step: currentStep,
            note: note,
            durationSteps: data.durationSteps || 2,
            velocity: data.velocity || 0.85,
          });
        }
      }
      this.notify('trackUpdated', { track: target.id, items: target.notes });
    }
  }

  // Manual Step Sequencer Grid toggling
  toggleDrumStep(drumType, stepIdx) {
    const idx = this.tracks.drums.findIndex((d) => d.step === stepIdx && d.type === drumType);
    if (idx !== -1) {
      this.tracks.drums.splice(idx, 1);
    } else {
      this.tracks.drums.push({
        step: stepIdx,
        type: drumType,
        note: 36,
        velocity: 0.85,
      });
    }
    this.notify('trackUpdated', { track: 'drums', items: this.tracks.drums });
  }

  hasDrumStep(drumType, stepIdx) {
    return this.tracks.drums.some((d) => d.step === stepIdx && d.type === drumType);
  }

  toggleTrackMute(trackId) {
    const track = this.getTrack(trackId);
    if (!track) return false;
    this.updateTrack(trackId, { mute: !track.mute });
    this.notify('muteState', { track: trackId, isMuted: track.mute });
    return track.mute;
  }

  // Toggle Piano Note on step grid
  togglePianoNote(stepIdx, note, durationSteps = 2, velocity = 0.85) {
    const idx = this.tracks.piano.findIndex((n) => n.step === stepIdx && n.note === note);
    if (idx !== -1) {
      this.tracks.piano.splice(idx, 1);
    } else {
      this.tracks.piano.push({
        step: stepIdx,
        note: note,
        durationSteps: durationSteps,
        velocity: velocity,
      });
      // Audition note immediately
      instrumentEngine.playNote(note, 0.25, velocity);
    }
    this.notify('trackUpdated', { track: 'piano', items: this.tracks.piano });
  }

  hasPianoNote(stepIdx, note) {
    return this.tracks.piano.some((n) => n.step === stepIdx && n.note === note);
  }

  quantizeTrack(trackId) {
    const track = this.getTrack(trackId);
    if (!track) return;
    // Snap to sixteenths inside the loop, and drop what then falls on the same spot
    const seen = new Set();
    track.notes = track.notes.filter((n) => {
      n.step = Math.max(0, Math.min(this.totalSteps - 1, Math.round(n.step)));
      const key = `${n.step}_${track.kind === 'drums' ? n.type : n.note}`;
      return seen.has(key) ? false : seen.add(key);
    });
    this.notify('trackUpdated', { track: trackId, items: track.notes });
  }

  exportProjectMidi(filename = `Dangling_Beats_Project_${this.bpm}BPM.mid`) {
    const midiBytes = buildProjectMidi(this.project);
    downloadMidiFile(midiBytes, filename);
  }

  clearTrack(trackId) {
    const track = this.getTrack(trackId);
    if (!track) return;
    track.notes = [];
    this.notify('trackUpdated', { track: trackId, items: [] });
  }

  clearAll() {
    this.project.tracks.forEach((t) => (t.notes = []));
    this.notify('trackUpdated', { track: 'all', items: [] });
  }
}

export const projectTransport = new ProjectTransport();
