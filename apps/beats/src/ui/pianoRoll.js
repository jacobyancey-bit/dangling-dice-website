/** Piano roll for any track: every key for instruments, one lane per sound for drums. */
import { projectTransport as transport } from '../projectTransport.js';
import { instrumentEngine } from '../instrumentEngine.js';
import { loopSteps } from '../project/timeline.js';
import { MAX_NOTES } from '../project/model.js';
import { button, el } from './dom.js';
import { GridEditor } from './gridEditor.js';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SNAPS = [['1/4', 4], ['1/8', 2], ['1/8 triplet', 4 / 3], ['1/16', 1], ['1/16 triplet', 2 / 3], ['1/32', 0.5], ['Off', 0]];
const LOW = 12;
const HIGH = 108;
const noteName = (n) => `${NAMES[n % 12]}${Math.floor(n / 12) - 1}`;

export class PianoRoll {
  constructor() {
    this.trackId = 'piano';
    this.snap = 1;
    this.trackSelect = el('select', { class: 'select', 'aria-label': 'Track', onchange: (e) => this.setTrack(e.target.value) });
    const snap = el('select', { class: 'select', 'aria-label': 'Snap', onchange: (e) => (this.snap = Number(e.target.value)) }, SNAPS.map(([n, v]) => el('option', { value: v }, n)));
    snap.value = '1';
    this.velocity = el('input', {
      type: 'range', min: 1, max: 127, value: 108, 'aria-label': 'Velocity of new and selected notes',
      oninput: (e) => this.setVelocity(Number(e.target.value)), onchange: () => this.commit(),
    });
    this.editor = new GridEditor(this.source(), { label: 'Piano roll: click to draw a note, drag to move it, drag its right edge to resize', height: 360 });
    const touch = el('input', { type: 'checkbox', onchange: (e) => (this.editor.touchEdits = e.target.checked) });
    this.editor.touchEdits = false;
    this.root = el('div', { class: 'studio-view' },
      el('div', { class: 'studio-tools' },
        el('label', { class: 'field-inline' }, 'Track ', this.trackSelect),
        el('label', { class: 'field-inline' }, 'Snap ', snap),
        el('label', { class: 'field-inline' }, 'Velocity ', this.velocity),
        button('Quantize', () => this.quantize(1)),
        button('Quantize 50%', () => this.quantize(0.5)),
        button('−', () => this.zoom(0.7), { 'aria-label': 'Zoom out' }),
        button('+', () => this.zoom(1.4), { 'aria-label': 'Zoom in' }),
        el('label', { class: 'field-inline touch-only' }, touch, ' Draw with touch')),
      this.editor.root,
      el('p', { class: 'small muted' }, 'Click to draw, drag to move, drag the right edge to resize, double-click or Delete to remove, Shift-drag to select. Ctrl+C, V and D copy, paste and duplicate. With the keyboard: arrows move, Shift+arrows resize or jump an octave, Enter draws.'));
  }

  get track() {
    return transport.getTrack(this.trackId) || transport.getTrack('piano');
  }

  /** Drum sounds shown as lanes: the current kit's, then any others the track uses. */
  lanes() {
    const list = Object.values(instrumentEngine.getDrumKit().pads).map((p) => [p.sound, p.name]);
    for (const n of this.track.notes) if (!list.some(([s]) => s === n.type)) list.push([n.type, n.type.replace(/_/g, ' ')]);
    return list;
  }

