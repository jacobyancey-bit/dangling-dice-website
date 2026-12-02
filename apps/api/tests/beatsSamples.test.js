// A missing Beats sample must be a real 404 everywhere: the server, the manifest and the service worker.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { serveAudioAssets } from '../middleware/audioAssets.js';
import { bundledSampleUrls, bundledNoteUrl } from '../../beats/src/sampleManifest.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const publicDir = path.join(root, 'apps/beats/public');

describe('Beats sample files', () => {
  let server, base, dist;

  before(async () => {
    // Stands in for apps/beats/dist: the page plus the public folder's samples
    dist = fs.mkdtempSync(path.join(os.tmpdir(), 'beats-dist-'));
    fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>Beats</title>');
    fs.cpSync(path.join(publicDir, 'samples'), path.join(dist, 'samples'), { recursive: true });
    const app = express();
    app.use(serveAudioAssets(dist, { maxAge: '7d', extensions: ['html'] }));
    app.use((req, res) => res.sendFile(path.join(dist, 'index.html')));
    server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => {
    await new Promise((r) => { server.closeAllConnections(); server.close(r); });
    fs.rmSync(dist, { recursive: true, force: true });
  });

  it('SMPL-01: a missing sample or pack file is a 404, never the page', async () => {
    for (const p of ['/samples/piano/B2.mp3', '/samples/guitar/C4.mp3', '/samples/', '/samples/piano', '/packs/salamander/v1/manifest.json', '/packs']) {
      const res = await fetch(base + p);
      assert.equal(res.status, 404, p);
      assert.doesNotMatch(res.headers.get('content-type'), /html/, p);
      assert.equal(res.headers.get('cache-control'), 'no-store', p);
      await res.arrayBuffer();
    }
    const page = await fetch(base + '/anything-else');
    assert.match(await page.text(), /Beats/);
  });

  it('SMPL-02: every manifest sample is served as audio', async () => {
    for (const url of bundledSampleUrls()) {
      const res = await fetch(base + url);
      assert.equal(res.status, 200, url);
      assert.match(res.headers.get('content-type'), /^audio\//, url);
      const head = Buffer.from(await res.arrayBuffer()).subarray(0, 4);
      const isAudio = head.toString('latin1') === 'RIFF' || head.toString('latin1', 0, 3) === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
      assert.ok(isAudio, `${url} doesn't start like an audio file`);
    }
  });

  it('SMPL-03: the manifest lists exactly the bundled files', () => {
    const onDisk = fs.readdirSync(path.join(publicDir, 'samples'), { recursive: true })
      .map((f) => '/samples/' + f.replaceAll('\\', '/'))
      .filter((f) => /\.\w+$/.test(f));
    assert.deepEqual(bundledSampleUrls().sort(), onDisk.sort());
    assert.equal(bundledNoteUrl('acoustic_grand_piano-mp3', 'B2'), null);
    assert.equal(bundledNoteUrl('banjo-mp3', 'C4'), null);
  });

  it('SMPL-04: the server uses the guard before the Beats page fallback', () => {
    const src = fs.readFileSync(path.join(root, 'apps/api/server.js'), 'utf8');
    const beats = src.slice(src.indexOf('if (isBeatsSubdomain && fs.existsSync(beatsDistPath))'));
    assert.ok(beats.indexOf('serveAudioAssets(beatsDistPath') < beats.indexOf("path.join(beatsDistPath, 'index.html')"));
    assert.ok(beats.indexOf('serveAudioAssets(beatsDistPath') > 0);
  });
});

describe('Beats service worker', () => {
  function load({ response, stored = new Map(), names = [] }) {
    const handlers = {};
    const deleted = [];
    const cache = {
      match: async (req) => stored.get(req.url),
      put: async (req, res) => void stored.set(req.url, res),
    };
    const self = { addEventListener: (type, fn) => (handlers[type] = fn), skipWaiting() {}, location: { origin: 'https://beats.example' }, clients: { claim: async () => {} } };
    const caches = {
      open: async () => cache,
      keys: async () => names,
      delete: async (n) => deleted.push(n),
      match: async () => undefined,
    };
    vm.runInNewContext(fs.readFileSync(path.join(publicDir, 'sw.js'), 'utf8'), { self, caches, fetch: async () => response(), URL, Response, Promise });
    const dispatch = async (type, event) => {
      const waits = [];
      let reply;
      handlers[type]({ ...event, waitUntil: (p) => waits.push(p), respondWith: (p) => (reply = p) });
      const result = await reply;
      await Promise.all(waits);
      return result;
    };
    return { stored, deleted, get: (url) => dispatch('fetch', { request: { url, method: 'GET', mode: 'cors' } }), activate: () => dispatch('activate', {}) };
  }
  const html = () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
  const mp3 = () => new Response('x', { headers: { 'content-type': 'audio/mpeg' } });
  const url = 'https://beats.example/samples/piano/B2.mp3';

  it('SW-01: never stores a page or a 404 under a sample URL', async () => {
    for (const response of [html, () => new Response('', { status: 404 })]) {
      const sw = load({ response });
      await sw.get(url);
      assert.equal(sw.stored.size, 0);
    }
    const ok = load({ response: mp3 });
    await ok.get(url);
    assert.equal(ok.stored.size, 1);
  });

  it('SW-02: deletes old Beats caches and leaves others alone', async () => {
    const sw = load({ response: mp3, names: ['dds-beats-v1', 'dds-beats-v2', 'other'] });
    await sw.activate();
    assert.deepEqual(sw.deleted, ['dds-beats-v1']);
  });

  it('SW-03: refreshes a stored sample in the background, but not an immutable pack file', async () => {
    let fetched = 0;
    const response = () => (fetched++, mp3());
    const pack = 'https://beats.example/packs/salamander/v1/C4.opus';
    const sw = load({ response, stored: new Map([[url, mp3()], [pack, mp3()]]) });
    await sw.get(url);
    assert.equal(fetched, 1);
    await sw.get(pack);
    assert.equal(fetched, 1);
  });

  it('SW-04: leaves packs on the sounds host to the pack loader', async () => {
    const sw = load({ response: mp3 });
    await sw.get('https://sounds.example/packs/salamander/v1/opus/C4.ogg');
    assert.equal(sw.stored.size, 0);
  });
});
