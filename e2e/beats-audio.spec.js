// Beats audio: samples load or fall back, notes are scheduled on the audio clock, takes are captured.
import fs from 'node:fs';
import { test, expect, expectNoErrors, settle, SITES } from './fixtures.js';
import { bundledSampleUrls } from '../apps/beats/src/sampleManifest.js';

// Requests made by a service worker can't be stubbed per test
test.use({ serviceWorkers: 'block' });

const PIANO_C4 = fs.readFileSync(new URL('../apps/beats/public/samples/piano/C4.mp3', import.meta.url));

// Playwright's Windows WebKit build has no Web Audio at all (real Safari does)
const hasWebAudio = (page) => page.evaluate(() => !!(window.AudioContext || window.webkitAudioContext));
/** Whether a plain audio context's clock runs: Firefox's doesn't on a machine with no sound device, such as a CI runner. */
const audioClockRuns = (page) => page.evaluate(async () => {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  const ctx = new Ctx();
  ctx.resume().catch(() => {});
  for (let i = 0; i < 60 && ctx.currentTime === 0; i++) await new Promise((r) => setTimeout(r, 50));
  const runs = ctx.currentTime > 0;
  ctx.close();
  return runs;
});

const PACKS = 'https://sounds.dangling-dice-studios.com/**';

