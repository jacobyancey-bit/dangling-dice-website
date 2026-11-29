// Beats: one key press plays exactly one thing, and the catalog only shows audio releases.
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
