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
