/** Automation: draw a setting's value over the loop or the song. */
import { projectTransport as transport } from '../projectTransport.js';
import { EFFECTS, effectParams } from '../mixer/effects.js';
import { automationValue, playSteps } from '../project/timeline.js';
import { button, el } from './dom.js';

const BASE = { volume: ['Volume', 0, 2], pan: ['Pan', -1, 1], reverb: ['Reverb send', 0, 1], delay: ['Delay send', 0, 1] };
// The effect settings that are audio parameters (mixer/effects.js `params`)
const DRAWABLE = { eq: ['low', 'mid', 'midFreq', 'high'], filter: ['cutoff', 'resonance', 'highpass'], compressor: ['threshold', 'ratio'], drive: ['tone'], chorus: ['rate'] };
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const PAD = 12;

/** Every target of a track: { id, name, min, max, log, value (the knob's own) }. */
function targetsOf(track) {
  const value = { volume: track.volume, pan: track.pan, reverb: track.sends.reverb, delay: track.sends.delay };
  const out = Object.entries(BASE).map(([id, [name, min, max]]) => ({ id, name, min, max, value: value[id] }));
  for (const fx of track.inserts) {
    const { name, ranges } = EFFECTS[fx.type];
    for (const key of DRAWABLE[fx.type]) {
      const [min, max, unit] = ranges[key];
      out.push({ id: `fx:${fx.id}:${key}`, name: `${name} ${key}`, min, max, log: unit === 'Hz', value: effectParams(fx)[key] });
    }
  }
  return out;
}

export class AutomationView {
  constructor() {
    this.trackId = 'piano';
    this.targetId = 'volume';
    this.point = 0;
    this.playhead = -1;
    this.trackSelect = el('select', { class: 'select', 'aria-label': 'Track', onchange: (e) => {
      this.trackId = e.target.value;
      this.targetId = 'volume';
      this.refresh();
    } });
    this.targetSelect = el('select', { class: 'select', 'aria-label': 'Setting', onchange: (e) => {
      this.targetId = e.target.value;
      this.refresh();
    } });
    this.canvas = el('canvas', { class: 'automation-canvas', tabindex: '0', role: 'application', 'aria-label': 'Automation: click to add a point, drag to move it, double-click to remove it' });
    this.readout = el('span', { class: 'mono small', role: 'status' });
    this.root = el('div', { class: 'studio-view' },
      el('div', { class: 'studio-tools' },
        el('label', { class: 'field-inline' }, 'Track ', this.trackSelect),
        el('label', { class: 'field-inline' }, 'Setting ', this.targetSelect),
        button('Clear', () => this.clear()), this.readout),
      this.canvas,
      el('p', { class: 'small muted' }, 'Click to add a point, drag to move it, double-click or Delete to remove it. With the keyboard: Enter adds a point, arrows move the chosen one, [ and ] choose another.'));
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', () => this.up());
    c.addEventListener('pointercancel', () => this.up());
    c.addEventListener('dblclick', (e) => {
      const i = this.near(e);
      if (i >= 0 && performance.now() - (this.addedAt || 0) > 700) this.remove(i);
    });
    c.addEventListener('keydown', (e) => this.key(e));
    c.addEventListener('focus', () => this.draw());
    c.addEventListener('blur', () => this.draw());
    new ResizeObserver(() => this.draw()).observe(c);
  }

  get track() {
    return transport.getTrack(this.trackId) || transport.getTrack('piano');
  }

  get target() {
    const all = targetsOf(this.track);
    return all.find((t) => t.id === this.targetId) || all[0];
  }

  get points() {
    return this.track.automation.find((a) => a.target === this.target.id)?.points || [];
  }

  lane() {
    let lane = this.track.automation.find((a) => a.target === this.target.id);
    if (!lane) {
      lane = { target: this.target.id, points: [] };
      this.track.automation.push(lane);
    }
    return lane;
  }

  // Value <-> height, 0 at the bottom to 1 at the top
  toY(v, { min, max, log } = this.target) {
    return log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
  }

  fromY(y, { min, max, log } = this.target) {
    const t = Math.max(0, Math.min(1, y));
    return log ? min * (max / min) ** t : min + (max - min) * t;
  }

  at(e) {
    const r = this.canvas.getBoundingClientRect();
    const total = playSteps(transport.project);
    const step = ((e.clientX - r.left - PAD) / (r.width - PAD * 2)) * total;
    return { step: Math.max(0, Math.min(total, Math.round(step * 2) / 2)), value: this.fromY(1 - (e.clientY - r.top - PAD) / (r.height - PAD * 2)) };
  }

  /** The index of the point under the pointer, or -1. */
  near(e) {
    const r = this.canvas.getBoundingClientRect();
    const total = playSteps(transport.project);
    let best = -1;
    let dist = 14;
    this.points.forEach((p, i) => {
      const x = PAD + (p.step / total) * (r.width - PAD * 2);
      const y = PAD + (1 - this.toY(p.value)) * (r.height - PAD * 2);
      const d = Math.hypot(e.clientX - r.left - x, e.clientY - r.top - y);
      if (d < dist) [best, dist] = [i, d];
    });
    return best;
  }

