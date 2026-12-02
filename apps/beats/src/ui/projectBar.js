/**
 * The project bar: name, save, open, undo, redo, project files. Loaded after the page, so it costs
 * the first load nothing. Every change is autosaved to this browser and can be undone.
 */
import { projectTransport as transport } from '../projectTransport.js';
import { instrumentEngine } from '../instrumentEngine.js';
import { createProject } from '../project/model.js';
import { History } from '../project/history.js';
import * as store from '../project/store.js';
import { claimSession, unusedSessions, watchOpenProject } from '../project/session.js';
import { button, download, el, fileName, typing } from './dom.js';
import './studio.css';

const SETTLE_MS = 300; // a run of changes (a knob drag, live recording) becomes one undo step
const MAX_FILE = 8e6;
const KEEP_SESSIONS = 20; // autosaves of closed tabs

const history = new History();
let savedId = null; // the saved project this session belongs to
let session = null; // where this tab autosaves
let shared = false; // another tab has the same saved project open
let announce = () => {};
let timer = null;
let canStore = true;
let touched = false;
const ui = {};
const toast = (msg, type) => window.showToast?.(msg, type);

function snapshot() {
  transport.project.instrument = instrumentEngine.activeInstrumentId;
  return JSON.stringify({ id: savedId, project: transport.project });
}

/** Takes the current project as a step in the history, and autosaves it. */
function commit() {
  clearTimeout(timer);
  timer = null;
  touched = true;
  if (!history.push(snapshot())) return;
  render();
  autosave();
}

function later() {
  touched = true;
  clearTimeout(timer);
  timer = setTimeout(commit, SETTLE_MS);
}

async function autosave() {
  if (!session) return; // still being chosen
  try {
    await store.putAutosave(session, JSON.parse(history.present));
    canStore = true;
  } catch {
    canStore = false;
  }
  renderStatus();
}

function apply(state) {
  const { id, project } = JSON.parse(state);
  savedId = id;
  transport.loadProject(project);
  clearTimeout(timer);
  timer = null;
  render();
  autosave();
}

export function undo() {
  if (timer) commit();
  const state = history.undo();
  if (state) apply(state);
}

export function redo() {
  if (timer) commit();
  const state = history.redo();
  if (state) apply(state);
}

/** Replaces the project as one undoable step. */
export function replaceProject(data, id = null) {
  if (timer) commit();
  transport.stop();
  transport.loadProject(data); // throws before anything changes if it isn't a project
  savedId = id;
  commit();
}

async function save() {
  commit();
  savedId ||= crypto.randomUUID?.() || `p${Date.now()}`;
  try {
    await store.putProject(savedId, JSON.parse(snapshot()).project);
    commit();
    toast(`Saved “${transport.project.name}” in this browser`, 'success');
  } catch {
    toast('This browser refused to save. Export the project to a file instead.', 'error');
  }
  render();
}

function exportFile() {
  commit();
  download(new Blob([JSON.stringify(transport.project)], { type: 'application/json' }), `${fileName(transport.project.name)}.beats.json`);
}

