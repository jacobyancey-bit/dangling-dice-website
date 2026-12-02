// Captures the master bus as raw samples, so a take is the exact audio and not a decoded codec stream.
// Loaded by studioRecorder.js with audioWorklet.addModule; must stay self-contained.
const BATCH = 4096; // frames per message

class TakeRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.recording = true;
    this.buffers = [new Float32Array(BATCH), new Float32Array(BATCH)];
    this.filled = 0;
    this.port.onmessage = () => {
      this.flush();
      this.recording = false;
      this.port.postMessage({ done: true });
    };
  }

  flush() {
    if (this.filled === 0) return;
    const [left, right] = this.buffers.map((b) => b.slice(0, this.filled));
    this.port.postMessage({ left, right }, [left.buffer, right.buffer]);
    this.filled = 0;
  }

  process([input]) {
    if (!this.recording) return false;
    // No connected input means silence, which still takes time
    const frames = input[0]?.length || 128;
    if (this.filled + frames > BATCH) this.flush();
    if (input[0]) {
      this.buffers[0].set(input[0], this.filled);
      this.buffers[1].set(input[1] || input[0], this.filled);
    } else {
      this.buffers.forEach((b) => b.fill(0, this.filled, this.filled + frames));
    }
    this.filled += frames;
    return true;
  }
}

registerProcessor('take-recorder', TakeRecorder);
