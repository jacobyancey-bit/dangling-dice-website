#!/usr/bin/env node
/**
 * Syncs the Single Source of Truth (apps/web/public/evals-summary.json) into:
 *   1. apps/web/apps.html (accuracy-band cards for Tutor Calculator, Dangling Dice VPN, Rx Savings Watch)
 *   2. apps/web/methodology.html (dated methodology sections for Dangling Dice VPN and Rx Savings Watch)
 *
 * External subdomains (such as vpn.dangling-dice-studios.com) fetch the exact same
 * https://dangling-dice-studios.com/evals-summary.json directly at runtime, so updating
 * evals-summary.json and running `npm run build:evals` keeps every site in sync.
 *
 * Usage:
 *   node scripts/build-evals-summary.js         # write synced HTML slots
 *   node scripts/build-evals-summary.js --check # fail if any page is out of sync (CI)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SSOT_PATH = path.join(ROOT, 'apps', 'web', 'public', 'evals-summary.json');
const APPS_HTML = path.join(ROOT, 'apps', 'web', 'apps.html');
const METHODOLOGY_HTML = path.join(ROOT, 'apps', 'web', 'methodology.html');

const CHECK_ONLY = process.argv.includes('--check');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderEvalBand(appKey, data, eol) {
  const metricsHtml = data.metrics
    .map(
      (m) =>
        `          <div>${eol}` +
        `            <dt class="small muted">${escapeHtml(m.label)}</dt>${eol}` +
        `            <dd class="metric">${escapeHtml(m.value)}</dd>${eol}` +
        `          </div>`
    )
    .join(eol);

  return [
    `<!-- dds-eval:${appKey}:start -->`,
    `      <div class="card accuracy-band" style="margin-top: var(--dds-space-5);">`,
    `        <div class="accuracy-details">`,
    `          <div class="accuracy-copy">`,
    `            <h3 class="section-title">${escapeHtml(data.heading)}</h3>`,
    `            <p class="small muted">`,
    `              ${escapeHtml(data.summary)}`,
    `            </p>`,
    `          </div>`,
    `          <p class="small muted accuracy-note">`,
    `            ${escapeHtml(data.caveat)}`,
    `            <a href="${escapeHtml(data.resultsUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(data.resultsLabel)}<span class="sr-only"> (opens in a new tab)</span></a>`,
    `            · Tested <time datetime="${escapeHtml(data.testedDate)}">${escapeHtml(data.testedDateLabel)}</time>`,
    `          </p>`,
    `        </div>`,
    `        <dl class="accuracy-stats">`,
    metricsHtml,
    `        </dl>`,
    `      </div>`,
    `      <!-- dds-eval:${appKey}:end -->`,
  ].join(eol);
}

function renderMethodologySection(appKey, title, data, eol) {
  const m = data.methodology;
  const bullets = m.bullets
    .map((b) => {
      const idx = b.indexOf(':');
      if (idx > 0) {
        return `        <li><strong>${escapeHtml(b.slice(0, idx + 1))}</strong>${escapeHtml(b.slice(idx + 1))}</li>`;
      }
      return `        <li>${escapeHtml(b)}</li>`;
    })
    .join(eol);

  return [
    `<!-- dds-method:${appKey}:start -->`,
    `    <section aria-labelledby="m-${appKey}">`,
    `      <h2 id="m-${appKey}">${escapeHtml(title)}</h2>`,
    `      <h3>What we test</h3>`,
    `      <p>${escapeHtml(m.what)}</p>`,
    `      <h3>How</h3>`,
    `      <p>${escapeHtml(m.how)}</p>`,
    `      <h3>Result, ${escapeHtml(data.testedDateLabel)}</h3>`,
    `      <ul>`,
    bullets,
    `      </ul>`,
    `      <p>`,
    `        <a href="${escapeHtml(data.resultsUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(data.resultsLabel)}<span class="sr-only"> (opens in a new tab)</span></a>`,
    `      </p>`,
    `      <h3>Not tested yet</h3>`,
    `      <p>${escapeHtml(m.notTested)}</p>`,
    `    </section>`,
    `    <!-- dds-method:${appKey}:end -->`,
  ].join(eol);
}

function replaceSlot(content, startMarker, endMarker, replacement, fileLabel) {
  const re = new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`, 'g');
  if (!re.test(content)) {
    throw new Error(`Missing ${startMarker} ... ${endMarker} in ${fileLabel}`);
  }
  return content.replace(re, replacement);
}

const ssot = JSON.parse(fs.readFileSync(SSOT_PATH, 'utf8'));
const dirty = [];

// 1. apps/web/apps.html
{
  const orig = fs.readFileSync(APPS_HTML, 'utf8');
  const eol = orig.includes('\r\n') ? '\r\n' : '\n';
  let next = orig;
  for (const key of ['tutor', 'vpn', 'rx']) {
    next = replaceSlot(
      next,
      `<!-- dds-eval:${key}:start -->`,
      `<!-- dds-eval:${key}:end -->`,
      renderEvalBand(key, ssot.apps[key], eol),
      'apps/web/apps.html'
    );
  }
  if (next !== orig) {
    if (CHECK_ONLY) dirty.push('apps/web/apps.html');
    else fs.writeFileSync(APPS_HTML, next, 'utf8');
  }
}

// 2. apps/web/methodology.html
{
  const orig = fs.readFileSync(METHODOLOGY_HTML, 'utf8');
  const eol = orig.includes('\r\n') ? '\r\n' : '\n';
  let next = orig;
  next = replaceSlot(
    next,
    '<!-- dds-method:vpn:start -->',
    '<!-- dds-method:vpn:end -->',
    renderMethodologySection('vpn', 'Dangling Dice VPN', ssot.apps.vpn, eol),
    'apps/web/methodology.html'
  );
  next = replaceSlot(
    next,
    '<!-- dds-method:rx:start -->',
    '<!-- dds-method:rx:end -->',
    renderMethodologySection('rx', 'Rx Savings Watch', ssot.apps.rx, eol),
    'apps/web/methodology.html'
  );
  if (next !== orig) {
    if (CHECK_ONLY) dirty.push('apps/web/methodology.html');
    else fs.writeFileSync(METHODOLOGY_HTML, next, 'utf8');
  }
}

if (CHECK_ONLY) {
  if (dirty.length > 0) {
    console.error(`Evals SSOT out of sync in: ${dirty.join(', ')}. Run \`npm run build:evals\`.`);
    process.exit(1);
  }
  console.log(`Evals SSOT up to date (updated ${ssot.updatedAt}: tutor, vpn, rx).`);
} else {
  console.log(`Evals SSOT synced (updated ${ssot.updatedAt}: tutor, vpn, rx).`);
}
