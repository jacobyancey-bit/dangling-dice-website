#!/usr/bin/env node
/**
 * Size budget for Beats, run after the build (CI). Keeps the first load small and instrument packs
 * out of the repository (they live on Cloudflare R2; see apps/beats/PLAN.md).
 *
 *   npm run build:beats && node scripts/check-beats-size.js
 *
 * Raise a budget only in the pull request that needs it, and say why there.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'apps/beats/dist');
const PUBLIC = path.join(ROOT, 'apps/beats/public');

const KB = 1024;
const BUDGET = {
  'first-load JS (gzip)': 100 * KB,
  'first-load CSS (gzip)': 15 * KB,
  'index.html (gzip)': 22 * KB,
  'bundled samples': 1536 * KB,
  'largest bundled file': 512 * KB,
};
const AUDIO = /\.(wav|mp3|ogg|opus|m4a|aac|flac|sf2|sf3|dls)$/i;

const gzip = (file) => zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length;
const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }) : [])
  .filter((d) => d.isFile())
  .map((d) => path.join(d.parentPath, d.name));
const sum = (list) => list.reduce((a, b) => a + b, 0);

const indexFile = path.join(DIST, 'index.html');
if (!fs.existsSync(indexFile)) {
  console.error('apps/beats/dist is missing: run npm run build:beats first');
  process.exit(1);
}
const html = fs.readFileSync(indexFile, 'utf8');
const refs = (ext) => [...new Set([...html.matchAll(new RegExp(`(?:src|href)="(/assets/[^"]+\\.${ext})"`, 'g'))].map((m) => path.join(DIST, m[1])))];
const js = refs('js');
const css = refs('css');
if (js.length === 0 || css.length === 0) {
  console.error('no scripts or styles found in dist/index.html');
  process.exit(1);
}

const samples = walk(path.join(PUBLIC, 'samples')).map((f) => fs.statSync(f).size);
const audio = walk(PUBLIC).filter((f) => AUDIO.test(f));
const actual = {
  'first-load JS (gzip)': sum(js.map(gzip)),
  'first-load CSS (gzip)': sum(css.map(gzip)),
  'index.html (gzip)': gzip(indexFile),
  'bundled samples': sum(samples),
  'largest bundled file': Math.max(0, ...audio.map((f) => fs.statSync(f).size)),
};

let failed = false;
for (const [name, budget] of Object.entries(BUDGET)) {
  const over = actual[name] > budget;
  failed ||= over;
  console.log(`${over ? 'OVER' : 'ok  '}  ${name}: ${(actual[name] / KB).toFixed(1)} KB of ${(budget / KB).toFixed(0)} KB`);
}

// Audio in the repository belongs in samples/ (the default kit); packs go to R2
const strays = audio.filter((f) => !f.startsWith(path.join(PUBLIC, 'samples') + path.sep));
if (strays.length) {
  failed = true;
  console.log('OVER  audio outside public/samples/: ' + strays.map((f) => path.relative(ROOT, f)).join(', '));
}
process.exit(failed ? 1 : 0);
