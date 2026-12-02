/** Saved projects and the autosaved session, in this browser's IndexedDB. Nothing is uploaded. */
const DB = 'dds-beats-projects';

let opening = null;

function open() {
  opening ||= new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('No IndexedDB'));
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion < 1) {
        req.result.createObjectStore('projects', { keyPath: 'id' });
        req.result.createObjectStore('state');
      }
      if (oldVersion < 2) req.result.createObjectStore('soundfonts');
    };
    req.onsuccess = () => {
      // A newer version of the page in another tab needs this connection out of the way
      req.result.onversionchange = () => {
        req.result.close();
        opening = null;
      };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Storage is busy'));
  });
  opening.catch(() => (opening = null));
  return opening;
}

async function run(store, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = work(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('Storage failed'));
  });
}

export const listProjects = async () => (await run('projects', 'readonly', (s) => s.getAll())).sort((a, b) => b.updated - a.updated);
export const getProject = (id) => run('projects', 'readonly', (s) => s.get(id));
export const putProject = (id, project) => run('projects', 'readwrite', (s) => s.put({ id, name: project.name, updated: Date.now(), data: project }));
export const deleteProject = (id) => run('projects', 'readwrite', (s) => s.delete(id));
export const getAutosave = () => run('state', 'readonly', (s) => s.get('autosave'));
export const getSoundfont = (id) => run('soundfonts', 'readonly', (s) => s.get(id));
export const putSoundfont = (id, name, data) => run('soundfonts', 'readwrite', (s) => s.put({ name, data }, id));
export const putAutosave = (value) => run('state', 'readwrite', (s) => s.put(value, 'autosave'));
