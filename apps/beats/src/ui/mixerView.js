/** Mixer: each track's instrument, fader, pan, mute, solo, sends and insert effects, plus the shared reverb, delay and swing. */
import { projectTransport as transport } from '../projectTransport.js';
import { instrumentEngine, INSTRUMENT_CATALOG } from '../instrumentEngine.js';
import { externals } from '../engine/externals.js';
import { EFFECTS, effectParams } from '../mixer/effects.js';
import { MAX_TRACKS, newId } from '../project/model.js';
import { button, el } from './dom.js';

const db = (gain) => (gain <= 0.001 ? '−∞' : (20 * Math.log10(gain)).toFixed(1));
const percent = (v) => `${Math.round(v * 100)}%`;
const readable = (text) => text.replace(/([A-Z])/g, ' $1').toLowerCase();

/** A labelled range with its value shown. Only its own text changes while it moves. */
function slider(label, { min, max, value, step = (max - min) / 200, show, log = false }, oninput) {
  const toPos = (v) => (log ? Math.log(v / min) / Math.log(max / min) : v);
  const fromPos = (p) => (log ? min * (max / min) ** p : p);
  const out = el('span', { class: 'mono small' }, show(value));
  const input = el('input', {
    type: 'range', min: log ? 0 : min, max: log ? 1 : max, step: log ? 0.005 : step, value: toPos(value), 'aria-label': label, 'aria-valuetext': show(value),
    oninput: (e) => {
      const v = fromPos(Number(e.target.value));
      out.textContent = show(v);
      input.setAttribute('aria-valuetext', show(v));
      oninput(v);
    },
  });
  return el('label', { class: 'strip-slider' }, el('span', { class: 'small muted' }, label), out, input);
}

const toggle = (text, label, on, onclick) => button(text, onclick, { class: `btn btn-sm${on ? ' active' : ''}`, 'aria-pressed': String(on), 'aria-label': label });

export class MixerView {
  constructor() {
    this.open = new Set(); // effects shown expanded
    this.strips = el('div', { class: 'mixer-strips' });
    this.globals = el('div', { class: 'mixer-globals' });
    this.addInstrument = button('Add instrument track', () => this.add({ kind: 'instrument', instrument: instrumentEngine.activeInstrumentId }), { id: 'addInstrumentTrackBtn' });
    this.addDrums = button('Add drum track', () => this.add({ kind: 'drums' }));
    this.root = el('div', { class: 'studio-view' }, el('div', { class: 'studio-tools' }, this.addInstrument, this.addDrums), this.strips, this.globals);
    // Redrawing mid-drag (a note recorded, a sound loaded) would drop the fader: wait for the release
    this.root.addEventListener('pointerdown', (e) => (this.held = e.target.type === 'range'));
    for (const end of ['pointerup', 'pointercancel']) {
      window.addEventListener(end, () => {
        this.held = false;
        if (this.stale && this.root.isConnected) this.refresh();
      });
    }
  }

  add(over) {
    const n = transport.project.tracks.filter((t) => t.kind === over.kind).length + 1;
    const track = transport.addTrack({ ...over, name: over.kind === 'drums' ? `Drums ${n}` : `Track ${n}` });
    if (track) transport.setArmedTrack(track.id);
  }

  /** A change made while a control moves: everything else updates, this view doesn't redraw under the pointer. */
  quietly(change) {
    this.quiet = true;
    try {
      change();
    } finally {
      this.quiet = false;
    }
  }

  set(track, patch) {
    this.quietly(() => transport.updateTrack(track.id, patch));
  }

  instrumentControls(track) {
    if (track.kind === 'drums') return el('span', { class: 'small muted' }, 'Drum kit');
    const select = el('select', { class: 'select', 'aria-label': `Instrument of ${track.name}`, onchange: (e) => transport.updateTrack(track.id, { instrument: e.target.value || null }) },
      el('option', { value: '' }, 'Selected instrument'),
      Object.values(INSTRUMENT_CATALOG).map((i) => el('option', { value: i.id }, i.name)),
      externals.is(track.instrument) && el('option', { value: track.instrument }, externals.info(track.instrument).name));
    select.value = track.instrument || '';
    return el('div', { class: 'strip-instrument' }, select, button('More…', () => {
      import('./instrumentPicker.js').then((m) => m.pickInstrument((id) => transport.updateTrack(track.id, { instrument: id })));
    }, { 'aria-label': `More instruments for ${track.name}` }));
  }

  insert(track, fx) {
    const { name, ranges } = EFFECTS[fx.type];
    const params = effectParams(fx);
    const open = this.open.has(fx.id);
    const rows = !open ? [] : Object.entries(ranges).map(([key, [min, max, unit]]) => slider(`${name} ${readable(key)}`, {
      min, max, value: params[key], log: unit === 'Hz', show: (v) => `${Math.abs(v) >= 100 ? Math.round(v) : v.toFixed(2)} ${unit}`.trim(),
    }, (v) => {
      fx.params[key] = v;
      this.set(track, { inserts: track.inserts });
    }));
    const remove = () => transport.updateTrack(track.id, {
      inserts: track.inserts.filter((x) => x !== fx),
      automation: track.automation.filter((a) => !a.target.startsWith(`fx:${fx.id}:`)),
    });
    return el('div', { class: 'strip-insert' },
      el('div', { class: 'toolbar-group' },
        button(`${open ? '▾' : '▸'} ${name}`, () => {
          if (!this.open.delete(fx.id)) this.open.add(fx.id);
          this.refresh();
        }, { 'aria-expanded': String(open), 'aria-label': `${name} settings on ${track.name}` }),
        toggle(fx.bypass ? 'Off' : 'On', `${name} on ${track.name}`, !fx.bypass, () => {
          fx.bypass = !fx.bypass;
          transport.updateTrack(track.id, { inserts: track.inserts });
        }),
        button('×', remove, { 'aria-label': `Remove ${name} from ${track.name}` })),
      rows);
  }

