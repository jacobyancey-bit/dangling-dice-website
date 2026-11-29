// End-to-end tests for the four sites (trust plan, Phase 1). Run with `npm run test:e2e`, which
// builds first: the tests drive the built sites through `vite preview`, the same files we deploy.
import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env.CI;

const preview = (app, port) => ({
  command: `npm run preview --workspace=apps/${app} -- --strictPort --host localhost`,
  url: `http://localhost:${port}/`,
  reuseExistingServer: !CI,
  timeout: 60_000,
});

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] } },
    { name: 'mobile-safari', use: { ...devices['iPhone 14'] } },
  ],
  webServer: [
    {
      // The real API with no database or credentials (see e2e/api-server.mjs). Never reuse a server
      // already on :5000; a local dev API may be connected to production MongoDB.
      command: 'node e2e/api-server.mjs',
      url: 'http://localhost:5000/v1/health',
      reuseExistingServer: false,
      timeout: 60_000,
      env: { PORT: '5000' },
    },
    preview('web', 3000),
    preview('beats', 3002),
    preview('dev', 3003),
    preview('games', 3004),
  ],
});
