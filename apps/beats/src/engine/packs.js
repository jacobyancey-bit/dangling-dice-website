/**
 * Which packs exist and which instruments use them. Packs live on R2 under versioned paths: publish a
 * changed pack as v2, never over v1.
 */
import { PackStore, wantsLite } from './loader.js';
import { PackSampler } from './sampler.js';

export const PACK_HOST = 'https://sounds.dangling-dice-studios.com';

/** Instrument id -> pack folder on PACK_HOST. */
export const PACKS = {
  grand_piano: 'salamander/v1',
  upright_piano: 'knight-upright/v1',
  wurlitzer_200a: 'fm-piano/v1',
  harpsichord: 'harpsichord/v1',
  church_organ: 'pipe-organ/v1',
  concert_harp: 'concert-harp/v1',
  vibraphone: 'vibraphone/v1',
  marimba: 'marimba/v1',
  glockenspiel: 'glockenspiel/v1',
  thumb_piano: 'thumb-piano/v1',
  tenor_sax: 'tenor-sax/v1',
  violins: 'violins/v1',
  violas: 'violas/v1',
  cellos: 'cellos/v1',
  contrabass: 'contrabass/v1',
  flute: 'flute/v1',
  clarinet: 'clarinet/v1',
  oboe: 'oboe/v1',
  bassoon: 'bassoon/v1',
  french_horn: 'french-horn/v1',
  trumpet: 'trumpet/v1',
  trombone: 'trombone/v1',
  tuba: 'tuba/v1',
};

/** Smaller packs of the same instrument, for phones and Save-Data. The others just load fewer layers. */
export const LITE = { 'salamander/v1': 'salamander-lite/v1' };

/** Drum sounds that packs play. Listed here so that only playing one of them loads the pack. */
export const DRUM_PACKS = {
  'acoustic-drums/v1': [
    'snare_acoustic', 'snare_rim', 'sidestick', 'clap_acoustic', 'hat_closed', 'hat_pedal', 'hat_open', 'tom_high', 'tom_mid',
    'tom_floor', 'crash_acoustic', 'ride_acoustic', 'ride_bell', 'cowbell_real', 'tambourine',
  ],
  'percussion/v1': [
    'conga_low', 'conga_high', 'conga_mute', 'bongo_low', 'bongo_high', 'guiro_short', 'guiro_long', 'maracas', 'agogo_low',
    'agogo_high', 'latin_clave', 'woodblock',
  ],
};
const DRUM_FOLDER = new Map(Object.entries(DRUM_PACKS).flatMap(([folder, sounds]) => sounds.map((s) => [s, folder])));

class PackManager {
  constructor() {
    this.getContext = () => null;
    this.getRange = () => null; // folder -> [lowest, highest] key the project plays on it
    this.lite = wantsLite();
    this.host = PACK_HOST;
    this.samplers = new Map(); // folder -> PackSampler, once the manifest has loaded
    this.states = new Map(); // folder -> { status: 'loading' | 'ready' | 'failed', loaded, total }
    this.listeners = new Set();
    this.store = null;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  set(folder, state) {
    this.states.set(folder, state);
    this.listeners.forEach((fn) => fn(folder, state));
  }

  folderFor(instId) {
    const folder = PACKS[instId] || null;
    return (this.lite && LITE[folder]) || folder;
  }

  drumFolder(soundKey) {
    return DRUM_FOLDER.get(soundKey) || null;
  }

  /** True while a pack instrument's first samples are on their way: nothing else is fetched for it. */
  isLoading(instId) {
    return this.state(instId)?.status === 'loading';
  }

  state(instId) {
    return this.states.get(this.folderFor(instId)) || null;
  }

  /** Starts loading a pack folder: the starter tier, then the rest while memory allows. */
  async load(folder) {
    const s = this.states.get(folder);
    if (s && (s.status !== 'failed' || Date.now() < s.retryAt)) return;
    if (!this.getContext()) return;
    this.store ||= new PackStore(this.getContext, { lite: this.lite });
    this.set(folder, { status: 'loading', loaded: 0, total: 0 });
    try {
      const pack = await this.store.open(`${this.host}/packs/${folder}/manifest.json`);
      this.samplers.set(folder, new PackSampler(pack));
      pack.range = this.getRange(folder);
      const first = pack.idsUpTo(0).length;
      pack.listeners.add(({ loaded, total }) => {
        // Counts failures as done: whatever did load can play
        this.set(folder, { status: loaded >= first ? 'ready' : 'loading', loaded, total, more: pack.pending.size });
      });
      for (let tier = 0; tier <= pack.tiers && (tier === 0 || this.store.hasRoom(pack.tierBytes(tier))); tier++) await pack.loadTier(tier);
      const { loaded, total } = pack.progress();
      if (loaded === 0) throw new Error('no samples loaded');
      this.set(folder, { status: 'ready', loaded, total });
    } catch (e) {
      console.warn(`[packs] ${folder}: ${e.message}`);
      this.samplers.delete(folder);
      this.set(folder, { status: 'failed', loaded: 0, total: 0, retryAt: Date.now() + 60000 });
    }
  }

  /** The sampler for an instrument, or null until its manifest is here (loading starts now). */
  samplerFor(instId) {
    const folder = this.folderFor(instId);
    if (!folder) return null;
    this.load(folder);
    return this.samplers.get(folder) || null;
  }

  drumSamplerFor(soundKey) {
    const folder = DRUM_FOLDER.get(soundKey);
    if (!folder) return null;
    this.load(folder);
    return this.samplers.get(folder) || null;
  }
}

export const packs = new PackManager();
