// Beats worklet instruments: SoundFont presets load on demand, play on the exact sample, and keep to their track.
import fs from 'node:fs';
import { BasicSoundBank } from 'spessasynth_core';
import { test, expect, expectNoErrors, settle, SITES } from './fixtures.js';

test.use({ serviceWorkers: 'block' });

// A one-preset sawtooth bank the library makes for tests (PCM, so it needs no decoder)
const BANK = Buffer.from(BasicSoundBank.getSampleSoundBankFile());
const CORS = { 'access-control-allow-origin': '*' };
const MANIFEST = { presets: [{ id: '0-24', name: 'Test guitar', group: 'Guitar', bytes: 1000 }, { id: '0-40', name: 'Test violin', group: 'Strings', bytes: 1000 }] };

async function open(page) {
  const asked = [];
  await page.route('https://sounds.dangling-dice-studios.com/**', (route) => {
    const { pathname } = new URL(route.request().url());
    asked.push(pathname);
    if (pathname === '/packs/gm/v1/manifest.json') return route.fulfill({ json: MANIFEST, headers: CORS });
    if (pathname === '/packs/gm/v1/0-24.sf3') return route.fulfill({ body: BANK, contentType: 'application/octet-stream', headers: CORS });
    return route.fulfill({ status: 404, body: '', headers: CORS });
  });
  await page.goto(SITES.beats + '/');
  await settle(page);
  await page.locator('#heroTitle').click();
  return asked;
}

const hasWorklets = (page) => page.evaluate(() => !!(window.AudioContext && window.AudioWorkletNode));

test('a General MIDI preset loads when picked, plays, and shows its name', async ({ page, pageErrors }) => {
  const asked = await open(page);
  test.skip(!(await hasWorklets(page)), 'no AudioWorklet in this build');
  expect(asked.filter((p) => p.includes('/gm/'))).toEqual([]);
  await page.evaluate(() => {
    window.__posted = [];
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (m, ...rest) {
      if (Array.isArray(m)) window.__posted.push(m[0]);
      return post.call(this, m, ...rest);
    };
  });
  await page.getByRole('button', { name: 'More instruments…' }).first().click();
  await page.getByRole('button', { name: /Test guitar/ }).click();
  await expect(page.locator('#masterInstrumentSelect option:checked')).toHaveText('Test guitar');
  await expect(page.locator('#sampleStatusPill')).toHaveText('Ready');
  expect(asked.filter((p) => p.includes('/gm/')).sort()).toEqual(['/packs/gm/v1/0-24.sf3', '/packs/gm/v1/manifest.json']);
  await expect.poll(async () => {
    await page.evaluate(() => window.projectTransport && window.instrumentNoteOn(60, 0.9));
    await page.evaluate(() => window.instrumentNoteOff(60));
    return page.evaluate(() => window.__posted.filter((m) => m === 'on').length);
  }).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__posted.includes('off'))).toBe(true);
  expectNoErrors(pageErrors);
});

test('a preset that fails to load says so and plays nothing', async ({ page, pageErrors }) => {
  await open(page);
  test.skip(!(await hasWorklets(page)), 'no AudioWorklet in this build');
  await page.getByRole('button', { name: 'More instruments…' }).first().click();
  await page.getByRole('button', { name: /Test violin/ }).click();
  await expect(page.locator('#sampleStatusPill')).toHaveText("Couldn't load");
  expectNoErrors(pageErrors);
});

test('worklet notes start on their exact sample', async ({ page, pageErrors }) => {
  await open(page);
  test.skip(!(await hasWorklets(page)), 'no AudioWorklet in this build');
  await page.getByRole('button', { name: 'More instruments…' }).first().click();
  await page.getByRole('button', { name: /Test guitar/ }).click();
  await expect(page.locator('#sampleStatusPill')).toHaveText('Ready');
  const worklet = fs.readdirSync(new URL('../apps/beats/dist/assets/', import.meta.url)).find((f) => /^soundfont\.worklet-.*js$/.test(f));
  const onsets = await page.evaluate(async ([bytes, url]) => {
    const rate = 48000;
    const bank = new Uint8Array(bytes).buffer;
    // 1000 is not a multiple of the 128-sample block; neither is 20011
    const want = [1000, 20011];
    const found = [];
    for (const at of want) {
      const ctx = new OfflineAudioContext(2, 24000, rate);
      await ctx.audioWorklet.addModule(url);
      const node = new AudioWorkletNode(ctx, 'dds-soundfont', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { bank, events: [['on', at / rate, 60, 0.9, 1]] } });
      node.connect(ctx.destination);
      const data = (await ctx.startRendering()).getChannelData(0);
      found.push(data.findIndex((x) => Math.abs(x) > 1e-6));
    }
    return found;
  }, [[...BANK], `/assets/${worklet}`]);
  // The first sample of the sound itself may be silent, so allow it a couple
  expect(onsets[0]).toBeGreaterThanOrEqual(1000);
  expect(onsets[0] - 1000).toBeLessThan(24);
  expect(onsets[1] - 20011).toBe(onsets[0] - 1000);
  expectNoErrors(pageErrors);
});

test('a modelled instrument needs no download and starts on its exact sample', async ({ page, pageErrors }) => {
  const asked = await open(page);
  test.skip(!(await hasWorklets(page)), 'no AudioWorklet in this build');
  await page.getByRole('button', { name: 'More instruments…' }).first().click();
  await page.getByRole('button', { name: /^FM electric piano no download/ }).click();
  await expect(page.locator('#sampleStatusPill')).toHaveText('Ready');
  expect(asked.filter((p) => /gm\/v1\/.*sf3/.test(p))).toEqual([]);
  const worklet = fs.readdirSync(new URL('../apps/beats/dist/assets/', import.meta.url)).find((f) => /^synth\.worklet-.*js$/.test(f));
  const onset = await page.evaluate(async (url) => {
    const ctx = new OfflineAudioContext(2, 12000, 48000);
    await ctx.audioWorklet.addModule(url);
    const node = new AudioWorkletNode(ctx, 'dds-synth', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { preset: 'pluck-steel', events: [['on', 5001 / 48000, 60, 0.9, 1]] } });
    node.connect(ctx.destination);
    return (await ctx.startRendering()).getChannelData(0).findIndex((x) => x !== 0);
  }, `/assets/${worklet}`);
  // The first sample fades in from nothing
  expect(onset - 5001).toBeGreaterThanOrEqual(0);
  expect(onset - 5001).toBeLessThan(3);
  expectNoErrors(pageErrors);
});
