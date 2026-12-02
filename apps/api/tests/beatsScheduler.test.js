import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { NoteScheduler } from '../../beats/src/noteScheduler.js';

describe('Beats note scheduler', () => {
  let clock, s;
  beforeEach(() => {
    mock.timers.enable({ apis: ['setInterval'] });
    clock = 0;
    s = new NoteScheduler(() => clock);
  });
  afterEach(() => mock.timers.reset());
  const advance = (sec, steps = Math.round(sec / 0.025)) => {
    for (let i = 0; i < steps; i++) {
      clock += sec / steps;
      mock.timers.tick(25);
    }
  };

  it('SCHED-01: passes each callback its exact time, in order, within the lookahead', () => {
    const seen = [];
    for (const t of [0.9, 0.3, 0.6]) s.at(t, (at) => seen.push({ at, early: at - clock }));
    advance(1);
    assert.deepEqual(seen.map((e) => e.at), [0.3, 0.6, 0.9]);
    for (const { early } of seen) assert.ok(early > 0 && early <= 0.1 + 1e-9, `called ${early}s early`);
  });

  it('SCHED-02: a late timer changes when it looks, not the time it passes on', () => {
    const seen = [];
    [0.2, 0.3, 0.4].forEach((t) => s.at(t, (at) => seen.push(at)));
    clock = 0.35; // the main thread was blocked
    mock.timers.tick(25);
    assert.deepEqual(seen, [0.2, 0.3, 0.4]);
  });

  it('SCHED-03: runs due work at once, cancels, and stops its timer when idle', () => {
    let hits = 0;
    s.at(0.05, () => hits++);
    assert.equal(hits, 1);
    s.cancel(s.at(1, () => hits++));
    assert.equal(s.timer, null);
    advance(2);
    assert.equal(hits, 1);
  });

  it('SCHED-04: one failing callback does not stop the others', () => {
    const err = mock.method(console, 'error', () => {});
    let ok = false;
    s.at(0.5, () => { throw new Error('boom'); });
    s.at(0.6, () => { ok = true; });
    advance(1);
    assert.ok(ok);
    assert.equal(err.mock.callCount(), 1);
    err.mock.restore();
  });
});
