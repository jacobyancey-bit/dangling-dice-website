/**
 * Loads instrument packs: the manifest, then samples on demand, starter tier first. Compressed files
 * are kept in the Cache API (their URLs are versioned, so they never go stale); decoded audio is held
 * in memory up to a cap, and the packs used longest ago are dropped first.
 */
import { validateManifest } from './zones.js';

export const PACK_CACHE = 'dds-packs-v1'; // not dds-beats-*: the service worker clears those
const CONCURRENCY = 6;
const RETRY_AFTER_MS = 60000;

// 60 ms of silence as Ogg Opus, to ask this browser whether it can decode it
const OPUS_PROBE = 'T2dnUwACAAAAAAAAAAAAAAAAAAAAAAIotXIBE09wdXNIZWFkAQE4AYC7AAAAAABPZ2dTAAAAAAAAAAAAAAAAAAABAAAASZW+VAEuT3B1c1RhZ3MGAAAAZmZtcGVnAQAAABQAAABlbmNvZGVyPUxhdmMgbGlib3B1c09nZ1MABHgMAAAAAAAAAAAAAAIAAAAU6RciBAcGBgYIC+Y7I6tgCAissw7GCAissw7GCAissw7G';

let opusSupport = null;

/** Whether this browser decodes Ogg Opus. Asked once, by decoding some. */
export function supportsOpus(ctx) {
  opusSupport ||= (async () => {
    try {
      const bytes = Uint8Array.from(atob(OPUS_PROBE), (c) => c.charCodeAt(0));
      return (await ctx.decodeAudioData(bytes.buffer)).length > 0;
    } catch {
      return false;
    }
  })();
  return opusSupport;
}

/** Phones and tablets get a smaller cap: decoded audio is far bigger than its files. */
export function memoryCapBytes(nav = globalThis.navigator) {
  const touch = /iPhone|iPad|iPod|Android/i.test(nav?.userAgent || '') || (nav?.maxTouchPoints > 1 && /Mac/.test(nav?.platform || ''));
  return (touch ? 128 : 512) * 1024 * 1024;
}

/**
 * AAC files start with 1024 samples of encoder delay. Some decoders remove it and some don't; a buffer
 * at least that much longer than the recording still has it.
 */
export function paddingOf(buffer, seconds, codec) {
  const delay = 1024 / 48000;
  return codec === 'aac' && buffer.duration - seconds >= delay - 0.0005 ? delay : 0;
}

const bytesOf = (buf) => buf.length * buf.numberOfChannels * 4;

export async function cachedFetch(url) {
  // Cache API is missing on plain-http pages and can refuse writes; playing never depends on it
  const cache = await globalThis.caches?.open(PACK_CACHE).catch(() => null);
  const hit = await cache?.match(url).catch(() => null);
  if (hit) return hit;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const type = res.headers.get('content-type') || '';
  if (/html/i.test(type)) throw new Error(`${type} for ${url}`);
  if (cache) cache.put(url, res.clone()).catch(() => {});
  return res;
}

/** One pack: its manifest and whichever samples have been decoded. */
export class Pack {
  constructor(url, manifest, set, store) {
    this.url = url;
    this.manifest = manifest;
    this.set = set;
    this.store = store;
    this.buffers = new Map(); // sample id -> AudioBuffer
    this.pending = new Map(); // sample id -> Promise
    this.retryAt = new Map();
    this.usedAt = 0;
    this.listeners = new Set();
  }

  sampleUrl(id) {
    return new URL(`${this.set.dir}/${id}.${this.set.ext}`, this.url).href;
  }

  /** Seconds of codec padding at the start of a sample, to skip. */
  offset(id) {
    return paddingOf(this.buffers.get(id), this.manifest.samples[id].seconds, this.set.codec);
  }

  /** Loop points in seconds, or null. They move with the padding. */
  loop(id) {
    const loop = this.manifest.samples[id].loop;
    return loop ? loop.map((t) => t + this.offset(id)) : null;
  }

  get(id) {
    return this.buffers.get(id) || null;
  }

