/**
 * SoundFont instruments, loaded when the first one is used: the General MIDI bank on the sounds host
 * (gm:<preset>) and presets from a visitor's own file (sf:<hash>, kept in this browser only).
 */
import { cachedFetch } from './loader.js';
import { PACK_HOST } from './packs.js';
import { getSoundfont, putSoundfont } from '../project/store.js';
import workletUrl from './worklets/soundfont.worklet.js?worker&url';
import SoundFontWorker from './soundfont.worker.js?worker';

const BANK = `${PACK_HOST}/packs/gm/v1`;
const KEEP = 8; // prepared presets kept in memory for reuse
export const MAX_FILE = 300e6;

const names = new Map();
const prepared = new Map(); // id -> Promise<ArrayBuffer>
const modules = new WeakMap(); // context -> Promise
let presets = null;
let worker = null;
let nextJob = 1;
const waiting = new Map();

/** Runs a job in the worker. The buffer is copied, so the caller's stays usable. */
function run(job, buffer, args) {
  if (!worker) {
    worker = new SoundFontWorker();
    worker.onmessage = ({ data: { id, result, error } }) => {
      const { resolve, reject } = waiting.get(id);
      waiting.delete(id);
      if (error === undefined) resolve(result);
      else reject(new Error(error));
    };
    worker.onerror = (e) => {
      waiting.forEach(({ reject }) => reject(new Error(e.message || 'The SoundFont reader failed')));
      waiting.clear();
      worker.terminate();
      worker = null;
    };
  }
  return new Promise((resolve, reject) => {
    const id = nextJob++;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, job, buffer, args });
  });
}

/** The General MIDI presets: [{ id, name, group, bytes }]. */
export function listPresets() {
  presets ||= (async () => {
    const list = (await (await cachedFetch(`${BANK}/manifest.json`)).json()).presets;
    list.forEach((p) => names.set(`gm:${p.id}`, p.name));
    return list;
  })();
  presets.catch(() => (presets = null));
  return presets;
}

export const info = (id) => ({ name: names.get(id) });

async function source(id) {
  if (id.startsWith('gm:')) {
    await listPresets().catch(() => {}); // for the name
    return (await cachedFetch(`${BANK}/${id.slice(3)}.sf3`)).arrayBuffer();
  }
  const saved = await getSoundfont(id);
  if (!saved) throw new Error("this project uses a SoundFont file that isn't in this browser");
  names.set(id, saved.name);
  return saved.data;
}

export async function load(id, ctx) {
  if (!modules.has(ctx)) modules.set(ctx, ctx.audioWorklet.addModule(workletUrl));
  if (!prepared.has(id)) {
    const job = source(id).then((buffer) => run('prepare', buffer));
    prepared.set(id, job);
    job.catch(() => prepared.delete(id));
    if (prepared.size > KEEP) prepared.delete(prepared.keys().next().value);
  }
  const [bank] = await Promise.all([prepared.get(id), modules.get(ctx)]);
  return { processor: 'dds-soundfont', options: { bank } };
}

/** The presets in a visitor's SF2, SF3 or DLS file. */
export async function readFile(file) {
  if (file.size > MAX_FILE) throw new Error('This file is larger than 300 MB.');
  const buffer = await file.arrayBuffer();
  let list;
  try {
    list = await run('list', buffer);
  } catch {
    throw new Error('This is not a SoundFont file that can be read.');
  }
  return { buffer, list };
}

/** Keeps one preset of a file as an instrument. Returns its id. */
export async function addPreset(buffer, preset) {
  const data = await run('extract', buffer, { index: preset.index });
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  const id = `sf:${hash}`;
  names.set(id, preset.name);
  await putSoundfont(id, preset.name, data);
  return id;
}