async function importFile(file) {
  if (!file) return;
  try {
    if (file.size > MAX_FILE) throw new Error('This file is too large to be a Beats project.');
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new Error('This file is not a Beats project.');
    }
    replaceProject(data);
    ui.dialog.close();
    toast(`Opened “${transport.project.name}”. Undo brings the previous project back.`, 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}

/** Autosaves no open tab uses, with notes that aren't in a saved project. */
async function closedSessions(saved) {
  const all = await store.listAutosaves();
  const free = new Set(await unusedSessions(all.map((x) => x.session)));
  return all.filter((x) => free.has(x.session) && x.session !== session && x.project?.tracks?.some?.((t) => t.notes?.length)
    && JSON.stringify(saved.find((p) => p.id === x.id)?.data) !== JSON.stringify(x.project));
}

/** Forgets the oldest autosaves of closed tabs. */
async function prune(all) {
  const free = await unusedSessions(all.map((x) => x.session));
  for (const old of free.filter((x) => x !== session).slice(KEEP_SESSIONS)) await store.deleteAutosave(old);
}

async function openDialog() {
  ui.list.replaceChildren();
  ui.dialog.showModal();
  let items = [];
  let closed = [];
  try {
    items = await store.listProjects();
    closed = await closedSessions(items);
  } catch {
    ui.list.append(el('li', { class: 'muted small' }, "This browser doesn't allow saved projects here. You can still open project files."));
    return;
  }
  for (const { session: key, project, updated } of closed) {
    const name = project.name || 'Untitled';
    const row = el('li', { class: 'project-row' },
      el('span', { class: 'project-row-name' }, name, el('span', { class: 'muted small' }, ` · unsaved, from a closed tab${updated ? ` · ${new Date(updated).toLocaleString()}` : ''}`)),
      button('Open', () => {
        try {
          replaceProject(project);
          ui.dialog.close();
          toast(`Opened “${name}”. Undo brings the previous project back.`, 'success');
        } catch (e) {
          toast(e.message, 'error');
        }
      }, { 'aria-label': `Open the unsaved ${name}` }),
      button('Delete', async () => {
        if (!confirm(`Delete the unsaved “${name}”? This can't be undone.`)) return;
        try {
          await store.deleteAutosave(key);
          row.remove();
        } catch {
          toast('That could not be deleted.', 'error');
        }
      }, { 'aria-label': `Delete the unsaved ${name}` }));
    ui.list.append(row);
  }
  if (!items.length) ui.list.append(el('li', { class: 'muted small' }, 'No saved projects in this browser yet.'));
  for (const item of items) {
    const row = el('li', { class: 'project-row' },
      el('span', { class: 'project-row-name' }, item.name, el('span', { class: 'muted small' }, ` · ${new Date(item.updated).toLocaleString()}`)),
      button('Open', () => {
        try {
          replaceProject(item.data, item.id);
          ui.dialog.close();
          toast(`Opened “${item.name}”. Undo brings the previous project back.`, 'success');
        } catch (e) {
          toast(e.message, 'error');
        }
      }, { 'aria-label': `Open ${item.name}` }),
      button('Delete', async () => {
        if (!confirm(`Delete “${item.name}” from this browser? This can't be undone.`)) return;
        try {
          await store.deleteProject(item.id);
        } catch {
          toast('That project could not be deleted.', 'error');
          return;
        }
        if (savedId === item.id) savedId = null;
        render();
        row.remove();
      }, { 'aria-label': `Delete ${item.name}` }));
    ui.list.append(row);
  }
}

function renderStatus() {
  ui.warning.textContent = shared ? `“${transport.project.name}” is open in another tab too. Saving here replaces what is saved there.` : '';
  ui.status.textContent = canStore ? 'Autosaved in this browser' : "Autosave is off in this browser: export a file to keep your work";
}

function render() {
  ui.undo.disabled = !history.canUndo;
  ui.redo.disabled = !history.canRedo;
  announce(savedId);
  if (document.activeElement !== ui.name) ui.name.value = transport.project.name;
}

function build(root) {
  ui.name = el('input', {
    id: 'projectNameInput', class: 'input', type: 'text', maxlength: 80, 'aria-label': 'Project name', value: transport.project.name,
    onchange: (e) => {
      transport.project.name = e.target.value.trim().slice(0, 80) || 'Untitled';
      e.target.value = transport.project.name;
      commit();
    },
  });
  ui.undo = button('Undo', undo, { id: 'projectUndoBtn', title: 'Undo (Ctrl+Z)' });
  ui.redo = button('Redo', redo, { id: 'projectRedoBtn', title: 'Redo (Ctrl+Shift+Z or Ctrl+Y)' });
  ui.status = el('span', { class: 'small muted', role: 'status' });
  ui.warning = el('span', { id: 'projectTabWarning', class: 'small', role: 'alert' });
  ui.list = el('ul', { class: 'project-list' });
  ui.file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Project file', onchange: (e) => {
    importFile(e.target.files[0]);
    e.target.value = '';
  } });
  ui.dialog = el('dialog', { class: 'studio-dialog', 'aria-labelledby': 'projectDialogTitle' },
    el('h2', { id: 'projectDialogTitle', class: 'tool-title' }, 'Open a project'),
    ui.list,
    el('div', { class: 'toolbar-group' },
      button('Open a project file…', () => ui.file.click()),
      button('Close', () => ui.dialog.close())),
    ui.file);
  root.append(
    ui.name,
    el('div', { class: 'toolbar-group' },
      ui.undo, ui.redo,
      button('Save', save, { id: 'projectSaveBtn', title: 'Save in this browser (Ctrl+S)' }),
      button('Open…', openDialog, { id: 'projectOpenBtn' }),
      button('New', () => {
        replaceProject(createProject());
        toast('New project. Undo brings the previous one back.', 'info');
      }, { id: 'projectNewBtn' }),
      button('Export project file', exportFile, { id: 'projectExportBtn' })),
    ui.status, ui.warning, ui.dialog);
}

const isMac = /Mac|iP(hone|ad|od)/.test(navigator.platform);

function onKey(e) {
  if (!(isMac ? e.metaKey : e.ctrlKey) || e.altKey || document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  if (key === 's' && !e.shiftKey) {
    e.preventDefault();
    if (document.activeElement === ui.name) ui.name.blur();
    save();
    return;
  }
  if (typing()) return;
  if (key === 'z' || key === 'y') {
    e.preventDefault();
    if (key === 'y' || e.shiftKey) redo();
    else undo();
  }
}

export async function initProjectBar(root) {
  build(root);
  // Until the last session is read, only note whether the visitor has already started something
  const early = transport.subscribe((event) => {
    if (event === 'trackUpdated' || event === 'projectChanged' || event === 'bpm' || event === 'loopBars') touched = true;
  });
  let last = null;
  try {
    const all = await store.listAutosaves();
    const claim = await claimSession(all.map((x) => x.session));
    session = claim.id;
    last = all.find((x) => x.session === claim.from) || null;
    prune(all).catch(() => {});
  } catch {
    canStore = false;
    session ||= `autosave-${Date.now()}`;
  }
  early();
  if (last && !touched) {
    try {
      transport.loadProject(last.project);
      savedId = last.id || null;
    } catch { /* unreadable: start fresh */ }
  }
  history.reset(snapshot());
  transport.subscribe((event) => {
    if (['trackUpdated', 'projectChanged', 'bpm', 'loopBars'].includes(event)) later();
  });
  // Leaving the page doesn't wait for the timer
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && timer) commit();
  });
  window.addEventListener('keydown', onKey);
  announce = watchOpenProject((now) => {
    shared = now;
    renderStatus();
  });
  render();
  renderStatus();
}