  strip(track) {
    const addFx = el('select', { class: 'select', 'aria-label': `Add an effect to ${track.name}`, onchange: (e) => {
      const fx = { id: newId('e'), type: e.target.value, bypass: false, params: {} };
      this.open.add(fx.id);
      transport.updateTrack(track.id, { inserts: [...track.inserts, fx] });
    } }, el('option', { value: '' }, 'Add effect…'), Object.entries(EFFECTS).map(([id, { name }]) => el('option', { value: id }, name)));
    addFx.disabled = track.inserts.length >= 8;
    return el('section', { class: 'mixer-strip', 'aria-label': track.name },
      el('input', { class: 'input', type: 'text', maxlength: 60, value: track.name, 'aria-label': `Name of ${track.name}`, onchange: (e) => transport.updateTrack(track.id, { name: e.target.value.trim().slice(0, 60) || 'Track' }) }),
      this.instrumentControls(track),
      el('div', { class: 'toolbar-group' },
        toggle('M', `Mute ${track.name}`, track.mute, () => transport.updateTrack(track.id, { mute: !track.mute })),
        toggle('S', `Solo ${track.name}`, track.solo, () => transport.updateTrack(track.id, { solo: !track.solo })),
        toggle('Rec', `Record into ${track.name}`, transport.armedTrack === track.id, () => transport.setArmedTrack(track.id)),
        track.id !== 'piano' && track.id !== 'drums' && button('Remove', () => transport.removeTrack(track.id), { 'aria-label': `Remove ${track.name}` })),
      slider('Volume', { min: 0, max: 2, value: track.volume, show: (v) => `${db(v)} dB` }, (v) => this.set(track, { volume: v })),
      slider('Pan', { min: -1, max: 1, value: track.pan, show: (v) => (Math.abs(v) < 0.01 ? 'C' : `${Math.round(Math.abs(v) * 100)}${v < 0 ? 'L' : 'R'}`) }, (v) => this.set(track, { pan: v })),
      slider('Reverb', { min: 0, max: 1, value: track.sends.reverb, show: percent }, (v) => this.set(track, { sends: { ...track.sends, reverb: v } })),
      slider('Delay', { min: 0, max: 1, value: track.sends.delay, show: percent }, (v) => this.set(track, { sends: { ...track.sends, delay: v } })),
      track.inserts.map((fx) => this.insert(track, fx)),
      addFx);
  }

  renderGlobals() {
    const p = transport.project;
    const live = (assign) => (v) => {
      assign(v);
      this.quietly(() => transport.changed({ mixer: true }));
    };
    this.globals.replaceChildren(
      slider('Master volume', { min: 0, max: 1.5, value: p.master.volume, show: (v) => `${db(v)} dB` }, live((v) => (p.master.volume = v))),
      slider('Swing', { min: 0, max: 0.6, value: p.swing, show: percent }, live((v) => (p.swing = v))),
      slider('Reverb length', { min: 0.2, max: 8, step: 0.2, value: p.sends.reverb.seconds, show: (v) => `${v.toFixed(1)} s` }, live((v) => (p.sends.reverb.seconds = v))),
      slider('Reverb level', { min: 0, max: 1.5, value: p.sends.reverb.level, show: percent }, live((v) => (p.sends.reverb.level = v))),
      slider('Delay time', { min: 0.5, max: 16, step: 0.5, value: p.sends.delay.steps, show: (v) => `${v}/16` }, live((v) => (p.sends.delay.steps = v))),
      slider('Delay feedback', { min: 0, max: 0.9, value: p.sends.delay.feedback, show: percent }, live((v) => (p.sends.delay.feedback = v))),
      slider('Delay level', { min: 0, max: 1.5, value: p.sends.delay.level, show: percent }, live((v) => (p.sends.delay.level = v))));
  }

  refresh() {
    if (this.quiet) return;
    this.stale = this.held;
    if (this.held) return;
    // Redrawing would lose the keyboard's place: put it back on the control with the same label
    const focused = this.root.contains(document.activeElement) ? document.activeElement : null;
    const label = focused?.getAttribute('aria-label');
    const strip = focused?.closest('.mixer-strip')?.getAttribute('aria-label');
    const full = transport.project.tracks.length >= MAX_TRACKS;
    this.addInstrument.disabled = full;
    this.addDrums.disabled = full;
    this.strips.replaceChildren(...transport.project.tracks.map((t) => this.strip(t)));
    this.renderGlobals();
    if (!label) return;
    const scope = strip ? [...this.strips.children].find((s) => s.getAttribute('aria-label') === strip) : this.root;
    [...(scope?.querySelectorAll('[aria-label]') || [])].find((x) => x.getAttribute('aria-label') === label)?.focus({ preventScroll: true });
  }

  shown() {
    this.refresh();
  }

  step() {}
}
