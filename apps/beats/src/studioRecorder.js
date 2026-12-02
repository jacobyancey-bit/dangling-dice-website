/**
 * ============================================================================
 * Dangling Beats Studio™ — Real-Time Studio Stem & Take Recorder
 * Captures all audio produced across instruments, drum kits, slices, and synthesizers
 * and saves 16-bit WAV files at the browser's sample rate, ready for download
 * or immediate routing into the Sampler and Slice Chopper.
 * ============================================================================
 */

import { instrumentEngine } from './instrumentEngine.js';
import { audioBufferToWav } from './sampleChopper.js';

class StudioRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.isRecording = false;
    this.isStarting = false;
    this.takeNode = null; // AudioWorkletNode while recording
    this.workletReady = null;
    this.startTime = 0;
    this.timerInterval = null;
    this.elapsedSeconds = 0;
    this.lastTake = null;
    this.previewSource = null;
    this.isPlayingPreview = false;
    this.listeners = new Set();
  }

  onStateChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(event, data) {
    this.listeners.forEach((fn) => {
      try {
        fn(event, data);
      } catch (e) {
        console.error(e);
      }
    });
  }

  getRecordDestination() {
    const ctx = instrumentEngine.getAudioContext();
    if (!instrumentEngine.recordDestination) {
      instrumentEngine.recordDestination = ctx.createMediaStreamDestination();
      if (instrumentEngine.compressor) {
        instrumentEngine.compressor.connect(instrumentEngine.recordDestination);
      } else if (instrumentEngine.masterGain) {
        instrumentEngine.masterGain.connect(instrumentEngine.recordDestination);
      }
    }
    return instrumentEngine.recordDestination;
  }

  /**
   * Records the master bus sample for sample where AudioWorklet exists; otherwise through MediaRecorder,
   * whose codec is lossy.
   */
  async startRecording() {
    if (this.isRecording || this.isStarting) return;
    const ctx = instrumentEngine.getAudioContext();
    // Some browsers (older Safari, some embedded webviews) have no MediaRecorder or Web Audio
    if (!ctx || (!ctx.audioWorklet && typeof MediaRecorder === 'undefined')) {
      window.showToast?.("Recording isn't supported in this browser. Try a current Chrome, Edge, Firefox or Safari.", 'error');
      return;
    }

    this.isStarting = true;
    try {
      if (!(await this.startWorklet(ctx))) this.startMediaRecorder();
    } catch (err) {
      console.error(`[StudioRecorder] ${err?.name || 'Error'}: ${err?.message || err}`);
      window.showToast?.("Recording couldn't start in this browser.", 'error');
      return;
    } finally {
      this.isStarting = false;
    }

    this.elapsedSeconds = 0;
    this.isRecording = true;
    this.startTime = performance.now();

    this.timerInterval = setInterval(() => {
      this.elapsedSeconds = (performance.now() - this.startTime) / 1000;
      this.notify('timer', { elapsed: this.elapsedSeconds });
    }, 100);

    this.notify('start', { timestamp: this.startTime });
  }

  /** Loads the recorder worklet. Called ahead of time so that pressing record doesn't wait for it. */
  prepare() {
    const ctx = instrumentEngine.getAudioContext();
    if (!ctx?.audioWorklet) return Promise.reject(new Error('no AudioWorklet'));
    this.workletReady ||= ctx.audioWorklet.addModule(new URL('./takeRecorder.worklet.js', import.meta.url).href);
    return this.workletReady;
  }

  async startWorklet(ctx) {
    if (!ctx.audioWorklet) return false;
    try {
      await this.prepare();
    } catch (err) {
      this.workletReady = null;
      console.warn('[StudioRecorder] Falling back to MediaRecorder:', err?.message || err);
      return false;
    }

    const node = new AudioWorkletNode(ctx, 'take-recorder', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 2,
      channelCountMode: 'explicit',
    });
    const chunks = [];
    node.port.onmessage = ({ data }) => {
      if (!data.done) {
        chunks.push(data);
        return;
      }
      instrumentEngine.compressor.disconnect(node);
      node.disconnect();
      this.finishTake(this.joinChunks(ctx, chunks));
    };
    instrumentEngine.compressor.connect(node);
    node.connect(ctx.destination); // it outputs silence; being connected keeps it running
    this.takeNode = node;
    return true;
  }

  joinChunks(ctx, chunks) {
    const frames = chunks.reduce((n, ch) => n + ch.left.length, 0);
    if (frames === 0) return null;
    const buffer = ctx.createBuffer(2, frames, ctx.sampleRate);
    let at = 0;
    chunks.forEach(({ left, right }) => {
      buffer.copyToChannel(left, 0, at);
      buffer.copyToChannel(right, 1, at);
      at += left.length;
    });
    return buffer;
  }

  startMediaRecorder() {
    const dest = this.getRecordDestination();
    this.recordedChunks = [];

    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported?.(t));
    this.mediaRecorder = new MediaRecorder(dest.stream, mimeType ? { mimeType } : undefined);

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.recordedChunks.push(e.data);
      }
    };

    this.mediaRecorder.onstop = async () => {
      await this.processRecordedTake();
    };

    this.mediaRecorder.start(100);
  }

  stopRecording() {
    if (!this.isRecording) return;
    this.isRecording = false;
    clearInterval(this.timerInterval);
    this.timerInterval = null;

    if (this.takeNode) {
      this.takeNode.port.postMessage('stop');
      this.takeNode = null;
      return;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }

  toggleRecording() {
    if (this.isRecording) {
      this.stopRecording();
    } else {
      this.startRecording();
    }
  }

  async processRecordedTake() {
    if (this.recordedChunks.length === 0) return;
    const mime = (this.mediaRecorder && this.mediaRecorder.mimeType) || 'audio/webm';
    const blob = new Blob(this.recordedChunks, { type: mime });
    const arrayBuffer = await blob.arrayBuffer();

    const ctx = instrumentEngine.getAudioContext();
    let audioBuffer = null;
    try {
      audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    } catch (err) {
      console.warn('[StudioRecorder] Could not decode raw take arrayBuffer:', err);
      return;
    }

    this.finishTake(audioBuffer);
  }

  finishTake(audioBuffer) {
    if (!audioBuffer) return;
    const wavBlob = audioBufferToWav(audioBuffer);
    const inst = instrumentEngine.getInstrument();
    const cleanInstName = inst.name.replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_');
    const now = new Date();
    const timeStr = `${now.getHours()}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    const filename = `DanglingBeats_Take_${cleanInstName}_${timeStr}.wav`;

    this.lastTake = {
      audioBuffer,
      wavBlob,
      duration: Math.round(audioBuffer.duration * 100) / 100,
      filename,
      instName: inst.name,
      createdAt: now,
    };

    this.notify('take_ready', this.lastTake);
  }

  playTakePreview() {
    if (!this.lastTake || !this.lastTake.audioBuffer) return;
    this.stopTakePreview();

    const ctx = instrumentEngine.getAudioContext();
    if (ctx.state === 'suspended') ctx.resume();

    const source = ctx.createBufferSource();
    source.buffer = this.lastTake.audioBuffer;
    source.connect(instrumentEngine.masterGain || ctx.destination);
    source.onended = () => {
      this.isPlayingPreview = false;
      this.notify('preview_ended', null);
    };

    source.start(0);
    this.previewSource = source;
    this.isPlayingPreview = true;
    this.notify('preview_started', null);
  }

  stopTakePreview() {
    if (this.previewSource) {
      try {
        this.previewSource.stop();
        this.previewSource.disconnect();
      } catch (_) {}
      this.previewSource = null;
    }
    this.isPlayingPreview = false;
    this.notify('preview_ended', null);
  }

  downloadTake(customFilename = null) {
    if (!this.lastTake || !this.lastTake.wavBlob) return;
    const name = customFilename || this.lastTake.filename;
    const url = URL.createObjectURL(this.lastTake.wavBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}

export const studioRecorder = new StudioRecorder();

