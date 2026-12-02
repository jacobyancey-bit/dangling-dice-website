// The Beats project model: defaults, migration, limits, MIDI from many tracks.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createProject, createTrack, isAudible, normalizeProject, swingOffset, MAX_TRACKS, MAX_NOTES, PROJECT_VERSION } from '../../beats/src/project/model.js';
import { EFFECTS, effectParams } from '../../beats/src/mixer/effects.js';
import { softLimitCurve } from '../../beats/src/mixer/mixer.js';
import { History } from '../../beats/src/project/history.js';
import { buildProjectMidi } from '../../beats/src/projectMidi.js';

describe('Beats project model', () => {
  it('PROJ-01: a new project has the piano and drum tracks and survives JSON unchanged', () => {
    const p = createProject();
    assert.deepEqual(p.tracks.map((t) => [t.id, t.kind, t.instrument]), [['piano', 'instrument', null], ['drums', 'drums', null]]);
    assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(p))), p);
  });

  it('PROJ-02: the old two-track shape migrates', () => {
    const p = normalizeProject({ bpm: 100, loopBars: 8, tracks: { piano: [{ step: 0, note: 60, durationSteps: 2, velocity: 0.5 }], drums: [{ step: 4, type: 'kick', note: 36, velocity: 1 }], chords: [] } });
    assert.equal(p.version, PROJECT_VERSION);
    assert.equal(p.loopBars, 8);
    assert.deepEqual(p.tracks.map((t) => t.notes.length), [1, 1]);
  });

  it('PROJ-03: bad values are clamped, junk is dropped, and non-projects are refused', () => {
    const p = normalizeProject({
      bpm: 9999, loopBars: 3, name: 42, extra: 'x',
      tracks: [
        { id: 'a', volume: -5, pan: 'left', sends: { reverb: 7 }, inserts: [{ type: 'nope' }, { type: 'eq', params: { low: 3, bad: 'x', __proto__: { y: 1 } } }], notes: [{ step: 1 }, { step: -4, note: 60 }, { step: 2.5, note: 200, velocity: 9 }, null] },
        { id: 'a' },
        ...Array.from({ length: 50 }, () => ({})),
      ],
    });
    assert.equal(p.bpm, 260);
    assert.equal(p.loopBars, 4);
    assert.equal(p.name, 'Untitled');
    assert.equal(p.extra, undefined);
    const a = p.tracks.find((t) => t.id === 'a');
    assert.deepEqual([a.volume, a.pan, a.sends.reverb], [0, 0, 1]);
    assert.deepEqual(a.inserts.map((e) => [e.type, e.params]), [['eq', { low: 3 }]]);
    assert.deepEqual(a.notes, [{ step: 0, note: 60, durationSteps: 2, velocity: 0.85 }, { step: 2.5, note: 127, durationSteps: 2, velocity: 1 }]);
    assert.equal(new Set(p.tracks.map((t) => t.id)).size, p.tracks.length);
    assert.ok(p.tracks.length <= MAX_TRACKS + 2);
    const many = createTrack({ notes: Array.from({ length: MAX_NOTES + 10 }, (_, i) => ({ step: i % 64, note: 60 })) });
    assert.equal(many.notes.length, MAX_NOTES);
    for (const bad of [null, 'x', [], 4]) assert.throws(() => normalizeProject(bad), /not a Beats project/);
    assert.throws(() => normalizeProject({ version: PROJECT_VERSION + 1, tracks: [] }), /newer version/);
  });

  it('PROJ-04: mute and solo', () => {
    const t = [createTrack({ id: 'a' }), createTrack({ id: 'b' }), createTrack({ id: 'c', mute: true })];
    const heard = () => t.filter((x) => isAudible(x, t)).map((x) => x.id);
    assert.deepEqual(heard(), ['a', 'b']);
    t[1].solo = true;
    assert.deepEqual(heard(), ['b']);
    t[2].solo = true;
    assert.deepEqual(heard(), ['b']); // muted stays muted
  });

  it('PROJ-05: swing moves only every second sixteenth', () => {
    assert.deepEqual([0, 1, 2, 3].map((s) => swingOffset(s, 0.25, 0.1)), [0, 0.025, 0, 0.025]);
  });

  it('PROJ-06: effects have a default inside the range of every parameter', () => {
    for (const [type, e] of Object.entries(EFFECTS)) {
      assert.deepEqual(Object.keys(e.defaults), Object.keys(e.ranges), type);
      for (const [k, [min, max]] of Object.entries(e.ranges)) assert.ok(e.defaults[k] >= min && e.defaults[k] <= max, `${type}.${k}`);
      assert.deepEqual(effectParams({ type }), e.defaults);
    }
    assert.equal(effectParams({ type: 'eq', params: { low: 99 } }).low, 18);
  });

  it('PROJ-07: the soft limit leaves normal levels alone, never reaches 1 and never folds back', () => {
    const c = softLimitCurve();
    const at = (x) => c[Math.round(((x / 4 + 1) / 2) * (c.length - 1))];
    for (const x of [-0.8, -0.3, 0, 0.5, 0.75]) assert.ok(Math.abs(at(x) - x) < 1e-3, `${x}`);
    assert.ok(at(4) < 1 && at(-4) > -1);
    for (let i = 1; i < c.length; i++) assert.ok(c[i] >= c[i - 1]);
  });

  it('PROJ-08: 16 tracks export as 16 MIDI tracks, drums on channel 10 and no instrument there', () => {
    const tracks = Array.from({ length: 16 }, (_, i) => createTrack({ name: `T${i}`, kind: i === 3 ? 'drums' : 'instrument', notes: i === 3 ? [{ step: 0, type: 'kick' }] : [{ step: 0, note: 60 }] }));
    const bytes = buildProjectMidi({ bpm: 120, loopBars: 4, song: { enabled: false }, swing: 0, tracks });
    assert.equal((bytes[10] << 8) | bytes[11], 16);
    const channels = [];
    for (let i = 0; i < bytes.length - 3; i++) if (bytes[i] === 0 && (bytes[i + 1] & 0xf0) === 0x90 && bytes[i + 3] > 0) channels.push(bytes[i + 1] & 0xf);
    assert.equal(channels.filter((c) => c === 9).length, 1);
    assert.equal(new Set(channels).size, 16);
  });

  it('PROJ-09: undo and redo walk the snapshots, a new change drops the redo, and the history stays small', () => {
    const h = new History(3);
    h.reset('a');
    assert.equal(h.push('a'), false);
    h.push('b');
    h.push('c');
    assert.deepEqual([h.undo(), h.undo(), h.undo()], ['b', 'a', null]);
    assert.equal(h.redo(), 'b');
    h.push('d');
    assert.equal(h.canRedo, false);
    assert.equal(h.undo(), 'b');
    for (const x of ['e', 'f', 'g', 'h', 'i']) h.push(x);
    assert.equal(h.past.length, 3);
    const big = new History(100, 50);
    big.reset('');
    for (let i = 0; i < 20; i++) big.push(String(i).padStart(10, '.'));
    assert.ok(big.past.join('').length <= 50);
  });
});
