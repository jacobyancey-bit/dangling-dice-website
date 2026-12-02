import { defineConfig } from 'vite';
import { cloudflareAnalytics } from '@dangling-dice/shared/vite-analytics';

export default defineConfig({
  // One page, no client-side routes: a missing file is a 404 in dev and preview, as on the live site
  appType: 'mpa',
  plugins: [cloudflareAnalytics()],
  server: {
    port: 3002,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    // Never inline fonts as data: URIs; CSP font-src allows 'self' only, and hashed files cache immutably
    // or audio worklets (script-src doesn't allow data:)
    assetsInlineLimit: (filePath) => (/\.(woff2?|worklet\.js)$/.test(filePath) ? false : undefined),
    rollupOptions: {
      input: {
        main: './index.html',
      },
    },
  },
});

