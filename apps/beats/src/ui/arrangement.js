/** Song arrangement: which bars each track plays its pattern in. */
import { projectTransport as transport } from '../projectTransport.js';
import { newId } from '../project/model.js';
import { button, el } from './dom.js';
import { GridEditor } from './gridEditor.js';

const tracks = () => transport.project.tracks;
const COLORS = ['--dds-viz-1', '--dds-viz-2', '--dds-viz-3', '--dds-viz-4', '--dds-viz-5', '--dds-viz-6'];
const color = (row) => getComputedStyle(document.documentElement).getPropertyValue(COLORS[row % COLORS.length]).trim();

export class Arrangement {
  constructor() {
    this.mode = el('input', { type: 'checkbox', id: 'songModeToggle', onchange: (e) => this.setSong(e.target.checked) });
    this.bars = el('input', { class: 'input mono studio-number', type: 'number', min: 1, max: 256, 'aria-label': 'Song length in bars', onchange: (e) => this.setBars(e.target.value) });
    this.from = el('input', {
      class: 'input mono studio-number', type: 'number', min: 1, max: 256, value: 1, 'aria-label': 'Play from bar',
      onchange: (e) => (transport.startStep = (Math.max(1, Math.round(Number(e.target.value) || 1)) - 1) * 16),
    });
    this.editor = new GridEditor(this.source(), { label: 'Arrangement: click to add a clip, drag to move it, drag its right edge to resize', rowHeight: 30, unitWidth: 26, height: 260, unitsPerBar: 1, labelEvery: 4 });
    const touch = el('input', { type: 'checkbox', onchange: (e) => (this.editor.touchEdits = e.target.checked) });
    this.editor.touchEdits = false;
    this.root = el('div', { class: 'studio-view' },
      el('div', { class: 'studio-tools' },
        el('label', { class: 'field-inline' }, this.mode, ' Song mode'),
        el('label', { class: 'field-inline' }, 'Length ', this.bars, ' bars'),
        el('label', { class: 'field-inline' }, 'Play from bar ', this.from),
        button('−', () => this.zoom(0.7), { 'aria-label': 'Zoom out' }),
        button('+', () => this.zoom(1.4), { 'aria-label': 'Zoom in' }),
        el('label', { class: 'field-inline touch-only' }, touch, ' Draw with touch')),
      this.editor.root,
      el('p', { class: 'small muted' }, "A clip plays its track's pattern, repeating it if the clip is longer than the loop. Song mode plays the clips; with it off, every track loops. Mixdown and MIDI export follow the same setting."));
  }

  source() {
    const owner = (clip) => tracks().findIndex((t) => t.clips.includes(clip));
    const add = (row, start, bars) => {
      const t = tracks()[row];
      if (!t || t.clips.length >= 256) return null;
      const clip = { id: newId('c'), start: Math.round(start), bars: Math.max(1, Math.round(bars)) };
      t.clips.push(clip);
      return clip;
    };
    return {
      rows: () => tracks().map((t, i) => ({ label: t.name, dark: i % 2 === 1 })),
      items: () => tracks().flatMap((t) => t.clips),
      total: () => transport.project.song.bars,
      get: (c) => ({ row: owner(c), start: c.start, len: c.bars, color: color(owner(c)) }),
      put: (c, { row, start, len }) => {
        const from = owner(c);
        if (from !== row && tracks()[row]) {
          tracks()[from].clips = tracks()[from].clips.filter((x) => x !== c);
          tracks()[row].clips.push(c);
        }
        c.start = Math.round(start);
        c.bars = Math.max(1, Math.round(len));
      },
      add: (row, start) => add(row, start, Math.min(transport.loopBars, transport.project.song.bars - start)),
      copy: (_c, { row, start, len }) => add(row, start, len),
      remove: (items) => {
        const gone = new Set(items);
        tracks().forEach((t) => (t.clips = t.clips.filter((c) => !gone.has(c))));
      },
      snap: () => 1,
      minLen: 1,
      copyable: true,
      commit: () => transport.changed({ clips: true }),
    };
  }

  setSong(on) {
    const { song } = transport.project;
    song.enabled = on;
    // The first time, every track plays throughout, so turning it on doesn't fall silent
    if (on && tracks().every((t) => !t.clips.length)) tracks().forEach((t) => t.clips.push({ id: newId('c'), start: 0, bars: song.bars }));
    if (transport.isPlaying) transport.stop();
    transport.changed({ song: true });
  }

  setBars(value) {
    transport.project.song.bars = Math.max(1, Math.min(256, Math.round(Number(value) || 16)));
    if (transport.current16thStep >= transport.playSteps) transport.current16thStep = 0;
    transport.changed({ song: true });
  }

  zoom(factor) {
    this.editor.unitWidth = Math.max(8, Math.min(90, this.editor.unitWidth * factor));
    this.editor.refresh();
  }

  refresh() {
    this.mode.checked = transport.project.song.enabled;
    this.bars.value = transport.project.song.bars;
    this.editor.refresh();
  }

  shown() {
    this.refresh();
  }

  step({ songStep }) {
    this.editor.setPlayhead(transport.project.song.enabled && songStep >= 0 ? songStep / 16 : -1);
  }
}
