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
  await expect(page.locator('.hero-stats')).toContainText('220 / 220');
  await expect(page.locator('.hero-stats')).not.toContainText('Documented endpoints');
  await expect(page.locator('.console-meta')).toContainText('Round trip');
  await expect(page.locator('.console-meta')).not.toContainText('Latency');
  await page.locator('[data-hero-preset="privacy_redact"]').click();
  await page.locator('#heroSendBtn').click();
  await expect(page.locator('#heroStatusCode')).toHaveText('200');
  await expect(page.locator('#heroServerTimeWrap')).toBeVisible();
  await expect(page.locator('#heroServerTimeWrap')).toContainText('Server time');
  const out = await page.locator('#heroResponse').innerText();
  expect(out).not.toMatch(/[a-z0-9._-]+@example\.com/i);
  expectNoErrors(pageErrors);
});

test('Infer schema sends a request and gets a 200', async ({ page, pageErrors }) => {
  await expect(page.locator('[data-redactor-example]')).toContainText('[REDACTED_EMAIL]');
  await page.locator('[data-hero-preset="schema_infer"]').click();
  await page.locator('#heroSendBtn').click();
  await expect(page.locator('#heroStatusCode')).toHaveText('200');
  await expect(page.locator('#heroExpandBtn')).toBeVisible();
  await page.locator('#heroExpandBtn').click();
  await expect(page.locator('#heroExpandBtn')).toHaveAttribute('aria-expanded', 'true');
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

test('the PII benchmark page loads with its results table and fits a phone screen', async ({ page, pageErrors }) => {
  await page.goto(SITES.dev + '/pii-benchmark.html');
  await expect(page.locator('h1')).toHaveText('How accurate is the PII redactor?');
  await expect(page.locator('.bench-table tbody tr')).toHaveCount(7);
  await expect(page.locator('.dds-shell')).toBeVisible();
  // Wide tables scroll inside their box; the page itself must not scroll sideways
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expectNoErrors(pageErrors);
});

test('the Dev home page links to the benchmark, and security.txt is served', async ({ page, request }) => {
  await expect(page.locator('a[href="/pii-benchmark"]').first()).toBeVisible();
  await expect(page.locator('a[href="/schema-benchmark"]').first()).toBeVisible();
  const res = await request.get(SITES.dev + '/.well-known/security.txt');
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain('Contact: mailto:');
});

test('the schema benchmark page loads with its results tables and fits a phone screen', async ({ page, pageErrors }) => {
  await page.goto(SITES.dev + '/schema-benchmark.html');
  await expect(page.locator('h1')).toHaveText('How reliable is the JSON schema converter?');
  await expect(page.locator('.bench-table')).toHaveCount(2);
  await expect(page.locator('.bench-table').first().locator('tbody tr')).toHaveCount(8);
  await expect(page.locator('.dds-shell')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expectNoErrors(pageErrors);
});

test('the limits page loads with its plan table and fits a phone screen', async ({ page, pageErrors }) => {
  await page.goto(SITES.dev + '/limits.html');
  await expect(page.locator('h1')).toHaveText('API limits and what we keep');
  await expect(page.locator('.limits-table tbody tr')).toHaveCount(4);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expectNoErrors(pageErrors);
});

test('the redactor card and hero console state that request bodies are not logged or stored', async ({ page, pageErrors }) => {
  for (const selector of ['[data-data-handling-note="hero"]', '[data-data-handling-note="redactor"]']) {
    const note = page.locator(selector);
    await expect(note).toBeVisible();
    await expect(note).toContainText(/Our API processes request bodies in memory and never logs or stores them/i);
    await expect(note.locator('a[href="https://dangling-dice-studios.com/privacy"]')).toBeVisible();
  }
  expectNoErrors(pageErrors);
});

test('pricing renders outside the tabs with #pricing anchor and Test live is primary on both API cards', async ({ page, pageErrors }) => {
  await expect(page.locator('#hubBillingBtn')).toHaveCount(0);
  await expect(page.locator('#pricing')).toBeVisible();
  await expect(page.locator('#plans')).toBeVisible();
  await expect(page.locator('#plans')).not.toContainText('overage');
  const planCards = page.locator('#plans .plan');
  await expect(planCards).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    const items = planCards.nth(i).locator('.checklist li');
    await expect(items).toHaveCount(6);
    await expect(items.nth(0)).toContainText(/requests \/ month/i);
    await expect(items.nth(1)).toContainText(/requests \/ minute/i);
    await expect(items.nth(2)).toContainText('Every /v1 endpoint');
    await expect(items.nth(3)).toContainText(/^Commercial use: (Yes|No)$/);
    await expect(items.nth(4)).toContainText(/Over quota:/i);
    await expect(items.nth(5)).toContainText(/Credit card required:/i);
  }
  await expect(planCards.nth(2).locator('.checklist li').nth(3)).toHaveText('Commercial use: Yes');
  const cards = page.locator('#rapidapi .engine-card');
  await expect(cards).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    await expect(cards.nth(i).getByRole('button', { name: /Test live/i })).toHaveClass(/btn-primary/);
    await expect(cards.nth(i).getByRole('link', { name: /View on RapidAPI/i })).not.toHaveClass(/btn-primary/);
    const specLink = cards.nth(i).getByRole('link', { name: /OpenAPI spec/i });
    await expect(specLink).toHaveClass(/btn-sm/);
    await expect(specLink).not.toHaveClass(/btn-ghost/);
  }
  await page.goto(SITES.dev + '/#plans');
  await expect(page.locator('#plans')).toBeInViewport();
  expectNoErrors(pageErrors);
});

test('general developer tools live on /tools and the dev landing page links to /tools', async ({ page, pageErrors }) => {
  await expect(page.locator('#moreToolsLink')).toHaveAttribute('href', '/tools');
  await expect(page.locator('footer a[href="/tools"]')).toBeVisible();
  await expect(page.locator('#regexPatternInput')).toHaveCount(0);
  await expect(page.locator('#jwtInputArea')).toHaveCount(0);
  await expect(page.locator('#webhookSecretInput')).toHaveCount(0);
  await expect(page.locator('#sectionSystemSim')).toHaveCount(0);

  await page.goto(SITES.dev + '/tools.html');
  await expect(page).toHaveTitle(/Developer Tools/i);
  await expect(page.locator('.dds-shell')).toBeVisible();
  await expect(page.locator('#webhookSigDisplay')).toContainText('sha256=');
  await expect(page.locator('#regexMatchesOutput')).toContainText('alex@example.com');
  await expect(page.locator('#jwtColorDisplay')).toContainText('dangling-dice-studios');
  await expect(page.locator('#bucketWaterLabel')).toBeVisible();
  await expect(page.locator('#cronEnglishDesc')).toBeVisible();
  await expect(page.locator('#httpStatusGrid .http-card').first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expectNoErrors(pageErrors);
});

test.describe('community showcase visibility', () => {
  test.use({ serviceWorkers: 'block' });

  test('community showcase tab stays hidden below 3 entries and appears at 3+', async ({ page, pageErrors }) => {
    let showcaseApps = [];
    await page.route('**/api/showcase', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Cache-Control': 'no-store' },
        body: JSON.stringify(showcaseApps),
      })
    );
    await Promise.all([page.waitForResponse('**/api/showcase'), page.reload()]);
    await expect(page.locator('#hubShowcaseBtn')).toBeHidden();
    await expect(page.locator('#submitModal')).toHaveCount(1);

    showcaseApps = [
      { title: 'App One', author: '@dev1', description: 'First', category: 'SaaS', url: 'https://example.com/1' },
      { title: 'App Two', author: '@dev2', description: 'Second', category: 'SaaS', url: 'https://example.com/2' },
      { title: 'App Three', author: '@dev3', description: 'Third', category: 'SaaS', url: 'https://example.com/3' },
    ];
    await Promise.all([page.waitForResponse('**/api/showcase'), page.reload()]);
    await expect(page.locator('#hubShowcaseBtn')).toBeVisible();
    await page.locator('#hubShowcaseBtn').click();
    await expect(page.locator('#showcaseGrid .item-card')).toHaveCount(3);
    expectNoErrors(pageErrors);
  });
});