/** Opens Beats with a gesture. The sounds host is never reached: packs fail unless a test serves them. */
async function open(page, { packs } = {}) {
  await page.route(PACKS, packs || ((route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found', headers: { 'access-control-allow-origin': '*' } })));
  await page.goto(SITES.beats + '/');
  await settle(page);
  await page.locator('#heroTitle').click(); // unlock audio as a visitor would
}

test('every sample in the manifest is served as audio and decodes', async ({ page }) => {
  await page.goto(SITES.beats + '/');
  const urls = bundledSampleUrls();
  const results = await page.evaluate(async (list) => {
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = Ctx && new Ctx(1, 44100, 44100);
    return Promise.all(list.map(async (url) => {
      const res = await fetch(url);
      const type = res.headers.get('content-type') || '';
      if (!res.ok || !type.startsWith('audio/')) return `${url}: ${res.status} ${type}`;
      if (!ctx) return 'ok';
      try {
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        return buf.duration > 0.05 ? 'ok' : `${url}: ${buf.duration}s`;
      } catch (e) {
        return `${url}: ${e.message}`;
      }
    }));
  }, urls);
  expect(results).toEqual(urls.map(() => 'ok'));
});

test('a missing sample is a 404 and is never requested from our own site', async ({ page }) => {
  const bad = [];
  page.on('response', (r) => {
    if (new URL(r.url()).pathname.startsWith('/samples/') && (!r.ok() || /html/.test(r.headers()['content-type'] || ''))) bad.push(r.url());
  });
  await open(page);
  await page.waitForTimeout(1500);
  expect(bad).toEqual([]);
  const res = await page.request.get(SITES.beats + '/samples/piano/B2.mp3');
  expect(res.status()).toBe(404);
});

for (const [why, reply] of [
  ['HTML with status 200', { status: 200, contentType: 'text/html', body: '<!doctype html>' }],
  ['audio that will not decode', { status: 200, contentType: 'audio/mpeg', body: 'not audio' }],
  ['a 404', { status: 404, contentType: 'text/plain', body: 'Not found' }],
]) {
  test(`the CDN fallback plays when our sample is ${why}`, async ({ page, pageErrors }) => {
    const fromCdn = [];
    await page.route('**/samples/piano/**', (r) => r.fulfill(reply));
    await page.route('https://gleitz.github.io/**', (r) => {
      fromCdn.push(new URL(r.request().url()).pathname.split('/').slice(-2).join('/'));
      return r.fulfill({ contentType: 'audio/mpeg', body: PIANO_C4, headers: { 'access-control-allow-origin': '*' } });
    });
    await open(page);
    test.skip(!(await hasWebAudio(page)), 'no Web Audio in this build');
    await expect.poll(() => fromCdn).toContain('acoustic_grand_piano-mp3/C4.mp3');
    // and the note that plays is the sample, not the synth stand-in
    await expect.poll(() => page.evaluate(() => {
      let played = false;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) {
        if (this._rootMidi !== undefined) played = true;
        return start.apply(this, a);
      };
      window.projectTransport.togglePianoNote(0, 60);
      AudioBufferSourceNode.prototype.start = start;
      window.projectTransport.clearAll();
      return played;
    })).toBe(true);
    expectNoErrors(pageErrors);
  });
}

// Target: under 1 ms. Runs with the main thread blocked now and then, as a real page's is.
test('piano notes and drums are scheduled on the audio clock, within 1 ms', async ({ page, pageErrors }) => {
  await open(page);
  test.skip(!(await audioClockRuns(page)), 'no Web Audio, or no sound device');
  const r = await page.evaluate(async () => {
    const pt = window.projectTransport;
    // Wait until the sampled piano is loaded so one note is one source
    const starts = [];
    const wrap = (proto) => {
      const orig = proto.start;
      proto.start = function (when = 0, ...rest) {
        starts.push({ kind: this._rootMidi !== undefined ? 'piano' : 'other', when, now: this.context.currentTime });
        return orig.call(this, when, ...rest);
      };
      return () => (proto.start = orig);
    };
    for (let i = 0; i < 100; i++) {
      const undo = wrap(AudioBufferSourceNode.prototype);
      pt.togglePianoNote(0, 60);
      undo();
      pt.clearAll();
      if (starts.some((s) => s.kind === 'piano')) break;
      await new Promise((res) => setTimeout(res, 100));
    }
    starts.length = 0;
    pt.setBpm(120);
    pt.setLoopBars(1);
    pt.tracks.piano = [0, 4, 8, 12].map((step) => ({ step, note: 60, durationSteps: 2, velocity: 0.8 }));
    pt.tracks.drums = [0, 4, 8, 12].map((step) => ({ step, type: 'snare_acoustic', velocity: 0.8 }));
    const undo = wrap(AudioBufferSourceNode.prototype);
    const busy = setInterval(() => {
      const end = performance.now() + 30;
      while (performance.now() < end);
    }, 90);
    pt.start(false);
    await new Promise((res) => setTimeout(res, 5000));
    pt.stop();
    clearInterval(busy);
    undo();
    pt.clearAll();
    return starts;
  });
  const worst = {};
  for (const kind of ['piano', 'other']) {
    const hits = r.filter((s) => s.kind === kind);
    expect(hits.length, `${kind} hits`).toBeGreaterThan(7);
    worst[kind] = Math.max(...hits.slice(1).map((s, i) => Math.abs((s.when - hits[i].when) / 0.5 - Math.round((s.when - hits[i].when) / 0.5)) * 500));
    for (const s of hits) expect(s.when - s.now, `${kind} scheduled ahead of time`).toBeGreaterThanOrEqual(0);
  }
  console.log('worst gap error (ms):', JSON.stringify(worst));
  expect(worst.piano).toBeLessThan(1);
  expect(worst.other).toBeLessThan(1);
  // A piano note and the drum on the same step start together
  const drumTimes = r.filter((s) => s.kind === 'other').map((s) => s.when);
  for (const s of r.filter((x) => x.kind === 'piano')) {
    expect(Math.min(...drumTimes.map((t) => Math.abs(t - s.when)))).toBeLessThan(0.001);
  }
  expectNoErrors(pageErrors);
});

test('a take records the instruments and the quick pads as a WAV', async ({ page, pageErrors }) => {
  await open(page);
  test.skip(!(await audioClockRuns(page)), 'no Web Audio, or no sound device');
  const take = await page.evaluate(async () => {
    let wav = null;
    const Orig = window.Blob;
    window.Blob = class extends Orig {
      constructor(parts, opts) {
        super(parts, opts);
        if (/wav/i.test(opts?.type || '')) wav = this;
      }
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // Times are read off the audio clock: it can run behind wall time on a busy test machine
    const ctx = window.__SHARED_AUDIO_CTX__;
    const audioWait = async (seconds) => {
      for (const end = ctx.currentTime + seconds; ctx.currentTime < end;) await wait(10);
    };
    const started = ctx.currentTime;
    window.toggleStudioRecording();
    await audioWait(0.6);
    window.triggerSamplerPad('kick');
    await audioWait(0.6);
    const elapsed = ctx.currentTime - started;
    window.toggleStudioRecording();
    for (let i = 0; i < 50 && !wav; i++) await wait(100);
    if (!wav) return null;
    const bytes = await wav.arrayBuffer();
    const pcm = new Int16Array(bytes.slice(44));
    return { elapsed, peak: pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 32768, seconds: pcm.length / 2 / new DataView(bytes).getUint32(24, true) };
  });
  expect(take, 'a take was captured').not.toBeNull();
  expect(take.seconds, `of ${take.elapsed} s`).toBeGreaterThan(take.elapsed - 0.15);
  expect(take.peak).toBeGreaterThan(0.1);
  expectNoErrors(pageErrors);
});

test('a pack plays its own layers and release samples, and nothing else is fetched', async ({ page, pageErrors }) => {
  const asked = [];
  const manifest = {
    format: 'dds-pack', version: 1, id: 'salamander', name: 'Test', licence: 'CC0', source: 'test',
    sets: [{ codec: 'opus', dir: 'opus', ext: 'ogg' }], envelope: { attack: 0.002, release: 0.2 }, xfade: 0, dynamics: 0.5,
    samples: Object.fromEntries(['soft', 'loud', 'rel'].map((id) => [id, { bytes: {}, seconds: 1 }])),
    zones: [
      { lo: 0, hi: 127, root: 60, vlo: 1, vhi: 64, samples: ['soft'], tier: 0 },
      { lo: 0, hi: 127, root: 60, vlo: 65, vhi: 127, samples: ['loud'], tier: 0 },
      { lo: 0, hi: 127, root: 60, vlo: 1, vhi: 127, samples: ['rel'], trigger: 'release', tier: 0 },
    ],
  };
  await page.addInitScript(() => {
    window.__started = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      window.__started.push(this._rootMidi === undefined ? 'release' : `root ${this._rootMidi}`);
      return start.apply(this, a);
    };
  });
  await open(page, {
    packs: (route) => {
      const url = route.request().url();
      asked.push(url);
      const headers = { 'access-control-allow-origin': '*' };
      if (!/\/salamander(-lite)?\//.test(url)) return route.fulfill({ status: 404, body: '', headers });
      if (url.endsWith('manifest.json')) return route.fulfill({ json: manifest, headers });
      return route.fulfill({ body: PIANO_C4, contentType: 'audio/ogg', headers });
    },
  });
  test.skip(!(await hasWebAudio(page)), 'no Web Audio in this build');
  await expect(page.locator('#sampleStatusPill')).toContainText('Samples ready');
  expect(asked.filter((u) => u.includes('salamander')).map((u) => u.split('/').pop()).sort()).toEqual(['loud.ogg', 'manifest.json', 'rel.ogg', 'soft.ogg']);
  const started = await page.evaluate(async () => {
    window.__started.length = 0;
    window.instrumentNoteOn(72, 0.9);
    const on = [...window.__started];
    window.instrumentNoteOff(72);
    return { on, off: window.__started.slice(on.length) };
  });
  expect(started).toEqual({ on: ['root 60'], off: ['release'] });
  expectNoErrors(pageErrors);
});

test('16 dense tracks play on time', async ({ page, pageErrors }) => {
  await open(page);
  test.skip(!(await audioClockRuns(page)), 'no Web Audio, or no sound device');
  const r = await page.evaluate(async () => {
    const pt = window.projectTransport;
    pt.setBpm(120);
    pt.setLoopBars(1);
    for (let i = 0; i < 14; i++) {
      pt.addTrack({
        name: `T${i}`, instrument: 'rhodes_mark1', pan: i / 7 - 1, sends: { reverb: 0.3, delay: 0.2 },
        inserts: i % 3 ? [] : [{ id: `e${i}`, type: 'eq', params: { low: 3 } }, { id: `c${i}`, type: 'compressor', params: {} }],
        notes: Array.from({ length: 16 }, (_, s) => ({ step: s, note: 48 + i * 2, durationSteps: 2, velocity: 0.5 })),
      });
    }
    pt.tracks.drums = Array.from({ length: 16 }, (_, s) => ({ step: s, type: '909_hat_closed', velocity: 0.5 }));
    const late = [];
    let starts = 0;
    const orig = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when = 0) {
      starts++;
      if (when < this.context.currentTime) late.push(this.context.currentTime - when);
      return orig.call(this, when);
    };
    pt.start(false);
    const until = this_ctx().currentTime + 4;
    while (this_ctx().currentTime < until) await new Promise((res) => setTimeout(res, 50));
    pt.stop();
    OscillatorNode.prototype.start = orig;
    return { late: late.length, starts, tracks: pt.project.tracks.length };
    function this_ctx() {
      return window.__SHARED_AUDIO_CTX__;
    }
  });
  expect(r.tracks).toBe(16);
  expect(r.starts).toBeGreaterThan(14 * 16);
  expect(r.late).toBe(0);
  expectNoErrors(pageErrors);
});

test('presets are named for what they play', async ({ page }) => {
  await page.goto(SITES.beats + '/');
  const names = await page.locator('#masterInstrumentSelect option, #theoryInstrumentSelect option').allTextContents();
  expect(names.length).toBe(64);
  expect(names.join('|')).not.toMatch(/rhodes|wurlitzer|mandolin|fender|strat/i);
  expect(names).toContain('FM electric piano');
  expect(names).toContain('Banjo');
});

test('stopping takes back notes that are scheduled but not yet heard', async ({ page, pageErrors }) => {
  await open(page);
  test.skip(!(await audioClockRuns(page)), 'no Web Audio, or no sound device');
  const peak = (stopAt) => page.evaluate(async (ms) => {
    const pt = window.projectTransport;
    pt.clearAll();
    pt.setBpm(120);
    pt.setLoopBars(1);
    pt.tracks.drums = [{ step: 1, type: 'snare_808', velocity: 1 }];
    pt.tracks.piano = [{ step: 1, note: 60, durationSteps: 2, velocity: 1 }];
    let hits = 0;
    const start = pt.playEvent;
    pt.playEvent = function (...a) {
      hits++;
      return start.apply(this, a);
    };
    pt.syncMixer();
    const { ctx } = pt.mixer;
    const tap = ctx.createAnalyser();
    tap.fftSize = 2048;
    for (const s of pt.mixer.strips.values()) s.fader.connect(tap);
    const buf = new Float32Array(tap.fftSize);
    pt.start(false);
    await new Promise((r) => setTimeout(r, ms));
    pt.stop();
    const end = performance.now() + 600;
    let top = 0;
    while (performance.now() < end) {
      tap.getFloatTimeDomainData(buf);
      top = Math.max(top, ...buf.map(Math.abs));
      await new Promise((r) => setTimeout(r, 10));
    }
    pt.playEvent = start;
    return { hits, top };
  }, stopAt);
  const stopped = await peak(0);
  expect(stopped.hits).toBe(2); // both were handed over
  expect(stopped.top).toBeLessThan(0.0005);
  expect((await peak(400)).top).toBeGreaterThan(0.01);
  expectNoErrors(pageErrors);
});

test('a live note records on the sixteenth being heard, not the one being scheduled', async ({ page, pageErrors }) => {
  await open(page);
  test.skip(!(await audioClockRuns(page)), 'no Web Audio, or no sound device');
  const r = await page.evaluate(async () => {
    const pt = window.projectTransport;
    pt.clearAll();
    pt.setBpm(120);
    pt.setLoopBars(4);
    pt.countInBars = 0;
    pt.start(true);
    await new Promise((res) => setTimeout(res, 1500));
    const now = pt.mixer.ctx.currentTime;
    const expected = Math.round((now - pt.firstStepTime) / pt.secondsPer16th);
    pt.recordLiveEvent('drums', { type: 'kick_punchy' });
    const got = pt.tracks.drums.map((n) => n.step);
    pt.stop();
    return { expected, got };
  });
  expect(r.got).toEqual([r.expected]);
  expectNoErrors(pageErrors);
});
