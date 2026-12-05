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

test('two tabs keep their own work, a duplicated tab starts as a copy, and a closed tab can be reopened', async ({ page, context, pageErrors }) => {
  await open(page);
  test.skip(!(await page.evaluate(() => !!navigator.locks)), 'no Web Locks in this build');
  await toggle(page, 0);
  await page.waitForTimeout(600);
  const second = await context.newPage();
  await open(second);
  expect(await drums(second)).toEqual([]);
  await toggle(second, 12);
  await second.waitForTimeout(600);
  await page.reload();
  await settle(page);
  await expect.poll(() => drums(page)).toEqual([0]);
  await second.reload();
  await settle(second);
  await expect.poll(() => drums(second)).toEqual([12]);

  // A duplicated tab carries the original's sessionStorage
  const key = await page.evaluate(() => sessionStorage.getItem('dds-beats-session'));
  const copy = await context.newPage();
  await copy.addInitScript((k) => {
    if (!sessionStorage.getItem('dds-beats-session')) sessionStorage.setItem('dds-beats-session', k);
  }, key);
  await open(copy);
  await expect.poll(() => drums(copy)).toEqual([0]);
  await toggle(copy, 4);
  await copy.waitForTimeout(600);
  expect(await drums(page)).toEqual([0]);
  await page.reload();
  await settle(page);
  await expect.poll(() => drums(page)).toEqual([0]);

  await second.close();
  const unsaved = page.getByRole('button', { name: 'Open the unsaved Untitled' }).first();
  await expect(async () => { // a closed tab lets go of its session a moment later
    await page.keyboard.press('Escape');
    await page.locator('#projectOpenBtn').click();
    await expect(unsaved).toBeVisible({ timeout: 500 });
  }).toPass();
  await unsaved.click();
  await expect.poll(() => drums(page)).toEqual([12]);
  expectNoErrors(pageErrors);
});

test('the same saved project open in two tabs warns in both, until one closes', async ({ page, context, pageErrors }) => {
  await open(page);
  test.skip(!(await page.evaluate(() => 'BroadcastChannel' in window && !!navigator.locks)), 'no BroadcastChannel in this build');
  await toggle(page, 0);
  await page.locator('#projectSaveBtn').click();
  await expect(page.locator('#toastContainer')).toContainText('Saved');
  await expect(page.locator('#projectTabWarning')).toHaveText('');
  const second = await context.newPage();
  await open(second);
  await second.locator('#projectOpenBtn').click();
  await second.getByRole('button', { name: 'Open Untitled' }).click();
  await expect(second.locator('#projectTabWarning')).toContainText('open in another tab');
  await expect(page.locator('#projectTabWarning')).toContainText('open in another tab');
  await second.close({ runBeforeUnload: false });
  await expect(page.locator('#projectTabWarning')).toHaveText('');
  expectNoErrors(pageErrors);
});

test('Clear clears the track on screen, not the armed one, and asks first', async ({ page, pageErrors }) => {
  await open(page);
  const piano = () => page.evaluate(() => window.projectTransport.getTrack('piano').notes.length);
  await page.evaluate(() => {
    window.projectTransport.setArmedTrack('piano');
    window.projectTransport.getTrack('piano').notes = [{ step: 0, note: 60, velocity: 100, length: 1 }];
  });
  await toggle(page, 0);
  await toggle(page, 4);

  // The drum grid is on screen, so Clear means Drums even though Piano is armed.
  // confirm() is answered in the page, so the test sees every prompt, including one a lost click never raised.
  const answerConfirm = (answer) =>
    page.evaluate((a) => {
      window.__confirms = window.__confirms || [];
      window.confirm = (message) => {
        window.__confirms.push(message);
        return a;
      };
    }, answer);
  const asked = () => page.evaluate(() => window.__confirms);
  const clear = page.locator('#clearTrackBtn');
  await expect(clear).toHaveText('Clear Drums');
  await answerConfirm(false);
  await clear.click();
  expect(await drums(page)).toEqual([0, 4]);
  await answerConfirm(true);
  await clear.click();
  expect(await asked()).toEqual(['Clear all 2 hits from Drums?', 'Clear all 2 hits from Drums?']);
  expect(await drums(page)).toEqual([]);
  await expect(page.locator('.drum-grid-step.active-hit')).toHaveCount(0);
  expect(await piano()).toBe(1);

  // In the piano roll it means the track picked there
  await page.locator('#editorViewPianoBtn').click();
  await expect(clear).toHaveText('Clear Piano');
  await clear.click();
  expect((await asked()).at(-1)).toBe('Clear all 1 note from Piano?');
  expect(await piano()).toBe(0);
  expectNoErrors(pageErrors);
});
