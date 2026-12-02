// The Beats sampler engine: zone selection, crossfades, round robins, voice stealing, loading.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RoundRobin, rateFor, selectLayers, upToTier, validateManifest, velocityGain } from '../../beats/src/engine/zones.js';
import { VoiceLimiter } from '../../beats/src/engine/voices.js';
import { PackStore, paddingOf, wantsLite } from '../../beats/src/engine/loader.js';
import { NoteQueue } from '../../beats/src/engine/worklets/noteQueue.js';
import { PackSampler } from '../../beats/src/engine/sampler.js';
import { LITE, PACKS, DRUM_PACKS } from '../../beats/src/engine/packs.js';
import { MELODIC, DRUMS, SOURCES } from '../../../scripts/instrument-recipes.mjs';

const zone = (lo, hi, root, vlo, vhi, samples, extra = {}) => ({ lo, hi, root, vlo, vhi, samples, ...extra });
const make = (over = {}) => ({
  format: 'dds-pack', version: 1, id: 'test', licence: 'CC0', source: 'https://example.com',
  sets: [{ codec: 'opus', dir: 'opus', ext: 'ogg' }, { codec: 'aac', dir: 'aac', ext: 'm4a' }],
  xfade: 20,
  samples: Object.fromEntries(['soft', 'mid', 'loud', 'rr1', 'rr2', 'rel'].map((id) => [id, { bytes: 1, seconds: 1 }])),
  zones: [
    zone(58, 61, 60, 1, 40, ['soft'], { tier: 1 }),
    zone(58, 61, 60, 41, 90, ['mid'], { tier: 0 }),
    zone(58, 61, 60, 91, 127, ['loud'], { tier: 1 }),
    zone(62, 65, 63, 1, 127, ['rr1', 'rr2'], { tier: 0 }),
    zone(0, 127, 60, 1, 127, ['rel'], { trigger: 'release', tier: 1 }),
  ],
  ...over,
});

