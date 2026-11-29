// Every page loads cleanly in every browser: no console errors, the shared header and footer are
// there, nothing overflows sideways on a phone, and every visible button can be pressed without
// throwing.
import { test, expect, expectNoErrors, settle, PAGES, SITES } from './fixtures.js';

const hasWebAudio = (page) => page.evaluate(() => !!(window.AudioContext || window.webkitAudioContext));

for (const p of PAGES) {
  test.describe(p.name, () => {
    test('loads with the shared header, an h1, the About footer link and no console errors', async ({ page, pageErrors }) => {
      await page.goto(SITES[p.site] + p.path);
      await expect(page.locator('[data-dds-shell]')).toBeVisible();
      await expect(page.locator('h1').first()).toBeVisible();
      if (p.path !== '/about.html') {
        await expect(page.locator('footer a[href$="/about"]').first()).toBeAttached();
      }
      await settle(page);
      if (p.site === 'beats' && !(await hasWebAudio(page))) {
        await expect(page.locator('#noWebAudioNotice')).toBeVisible();
      }
      expectNoErrors(pageErrors);
    });

    test('does not scroll sideways', async ({ page }) => {
      await page.goto(SITES[p.site] + p.path);
      await settle(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, 'page is wider than the viewport').toBeLessThanOrEqual(1);
    });

    test('every visible button can be pressed without an error', async ({ page, pageErrors, context, browserName }) => {
      test.slow();
      if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      // Buttons may open new tabs or trigger downloads; neither should stop the sweep
      context.on('page', (popup) => popup.close().catch(() => {}));
      page.on('download', (d) => d.cancel().catch(() => {}));
      page.on('dialog', (d) => d.dismiss().catch(() => {}));

      await page.goto(SITES[p.site] + p.path);
      await settle(page);
      // Playwright's Windows WebKit has no Web Audio (real Safari does); every Beats button needs it
      test.skip(p.site === 'beats' && !(await hasWebAudio(page)), 'this browser build has no Web Audio');

      const buttons = page.locator('main button:visible, [data-dds-shell] button:visible');
      const count = await buttons.count();
      expect(count, 'expected some buttons').toBeGreaterThan(0);

      const pressed = [];
      for (let i = 0; i < count; i++) {
        const btn = buttons.nth(i);
        // The list can change as panels open; skip anything that has since gone or is disabled
        if (!(await btn.isVisible().catch(() => false))) continue;
        if (await btn.isDisabled().catch(() => true)) continue;
        if ((await btn.getAttribute('type')) === 'submit') continue; // forms post to the API
        const label = ((await btn.innerText().catch(() => '')) || (await btn.getAttribute('aria-label')) || '').trim();
        await btn.click({ timeout: 2_000, trial: false }).catch(() => {});
        pressed.push(label.slice(0, 40));
        await page.keyboard.press('Escape').catch(() => {});
        if (page.url().split('#')[0] !== (SITES[p.site] + p.path).split('#')[0]) {
          await page.goto(SITES[p.site] + p.path);
        }
      }
      await page.waitForTimeout(500);
      expect(pressed.length).toBeGreaterThan(0);
      expectNoErrors(pageErrors);
    });
  });
}
