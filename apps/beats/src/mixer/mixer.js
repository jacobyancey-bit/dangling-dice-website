/**
 * The mixer graph for one audio context (live or offline):
 *   track input -> inserts -> pan -> fader -> master
 *                                        \-> reverb and delay sends -> master
 * `sync(project)` brings it in line with the project; it only rebuilds what changed.
 */
import { EFFECTS, effectParams } from './effects.js';
import { isAudible } from '../project/model.js';
import { automationValue } from '../project/timeline.js';

/** Stereo impulse response: decaying noise, the same every time for a given length. */
export function makeImpulse(ctx, seconds) {
  const n = Math.max(1, Math.round(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let seed = 12345 + ch * 6789;
    let low = 0;
    let energy = 0;
    for (let i = 0; i < n; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = i / n;
      // Highs die away first, as they do in a room
      const soft = 0.15 + 0.75 * x;
      low += (1 - soft) * (seed / 2147483648 - 1 - low);
      d[i] = low * Math.exp(-6.9 * x) * Math.min(1, i / (0.004 * ctx.sampleRate));
      energy += d[i] * d[i];
    }
    const scale = 1 / Math.sqrt(energy);
    for (let i = 0; i < n; i++) d[i] *= scale;
  }
  return buf;
}

class Strip {
  constructor(mixer) {
    const { ctx } = mixer;
    this.mixer = mixer;
    this.input = ctx.createGain();
    // Mono sources are treated as stereo, so a centred pan leaves the level alone
    this.input.channelCount = 2;
    this.input.channelCountMode = 'explicit';
    this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    this.fader = ctx.createGain();
    this.reverb = ctx.createGain();
    this.delay = ctx.createGain();
    this.inserts = []; // { key, fx, node }
    this.insertKey = null;
    (this.pan || this.fader).connect(this.pan ? this.fader : mixer.output);
    if (this.pan) this.fader.connect(mixer.output);
    this.fader.connect(this.reverb).connect(mixer.reverbIn);
    this.fader.connect(this.delay).connect(mixer.delayIn);
    this.reverb.gain.value = 0;
    this.delay.gain.value = 0;
    this.fresh = true;
  }

  /** Rewires the inserts only when the chain itself changed, not for a knob move. */
  chain(inserts) {
    const active = inserts.filter((e) => !e.bypass);
    const key = active.map((e) => `${e.id}:${e.type}`).join('|');
    if (key === this.insertKey) return active;
    this.insertKey = key;
    const old = new Map(this.inserts.map((x) => [x.key, x]));
    this.input.disconnect();
    this.inserts.forEach(({ node }) => node.output.disconnect());
    this.inserts = active.map((e) => {
      const k = `${e.id}:${e.type}`;
      const kept = old.get(k);
      old.delete(k);
      return kept || { key: k, node: EFFECTS[e.type].build(this.mixer.ctx), fresh: true };
    });
    old.forEach(({ node }) => node.dispose?.());
    let from = this.input;
    for (const { node } of this.inserts) {
      from.connect(node.input);
      from = node.output;
    }
    from.connect(this.pan || this.fader);
    return active;
  }

  sync(track, audible, t) {
    const set = (param, value) => {
      if (this.fresh) param.value = value;
      else param.setTargetAtTime(value, t, 0.01);
    };
    // While it plays, automation owns what it draws on
    const drawn = new Set(this.mixer.playing ? track.automation.filter((a) => a.points.length).map((a) => a.target) : []);
    this.chain(track.inserts).forEach((e, i) => {
      const { node } = this.inserts[i];
      const params = effectParams(e);
      for (const name of Object.keys(node.params || {})) if (drawn.has(`fx:${e.id}:${name}`)) params[name] = node.params[name].value;
      node.set(params, t);
    });
    if (!drawn.has('volume') || !audible) set(this.fader.gain, audible ? track.volume : 0);
    if (this.pan && !drawn.has('pan')) set(this.pan.pan, track.pan);
    if (!drawn.has('reverb')) set(this.reverb.gain, track.sends.reverb);
    if (!drawn.has('delay')) set(this.delay.gain, track.sends.delay);
    this.fresh = false;
  }

  /** The parameter an automation target names: volume, pan, reverb, delay, or fx:<insert id>:<setting>. */
  param(target) {
    const [kind, id, name] = target.split(':');
    if (kind === 'fx') return this.inserts.find((x) => x.key.startsWith(`${id}:`))?.node.params?.[name] || null;
    return { volume: this.fader.gain, pan: this.pan?.pan, reverb: this.reverb.gain, delay: this.delay.gain }[target] || null;
  }

  dispose() {
    this.inserts.forEach(({ node }) => node.dispose?.());
    for (const n of [this.input, this.pan, this.fader, this.reverb, this.delay]) n?.disconnect();
  }
}

export class Mixer {
  /** output: where the mix goes (the master bus). */
  constructor(ctx, output) {
    this.ctx = ctx;
    this.output = output;
    this.playing = false;
    this.strips = new Map(); // track id -> Strip

    this.reverbIn = ctx.createGain();
    this.reverb = ctx.createConvolver();
    this.reverb.normalize = false;
    this.reverbOut = ctx.createGain();
    this.reverbIn.connect(this.reverb).connect(this.reverbOut).connect(output);
    this.reverbSeconds = 0;

    this.delayIn = ctx.createGain();
    this.delay = ctx.createDelay(4);
    this.feedback = ctx.createGain();
    this.damp = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' });
    this.damp.frequency.value = 4500;
    this.delayOut = ctx.createGain();
    this.delayIn.connect(this.delay).connect(this.damp).connect(this.delayOut).connect(output);
    this.damp.connect(this.feedback).connect(this.delay);
  }

  strip(id) {
    if (!this.strips.has(id)) this.strips.set(id, new Strip(this));
    return this.strips.get(id);
  }

  /** Playback starting or stopping: afterwards the automated parameters go back to the faders. */
  setPlaying(playing, project) {
    this.playing = playing;
    if (playing) return;
    for (const track of project.tracks) {
      for (const lane of track.automation) this.strip(track.id).param(lane.target)?.cancelScheduledValues(this.ctx.currentTime);
    }
    this.sync(project);
  }

  /** Draws each track's automation over one sixteenth that starts at `time`. */
  automate(track, step, time, seconds) {
    for (const lane of track.automation) {
      const param = lane.points.length ? this.strip(track.id).param(lane.target) : null;
      if (!param) continue;
      param.setValueAtTime(automationValue(lane.points, step), time);
      param.linearRampToValueAtTime(automationValue(lane.points, step + 1), time + seconds);
    }
  }

  sync(project) {
    const t = this.ctx.currentTime;
    const ids = new Set(project.tracks.map((x) => x.id));
    this.strips.forEach((s, id) => {
      if (ids.has(id)) return;
      s.dispose();
      this.strips.delete(id);
    });
    for (const track of project.tracks) this.strip(track.id).sync(track, isAudible(track, project.tracks), t);

    const { reverb, delay } = project.sends;
    if (this.reverbSeconds !== reverb.seconds) {
      this.reverb.buffer = makeImpulse(this.ctx, reverb.seconds);
      this.reverbSeconds = reverb.seconds;
    }
    this.reverbOut.gain.setTargetAtTime(reverb.level, t, 0.01);
    this.delay.delayTime.setTargetAtTime(Math.min(3.9, (delay.steps * 15) / project.bpm), t, 0.02);
    this.feedback.gain.setTargetAtTime(delay.feedback, t, 0.01);
    this.delayOut.gain.setTargetAtTime(delay.level, t, 0.01);
  }
}

/** Curve for the master's soft limit: straight up to 0.8, then rounding off below 1. Input is -4 to 4. */
export function softLimitCurve(n = 8193) {
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((i * 2) / (n - 1) - 1) * 4;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= 0.8 ? a : 0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19));
  }
  return curve;
}