  down(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    this.canvas.focus({ preventScroll: true });
    this.canvas.setPointerCapture(e.pointerId);
    this.point = this.near(e);
    if (this.point < 0) {
      this.add(this.at(e));
      this.addedAt = performance.now();
    }
    this.dragging = true;
    this.draw();
  }

  move(e) {
    const pts = this.points;
    if (!this.dragging || !pts[this.point]) return;
    const { step, value } = this.at(e);
    const lo = pts[this.point - 1]?.step ?? 0;
    const hi = pts[this.point + 1]?.step ?? playSteps(transport.project);
    Object.assign(pts[this.point], { step: Math.max(lo, Math.min(hi, step)), value });
    this.draw();
  }

  up() {
    if (!this.dragging) return;
    this.dragging = false;
    this.commit();
  }

  add(p) {
    const lane = this.lane();
    if (lane.points.length >= 512) return;
    lane.points.push(p);
    lane.points.sort((a, b) => a.step - b.step);
    this.point = lane.points.indexOf(p);
  }

  remove(i) {
    this.lane().points.splice(i, 1);
    this.point = Math.max(0, i - 1);
    this.commit();
    this.draw();
  }

  clear() {
    this.track.automation = this.track.automation.filter((a) => a.target !== this.target.id);
    this.commit();
    this.draw();
  }

  commit() {
    this.track.automation = this.track.automation.filter((a) => a.points.length);
    transport.changed({ automation: this.track.id });
  }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const { points, target } = this;
    const p = points[this.point];
    const total = playSteps(transport.project);
    const nudge = { ArrowUp: 0.02, ArrowDown: -0.02 }[e.key];
    const shift = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === 'Enter') this.add({ step: Math.min(total, (p?.step ?? -4) + 4), value: p?.value ?? target.value });
    else if (e.key === '[') this.point = Math.max(0, this.point - 1);
    else if (e.key === ']') this.point = Math.max(0, Math.min(points.length - 1, this.point + 1));
    else if ((e.key === 'Delete' || e.key === 'Backspace') && p) this.lane().points.splice(this.point, 1);
    else if (shift && p) p.step = Math.max(points[this.point - 1]?.step ?? 0, Math.min(points[this.point + 1]?.step ?? total, p.step + shift));
    else if (nudge && p) p.value = this.fromY(this.toY(p.value) + nudge);
    else return;
    e.preventDefault();
    e.stopPropagation();
    this.point = Math.min(this.point, Math.max(0, this.points.length - 1));
    if (e.key !== '[' && e.key !== ']') this.commit();
    this.draw();
  }

  draw() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.paint();
    });
  }

  paint() {
    const c = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const { target, points } = this;
    const total = playSteps(transport.project);
    const X = (s) => PAD + (s / total) * (w - PAD * 2);
    const Y = (v) => PAD + (1 - this.toY(v, target)) * (h - PAD * 2);
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = css('--dds-canvas');
    g.fillRect(0, 0, w, h);
    g.fillStyle = css('--dds-border-color');
    for (let s = 0; s <= total; s += total > 512 ? 64 : 16) g.fillRect(X(s), PAD, 1, h - PAD * 2);
    g.strokeStyle = css('--dds-viz-2');
    g.lineWidth = 2;
    if (!points.length) g.setLineDash([4, 4]);
    g.beginPath();
    for (let x = PAD; x <= w - PAD; x += 2) {
      const v = points.length ? automationValue(points, ((x - PAD) / (w - PAD * 2)) * total) : target.value;
      if (x === PAD) g.moveTo(x, Y(v));
      else g.lineTo(x, Y(v));
    }
    g.stroke();
    g.setLineDash([]);
    points.forEach((p, i) => {
      g.fillStyle = i === this.point && document.activeElement === c ? css('--dds-ink') : css('--dds-viz-2');
      g.beginPath();
      g.arc(X(p.step), Y(p.value), 5, 0, Math.PI * 2);
      g.fill();
    });
    if (this.playhead >= 0) {
      g.fillStyle = css('--dds-ink');
      g.fillRect(X(this.playhead), PAD, 2, h - PAD * 2);
    }
    const p = points[this.point];
    const text = p ? `Bar ${(p.step / 16 + 1).toFixed(2)}: ${Math.abs(p.value) >= 100 ? Math.round(p.value) : p.value.toFixed(2)}` : 'No points: the knob applies';
    if (this.readout.textContent !== text) this.readout.textContent = text;
  }

  refresh() {
    if (!transport.getTrack(this.trackId)) this.trackId = 'piano';
    this.trackSelect.replaceChildren(...transport.project.tracks.map((t) => el('option', { value: t.id }, t.name)));
    this.trackSelect.value = this.trackId;
    const targets = targetsOf(this.track);
    this.targetSelect.replaceChildren(...targets.map((t) => el('option', { value: t.id }, t.name)));
    this.targetId = this.target.id;
    this.targetSelect.value = this.targetId;
    this.draw();
  }

  shown() {
    this.refresh();
  }

  step({ songStep }) {
    this.playhead = songStep;
    if (this.root.offsetParent) this.draw();
  }
}
