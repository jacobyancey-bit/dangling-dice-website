import fs from 'node:fs';
import { defineConfig } from 'vite';
import { cloudflareAnalytics } from '@dangling-dice/shared/vite-analytics';

// Per-headphone pages written by scripts/build-headphone-pages.js: headphones/index.html and headphones/<id>.html
const headphoneInputs = Object.fromEntries(
  fs.readdirSync(new URL('./headphones/', import.meta.url))
    .filter((f) => f.endsWith('.html'))
    .map((f) => [`headphones-${f.replace(/\.html$/, '')}`, `./headphones/${f}`])
);

export default defineConfig({
  plugins: [cloudflareAnalytics()],
  server: {
    port: 3004,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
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
        abx: './abx.html',
        omnisoundSecurity: './omnisound-security.html',
        ...headphoneInputs,
      },
    },
  },
});

