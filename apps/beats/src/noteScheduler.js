/**
 * Runs callbacks a little ahead of an audio-clock time, passing them that exact time so they can
 * schedule Web Audio events on it. Timers here only decide when to look; they never decide when a
 * note sounds. Used for everything that isn't on the project transport's own grid: note releases,
 * strums, grooves, slices and the loops in the producer tools.
 *
 * No browser APIs beyond timers, so it is tested in Node (apps/api/tests/beatsScheduler.test.js).
 */
export class NoteScheduler {
  /**
   * @param {() => number} now current audio time in seconds
   */
  constructor(now, { lookahead = 0.1, intervalMs = 25 } = {}) {
    this.now = now;
    this.lookahead = lookahead;
    this.intervalMs = intervalMs;
    this.queue = []; // { id, time, fn }, earliest first
    this.nextId = 1;
    this.timer = null;
  }

  /** Calls fn(time) shortly before `time` (at once if it is already due). Returns an id for cancel(). */
  at(time, fn) {
    const entry = { id: this.nextId++, time, fn };
    if (time <= this.now() + this.lookahead) {
      this.run(entry);
      return entry.id;
    }
    let i = this.queue.length;
    while (i > 0 && this.queue[i - 1].time > time) i--;
    this.queue.splice(i, 0, entry);
    if (this.timer === null) this.timer = setInterval(() => this.tick(), this.intervalMs);
    return entry.id;
  }

  cancel(id) {
    const i = this.queue.findIndex((e) => e.id === id);
    if (i !== -1) this.queue.splice(i, 1);
    if (this.queue.length === 0) this.stopTimer();
  }

  tick() {
    const horizon = this.now() + this.lookahead;
    while (this.queue.length > 0 && this.queue[0].time <= horizon) this.run(this.queue.shift());
    if (this.queue.length === 0) this.stopTimer();
  }

  run(entry) {
    try {
      entry.fn(entry.time);
    } catch (e) {
      console.error('[NoteScheduler]', e);
    }
  }

  stopTimer() {
    clearInterval(this.timer);
    this.timer = null;
  }
}
