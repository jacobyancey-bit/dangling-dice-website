// Beats: one key press plays exactly one thing, and the catalog only shows audio releases.
import fs from 'node:fs';
import { test, expect, expectNoErrors, settle, SITES } from './fixtures.js';

test.skip(({ isMobile }) => isMobile, 'keyboard ownership is a desktop feature');

/** Records which pads light up (class "active" on drum pads, "pad-active" on quick pads). */
async function watchPads(page) {
  await page.evaluate(() => {
    window.__padHits = [];
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target;
        if (el.classList.contains('pad-active')) window.__padHits.push('quick:' + (el.dataset.pad || '?'));
        if (el.classList.contains('active') && /^(ctrlMpcPad_|drumGroovePad_|slicePad_)/.test(el.id)) {
          window.__padHits.push('drum:' + el.id);
        }
      }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
}

const hits = (page) => page.evaluate(() => [...new Set(window.__padHits)]);
const resetHits = (page) => page.evaluate(() => (window.__padHits = []));

test.beforeEach(async ({ page }) => {
  await page.goto(SITES.beats + '/');
  await settle(page);
  // Unlock audio the way a visitor would (a click on plain text, not a link), so keys can play
  await page.locator('#heroTitle').click();
  await watchPads(page);
});

test('Q at the instrument controller plays a drum pad and not the quick kick', async ({ page, pageErrors }) => {
  await page.locator('#mpcDeck').scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => window.ddsKeyboardOwner())).toBe('instrument');
  await resetHits(page);
  await page.keyboard.press('q');
  await expect.poll(() => hits(page)).toEqual(expect.arrayContaining([expect.stringMatching(/^drum:/)]));
  expect((await hits(page)).filter((h) => h.startsWith('quick:'))).toEqual([]);
  await expect(page.locator('#keyboardOwnerChip')).toContainText('Keyboard plays:');
  expectNoErrors(pageErrors);
});

test('Q with only the quick pads on screen plays the quick kick and no drum pad', async ({ page, pageErrors }) => {
  await page.evaluate(() => {
    const el = document.getElementById('quickPads');
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 40);
  });
  await expect.poll(() => page.evaluate(() => window.ddsKeyboardOwner())).toBe('quickpads');
  await expect(page.locator('#keyboardOwnerChip')).toContainText('Quick pads');
  await resetHits(page);
  await page.keyboard.press('q');
  await expect.poll(() => hits(page)).toEqual(['quick:kick']);
  expectNoErrors(pageErrors);
});

test('the catalog shows the audio release and none of the studio-wide items', async ({ page }) => {
  const grid = page.locator('#resourcesGrid');
  await grid.scrollIntoViewIfNeeded();
  await expect(grid).toContainText('Test Lo-fi Pack');
  for (const other of ['daas-scraper', 'Titrate-Health', 'OmniFPS', 'WireGuard']) {
    await expect(grid).not.toContainText(other);
  }
});

// The drum pads' samples are our own synthesis (scripts/generate-drum-samples.js); each must be
// served and decode in every browser engine.
test('every bundled drum sample is served and decodes', async ({ page }) => {
  const files = fs.readdirSync(new URL('../apps/beats/public/samples/drums/', import.meta.url));
  expect(files.length).toBeGreaterThan(0);
  const results = await page.evaluate(async (names) => {
    // Playwright's Windows WebKit build has no Web Audio at all (real Safari does), so there we
    // only check that a valid WAV is served
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = Ctx && new Ctx(1, 44100, 44100);
    return Promise.all(names.map(async (n) => {
      const res = await fetch('/samples/drums/' + n);
      if (!res.ok) return `${n}: HTTP ${res.status}`;
      const bytes = await res.arrayBuffer();
      const head = String.fromCharCode(...new Uint8Array(bytes, 0, 12));
      if (!head.startsWith('RIFF') || !head.endsWith('WAVE')) return `${n}: not a WAV`;
      if (!ctx) return 'ok';
      const buf = await ctx.decodeAudioData(bytes);
      return buf.duration > 0.1 ? 'ok' : `${n}: ${buf.duration}s`;
    }));
  }, files);
  expect(results).toEqual(files.map(() => 'ok'));
});

test('the Works in table and the example MIDI download are on the page', async ({ page }) => {
  const table = page.locator('#worksIn table');
  await table.scrollIntoViewIfNeeded();
  await expect(table.locator('tbody tr')).toHaveCount(6);
  await expect(table).toContainText('Firefox (Android)');

  const link = page.locator('a[href$=".mid"]');
  await expect(link).toHaveCount(1);
  const bytes = await page.evaluate(async (href) => {
    const res = await fetch(href);
    return res.ok ? Array.from(new Uint8Array(await res.arrayBuffer()).slice(0, 14)) : res.status;
  }, await link.getAttribute('href'));
  // MThd, header length 6, format 1, 3 tracks, 480 ticks per beat
  expect(bytes).toEqual([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 3, 0x01, 0xe0]);
});

// Phase 2B: changing the tempo used to throw (`progressionBpm` was never declared), which also broke the
// Euclidean MIDI download; drums were exported on channel 1, so DAWs played them as piano.
test('changing the tempo works and the Euclidean MIDI export puts drums on channel 10', async ({ page, pageErrors }) => {
  await page.evaluate(() => window.projectTransport.setBpm(96));
  await expect(page.locator('#progressionBpmInput')).toHaveValue('96');

  await page.evaluate(() => window.switchTheoryTab('beatmaker'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => window.downloadEuclideanMidi())]);
  expect(download.suggestedFilename()).toBe('Dangling_Euclidean_Polyrhythm_96BPM.mid');
  const chunks = [];
  for await (const c of await download.createReadStream()) chunks.push(c);
  const bytes = Buffer.concat(chunks);
  expect(bytes.subarray(0, 4).toString('latin1')).toBe('MThd');
  // Tempo meta event: 96 BPM = 625,000 µs per beat (0x098968)
  expect(bytes.includes(Buffer.from([0xff, 0x51, 0x03, 0x09, 0x89, 0x68]))).toBe(true);
  // Note-on for a drum (kick 36, snare 38, hat 42, perc 56) on channel 10 (0x99), never on channel 1 (0x90)
  const has = (status, pitch) => bytes.includes(Buffer.from([status, pitch]));
  expect([36, 38, 42, 56].some((p) => has(0x99, p)), 'drum notes on channel 10').toBe(true);
  expect([36, 38, 42, 56].some((p) => has(0x90, p)), 'no drum notes on channel 1').toBe(false);
  expectNoErrors(pageErrors);
});
