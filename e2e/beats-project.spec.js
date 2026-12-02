// Beats projects: autosave, undo and redo, saving, project files.
import fs from 'node:fs';
import { test, expect, expectNoErrors, settle, SITES } from './fixtures.js';

test.use({ serviceWorkers: 'block' });

async function open(page) {
  await page.route('https://sounds.dangling-dice-studios.com/**', (route) => route.fulfill({ status: 404, body: '', headers: { 'access-control-allow-origin': '*' } }));
  await page.goto(SITES.beats + '/');
  await settle(page);
  await expect(page.locator('#projectSaveBtn')).toBeVisible();
}

const drums = (page) => page.evaluate(() => window.projectTransport.getTrack('drums').notes.map((n) => n.step));
const toggle = (page, step) => page.evaluate((s) => window.projectTransport.toggleDrumStep('kick_punchy', s), step);

test('changes can be undone and redone, and survive a reload', async ({ page, pageErrors }) => {
  await open(page);
  await toggle(page, 0);
  await expect(page.locator('#projectUndoBtn')).toBeEnabled();
  await toggle(page, 4);
  await page.waitForTimeout(500);
  await page.locator('#projectUndoBtn').click();
  expect(await drums(page)).toEqual([0]);
  await expect(page.locator('.drum-grid-step.active-hit')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await drums(page)).toEqual([0, 4]);
  await page.evaluate(() => window.projectTransport.setBpm(123));
  await page.waitForTimeout(600);
  await page.reload();
  await settle(page);
  await expect(page.locator('#masterBpmInput')).toHaveValue('123');
  expect(await drums(page)).toEqual([0, 4]);
  expectNoErrors(pageErrors);
});

test('projects are saved, reopened, and moved as files', async ({ page, pageErrors }) => {
  await open(page);
  await page.locator('#projectNameInput').fill('My beat');
  await page.locator('#projectNameInput').press('Tab');
  await toggle(page, 8);
  await page.locator('#projectSaveBtn').click();
  await expect(page.locator('#toastContainer')).toContainText('Saved');

  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#projectExportBtn').click()]);
  expect(file.suggestedFilename()).toBe('My_beat.beats.json');
  const saved = JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  expect(saved.format).toBe('dds-beats-project');

  await page.locator('#projectNewBtn').click();
  expect(await drums(page)).toEqual([]);
  await page.locator('#projectOpenBtn').click();
  await page.getByRole('button', { name: 'Open My beat' }).click();
  expect(await drums(page)).toEqual([8]);
  await expect(page.locator('#projectNameInput')).toHaveValue('My beat');

  await page.locator('#projectNewBtn').click();
  await page.locator('#projectOpenBtn').click();
  await page.locator('input[aria-label="Project file"]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('[1]') });
  await expect(page.locator('#toastContainer')).toContainText('not a Beats project');
  await page.locator('input[aria-label="Project file"]').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(saved)) });
  await expect.poll(() => drums(page)).toEqual([8]);
  expectNoErrors(pageErrors);
});
