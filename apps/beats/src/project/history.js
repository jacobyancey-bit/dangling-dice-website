/** Undo and redo over whole-project snapshots (JSON strings). No browser APIs; tested in Node. */
export class History {
  /** limit: most snapshots kept; maxChars: most text kept, so a long session with a big project stays small. */
  constructor(limit = 100, maxChars = 20e6) {
    this.limit = limit;
    this.maxChars = maxChars;
    this.reset(null);
  }

  reset(state) {
    this.past = [];
    this.future = [];
    this.present = state;
  }

  /** Records a new state. Returns false when nothing changed. */
  push(state) {
    if (state === this.present) return false;
    if (this.present !== null) this.past.push(this.present);
    this.present = state;
    this.future = [];
    let chars = this.past.reduce((n, s) => n + s.length, 0);
    while (this.past.length > this.limit || (chars > this.maxChars && this.past.length > 1)) chars -= this.past.shift().length;
    return true;
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }

  /** The state to go back to, or null. */
  undo() {
    if (!this.canUndo) return null;
    this.future.push(this.present);
    this.present = this.past.pop();
    return this.present;
  }

  redo() {
    if (!this.canRedo) return null;
    this.past.push(this.present);
    this.present = this.future.pop();
    return this.present;
  }
}
