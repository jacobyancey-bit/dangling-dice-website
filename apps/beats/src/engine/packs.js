/**
 * Which packs exist and which instruments use them. Packs live on R2 under versioned paths: publish a
 * changed pack as v2, never over v1.
 */
import { PackStore } from './loader.js';
import { PackSampler } from './sampler.js';

export const PACK_HOST = 'https://sounds.dangling-dice-studios.com';

/** Instrument id -> pack folder on PACK_HOST. */
export const PACKS = {};

/** Drum kit id -> pack folder on PACK_HOST. */
export const DRUM_PACKS = {};

class PackManager {
  constructor() {
    this.getContext = () => null;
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
    return PACKS[instId] || null;
  }

  state(instId) {
    return this.states.get(this.folderFor(instId)) || null;
  }

  /** Starts loading a pack folder: the starter tier, then the rest while memory allows. */
  async load(folder) {
    const s = this.states.get(folder);
    if (s && (s.status !== 'failed' || Date.now() < s.retryAt)) return;
    if (!this.getContext()) return;
    this.store ||= new PackStore(this.getContext);
    this.set(folder, { status: 'loading', loaded: 0, total: 0 });
    try {
      const pack = await this.store.open(`${this.host}/packs/${folder}/manifest.json`);
      this.samplers.set(folder, new PackSampler(pack));
      const first = pack.idsUpTo(0).length;
      pack.listeners.add(({ loaded, total }) => {
        this.set(folder, { status: loaded >= first ? 'ready' : 'loading', loaded, total });
      });
      for (let tier = 0; tier <= pack.tiers && (tier === 0 || this.store.hasRoom()); tier++) await pack.loadTier(tier);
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

  drumSamplerFor(kitId) {
    const folder = DRUM_PACKS[kitId];
    if (!folder) return null;
    this.load(folder);
    return this.samplers.get(folder) || null;
  }
}

export const packs = new PackManager();
