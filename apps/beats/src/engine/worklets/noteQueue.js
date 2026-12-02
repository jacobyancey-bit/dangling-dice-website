/**
 * Shared by the instrument worklets: notes arrive ahead of time with an audio-clock time, and each block
 * is rendered in pieces so that every note starts on its exact sample. Tested in Node.
 *
 * Messages: ['on', time, note, velocity 0-1, id], ['off', time, note, id], and ['cancel', 0, note, id] to take
 * back a note that hasn't started. An off only ends the note that
 * its id started, so a late one can't cut a newer note on the same key.
 */
export class NoteQueue {
  constructor(events = []) {
    this.events = [];
    this.held = new Map(); // note -> id
    events.forEach((e) => this.add(e));
  }

  /** Keeps events in time order; at equal times, offs come before ons. */
  add(e) {
    const { events } = this;
    if (e[0] === 'cancel') {
      if (this.held.get(e[2]) !== e[3]) this.events = events.filter((x) => (x[0] === 'on' ? x[4] : x[3]) !== e[3]);
      return;
    }
    let i = events.length;
    while (i > 0 && (events[i - 1][1] > e[1] || (events[i - 1][1] === e[1] && e[0] === 'off' && events[i - 1][0] === 'on'))) i--;
    events.splice(i, 0, e);
  }

  clear() {
    this.events.length = 0;
    this.held.clear();
  }

  /**
   * Renders one block starting at `time`. on(note, velocity) and off(note) act on the synth;
   * render(start, count) makes the samples between them.
   */
  run(time, sampleRate, frames, { on, off, render }) {
    let at = 0;
    while (this.events.length) {
      const frame = Math.max(at, Math.round((this.events[0][1] - time) * sampleRate));
      if (frame >= frames) break;
      if (frame > at) {
        render(at, frame - at);
        at = frame;
      }
      const e = this.events.shift();
      const note = e[2];
      if (e[0] === 'on') {
        if (this.held.has(note)) off(note);
        this.held.set(note, e[4]);
        on(note, e[3]);
      } else if (this.held.get(note) === e[3]) {
        this.held.delete(note);
        off(note);
      }
    }
    if (at < frames) render(at, frames - at);
  }
}
