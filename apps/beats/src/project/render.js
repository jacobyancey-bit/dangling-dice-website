/**
 * Renders the project faster than real time, through the same instruments and mixer as live playback:
 * the whole mix, or one track at a time (stems, before the master compressor and limiter).
 */
import { instrumentEngine } from '../instrumentEngine.js';
import { sampleEngine } from '../sampleEngine.js';
import { packs } from '../engine/packs.js';
import { externals } from '../engine/externals.js';
import { Mixer } from '../mixer/mixer.js';
import { isAudible, swingOffset } from './model.js';
import { flatten, playSteps } from './timeline.js';

export const MAX_SECONDS = 600;

/** Seconds the render runs past the last bar, for releases and the reverb. */
const tailOf = (project) => 2 + (project.tracks.some((t) => t.sends.reverb) ? project.sends.reverb.seconds : 0) + (project.tracks.some((t) => t.sends.delay) ? 2 : 0);
export const secondsOf = (project) => (playSteps(project) * 15) / project.bpm + tailOf(project);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function packReady(folder, limit = 60000) {
  packs.load(folder);
  for (let t = 0; t < limit; t += 100) {
    const s = packs.states.get(folder);
    if (s?.status === 'failed') return false;
    if (s?.status === 'ready' && !s.more) return true;
    await wait(100);
  }
  return packs.states.get(folder)?.status === 'ready';
}

/** Waits for every sample the project uses. */
export async function loadSamples(project) {
  instrumentEngine.unlocked = true;
  const jobs = [];
  for (const t of project.tracks) {
    if (t.kind === 'drums') {
      for (const type of new Set(t.notes.map((n) => n.type))) if (packs.drumFolder(type)) jobs.push(packReady(packs.drumFolder(type)));
      jobs.push(sampleEngine.preloadAcousticDrums());
      continue;
    }
    if (!t.notes.length) continue;
    const id = t.instrument || project.instrument;
    if (externals.is(id)) continue; // their nodes load with the render
    jobs.push((async () => {
      const folder = packs.folderFor(id);
      if (!folder || !(await packReady(folder))) await sampleEngine.preloadInstrument(id);
    })());
  }
  await Promise.all(jobs);
}

/** only: ids of the tracks to hear (default all). master: through the master compressor and limiter. */
export async function renderProject(project, { only = null, master = true } = {}) {
  const live = instrumentEngine.getAudioContext();
  if (!live) throw new Error("This browser doesn't support Web Audio.");
  const seconds = secondsOf(project);
  if (seconds > MAX_SECONDS) throw new Error(`This is ${Math.round(seconds / 60)} minutes long; exports are limited to ${MAX_SECONDS / 60}.`);
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * live.sampleRate), live.sampleRate);
  const engine = instrumentEngine.offline(ctx, { master });
  engine.masterGain.gain.value = 0.75 * project.master.volume;
  const mixer = new Mixer(ctx, engine.masterGain);
  mixer.sync(project);
  const s16 = 15 / project.bpm;
  let made = 0;

  for (const track of flatten(project)) {
    if (!isAudible(track, project.tracks) || (only && !only.has(track.id))) continue;
    const input = mixer.strip(track.id).input;
    const target = engine.createTarget(input, track.instrument || project.instrument);
    const notes = [...track.notes].sort((a, b) => a.step - b.step);
    for (const n of notes) {
      const at = (n.step + swingOffset(n.step, project.swing, 1)) * s16;
      if (track.kind === 'drums') engine.playDrumSoundScheduled(n.type || n.note, at, n.velocity, input);
      else engine.playNoteScheduled(n.note, at, n.durationSteps * s16 * 0.95, n.velocity, target);
      if (++made % 200 === 0) await wait(0); // the page stays usable while the notes are laid out
    }
    if (target.externalEvents?.length) {
      const id = engine.instrumentOf(target);
      const { processor, options } = await externals.prepare(id, ctx);
      new AudioWorkletNode(ctx, processor, { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { ...options, events: target.externalEvents } }).connect(input);
    }
    for (const lane of track.automation) {
      const param = mixer.strip(track.id).param(lane.target);
      if (!param || !lane.points.length) continue;
      param.cancelScheduledValues(0);
      param.setValueAtTime(lane.points[0].value, 0);
      for (const p of lane.points) param.linearRampToValueAtTime(p.value, Math.max(0.0001, p.step * s16));
    }
  }
  return ctx.startRendering();
}
