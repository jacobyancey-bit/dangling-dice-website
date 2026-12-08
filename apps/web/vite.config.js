import fs from 'node:fs';
import { defineConfig } from 'vite';
import { cloudflareAnalytics } from '@dangling-dice/shared/vite-analytics';

// The community showcase page is only built when SHOWCASE_ENABLED=true (also set it on the API).
const showcaseInput = process.env.SHOWCASE_ENABLED === 'true' ? { showcase: './showcase.html' } : {};

// Step-by-step math guides written by scripts/build-math-pages.js: math/index.html and math/<slug>.html
const mathInputs = Object.fromEntries(
  fs.readdirSync(new URL('./math/', import.meta.url))
    .filter((f) => f.endsWith('.html'))
    .map((f) => [`math-${f.slice(0, -5)}`, `./math/${f}`])
);

export default defineConfig({
  plugins: [cloudflareAnalytics()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/v1': {
        target: 'http://localhost:4100',
        changeOrigin: true,
      },
    },
  },
  build: {
    // Never inline fonts as data: URIs; CSP font-src allows 'self' only, and hashed files cache immutably
    assetsInlineLimit: (filePath) => (filePath.endsWith('.woff2') || filePath.endsWith('.woff') ? false : undefined),
    rollupOptions: {
      input: {
        main: './index.html',
        apps: './apps.html',
        admin: './admin.html',
        tools: './tools.html',
        privacy: './privacy.html',
        terms: './terms.html',
        about: './about.html',
        methodology: './methodology.html',
        changelog: './changelog.html',
        corrections: './corrections.html',
        ...mathInputs,
        ...showcaseInput,
      },
    },
  },
});

