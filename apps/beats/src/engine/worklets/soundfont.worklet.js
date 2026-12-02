/**
 * Plays one SoundFont preset (a prepared SF2 with PCM samples) for one track, on spessasynth_core.
 * Our own worklet rather than spessasynth_lib's because that one starts notes only at 128-sample
 * block edges; here they start on their exact sample.
 */
import { SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core';
import { NoteQueue } from './noteQueue.js';

const GAIN = 3.5; // the synth leaves room for 16 channels; this puts one preset level with the packs

class SoundFontProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions: o }) {
    super();
    this.queue = new NoteQueue(o.events);
    this.synth = new SpessaSynthProcessor(sampleRate, { eventsEnabled: false, effectsEnabled: false });
    this.synth.setSystemParameter('voiceCap', o.voices || 48);
    this.synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(o.bank), 'bank');
    this.synth.programChange(0, 0);
    this.idle = 0;
    this.alive = true;
    this.spare = [new Float32Array(128), new Float32Array(128)];
    this.port.onmessage = ({ data }) => {
      if (data[0] === 'dispose') this.alive = false;
      else this.queue.add(data);
    };
  }

  process(_inputs, [out]) {
    if (!this.alive) return false;
    const { queue, synth, spare } = this;
    if (this.idle > 1 && !queue.events.length) return true;
    const channels = [out];
    queue.run(currentTime, sampleRate, out[0].length, {
      on: (note, velocity) => synth.noteOn(0, note, Math.max(1, Math.min(127, Math.round(velocity * 127)))),
      off: (note) => synth.noteOff(0, note),
      render: (start, count) => {
        spare[0].fill(0);
        spare[1].fill(0);
        synth.process(spare[0], spare[1], start, count, channels);
      },
    });
    for (const ch of out) for (let i = 0; i < ch.length; i++) ch[i] *= GAIN;
    this.idle = synth.voiceCount ? 0 : this.idle + 1;
    return true;
  }
}

registerProcessor('dds-soundfont', SoundFontProcessor);
