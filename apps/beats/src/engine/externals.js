/**
 * Instruments that run in an audio worklet: SoundFont presets (gm:..., sf:...) and modelled synths
 * (syn:...). Each track that uses one gets its own node. The code behind them loads on first use.
 *
 * A provider is { info(id) -> { name }, load(id, ctx) -> { processor, options } }.
 */
const PROVIDERS = {
  gm: () => import('./soundfont.js'),
  sf: () => import('./soundfont.js'),
  syn: () => import('./synths.js'),
};
const PREFIX = /^([a-z]+):[\w-]{1,60}$/;
let noteId = 1;

class Externals {
  constructor() {
    this.modules = new Map(); // prefix -> provider module, once loaded
    this.states = new Map(); // id -> 'loading' | 'ready' | 'failed'
    this.listeners = new Set();
    this.retryAt = new Map();
    this.jobs = new Map(); // id -> Promise<{ processor, options }>
  }

  is(id) {
    const m = PREFIX.exec(id || '');
    return !!m && m[1] in PROVIDERS;
  }

  /** What the rest of the app shows for the instrument. Its name is known once its code has loaded. */
  info(id) {
    const name = this.modules.get(PREFIX.exec(id)[1])?.info(id)?.name;
    // Names can come from a visitor's own file and are put into markup
    return { id, name: (name || 'Instrument').replace(/[<>&"'`]/g, ''), category: 'external', icon: '', desc: '', defaultDuration: 1.5 };
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  set(id, state) {
    this.states.set(id, state);
    this.listeners.forEach((fn) => fn(id, state));
  }

  /** The instrument's processor and options for any context (an offline render's, say). */
  async prepare(id, ctx) {
    const prefix = PREFIX.exec(id)[1];
    this.modules.set(prefix, await PROVIDERS[prefix]());
    return this.modules.get(prefix).load(id, ctx);
  }

  /** Loads what the instrument needs. A failure can be retried by asking again a little later. */
  load(id, ctx) {
    if (!ctx?.audioWorklet) return Promise.reject(new Error('this browser has no AudioWorklet'));
    if (!this.jobs.has(id)) {
      if (Date.now() < this.retryAt.get(id)) return Promise.reject(new Error('failed a moment ago'));
      this.set(id, 'loading');
      const job = this.prepare(id, ctx);
      this.jobs.set(id, job);
      job.then(() => this.set(id, 'ready'), (e) => {
        console.warn(`[instruments] ${id}: ${e.message}`);
        this.jobs.delete(id);
        this.retryAt.set(id, Date.now() + 15000);
        this.set(id, 'failed');
      });
    }
    return this.jobs.get(id);
  }

  /** The target's node for this instrument, or null while it loads (or if it can't). */
  node(target, id, ctx, output) {
    if (target.external?.id === id) return target.external.node;
    this.drop(target);
    const slot = { id, node: null };
    target.external = slot;
    this.load(id, ctx).then(({ processor, options }) => {
      if (target.external !== slot || target.disposed) return;
      slot.node = new AudioWorkletNode(ctx, processor, { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: options });
      slot.node.connect(output);
    }).catch(() => {
      if (target.external === slot) target.external = null;
    });
    return null;
  }

  drop(target) {
    const node = target.external?.node;
    target.external = null;
    if (!node) return;
    node.port.postMessage(['dispose']);
    node.disconnect();
  }
}

export const externals = new Externals();

/** One note on a worklet instrument, with the same methods as InstrumentVoice. */
export class ExternalVoice {
  constructor(engine, node, midiNote, velocity, startTime) {
    Object.assign(this, { engine, node, midiNote, velocity, startTime, isReleased: false, keyHeld: true, sustainedByPedal: false });
    this.ctx = engine.ctx;
    this.id = noteId++;
    node.port.postMessage(['on', startTime, midiNote, Math.max(0.01, Math.min(1, velocity)), this.id]);
  }

  release(_time = null, when = this.ctx.currentTime) {
    this.keyHeld = false;
    if (this.isReleased) return;
    if (this.engine.settings.sustainPedal) this.sustainedByPedal = true;
    else this.performRelease(null, when);
  }

  /** Never sounds: for a note scheduled ahead. */
  cancel() {
    this.isReleased = true;
    this.node.port.postMessage(['cancel', 0, this.midiNote, this.id]);
    this.engine.removeActiveVoice(this.midiNote, this);
  }

  performRelease(_time = null, when = this.ctx.currentTime) {
    if (this.isReleased) return;
    this.isReleased = true;
    const at = Math.max(when, this.ctx.currentTime);
    this.node.port.postMessage(['off', at, this.midiNote, this.id]);
    setTimeout(() => this.engine.removeActiveVoice(this.midiNote, this), (at - this.ctx.currentTime) * 1000 + 50);
  }

  /** Mono legato: these instruments start the new note as the old one ends, without a slide. */
  glideTo(midiNote, _glide, when = this.ctx.currentTime) {
    const at = Math.max(when, this.ctx.currentTime);
    this.node.port.postMessage(['off', at, this.midiNote, this.id]);
    this.midiNote = midiNote;
    this.id = noteId++;
    this.node.port.postMessage(['on', at, midiNote, this.velocity, this.id]);
  }
}