  async load(id) {
    if (this.buffers.has(id)) return this.buffers.get(id);
    if (this.pending.has(id)) return this.pending.get(id);
    if (Date.now() < (this.retryAt.get(id) || 0)) return null;
    const job = this.store.enqueue(async () => {
      try {
        const res = await cachedFetch(this.sampleUrl(id));
        const buf = await this.store.ctx().decodeAudioData(await res.arrayBuffer());
        this.buffers.set(id, buf);
        this.store.grew(bytesOf(buf), this);
        return buf;
      } catch (e) {
        console.warn('[packs]', e.message);
        this.retryAt.set(id, Date.now() + RETRY_AFTER_MS);
        return null;
      } finally {
        this.pending.delete(id);
        this.notify();
      }
    });
    this.pending.set(id, job);
    return job;
  }

  /** Loads every sample of the tiers up to `tier`. Resolves once they're decoded (or failed). */
  async loadTier(tier) {
    const ids = this.idsUpTo(tier);
    await Promise.all(ids.map((id) => this.load(id)));
  }

  idsUpTo(tier) {
    const ids = new Set();
    for (const z of this.manifest.zones) if ((z.tier || 0) <= tier) z.samples.forEach((id) => ids.add(id));
    return [...ids];
  }

  /** Decoded size in bytes of the samples `tier` adds (stereo floats at the context's rate). */
  tierBytes(tier) {
    const rate = this.store.ctx()?.sampleRate || 48000;
    return this.idsUpTo(tier).filter((id) => !this.buffers.has(id)).reduce((s, id) => s + this.manifest.samples[id].seconds * rate * 8, 0);
  }

  get tiers() {
    return Math.max(...this.manifest.zones.map((z) => z.tier || 0));
  }

  /** { loaded, total } samples. */
  progress() {
    return { loaded: this.buffers.size, total: Object.keys(this.manifest.samples).length };
  }

  notify() {
    this.listeners.forEach((fn) => fn(this.progress()));
  }

  drop() {
    this.buffers.clear();
    this.notify();
  }
}

export class PackStore {
  /** getContext: () => AudioContext */
  constructor(getContext, { capBytes = memoryCapBytes() } = {}) {
    this.ctx = getContext;
    this.capBytes = capBytes;
    this.bytes = 0;
    this.packs = new Map(); // url -> Promise<Pack>
    this.queue = [];
    this.active = 0;
  }

  open(manifestUrl) {
    if (!this.packs.has(manifestUrl)) {
      const job = (async () => {
        const res = await cachedFetch(manifestUrl);
        const manifest = validateManifest(await res.json());
        const opus = await supportsOpus(this.ctx());
        const set = manifest.sets.find((s) => s.codec === (opus ? 'opus' : 'aac')) || manifest.sets[0];
        return new Pack(manifestUrl, manifest, set, this);
      })();
      this.packs.set(manifestUrl, job);
      job.catch(() => setTimeout(() => this.packs.delete(manifestUrl), RETRY_AFTER_MS));
    }
    return this.packs.get(manifestUrl);
  }

  enqueue(task) {
    return new Promise((resolve, reject) => {
      this.queue.push(() => task().then(resolve, reject));
      this.pump();
    });
  }

  pump() {
    while (this.active < CONCURRENCY && this.queue.length) {
      this.active++;
      this.queue.shift()().finally(() => {
        this.active--;
        this.pump();
      });
    }
  }

  /** Over the cap: drop whole packs, the longest unused first, never the one that just grew. */
  async grew(bytes, pack) {
    this.bytes += bytes;
    if (this.bytes <= this.capBytes) return;
    const open = (await Promise.allSettled(this.packs.values())).filter((r) => r.status === 'fulfilled').map((r) => r.value);
    open.sort((a, b) => a.usedAt - b.usedAt);
    for (const p of open) {
      if (this.bytes <= this.capBytes) return;
      if (p === pack) continue;
      for (const buf of p.buffers.values()) this.bytes -= bytesOf(buf);
      p.drop();
    }
  }

  /** Whether that many more bytes of decoded audio fit under the cap. */
  hasRoom(bytes) {
    return this.bytes + bytes <= this.capBytes;
  }
}
