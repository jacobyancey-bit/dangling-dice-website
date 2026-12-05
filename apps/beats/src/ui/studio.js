/** The editor's views, loaded when the first one is opened. */
import { projectTransport as transport } from '../projectTransport.js';
import { externals } from '../engine/externals.js';
import { PianoRoll } from './pianoRoll.js';
import { Arrangement } from './arrangement.js';
import { MixerView } from './mixerView.js';
import { AutomationView } from './automationView.js';
import { ExportView } from './exportView.js';
import './studio.css';

const TYPES = { piano: PianoRoll, arrange: Arrangement, mixer: MixerView, automation: AutomationView, export: ExportView };
const REDRAW = new Set(['trackUpdated', 'projectChanged', 'projectLoaded', 'loopBars', 'bpm', 'armedTrack']);
const views = new Map();
let current = null;

transport.subscribe((event, data) => {
  if (!current) return;
  if (event === 'step') current.step(data);
  else if (event === 'playState' && !data.isPlaying) current.step({ step: -1, songStep: -1 });
  else if (REDRAW.has(event)) current.refresh();
});
externals.onChange(() => current?.refresh());

/** The id of the track the open view edits (piano roll, automation), or null when it edits no single track. */
export function currentTrackId() {
  return current?.track?.id ?? null;
}

/** Shows a view in `mount`, or none (null). */
export function show(name, mount) {
  current = null;
  if (!name) return;
  if (!views.has(name)) views.set(name, new TYPES[name]());
  current = views.get(name);
  mount.replaceChildren(current.root);
  current.shown();
}
