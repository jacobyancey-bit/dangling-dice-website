// Games: the EQ the page shows, copies and downloads is the one derived from gameData.js bands.
import { test, expect, expectNoErrors, SITES } from './fixtures.js';
import { GAMES_CATALOG } from '../apps/games/src/gameData.js';
import { apoConfigText, sonarValues } from '../apps/games/src/eq.js';

const warzone = GAMES_CATALOG.find((g) => g.id === 'warzone');

// Windows clipboards turn \n into \r\n; compare on \n
const readClipboard = (page) =>
  page.evaluate(async () => (await navigator.clipboard.readText()).split('\r\n').join('\n'));

const readDownload = async (download) => {
  const chunks = await (await download.createReadStream()).toArray();
  return Buffer.concat(chunks).toString('utf8');
};

test.beforeEach(async ({ page }) => {
  await page.goto(SITES.games + '/');
  await page.evaluate(() => window.selectGame('warzone'));
  await expect(page.locator('#gameDashboardSection')).toBeVisible();
});

test('the dashboard says the profile is untested', async ({ page, pageErrors }) => {
  await expect(page.locator('#gameDashboardSection')).toContainText('Untested starting point');
  expectNoErrors(pageErrors);
});

test('the Equalizer APO download matches the bands', async ({ page, pageErrors }) => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Download \.txt \(Equalizer APO\)/ }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/_eq\.txt$/);
  expect(await readDownload(download)).toContain(apoConfigText(warzone.audioProfile.bands));
  expectNoErrors(pageErrors);
});

test('the Peace download is exactly the derived config', async ({ page }) => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Download \.peace/ }).click(),
  ]);
  expect((await readDownload(download)).trim()).toBe(apoConfigText(warzone.audioProfile.bands).trim());
});

test.describe('copy buttons (Chromium has clipboard access in tests)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'clipboard read needs Chromium permissions');

  test('Copy config.txt and Copy Sonar values put the derived text on the clipboard', async ({ page, context, pageErrors }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copy config.txt code' }).click();
    await expect.poll(() => readClipboard(page)).toContain(apoConfigText(warzone.audioProfile.bands));

    await page.getByRole('button', { name: 'Copy Sonar values' }).click();
    const sonar = sonarValues(warzone.audioProfile.bands);
    await expect.poll(() => readClipboard(page)).toContain(sonar[0]);
    expect(await readClipboard(page)).toContain(sonar[9]);
    expectNoErrors(pageErrors);
  });
});

test('OmniSound links to the GitHub release file and shows its SHA-256', async ({ page }) => {
  const link = page.locator('#omniSoundSection a.omni-download-btn');
  await expect(link).toHaveAttribute(
    'href',
    'https://github.com/jacobyancey-bit/dangling-dice-website/releases/download/v1.0.0-omnisound/OmniSound.exe'
  );
  await expect(page.locator('#omniSoundSection .omni-sha')).toHaveText(/^[0-9a-f]{64}$/);
});

test('every gear card carries the affiliate disclosure', async ({ page }) => {
  const cards = page.locator('.gear-card');
  const n = await cards.count();
  test.skip(n === 0, 'no gear cards rendered on this view');
  expect(await page.locator('.gear-disclosure').count()).toBeGreaterThanOrEqual(n);
});

test('diagnostics section renders stick canvases, EQ A/B toggles, and syncs on game switch', async ({ page, pageErrors }) => {
  const diag = page.locator('#diagnosticsSection');
  await expect(diag).toBeVisible();
  await expect(page.locator('#leftStickCanvas')).toBeVisible();
  await expect(page.locator('#rightStickCanvas')).toBeVisible();
  await expect(page.locator('#eqTesterGameName')).toContainText('Warzone');
  await expect(page.locator('#eqPeakBoostReadout')).toContainText('3.8kHz');
  await expect(page.locator('#eqPreampReadout')).toContainText('-7.0 dB');

  // Toggle EQ active -> Flat bypass and signal mode Footstep -> Pink noise
  const bypassBtn = page.locator('#eqBypassToggleBtn');
  await expect(bypassBtn).toHaveAttribute('aria-pressed', 'true');
  await bypassBtn.click();
  await expect(bypassBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(bypassBtn).toHaveText('Flat bypass');

  const pinkBtn = page.locator('#eqSignalPinkBtn');
  await pinkBtn.click();
  await expect(pinkBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#eqSignalFootstepBtn')).toHaveAttribute('aria-pressed', 'false');

  // Switching game hot-swaps EQ readouts and deadzone comparison
  await page.evaluate(() => window.selectGame('cs2', { scroll: false }));
  await expect(page.locator('#eqTesterGameName')).toContainText('Counter-Strike 2');
  await expect(page.locator('#driftGameCompare')).toContainText('CS 2');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expectNoErrors(pageErrors);
});

test('blind ABX listening test completes 10 trials and renders binomial p-value', async ({ page, pageErrors }) => {
  await page.goto(SITES.games + '/abx.html');
  await expect(page.locator('h1')).toHaveText('Blind ABX footstep EQ test');
  await expect(page.locator('#abxProgressTag')).toHaveText('Trial 1 of 10');

  for (let i = 0; i < 10; i++) {
    await page.locator('#abxGuessA').click();
  }

  await expect(page.locator('#abxResultsSection')).toBeVisible();
  await expect(page.locator('#abxPValueOut')).toContainText('p = ');
  await expect(page.locator('#abxLogBody tr')).toHaveCount(10);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expectNoErrors(pageErrors);
});

test('shareable ?game= deep link opens that game and selectGame updates URL via pushState', async ({ page, pageErrors }) => {
  await page.goto(SITES.games + '/?game=cs2');
  await expect(page.locator('#dashboardGameTitle')).toContainText('Counter-Strike 2');
  await page.evaluate(() => window.selectGame('valorant', { scroll: false }));
  await expect(page).toHaveURL(/\?game=valorant$/);
  await expect(page.locator('#dashboardGameTitle')).toContainText('Valorant');
  expectNoErrors(pageErrors);
});

test('OmniSound security & safety page loads with open-source repo and SignPath policy', async ({ page, pageErrors }) => {
  await page.goto(SITES.games + '/omnisound-security.html');
  await expect(page.locator('h1')).toHaveText('OmniSound security, architecture & safety');
  await expect(page.locator('a[href="https://github.com/jacobyancey-bit/omnisound"]')).toBeVisible();
  await expect(page.locator('a[href="https://signpath.org"]')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expectNoErrors(pageErrors);
});
