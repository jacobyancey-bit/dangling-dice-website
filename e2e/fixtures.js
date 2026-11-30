// Shared Playwright setup: site URLs, network isolation and a console-error collector.
import { test as base, expect } from '@playwright/test';
import { PROJECTS_TO_SEED } from '../scripts/seed-data.js';

export const SITES = {
  web: 'http://localhost:3000',
  beats: 'http://localhost:3002',
  dev: 'http://localhost:3003',
  games: 'http://localhost:3004',
};

export const PAGES = [
  { site: 'web', path: '/', name: 'Studio homepage' },
  { site: 'web', path: '/about.html', name: 'About' },
  { site: 'web', path: '/methodology.html', name: 'How we test' },
  { site: 'web', path: '/changelog.html', name: 'Changelog' },
  { site: 'web', path: '/corrections.html', name: 'Corrections' },
  { site: 'beats', path: '/', name: 'Beats' },
  { site: 'dev', path: '/', name: 'Dev' },
  { site: 'dev', path: '/pii-benchmark.html', name: 'Dev: PII benchmark' },
  { site: 'dev', path: '/limits.html', name: 'Dev: limits' },
  { site: 'games', path: '/', name: 'Games' },
];

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const CORS = { 'access-control-allow-origin': '*' };

// What /api/items returns in the tests: the real seed list plus one audio release, so the Beats
// catalog has something of its own to show and something (everything else) to filter out.
export const STUB_ITEMS = [
  ...PROJECTS_TO_SEED.map((p, i) => ({ _id: `seed${i}`, ...p, createdAt: '2026-11-01T00:00:00Z' })),
  {
    _id: 'beat1',
    title: 'Test Lo-fi Pack',
    description: 'A test audio release.',
    category: 'Beats & Audio',
    tags: ['lofi'],
    isAvailable: true,
    isFeatured: true,
    createdAt: '2026-11-02T00:00:00Z',
  },
];

// Browser noise that isn't a site bug
const IGNORED_CONSOLE = [
  /Failed to load resource/i,
  /net::ERR_/i,
  /AudioContext was not allowed to start/i,
  // No microphone, MIDI device or permission in a headless browser; the sites catch these and say so
  /\b(NotSupportedError|NotAllowedError|NotFoundError|NotReadableError|SecurityError)\b/,
  // WebKit on Windows can't load its own <video> control icons
  /Button failed to load, iconName =/,
];

export const test = base.extend({
  /**
   * Always on: keeps every test offline and deterministic. Third-party requests (analytics,
   * Turnstile, YouTube, Discord) get an empty 204, and the studio-wide item feed gets the stub
   * above. Routed on the context so iframes are covered too.
   */
  isolateNetwork: [
    async ({ context }, use) => {
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (!LOCAL_HOSTS.has(url.hostname)) return route.fulfill({ status: 204, body: '' });
        if (/\/api\/items\/?$/.test(url.pathname)) {
          return route.fulfill({ json: { success: true, count: STUB_ITEMS.length, data: STUB_ITEMS }, headers: CORS });
        }
        // The static previews have no /api; the homepage and Beats call it on their own origin
        if (url.port !== '5000' && url.pathname.startsWith('/api/')) {
          return route.fulfill({ json: { success: true, data: [] }, headers: CORS });
        }
        return route.continue();
      });
      await use();
    },
    { auto: true },
  ],

  /** Console errors and uncaught exceptions on the page; tests assert it stays empty. */
  pageErrors: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (IGNORED_CONSOLE.some((re) => re.test(text))) return;
      errors.push(`console.error: ${text}`);
    });
    await use(errors);
  },
});

export { expect };

/**
 * Waits for the page to finish loading and its first fetches to land. Not "networkidle": the Dev
 * page polls its health check, so the network is never idle there.
 */
export async function settle(page) {
  await page.waitForLoadState('load');
  await page.waitForTimeout(1_000);
}

/** Fails with every collected error listed, so a red test says what broke. */
export function expectNoErrors(errors) {
  expect(errors, errors.join('\n')).toEqual([]);
}
