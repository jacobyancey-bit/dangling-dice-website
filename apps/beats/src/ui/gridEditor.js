/**
 * A canvas editor of bars on rows against time: notes on keys, drum hits on lanes, clips on tracks.
 * Draw by clicking, drag to move, drag the right edge to resize, shift-drag to select, Delete to remove.
 * Everything also works from the keyboard: arrows move the selection (or a cursor), Enter draws.
 *
 * source: {
 *   rows() -> [{ label, dark, color }], items() -> any[], total() -> units across,
 *   get(item) -> { row, start, len, strength?, color? }, put(item, { row, start, len }),
 *   add(row, start) -> item, remove(items), snap() -> units (0 = free), minLen, resizable,
 *   commit(), audition?(row), copyable
 * }
 */
import { el } from './dom.js';

const GUTTER = 92;
const RULER = 18;
const EDGE = 7;
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export class GridEditor {
  constructor(source, { rowHeight = 16, unitWidth = 18, label = 'Editor', height = 340, stepsPerBeat = 4, unitsPerBar = 16, labelEvery = unitsPerBar } = {}) {
    Object.assign(this, { source, rowHeight, unitWidth, stepsPerBeat, unitsPerBar, labelEvery });
    this.selection = new Set();
    this.cursor = { row: 0, start: 0 };
    this.playhead = -1;
    this.drag = null;
    this.canvas = el('canvas', { tabindex: '0', role: 'application', 'aria-label': label, class: 'grid-canvas' });
    this.space = el('div', { class: 'grid-space' }, this.canvas);
    this.root = el('div', { class: 'grid-scroll', style: `height:${height}px` }, this.space);
    this.live = el('span', { class: 'sr-only', role: 'status' });
    this.root.append(this.live);
    this.root.addEventListener('scroll', () => this.draw());
    new ResizeObserver(() => this.refresh()).observe(this.root);
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', (e) => this.up(e, true));
    c.addEventListener('dblclick', (e) => this.double(e));
    c.addEventListener('contextmenu', (e) => {
      const hit = this.hit(this.point(e));
      if (!hit) return;
      e.preventDefault();
      this.removeItems([hit.item]);
    });
    c.addEventListener('keydown', (e) => this.key(e));
    c.addEventListener('focus', () => this.draw());
    c.addEventListener('blur', () => this.draw());
  }

  /** Touch: scrolling and editing can't both be a drag, so the view has a switch. */
  set touchEdits(on) {
    this.canvas.style.touchAction = on ? 'none' : 'auto';
    this.scrollOnly = !on;
  }

  refresh() {
    const rows = this.source.rows();
    for (const i of this.selection) if (!this.source.items().includes(i)) this.selection.delete(i);
    this.space.style.width = `${GUTTER + this.source.total() * this.unitWidth}px`;
    this.space.style.height = `${RULER + rows.length * this.rowHeight}px`;
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
    this.draw();
  }

  draw() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.paint();
    });
  }

  setPlayhead(unit) {
    if (unit === this.playhead) return;
    this.playhead = unit;
    if (this.root.isConnected && this.root.offsetParent) this.draw();
  }

  paint() {
    const g = this.canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    if (!w || !h) return;
    const { scrollLeft: sx, scrollTop: sy } = this.root;
    const { rowHeight: rh, unitWidth: uw } = this;
    const c = { canvas: css('--dds-canvas'), surface: css('--dds-surface'), subtle: css('--dds-surface-subtle'), line: css('--dds-border-color'), strong: css('--dds-border-control'), ink: css('--dds-ink'), muted: css('--dds-ink-muted'), accent: css('--dds-accent'), font: css('--dds-font-mono') };
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = c.canvas;
    g.fillRect(0, 0, w, h);
    const rows = this.source.rows();
    const total = this.source.total();
    const firstRow = Math.max(0, Math.floor(sy / rh));
    const lastRow = Math.min(rows.length - 1, Math.ceil((sy + h) / rh));
    const X = (u) => GUTTER + u * uw - sx;
    const Y = (r) => RULER + r * rh - sy;

    for (let r = firstRow; r <= lastRow; r++) {
      g.fillStyle = rows[r].dark ? c.canvas : c.surface;
      g.fillRect(GUTTER, Y(r), w, rh);
      g.fillStyle = c.line;
      g.fillRect(GUTTER, Y(r) + rh - 1, w, 1);
    }
    const u0 = Math.max(0, Math.floor(sx / uw));
    const u1 = Math.min(total, Math.ceil((sx + w) / uw));
    const gridStep = uw >= 8 ? 1 : this.stepsPerBeat;
    for (let u = u0; u <= u1; u++) {
      if (u % gridStep) continue;
      const bar = u % this.unitsPerBar === 0;
      g.fillStyle = bar || u % this.stepsPerBeat === 0 ? c.strong : c.line;
      g.globalAlpha = bar ? 1 : 0.5;
      g.fillRect(X(u), RULER, 1, h);
      g.globalAlpha = 1;
    }

    g.font = `11px ${c.font}`;
    g.textBaseline = 'middle';
    for (const item of this.source.items()) {
      const it = this.source.get(item);
      if (it.row < firstRow - 1 || it.row > lastRow + 1) continue;
      const x = X(it.start);
      const ww = Math.max(4, it.len * uw - 1);
      if (x + ww < GUTTER || x > w) continue;
      const on = this.selection.has(item);
      g.globalAlpha = 0.45 + 0.55 * (it.strength ?? 1);
      g.fillStyle = it.color || css('--dds-viz-2');
      g.fillRect(x, Y(it.row) + 1, ww, rh - 3);
      g.globalAlpha = 1;
      if (on) {
        g.strokeStyle = c.ink;
        g.lineWidth = 2;
        g.strokeRect(x + 1, Y(it.row) + 2, ww - 2, rh - 5);
      }
    }
    if (document.activeElement === this.canvas && !this.selection.size) {
      g.strokeStyle = c.accent;
      g.lineWidth = 2;
      g.strokeRect(X(this.cursor.start) + 1, Y(this.cursor.row) + 1, Math.max(6, (this.source.snap() || 1) * uw - 2), rh - 3);
    }
    if (this.drag?.box) {
      const b = this.drag.box;
      g.strokeStyle = c.ink;
      g.lineWidth = 1;
      g.strokeRect(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1), Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
    }
    if (this.playhead >= 0) {
      g.fillStyle = c.ink;
      g.fillRect(X(this.playhead), RULER, 2, h);
    }

    // Labels and ruler over the top
    g.fillStyle = c.subtle;
    g.fillRect(0, 0, w, RULER);
    g.fillStyle = c.muted;
    for (let u = u0 - (u0 % this.labelEvery); u < total && u <= u1; u += this.labelEvery) if (X(u) >= GUTTER - 1) g.fillText(String(u / this.unitsPerBar + 1), X(u) + 4, RULER / 2);
    g.fillStyle = c.subtle;
    g.fillRect(0, RULER, GUTTER, h);
    for (let r = firstRow; r <= lastRow; r++) {
      if (Y(r) < RULER - rh) continue;
      g.fillStyle = rows[r].dark ? c.muted : c.ink;
      if (rows[r].label) g.fillText(rows[r].label, 6, Y(r) + rh / 2, GUTTER - 10);
      g.fillStyle = c.line;
      g.fillRect(0, Y(r) + rh - 1, GUTTER, 1);
    }
    g.fillStyle = c.subtle;
    g.fillRect(0, 0, GUTTER, RULER);
    g.fillStyle = c.strong;
    g.fillRect(GUTTER - 1, 0, 1, h);
  }

  // ---- Pointer -------------------------------------------------------------

  point(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    return { x, y, unit: (x - GUTTER + this.root.scrollLeft) / this.unitWidth, row: Math.floor((y - RULER + this.root.scrollTop) / this.rowHeight) };
  }

  hit({ x, unit, row }) {
    if (x < GUTTER) return null;
    const items = this.source.items();
    for (let i = items.length - 1; i >= 0; i--) {
      const it = this.source.get(items[i]);
      const end = Math.max(it.start + it.len, it.start + 4 / this.unitWidth);
      if (it.row === row && unit >= it.start && unit <= end) {
        return { item: items[i], edge: this.source.resizable !== false && (end - unit) * this.unitWidth < Math.min(EDGE, (it.len * this.unitWidth) / 2) };
      }
    }
    return null;
  }

  snapped(unit) {
    const s = this.source.snap();
    return s ? Math.floor(unit / s + 1e-9) * s : unit;
  }

  rounded(delta) {
    const s = this.source.snap();
    return s ? Math.round(delta / s) * s : delta;
  }

  down(e) {
    if (e.button !== 0) return;
    const p = this.point(e);
    this.canvas.focus({ preventScroll: true });
    if (this.scrollOnly && e.pointerType === 'touch') {
      this.drag = { tap: p };
      return;
    }
    if (p.y < RULER) return;
    if (p.x < GUTTER) {
      this.source.audition?.(p.row);
      return;
    }
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    this.begin(p, e.shiftKey || e.ctrlKey || e.metaKey);
  }

  begin(p, extend) {
    const hit = this.hit(p);
    if (hit) {
      if (extend) {
        if (this.selection.has(hit.item)) this.selection.delete(hit.item);
        else this.selection.add(hit.item);
      } else if (!this.selection.has(hit.item)) {
        this.selection = new Set([hit.item]);
      }
      this.drag = { from: p, edge: hit.edge, moved: false, originals: [...this.selection].map((item) => [item, { ...this.source.get(item) }]) };
      if (!hit.edge) this.source.audition?.(p.row);
    } else if (extend) {
      this.drag = { from: p, box: { x0: p.x, y0: p.y, x1: p.x, y1: p.y } };
    } else {
      this.selection.clear();
      this.draw();
      if (p.row < 0 || p.row >= this.source.rows().length || p.unit < 0 || p.unit >= this.source.total()) return;
      const item = this.source.add(p.row, this.snapped(p.unit));
      if (!item) return;
      this.selection = new Set([item]);
      this.created = { item, at: performance.now() };
      this.source.audition?.(p.row);
      // Keep dragging to set its length
      this.drag = { from: { ...p, unit: this.source.get(item).start + this.source.get(item).len }, edge: this.source.resizable !== false, moved: true, created: true, originals: [[item, { ...this.source.get(item) }]] };
    }
    this.draw();
  }

  move(e) {
    const p = this.point(e);
    if (!this.drag || this.drag.tap) {
      if (e.pointerType !== 'touch') this.canvas.style.cursor = this.hit(p)?.edge ? 'ew-resize' : p.x < GUTTER ? 'pointer' : 'default';
      return;
    }
    const { from, box, edge, originals } = this.drag;
    if (box) {
      box.x1 = p.x;
      box.y1 = p.y;
      this.draw();
      return;
    }
    // A small twitch on a click isn't a move
    if (!this.drag.moved && Math.hypot(p.x - from.x, p.y - from.y) < 4) return;
    if (this.drag.created && p.unit < from.unit) return;
    this.drag.moved = true;
    this.apply(originals, this.rounded(p.unit - from.unit), edge ? 0 : p.row - from.row, edge);
    this.draw();
  }

  /** Moves or stretches items from where they started, keeping them all in range. */
  apply(originals, dUnit, dRow, edge) {
    const rows = this.source.rows().length;
    const total = this.source.total();
    if (edge) {
      for (const [item, o] of originals) this.source.put(item, { ...o, len: Math.max(this.source.minLen, Math.min(total - o.start, o.len + dUnit)) });
      return;
    }
    const du = Math.max(-Math.min(...originals.map(([, o]) => o.start)), Math.min(total - Math.max(...originals.map(([, o]) => o.start)) - this.source.minLen, dUnit));
    const dr = Math.max(-Math.min(...originals.map(([, o]) => o.row)), Math.min(rows - 1 - Math.max(...originals.map(([, o]) => o.row)), dRow));
    for (const [item, o] of originals) this.source.put(item, { ...o, start: o.start + du, row: o.row + dr });
  }

  up(e, cancelled = false) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.tap) {
      const p = this.point(e);
      if (cancelled || Math.hypot(p.x - d.tap.x, p.y - d.tap.y) > 8 || p.y < RULER) return;
      if (p.x < GUTTER) this.source.audition?.(p.row);
      else if (this.hit(p)) this.begin(p, false);
      this.drag = null;
      this.draw();
      return;
    }
    if (d.box) {
      const { x0, x1, y0, y1 } = d.box;
      const unit = (x) => (x - GUTTER + this.root.scrollLeft) / this.unitWidth;
      const row = (y) => Math.floor((y - RULER + this.root.scrollTop) / this.rowHeight);
      const [a, b, r0, r1] = [unit(Math.min(x0, x1)), unit(Math.max(x0, x1)), row(Math.min(y0, y1)), row(Math.max(y0, y1))];
      for (const item of this.source.items()) {
        const it = this.source.get(item);
        if (it.row >= r0 && it.row <= r1 && it.start < b && it.start + it.len > a) this.selection.add(item);
      }
    } else if (d.moved) {
      this.source.commit();
    }
    this.draw();
  }

  double(e) {
    const hit = this.hit(this.point(e));
    const fresh = hit && hit.item === this.created?.item && performance.now() - this.created.at < 700;
    if (hit && !fresh) this.removeItems([hit.item]);
  }

  removeItems(items) {
    if (!items.length) return;
    this.source.remove(items);
    items.forEach((i) => this.selection.delete(i));
    this.source.commit();
    this.draw();
  }

  // ---- Keyboard --------------------------------------------------------------

  say(text) {
    this.live.textContent = text;
  }

  key(e) {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    const items = [...this.selection];
    const step = this.source.snap() || 0.25;
    const done = () => {
      e.preventDefault();
      e.stopPropagation();
      this.draw();
    };
    if (mod && key === 'a') {
      this.selection = new Set(this.source.items());
      return done();
    }
    if (mod && key === 'c' && this.source.copyable) {
      this.clip = items.map((i) => ({ item: i, ...this.source.get(i) }));
      return done();
    }
    if (mod && (key === 'v' || key === 'd') && this.source.copyable) {
      const from = key === 'd' ? items.map((i) => ({ item: i, ...this.source.get(i) })) : this.clip || [];
      if (from.length) {
        const start = Math.min(...from.map((x) => x.start));
        const end = Math.max(...from.map((x) => x.start + x.len));
        const at = key === 'd' ? Math.ceil((end - start) / step) * step : this.cursor.start - start;
        const made = from.filter((x) => x.start + at < this.source.total() && x.start + at >= 0).map((x) => this.source.copy(x.item, { row: x.row, start: x.start + at, len: x.len })).filter(Boolean);
        this.selection = new Set(made);
        this.source.commit();
        if (key === 'v') this.cursor.start = Math.min(this.source.total() - step, this.cursor.start + Math.ceil((end - start) / step) * step);
      }
      return done();
    }
    if (mod || e.altKey) return undefined; // undo, save and the browser's own
    if (key === 'delete' || key === 'backspace') {
      this.removeItems(items);
      return done();
    }
    if (key === 'escape') {
      this.selection.clear();
      return done();
    }
    if (key === 'enter') {
      const item = this.source.add(this.cursor.row, this.cursor.start);
      if (item) {
        this.selection.clear();
        this.source.audition?.(this.cursor.row);
        this.source.commit();
        this.say('Added');
      }
      return done();
    }
    const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    if (!arrows[key]) return undefined;
    const [dx, dy] = arrows[key];
    if (items.length) {
      const originals = items.map((i) => [i, { ...this.source.get(i) }]);
      if (e.shiftKey && dx) this.apply(originals, dx * step, 0, true);
      else this.apply(originals, dx * step, dy * (e.shiftKey ? 12 : 1), false);
      this.source.commit();
    } else {
      this.cursor.row = Math.max(0, Math.min(this.source.rows().length - 1, this.cursor.row + dy * (e.shiftKey ? 12 : 1)));
      this.cursor.start = Math.max(0, Math.min(this.source.total() - step, this.cursor.start + dx * step));
      this.reveal(this.cursor.row, this.cursor.start);
      this.say(`${this.source.rows()[this.cursor.row].label || `row ${this.cursor.row + 1}`}, bar ${Math.floor(this.cursor.start / this.unitsPerBar) + 1}, ${(this.cursor.start % this.unitsPerBar) + 1}`);
    }
    return done();
  }

  reveal(row, unit) {
    const { root, rowHeight: rh, unitWidth: uw } = this;
    const y = row * rh;
    const x = unit * uw;
    if (y < root.scrollTop) root.scrollTop = y;
    if (y + rh + RULER > root.scrollTop + root.clientHeight) root.scrollTop = y + rh * 2 + RULER - root.clientHeight;
    if (x < root.scrollLeft) root.scrollLeft = x;
    if (x + uw * 2 + GUTTER > root.scrollLeft + root.clientWidth) root.scrollLeft = x + uw * 4 + GUTTER - root.clientWidth;
  }
}
