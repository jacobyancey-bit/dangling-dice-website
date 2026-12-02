/**
 * Keeps the number of sounding voices under a limit. Pure bookkeeping (tested in Node): a voice is
 * any object with { startTime, isReleased, velocity } and the caller decides how to silence one.
 */
export class VoiceLimiter {
  constructor(limit) {
    this.limit = limit;
    this.voices = new Set();
  }

  /** Adds a voice and returns the voices to silence to stay within the limit. */
  add(voice) {
    const stolen = [];
    while (this.voices.size >= this.limit) {
      const victim = this.victim();
      this.voices.delete(victim);
      stolen.push(victim);
    }
    this.voices.add(voice);
    return stolen;
  }

  remove(voice) {
    this.voices.delete(voice);
  }

  /** Released voices go first, then the quietest of the oldest half. */
  victim() {
    const byAge = [...this.voices].sort((a, b) => a.startTime - b.startTime);
    const released = byAge.find((v) => v.isReleased);
    if (released) return released;
    return byAge.slice(0, Math.max(1, Math.ceil(byAge.length / 2)))
      .reduce((q, v) => (v.velocity < q.velocity ? v : q));
  }
}
