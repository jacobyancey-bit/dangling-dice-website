/**
 * Keeps tabs apart. Each tab autosaves under its own session, so two tabs never overwrite each other, and
 * tabs tell each other which saved project they have open.
 *
 * A session is an autosave key. The tab that uses it holds a Web Lock of that name until it closes; a
 * reload gets its session back through sessionStorage.
 */
const KEY = 'dds-beats-session';
const FIRST = 'autosave'; // the key the one shared autosave used before sessions
const RELOAD_WAIT = 1500; // ms for the page being replaced to let go of its lock

const lockName = (id) => `dds-beats:${id}`;
const newSession = () => `${FIRST}-${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`;

/** Takes a session's lock and keeps it until the tab closes. Resolves to whether it was free. */
function take(id, wait = 0) {
  return new Promise((resolve) => {
    const abort = new AbortController();
    if (wait) setTimeout(() => abort.abort(), wait);
    const options = wait ? { signal: abort.signal } : { ifAvailable: true };
    navigator.locks.request(lockName(id), options, (lock) => {
      resolve(!!lock);
      return lock ? new Promise(() => {}) : undefined;
    }).catch(() => resolve(false));
  });
}

async function othersOpen() {
  const { held = [] } = await navigator.locks.query();
  return held.some((l) => l.name.startsWith(lockName(FIRST)));
}

function remembered() {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function remember(id) {
  try {
    sessionStorage.setItem(KEY, id);
  } catch { /* storage is blocked: a reload starts a new session */ }
}

/**
 * Chooses this tab's session. `sessions` are the stored keys, the last used first.
 * Returns { id, from }: the key to save under and the key whose project to start with (or null).
 */
export async function claimSession(sessions) {
  const own = remembered();
  let result;
  if (!navigator.locks) {
    // No way to know what other tabs hold: a reload keeps its own, a new tab saves to a new key
    result = own ? { id: own, from: own } : { id: newSession(), from: sessions[0] || null };
  } else if (own && (await take(own, RELOAD_WAIT))) {
    result = { id: own, from: own };
  } else if (own) {
    result = { id: newSession(), from: own }; // a duplicated tab: it starts as a copy
  } else if (sessions.length && !(await othersOpen()) && (await take(sessions[0]))) {
    result = { id: sessions[0], from: sessions[0] }; // the only tab: carry on where the last one stopped
  } else {
    result = { id: newSession(), from: null };
  }
  if (navigator.locks && result.id !== result.from) await take(result.id);
  remember(result.id);
  return result;
}

/** Sessions no open tab is using. Without locks nothing is known, so none. */
export async function unusedSessions(sessions) {
  if (!navigator.locks) return [];
  const { held = [] } = await navigator.locks.query();
  const names = new Set(held.map((l) => l.name));
  return sessions.filter((id) => !names.has(lockName(id)));
}

/**
 * Tells other tabs which saved project this one has open. onShared(true) when another tab has the same
 * one. Returns a function to call with the id (or null) whenever it changes.
 */
export function watchOpenProject(onShared) {
  if (!('BroadcastChannel' in globalThis)) return () => {};
  const channel = new BroadcastChannel('dds-beats-projects');
  const tab = crypto.randomUUID?.() || Math.random().toString(36).slice(2);
  const peers = new Map(); // tab -> project id
  let mine = null;
  let shared = false;

  const check = () => {
    const now = !!mine && [...peers.values()].includes(mine);
    if (now !== shared) onShared((shared = now));
  };
  const say = (ask) => channel.postMessage({ tab, id: mine, ask });

  channel.onmessage = ({ data }) => {
    if (!data || data.tab === tab) return;
    if (data.id) peers.set(data.tab, data.id);
    else peers.delete(data.tab);
    if (data.ask) say(false);
    check();
  };
  addEventListener('pagehide', () => channel.postMessage({ tab, id: null }));
  addEventListener('pageshow', (e) => {
    if (e.persisted) say(true);
  });
  say(true);

  return (id) => {
    if (id === mine) return;
    mine = id;
    say(true);
    check();
  };
}
