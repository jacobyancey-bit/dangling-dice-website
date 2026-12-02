/**
 * Pure lookups on a pack manifest: which samples play for a key and a velocity. No Web Audio, so it is
 * tested in Node (apps/api/tests/beatsEngine.test.js).
 *
 * Manifest (built by scripts/build-instruments.mjs, served from R2):
 *   format 'dds-pack', version 1, id, name, licence, credit, source
 *   sets      [{ codec: 'opus' | 'aac', dir, ext }]   one folder of the same samples per codec
 *   envelope  { attack, release }                     seconds
 *   xfade     velocity units over which neighbouring layers blend (0 = hard switch)
 *   dynamics  how much velocity changes the gain: 0 (not at all) to 1
 *   samples   { id: { bytes, seconds, loop?: [start, end] } }   seconds at 48 kHz
 *   zones     [{ lo, hi, root, vlo, vhi, samples: [id, ...], gain?, cents?, tier?, trigger?, choke? }]
 *             several ids are round robins; trigger 'release' plays when the key comes up;
 *             tier 0 loads first; choke is the number of a group that silences itself (hi-hats)
 *   drums     { soundKey: key }                        drum packs only
 */

const isNote = (n) => Number.isInteger(n) && n >= 0 && n <= 127;

/** Throws with the reason when a manifest can't be used. Returns it otherwise. */
export function validateManifest(m) {
  const fail = (why) => { throw new Error(`Bad pack manifest${m?.id ? ` (${m.id})` : ''}: ${why}`); };
  if (m?.format !== 'dds-pack' || m.version !== 1) fail('not a dds-pack version 1');
  if (!/^[a-z0-9-]+$/.test(m.id || '')) fail('id');
  if (!m.licence || !m.source) fail('licence and source are required');
  if (!Array.isArray(m.sets) || m.sets.length === 0) fail('sets');
  if (!Array.isArray(m.zones) || m.zones.length === 0) fail('zones');
  for (const z of m.zones) {
    if (!isNote(z.lo) || !isNote(z.hi) || !isNote(z.root) || z.lo > z.hi) fail(`keys ${z.lo}-${z.hi}`);
    if (!isNote(z.vlo) || !isNote(z.vhi) || z.vlo > z.vhi) fail(`velocities ${z.vlo}-${z.vhi}`);
    if (!Array.isArray(z.samples) || z.samples.length === 0) fail('a zone has no samples');
    for (const id of z.samples) if (!m.samples?.[id]) fail(`unknown sample ${id}`);
  }
  return m;
}

/**
 * The manifest without the layers past `maxTier`, and without samples nothing uses any more. The layers
 * left at either end also play the velocities beyond them (selectLayers).
 */
export function upToTier(manifest, maxTier) {
  const zones = manifest.zones.filter((z) => (z.tier || 0) <= maxTier);
  if (zones.length === 0 || zones.length === manifest.zones.length) return manifest;
  const used = new Set(zones.flatMap((z) => z.samples));
  return { ...manifest, zones, samples: Object.fromEntries(Object.entries(manifest.samples).filter(([id]) => used.has(id))) };
}

const triggerOf = (z) => z.trigger || 'attack';

/** The zones covering a key, quietest layer first. */
export function layersFor(manifest, midi, trigger = 'attack') {
  return manifest.zones
    .filter((z) => triggerOf(z) === trigger && midi >= z.lo && midi <= z.hi)
    .sort((a, b) => a.vlo - b.vlo);
}

/**
 * The layers that sound at a velocity (1-127) with their gains. Within xfade/2 of a boundary two
 * neighbours blend at equal power; elsewhere one layer plays at gain 1.
 */
export function selectLayers(manifest, midi, velocity, trigger = 'attack') {
  const layers = layersFor(manifest, midi, trigger);
  if (layers.length === 0) return [];
  const v = Math.max(1, Math.min(127, velocity));
  const half = (manifest.xfade || 0) / 2;
  for (let i = 0; half > 0 && i < layers.length - 1; i++) {
    const edge = layers[i + 1].vlo;
    if (Math.abs(v - edge) >= half) continue;
    const x = (v - (edge - half)) / (2 * half);
    return [
      { zone: layers[i], gain: Math.cos((x * Math.PI) / 2) },
      { zone: layers[i + 1], gain: Math.sin((x * Math.PI) / 2) },
    ];
  }
  const hit = layers.find((z) => v >= z.vlo && v <= z.vhi) || (v < layers[0].vlo ? layers[0] : layers[layers.length - 1]);
  return [{ zone: hit, gain: 1 }];
}

/** Steps through each zone's round robins so the same recording never plays twice running. */
export class RoundRobin {
  constructor() {
    this.next = new Map(); // zone -> index
  }

  /** `ready(id)` skips recordings that haven't loaded; null when none has. */
  pick(zone, ready = () => true) {
    const n = zone.samples.length;
    const start = this.next.get(zone) || 0;
    for (let i = 0; i < n; i++) {
      const at = (start + i) % n;
      if (ready(zone.samples[at])) {
        this.next.set(zone, (at + 1) % n);
        return zone.samples[at];
      }
    }
    return null;
  }
}

/** Playback rate that brings a recording of `root` to `midi`. */
export const rateFor = (midi, root, cents = 0) => 2 ** ((midi - root + cents / 100) / 12);

/** Gain for a velocity (0-1) given how strongly the pack responds to it. */
export const velocityGain = (velocity, dynamics = 0.6) => (1 - dynamics) + dynamics * velocity;
