// Beats editor views: piano roll, arrangement, mixer, automation, offline export.
import fs from 'node:fs';
import { test, expect, expectNoErrors, settle, SITES } from './fixtures.js';

test.use({ serviceWorkers: 'block' });

async function open(page, view) {
  await page.route('https://sounds.dangling-dice-studios.com/**', (route) => route.fulfill({ status: 404, body: '', headers: { 'access-control-allow-origin': '*' } }));
  await page.goto(SITES.beats + '/');
  await settle(page);
  await page.locator(`#editorView${view}Btn`).click();
  await expect(page.locator('#studioViewSection .studio-view')).toBeVisible();
}

const notes = (page, id = 'piano') => page.evaluate((t) => window.projectTransport.getTrack(t).notes, id);

test('the piano roll draws, moves, deletes and undoes notes, with the mouse and the keyboard', async ({ page, pageErrors, isMobile }) => {
  await open(page, 'Piano');
  const grid = page.locator('#studioViewSection .grid-canvas');
  await grid.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await notes(page)).map((n) => n.step)).toEqual([1]);
  if (!isMobile) {
    const box = await grid.boundingBox();
    const at = (step, row) => [box.x + 92 + step * 18 + 4, box.y + 18 + row * 16 + 8];
    await page.mouse.click(...at(8, 5));
    await expect.poll(async () => (await notes(page)).length).toBe(2);
    const drawn = (await notes(page))[1];
    expect(drawn.step).toBe(8);
    await page.mouse.move(...at(8, 5));
    await page.mouse.down();
    await page.mouse.move(...at(10, 3), { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await notes(page))[1]).toMatchObject({ step: 10, note: drawn.note + 2 });
    await page.waitForTimeout(500); // quick edits are one undo step
    await page.keyboard.press('Delete');
    await expect.poll(async () => (await notes(page)).length).toBe(1);
    await page.waitForTimeout(500);
    await page.locator('#projectUndoBtn').click();
    await expect.poll(async () => (await notes(page)).length).toBe(2);
  }
  expectNoErrors(pageErrors);
});

test('song mode starts with every track playing, and clips can be drawn', async ({ page, pageErrors }) => {
  await open(page, 'Arrange');
  await page.locator('#songModeToggle').check();
  expect(await page.evaluate(() => window.projectTransport.playSteps)).toBe(16 * 16);
  await page.getByLabel('Song length in bars').fill('8');
  await page.getByLabel('Song length in bars').press('Tab');
  expect(await page.evaluate(() => [window.projectTransport.playSteps, window.projectTransport.project.tracks.map((t) => t.clips.length)])).toEqual([128, [1, 1]]);
  expectNoErrors(pageErrors);
});

test('the mixer adds tracks, effects and automation', async ({ page, pageErrors }) => {
  await open(page, 'Mixer');
  await page.locator('#addInstrumentTrackBtn').click();
  await expect(page.locator('.mixer-strip')).toHaveCount(3);
  const strip = page.locator('.mixer-strip').nth(2);
  await strip.getByLabel('Add an effect to').selectOption('filter');
  await expect(strip.locator('.strip-insert input[type=range]').first()).toBeVisible();
  await strip.getByLabel('Volume').fill('0.5');
  const track = () => page.evaluate(() => window.projectTransport.project.tracks[2]);
  expect((await track()).volume).toBeCloseTo(0.5, 1);
  await page.locator('#editorViewAutomationBtn').click();
  await page.locator('#studioViewSection').getByLabel('Track').selectOption({ index: 2 });
  await page.locator('#studioViewSection').getByLabel('Setting').selectOption({ label: 'Filter cutoff' });
  await page.locator('.automation-canvas').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  expect((await track()).automation.map((a) => a.points.map((p) => p.step))).toEqual([[0, 4]]);
  expectNoErrors(pageErrors);
});

/** RMS of the left channel over part of a 24-bit stereo WAV. */
function rms(wav, from, to) {
  const rate = wav.readUInt32LE(24);
  let sum = 0;
  let count = 0;
  for (let i = Math.floor(from * rate); i < Math.floor(to * rate); i++, count++) sum += (wav.readIntLE(44 + i * 6, 3) / 2 ** 23) ** 2;
  return Math.sqrt(sum / count);
}

test('the mix and the stems export offline, modelled instruments included', async ({ page, pageErrors }) => {
  await open(page, 'Export');
  test.skip(!(await page.evaluate(() => !!(window.OfflineAudioContext && window.AudioWorkletNode))), 'no Web Audio in this build');
  await page.evaluate(() => {
    const t = window.projectTransport;
    t.setBpm(120);
    t.setLoopBars(1);
    t.toggleDrumStep('kick_punchy', 0);
    const track = t.addTrack({ name: 'Modelled', instrument: 'syn:pluck-nylon', kind: 'instrument' });
    t.getTrack(track.id).notes.push({ step: 8, note: 60, durationSteps: 4, velocity: 0.9 });
    t.changed({});
  });
  const [mix] = await Promise.all([page.waitForEvent('download', { timeout: 45000 }), page.locator('#exportMixBtn').click()]);
  const wav = fs.readFileSync(await mix.path());
  expect(wav.readUInt16LE(34)).toBe(24);
  expect(rms(wav, 0, 0.1)).toBeGreaterThan(0.01); // the kick, on the first beat
  expect(rms(wav, 0.93, 0.99)).toBeLessThan(rms(wav, 1.01, 1.1) / 3); // the guitar starts at exactly 1 s
  expect(rms(wav, 1.01, 1.1)).toBeGreaterThan(0.003);
  const [stems] = await Promise.all([page.waitForEvent('download', { timeout: 45000 }), page.locator('#exportStemsBtn').click()]);
  const zip = fs.readFileSync(await stems.path()).toString('latin1');
  expect(zip.includes('Modelled.wav')).toBe(true);
  expect(zip.includes('01_Drums')).toBe(true);
  expectNoErrors(pageErrors);
});
