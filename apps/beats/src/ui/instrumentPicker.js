/** "More instruments": the General MIDI bank, modelled synths, and presets from a visitor's own SoundFont file. */
import { button, el } from './dom.js';
import { list as synthList } from '../engine/synths.js';
import { addPreset, listPresets, readFile } from '../engine/soundfont.js';
import './studio.css';

let dialog = null;
let done = null;
const ui = {};

function pick(id) {
  dialog.close();
  done?.(id);
}

const item = (name, detail, onclick) => el('li', {}, el('button', { type: 'button', class: 'picker-item', onclick }, el('span', {}, name), el('span', { class: 'muted small' }, detail)));

function render(groups) {
  const term = ui.search.value.trim().toLowerCase();
  ui.list.replaceChildren(...groups
    .map(([group, items]) => [group, items.filter((i) => !term || `${group} ${i.name}`.toLowerCase().includes(term))])
    .filter(([, items]) => items.length)
    .map(([group, items]) => el('section', {}, el('h3', { class: 'label' }, group), el('ul', { class: 'picker-list' }, items.map((i) => item(i.name, i.detail || '', i.choose))))));
  if (!ui.list.childElementCount) ui.list.append(el('p', { class: 'muted small' }, 'No instruments match.'));
}

const modelled = ['Modelled instruments', synthList().map(({ id, name }) => ({ name, detail: 'no download', choose: () => pick(id) }))];
let groups = [modelled];

async function load() {
  ui.status.textContent = 'Loading the list…';
  render(groups);
  try {
    const byGroup = new Map();
    for (const p of await listPresets()) {
      if (!byGroup.has(p.group)) byGroup.set(p.group, []);
      byGroup.get(p.group).push({ name: p.name, detail: `${Math.max(1, Math.round(p.bytes / 1024))} KB`, choose: () => pick(`gm:${p.id}`) });
    }
    groups = [modelled, ...byGroup];
    ui.status.textContent = 'General MIDI sounds: MuseScore_General (MIT). Each one downloads when you pick it.';
  } catch {
    ui.status.textContent = "The General MIDI list couldn't be loaded. Try again later, or open a SoundFont file.";
  }
  render(groups);
}

async function openFile(file) {
  if (!file) return;
  ui.status.textContent = `Reading ${file.name}…`;
  try {
    const { buffer, list } = await readFile(file);
    const items = list.map((p) => ({
      name: p.name || `Preset ${p.program}`,
      detail: p.drum ? 'drum kit' : `bank ${p.bank}, program ${p.program}`,
      choose: async () => {
        try {
          pick(await addPreset(buffer, p));
        } catch {
          ui.status.textContent = 'That preset could not be added in this browser.';
        }
      },
    }));
    groups = [[`From ${file.name}`, items], ...groups.filter(([g]) => !g.startsWith('From '))];
    ui.search.value = '';
    ui.status.textContent = 'Your file stays in this browser. Pick a preset.';
    render(groups);
  } catch (e) {
    ui.status.textContent = e.message;
  }
}

function build() {
  ui.search = el('input', { class: 'input', type: 'search', placeholder: 'Search', 'aria-label': 'Search instruments', oninput: () => render(groups) });
  ui.status = el('p', { class: 'small muted', role: 'status' });
  ui.list = el('div', { class: 'picker-groups' });
  ui.file = el('input', { type: 'file', accept: '.sf2,.sf3,.dls', hidden: true, 'aria-label': 'SoundFont file', onchange: (e) => {
    openFile(e.target.files[0]);
    e.target.value = '';
  } });
  dialog = el('dialog', { class: 'studio-dialog', 'aria-labelledby': 'pickerTitle' },
    el('h2', { id: 'pickerTitle', class: 'tool-title' }, 'More instruments'),
    el('div', { class: 'toolbar-group' }, ui.search, button('Open a SoundFont file…', () => ui.file.click()), button('Close', () => dialog.close())),
    ui.status, ui.list, ui.file);
  document.body.append(dialog);
}

/** Shows the list; calls back with the chosen instrument id. */
export function pickInstrument(callback) {
  if (!dialog) build();
  done = callback;
  dialog.showModal();
  if (groups.length === 1) load();
}
