import { defineConfig } from 'vite';
import { cloudflareAnalytics } from '@dangling-dice/shared/vite-analytics';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Replace %DDS_ENDPOINT_COUNT% in index.html with the number of operations documented in the API's
// OpenAPI spec, so the hero shows a real count (tests keep the spec in sync with the live routes).
const specPath = fileURLToPath(new URL('../api/public/openapi.json', import.meta.url));
const endpointCount = () => {
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const methods = ['get', 'post', 'put', 'patch', 'delete'];
  return Object.values(spec.paths).reduce((n, ops) => n + Object.keys(ops).filter((m) => methods.includes(m)).length, 0);
};
const endpointCountPlugin = {
  name: 'dds-endpoint-count',
  transformIndexHtml: (html) => html.replaceAll('%DDS_ENDPOINT_COUNT%', String(endpointCount())),
};

export default defineConfig({
  plugins: [cloudflareAnalytics(), endpointCountPlugin],
  // The community showcase tab is hidden unless SHOWCASE_ENABLED=true at build time (also set it on the API)
  define: {
    __SHOWCASE_ENABLED__: JSON.stringify(process.env.SHOWCASE_ENABLED === 'true'),
  },
  server: {
    port: 3003,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/v1': {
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
        piiBenchmark: './pii-benchmark.html',
        schemaBenchmark: './schema-benchmark.html',
        limits: './limits.html',
        tools: './tools.html',
      },
    },
  },
});

