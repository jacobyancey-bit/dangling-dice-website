// Dev: the two featured sandboxes really call the (local, database-free) API and show its answer.
import { test, expect, expectNoErrors, SITES } from './fixtures.js';

test.beforeEach(async ({ page }) => {
  await page.goto(SITES.dev + '/');
});

test('the hero status line comes from a real health check', async ({ page, pageErrors }) => {
  await expect(page.locator('#heroGatewayStatus')).toHaveText(/^Online · \d+ ms$/);
  expectNoErrors(pageErrors);
});

test('Redact PII sends a request and the response hides the demo email', async ({ page, pageErrors }) => {
  await page.locator('[data-hero-preset="privacy_redact"]').click();
  await page.locator('#heroSendBtn').click();
  await expect(page.locator('#heroStatusCode')).toHaveText('200');
  const out = await page.locator('#heroResponse').innerText();
  expect(out).not.toMatch(/[a-z0-9._-]+@example\.com/i);
  expectNoErrors(pageErrors);
});

test('Infer schema sends a request and gets a 200', async ({ page, pageErrors }) => {
  await page.locator('[data-hero-preset="schema_infer"]').click();
  await page.locator('#heroSendBtn').click();
  await expect(page.locator('#heroStatusCode')).toHaveText('200');
  expectNoErrors(pageErrors);
});

for (const [kind, title] of [
  ['schema', /schema/i],
  ['privacy', /redact|privacy|PII/i],
]) {
  test(`"Test live" for ${kind} opens the sandbox and runs against the API`, async ({ page, pageErrors }) => {
    await page.evaluate((k) => window.openCloudSandbox(k), kind);
    const drawer = page.locator('#cloudSandboxDrawer');
    await expect(drawer).toBeVisible();
    await expect(page.locator('#sandboxTitle')).toHaveText(title);
    await drawer.getByRole('button', { name: 'Run request' }).click();
    await expect(page.locator('#sandboxOutputLabel')).toContainText('HTTP 200');
    expectNoErrors(pageErrors);
  });
}

test('no staff, microVM or tooling sections are on the page', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('dds_staff_mode', 'true'));
  await page.reload();
  await expect(page.locator('#ddsShellStaffBtn')).toHaveCount(0);
  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(/microVM|Staff only|Matches the RapidAPI/i);
});