describe('Beats sampler engine', () => {
  it('ENG-01: one layer plays away from a boundary, the right one', () => {
    const m = make();
    for (const [v, id] of [[1, 'soft'], [25, 'soft'], [65, 'mid'], [110, 'loud'], [127, 'loud']]) {
      const got = selectLayers(m, 60, v);
      assert.deepEqual(got.map((l) => [l.zone.samples[0], l.gain]), [[id, 1]], `velocity ${v}`);
    }
    assert.deepEqual(selectLayers(m, 20, 64), []);
  });

  it('ENG-02: layers crossfade at equal power across every velocity', () => {
    const m = make();
    for (let v = 1; v <= 127; v++) {
      const power = selectLayers(m, 60, v).reduce((s, l) => s + l.gain ** 2, 0);
      assert.ok(Math.abs(power - 1) < 1e-9, `velocity ${v}: ${power}`);
    }
    const even = selectLayers(m, 60, 41);
    assert.ok(Math.abs(even[0].gain - even[1].gain) < 1e-9);
    assert.equal(selectLayers({ ...m, xfade: 0 }, 60, 41).length, 1);
  });

  it('ENG-03: round robins take turns and skip what has not loaded', () => {
    const rr = new RoundRobin();
    const z = zone(0, 127, 60, 1, 127, ['a', 'b', 'c']);
    assert.deepEqual([0, 0, 0, 0].map(() => rr.pick(z)), ['a', 'b', 'c', 'a']);
    assert.deepEqual([0, 0, 0].map(() => rr.pick(z, (id) => id !== 'b')), ['c', 'a', 'c']);
    assert.equal(rr.pick(z, () => false), null);
  });

  it('ENG-04: rates, tuning and velocity gain', () => {
    assert.equal(rateFor(72, 60), 2);
    assert.ok(Math.abs(rateFor(60, 60, 100) - 2 ** (1 / 12)) < 1e-12);
    assert.equal(velocityGain(1, 0.6), 1);
    assert.equal(velocityGain(0.2, 0), 1);
  });

  it('ENG-05: bad manifests are refused with a reason', () => {
    assert.equal(validateManifest(make()).id, 'test');
    for (const [over, why] of [
      [{ format: 'x' }, /dds-pack/], [{ licence: '' }, /licence/], [{ zones: [] }, /zones/], [{ sets: [] }, /sets/],
      [{ zones: [zone(60, 50, 60, 1, 127, ['mid'])] }, /keys/], [{ zones: [zone(0, 1, 60, 1, 127, ['nope'])] }, /unknown sample/],
    ]) assert.throws(() => validateManifest(make(over)), why);
  });

  it('ENG-06: the voice limit steals released voices, then quiet old ones', () => {
    const v = (startTime, velocity, isReleased = false) => ({ startTime, velocity, isReleased });
    const lim = new VoiceLimiter(4);
    const list = [v(0, 0.9), v(1, 0.2), v(2, 0.5), v(3, 0.1)];
    list.forEach((x) => assert.deepEqual(lim.add(x), []));
    list[2].isReleased = true;
    assert.deepEqual(lim.add(v(4, 1)), [list[2]]);
    assert.deepEqual(lim.add(v(5, 1)), [list[1]]);
    assert.equal(lim.voices.size, 4);
    for (let i = 0; i < 500; i++) lim.add(v(i, Math.random()));
    assert.equal(lim.voices.size, 4);
  });

  function fakeStore(t, { capBytes = 1e9, missing = [], manifest = make(), length = 100, opus = false } = {}) {
    const urls = [];
    t.mock.method(globalThis, 'fetch', async (url) => {
      urls.push(String(url));
      if (missing.some((m) => String(url).includes(m))) return new Response('no', { status: 404 });
      if (String(url).endsWith('.json')) return Response.json(manifest);
      return new Response(new Uint8Array(4), { headers: { 'content-type': 'audio/mp4' } });
    });
    t.mock.method(console, 'warn', () => {});
    const ctx = { decodeAudioData: async () => ({ length, numberOfChannels: 2, opus }) };
    return { urls, store: new PackStore(() => ctx, { capBytes }) };
  }

  it('ENG-07: the starter tier loads alone, once, and what plays is borrowed until the rest arrives', async (t) => {
    const { store, urls } = fakeStore(t);
    const pack = await store.open('https://s.example/packs/test/v1/manifest.json');
    await Promise.all([pack.loadTier(0), pack.loadTier(0)]);
    assert.deepEqual([...pack.buffers.keys()].sort(), ['mid', 'rr1', 'rr2']);
    assert.equal(urls.length, 1 + 3);
    const s = new PackSampler(pack);
    const [p] = s.select(60, 1);
    assert.equal(p.buffer, pack.get('mid'));
    assert.equal(s.select(60, 1, 'release'), null);
    await Promise.all(pack.pending.values());
    assert.equal(s.select(60, 1)[0].buffer, pack.get('loud'));
    assert.equal(s.select(60, 1, 'release')[0].buffer, pack.get('rel'));
    assert.equal(s.select(30, 1), null);
  });

  it('ENG-14: the lite set drops outer layers, and the layers left play their velocities', () => {
    const z = (id, tier, vlo, vhi, extra = {}) => ({ lo: 0, hi: 127, root: 60, vlo, vhi, samples: [id], tier, ...extra });
    const full = { xfade: 0, samples: { a: 1, b: 1, c: 1, d: 1, e: 1, rel: 1 }, zones: [z('a', 3, 1, 30), z('b', 2, 31, 60), z('c', 0, 61, 80), z('d', 2, 81, 100), z('e', 3, 101, 127), z('rel', 1, 1, 127, { trigger: 'release' })] };
    const lite = upToTier(full, 2);
    assert.deepEqual(Object.keys(lite.samples), ['b', 'c', 'd', 'rel']);
    assert.deepEqual([1, 70, 127].map((v) => selectLayers(lite, 60, v)[0].zone.samples[0]), ['b', 'c', 'd']);
    assert.equal(upToTier(full, 3), full);
    assert.equal(wantsLite({ userAgent: 'x', connection: { saveData: true } }), true);
    assert.equal(wantsLite({ userAgent: 'Mozilla/5.0 (iPhone; ...)' }), true);
    assert.equal(wantsLite({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)', platform: 'Win32', maxTouchPoints: 10 }), false);
  });

  it('ENG-15: the played keys come first, then by distance; a note just played jumps the queue', async (t) => {
    const roots = [24, 60, 96, 48, 36, 84, 72, 108, 100];
    const manifest = { ...make(), samples: Object.fromEntries(roots.map((r) => [`s${r}`, { bytes: {}, seconds: 1 }])), zones: roots.map((r) => ({ lo: r, hi: r, root: r, vlo: 1, vhi: 127, samples: [`s${r}`], tier: 0 })) };
    const { store, urls } = fakeStore(t, { manifest });
    const pack = await store.open('https://s.example/packs/test/v1/manifest.json');
    pack.range = [48, 60];
    const hold = [];
    for (let i = 0; i < 6; i++) store.enqueue(() => new Promise((r) => hold.push(r)));
    const job = pack.loadTier(0);
    pack.want('s108');
    for (const r of hold) {
      r();
      await new Promise((x) => setTimeout(x, 2));
    }
    await job;
    const order = urls.slice(1).map((u) => Number(/s(\d+)\./.exec(u)[1]));
    assert.equal(order[0], 108);
    assert.deepEqual(order.slice(1, 3).sort(), [48, 60]);
    assert.ok(order.indexOf(72) < order.indexOf(96) && order.indexOf(36) < order.indexOf(100));
  });

  it('ENG-16: a note taken back before it starts never plays, and one that has started is left alone', () => {
    const q = new NoteQueue([['on', 0.1, 60, 1, 1], ['off', 0.2, 60, 1], ['on', 0.3, 62, 1, 2], ['off', 0.4, 62, 2]]);
    const played = [];
    const acts = { on: (n) => played.push(n), off: (n) => played.push(-n), render() {} };
    q.run(0, 100, 15, acts);
    q.add(['cancel', 0, 62, 2]);
    q.add(['cancel', 0, 60, 1]);
    q.run(0.15, 100, 100, acts);
    assert.deepEqual(played, [60, -60]);
  });

  it('ENG-08: half a crossfade plays in full while the other half loads', async (t) => {
    const { store } = fakeStore(t, { missing: ['loud'] });
    const pack = await store.open('https://s.example/packs/test/v1/manifest.json');
    await pack.loadTier(1);
    const s = new PackSampler(pack);
    assert.deepEqual(s.select(60, 92 / 127).map((p) => p.gain), [1]);
  });

  it('ENG-09: a missing sample is not asked for again at once', async (t) => {
    const { store, urls } = fakeStore(t, { missing: ['mid'] });
    const pack = await store.open('https://s.example/packs/test/v1/manifest.json');
    assert.equal(await pack.load('mid'), null);
    assert.equal(await pack.load('mid'), null);
    assert.equal(urls.filter((u) => u.includes('/mid.')).length, 1);
  });

  it('ENG-10: over the memory cap the pack unused longest is dropped', async (t) => {
    const { store } = fakeStore(t, { capBytes: 5000, length: 400 }); // 3200 bytes a sample
    const a = await store.open('https://s.example/packs/a/v1/manifest.json');
    const b = await store.open('https://s.example/packs/b/v1/manifest.json');
    a.usedAt = 1;
    b.usedAt = 2;
    await a.load('mid');
    await b.load('mid');
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(a.buffers.size, 0);
    assert.equal(b.buffers.size, 1);
    assert.equal(store.bytes, 3200);
  });

  it('ENG-11: AAC encoder delay is skipped only when the decoder left it in', () => {
    assert.equal(paddingOf({ duration: 1.03 }, 1, 'aac'), 1024 / 48000);
    assert.equal(paddingOf({ duration: 1.01 }, 1, 'aac'), 0); // only padded at the end
    assert.equal(paddingOf({ duration: 1.03 }, 1, 'opus'), 0);
  });

  it('ENG-12: every pack the app asks for has a recipe with a licence, and drum names match', () => {
    const folders = Object.entries({ ...MELODIC, ...DRUMS }).map(([id, r]) => `${id}/v${r.version}`);
    assert.deepEqual([...new Set([...Object.values(PACKS), ...Object.values(LITE)]), ...Object.keys(DRUM_PACKS)].sort(), folders.sort());
    for (const [folder, sounds] of Object.entries(DRUM_PACKS)) assert.deepEqual([...sounds].sort(), Object.keys(DRUMS[folder.split('/')[0]].sounds).sort());
    for (const s of Object.values(SOURCES)) {
      assert.match(s.licence, /^CC0 1\.0$|^CC BY [34]\.0$/); // nothing non-commercial or share-alike
      assert.match(s.commit, /^[0-9a-f]{40}$/);
    }
  });

  it('ENG-13: worklet notes are split out on their exact frame, and a late note-off cannot cut a newer note', () => {
    const log = [];
    const act = { on: (n) => log.push(`on ${n}`), off: (n) => log.push(`off ${n}`), render: (start, count) => log.push(`${start}+${count}`) };
    const q = new NoteQueue([['on', 0.1, 60, 1, 1]]);
    q.add(['on', 0.1 + 50 / 48000, 64, 1, 2]);
    q.run(0.1 - 10 / 48000, 48000, 128, act);
    assert.deepEqual(log, ['0+10', 'on 60', '10+50', 'on 64', '60+68']);
    log.length = 0;
    q.add(['on', 1, 60, 1, 3]); // retriggers the key that is still down
    q.add(['off', 1, 60, 1]); // its old note ends at the same moment
    q.add(['off', 1.001, 60, 1]);
    q.run(1, 48000, 128, act);
    assert.deepEqual(log, ['off 60', 'on 60', '0+48', '48+80']);
    log.length = 0;
    q.add(['off', 0.5, 60, 3]); // in the past: applied at once
    q.run(2, 48000, 128, act);
    assert.deepEqual(log, ['off 60', '0+128']);
  });
});
