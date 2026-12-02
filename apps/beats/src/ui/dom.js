/** Builds an element: el('button', { class: 'btn', onclick }, 'Save'). Text is always set as text, never HTML. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const button = (text, onclick, props = {}) => el('button', { type: 'button', class: 'btn btn-sm', onclick, ...props }, text);

/** True while the visitor is typing somewhere the browser's own undo and letters should win. */
export function typing() {
  const a = document.activeElement;
  if (!a) return false;
  if (a.tagName === 'INPUT') return !['range', 'checkbox', 'radio', 'button', 'file', 'color'].includes(a.type);
  return a.tagName === 'TEXTAREA' || a.isContentEditable;
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const fileName = (text) => text.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'Beats_project';
