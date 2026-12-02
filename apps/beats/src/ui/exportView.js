/** Export: the mix, one file per track, or MIDI, rendered offline. */
import { projectTransport as transport } from '../projectTransport.js';
import { createZipArchive } from '../sampleChopper.js';
import { isAudible } from '../project/model.js';
import { encodeWav } from '../project/wav.js';
import { loadSamples, renderProject, secondsOf } from '../project/render.js';
import { button, download, el, fileName } from './dom.js';

export class ExportView {
  constructor() {
    this.bits = el('select', { class: 'select', 'aria-label': 'WAV format' }, el('option', { value: '24' }, '24-bit WAV'), el('option', { value: '16' }, '16-bit WAV'));
    this.status = el('p', { class: 'small muted', role: 'status' });
    this.mix = button('Export mix', () => this.run(() => this.mixdown()), { id: 'exportMixBtn', class: 'btn btn-primary btn-sm' });
    this.stems = button('Export stems (ZIP)', () => this.run(() => this.exportStems()), { id: 'exportStemsBtn' });
    this.root = el('div', { class: 'studio-view' },
      el('div', { class: 'studio-tools' }, this.bits, this.mix, this.stems, button('Export MIDI', () => transport.exportProjectMidi())),
      this.status,
      el('p', { class: 'small muted' }, 'Rendered from the project, not recorded. Muted tracks are left out, and so are the rest when a track is soloed. Stems include each track’s own effects, reverb and delay, and skip the master compressor and limiter.'));
  }

  async run(job) {
    if (this.busy) return;
    this.busy = true;
    this.mix.disabled = this.stems.disabled = true;
    try {
      if (transport.isPlaying) transport.stop();
      if (!transport.project.tracks.some((t) => t.notes.length)) throw new Error('there are no notes to export yet.');
      this.status.textContent = 'Loading sounds…';
      await loadSamples(transport.project);
      await job();
    } catch (e) {
      console.warn('[export]', e);
      this.status.textContent = `The export stopped: ${e.message}`;
    } finally {
      this.busy = false;
      this.mix.disabled = this.stems.disabled = false;
    }
  }

  wav(buffer) {
    const channels = [0, 1].map((c) => buffer.getChannelData(c));
    return new Blob([encodeWav(channels, buffer.sampleRate, Number(this.bits.value))], { type: 'audio/wav' });
  }

  async mixdown() {
    const project = JSON.parse(JSON.stringify(transport.project));
    this.status.textContent = 'Rendering the mix…';
    const buffer = await renderProject(project);
    const peak = Math.max(...[0, 1].map((c) => buffer.getChannelData(c).reduce((m, x) => Math.max(m, Math.abs(x)), 0)));
    download(this.wav(buffer), `${fileName(project.name)}.wav`);
    this.status.textContent = `Exported ${buffer.duration.toFixed(1)} s, peak ${(20 * Math.log10(peak || 1e-6)).toFixed(1)} dBFS.`;
  }

  async exportStems() {
    const project = JSON.parse(JSON.stringify(transport.project));
    const tracks = project.tracks.filter((t) => t.notes.length && isAudible(t, project.tracks));
    const files = [];
    for (const [i, t] of tracks.entries()) {
      this.status.textContent = `Rendering ${t.name} (${i + 1} of ${tracks.length})…`;
      const buffer = await renderProject(project, { only: new Set([t.id]), master: false });
      files.push({ filename: `${String(i + 1).padStart(2, '0')}_${fileName(t.name)}.wav`, blob: this.wav(buffer) });
    }
    this.status.textContent = 'Making the ZIP…';
    download(await createZipArchive(files), `${fileName(project.name)}_stems.zip`);
    this.status.textContent = `Exported ${files.length} ${files.length === 1 ? 'stem' : 'stems'}.`;
  }

  refresh() {}

  shown() {
    if (!this.busy) this.status.textContent = `About ${Math.round(secondsOf(transport.project))} s of audio.`;
  }

  step() {}
}
