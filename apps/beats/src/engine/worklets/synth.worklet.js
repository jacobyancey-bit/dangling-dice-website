/** Plays one modelled instrument (synthDsp.js) for one track, with notes on their exact sample. */
import { NoteQueue } from './noteQueue.js';
import { PRESETS } from './synthDsp.js';

class SynthProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions: o }) {
    super();
    this.queue = new NoteQueue(o.events);
    this.synth = PRESETS[o.preset][1](sampleRate);
    this.alive = true;
    this.port.onmessage = ({ data }) => {
      if (data[0] === 'dispose') this.alive = false;
      else this.queue.add(data);
    };
  }

  process(_inputs, [[left, right]]) {
    if (!this.alive) return false;
    if (!this.synth.active && !this.queue.events.length) return true;
    this.queue.run(currentTime, sampleRate, left.length, {
      on: (note, velocity) => this.synth.noteOn(note, velocity),
      off: (note) => this.synth.noteOff(note),
      render: (start, count) => this.synth.render(left, right, start, count),
    });
    return true;
  }
}

registerProcessor('dds-synth', SynthProcessor);
