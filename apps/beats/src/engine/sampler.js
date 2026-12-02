/**
 * Plays a pack: picks layers, round robins and release samples for a note. It returns what to start;
 * InstrumentVoice owns the Web Audio nodes, the envelope, the pedal and glides.
 */
import { RoundRobin, layersFor, rateFor, selectLayers } from './zones.js';

// Nearest loaded key to borrow from while the right one is still downloading, in semitones
const BORROW = 12;

export class PackSampler {
  constructor(pack) {
    this.pack = pack;
    this.rr = new RoundRobin();
  }

  /**
   * What sounds for a note: [{ buffer, rate, gain, offset, loop, root, choke }], or null when nothing near
   * enough has loaded. Whatever is missing is requested for next time.
   */
  select(midi, velocity, trigger = 'attack') {
    const { pack } = this;
    pack.usedAt = performance.now();
    if (trigger === 'attack') pack.played(midi);
    const ready = (id) => !!pack.get(id);
    const layers = selectLayers(pack.manifest, midi, Math.round(velocity * 127), trigger);
    const out = [];
    for (const { zone, gain } of layers) {
      zone.samples.forEach((id) => { if (!ready(id)) pack.want(id); });
      const id = this.rr.pick(zone, ready);
      if (id) out.push(this.part(zone, id, midi, gain));
    }
    if (out.length === layers.length) return out.length ? out : null;
    if (out.length) return out.map((p) => ({ ...p, gain: 1 })); // one side of a crossfade: play it in full
    if (trigger !== 'attack') return null;

    const near = this.nearest(midi, velocity * 127, ready);
    return near ? [this.part(near.zone, near.id, midi, 1)] : null;
  }

  part(zone, id, midi, gain) {
    return {
      buffer: this.pack.get(id),
      offset: this.pack.offset(id),
      loop: this.pack.loop(id),
      rate: rateFor(midi, zone.root, zone.cents || 0),
      root: zone.root - (zone.cents || 0) / 100,
      gain: gain * (zone.gain ?? 1),
      choke: zone.choke || 0,
    };
  }

  /** The loaded zone closest in key, then in velocity. */
  nearest(midi, velocity, ready) {
    let best = null;
    for (const zone of this.pack.manifest.zones) {
      if ((zone.trigger || 'attack') !== 'attack') continue;
      const dk = Math.abs(zone.root - midi);
      if (dk > BORROW) continue;
      const score = dk * 200 + Math.abs((zone.vlo + zone.vhi) / 2 - velocity);
      if (best && score >= best.score) continue;
      const id = zone.samples.find(ready);
      if (id) best = { zone, id, score };
    }
    return best;
  }

  hasRelease(midi) {
    return layersFor(this.pack.manifest, midi, 'release').length > 0;
  }
}