  source() {
    const roll = this;
    const drums = () => this.track.kind === 'drums';
    const rowOf = (n) => (drums() ? this.lanes().findIndex(([s]) => s === n.type) : HIGH - n.note);
    const place = (n, { row, start, len }) => {
      n.step = start;
      if (drums()) {
        n.type = this.lanes()[row]?.[0] || n.type;
      } else {
        n.note = HIGH - row;
        n.durationSteps = len;
      }
    };
    return {
      rows: () => (drums() ? this.lanes().map(([, label]) => ({ label })) : Array.from({ length: HIGH - LOW + 1 }, (_, i) => {
        const n = HIGH - i;
        return { label: noteName(n), dark: NAMES[n % 12].length > 1 };
      })),
      items: () => this.track.notes,
      total: () => loopSteps(transport.project),
      get: (n) => ({ row: rowOf(n), start: n.step, len: drums() ? 1 : n.durationSteps, strength: n.velocity }),
      put: place,
      add: (row, start) => {
        if (this.track.notes.length >= MAX_NOTES) return null;
        const velocity = this.velocity.value / 127;
        const n = drums()
          ? { step: start, type: this.lanes()[row][0], note: 36, velocity }
          : { step: start, note: HIGH - row, durationSteps: this.lastLength || Math.max(this.snap, 1), velocity };
        this.track.notes.push(n);
        return n;
      },
      copy: (n, at) => {
        if (this.track.notes.length >= MAX_NOTES) return null;
        const made = { ...n };
        place(made, at);
        this.track.notes.push(made);
        return made;
      },
      remove: (items) => {
        const gone = new Set(items);
        this.track.notes = this.track.notes.filter((n) => !gone.has(n));
      },
      snap: () => this.snap,
      get resizable() {
        return !drums();
      },
      minLen: 0.125,
      copyable: true,
      commit: () => roll.commit(),
      audition: (row) => {
        if (!transport.isPlaying) this.audition(row);
      },
    };
  }

  audition(row) {
    if (this.track.kind === 'drums') {
      const lane = this.lanes()[row];
      if (lane) instrumentEngine.playDrumSound(lane[0]);
      return;
    }
    const ctx = instrumentEngine.getAudioContext();
    if (!ctx) return;
    transport.syncMixer();
    instrumentEngine.playNoteScheduled(HIGH - row, ctx.currentTime, 0.25, 0.8, transport.voices.get(this.track.id));
  }

  commit() {
    const [one] = this.editor.selection;
    if (one?.durationSteps) this.lastLength = one.durationSteps;
    transport.notify('trackUpdated', { track: this.track.id, items: this.track.notes });
  }

  setVelocity(v) {
    for (const n of this.editor.selection) n.velocity = v / 127;
    this.editor.draw();
  }

  /** Moves the selected notes (or all of them) towards the grid. */
  quantize(strength) {
    const grid = this.snap || 1;
    const picked = this.editor.selection.size ? [...this.editor.selection] : this.track.notes;
    const end = loopSteps(transport.project) - 0.01;
    for (const n of picked) n.step = Math.max(0, Math.min(end, n.step + (Math.round(n.step / grid) * grid - n.step) * strength));
    this.commit();
  }

  zoom(factor) {
    this.editor.unitWidth = Math.max(5, Math.min(60, this.editor.unitWidth * factor));
    this.editor.refresh();
  }

  setTrack(id) {
    this.trackId = id;
    this.editor.selection.clear();
    this.editor.cursor = { row: 0, start: 0 };
    this.refresh();
    this.center();
  }

  /** Scrolls to the notes, or to middle C. */
  center() {
    const { root, rowHeight } = this.editor;
    if (this.track.kind === 'drums') {
      root.scrollTop = 0;
      return;
    }
    const notes = this.track.notes.map((n) => n.note);
    const mid = notes.length ? (Math.min(...notes) + Math.max(...notes)) / 2 : 62;
    root.scrollTop = (HIGH - mid) * rowHeight - root.clientHeight / 2;
    this.editor.cursor.row = HIGH - Math.round(mid);
  }

  refresh() {
    if (!transport.getTrack(this.trackId)) this.trackId = 'piano';
    this.trackSelect.replaceChildren(...transport.project.tracks.map((t) => el('option', { value: t.id }, t.name)));
    this.trackSelect.value = this.trackId;
    this.editor.refresh();
  }

  shown() {
    this.refresh();
    if (!this.centered) requestAnimationFrame(() => this.center());
    this.centered = true;
  }

  step({ step }) {
    this.editor.setPlayhead(step);
  }
}
