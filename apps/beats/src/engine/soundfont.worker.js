/** Reads SoundFonts away from the page: lists presets, cuts one out, and unpacks its samples. */
import { BasicSoundBank, SoundBankLoader } from 'spessasynth_core';

const jobs = {
  list: (bank) => bank.presets.map((p, index) => ({ index, name: p.name, drum: p.isDrum, program: p.program, bank: p.bankMSB })),

  /** One preset as its own file, samples as they came. */
  extract(bank, { index }) {
    const one = new BasicSoundBank('sf2');
    one.soundBankInfo = { ...bank.soundBankInfo };
    one.addCompletePresets([bank.presets[index]]);
    return one.writeSF2();
  },

  /** A single-preset file as PCM at bank 0, program 0, ready for the worklet. */
  async prepare(bank) {
    await bank.setSampleFormat({ format: 'pcm' });
    const p = bank.presets[0];
    Object.assign(p, { isGMGSDrum: false, bankMSB: 0, bankLSB: 0, program: 0 });
    return bank.writeSF2();
  },
};

self.onmessage = async ({ data: { id, job, buffer, args } }) => {
  try {
    await BasicSoundBank.ready;
    const result = await jobs[job](SoundBankLoader.fromArrayBuffer(buffer), args);
    self.postMessage({ id, result }, result instanceof ArrayBuffer ? [result] : []);
  } catch (e) {
    self.postMessage({ id, error: String(e?.message || e) });
  }
};
