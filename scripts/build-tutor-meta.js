/**
 * Syncs Tutor Calculator's public offer (Pro prices, free-trial length) and hero media
 * version from apps/web/content/tutor-calculator.json into every page that shows them:
 *
 *   1. apps/web/index.html: the hero `.pro-note` (between dds-tutor-pricing markers) and
 *      the `?v=<heroMediaVersion>` cache-busting query on the hero video, poster and
 *      screenshot (preload links and elements).
 *   2. apps/web/public/tutor-calculator/index.html: the Pro box paragraph and the
 *      "Is Tutor Calculator free?" FAQ answer (each between dds-tutor-pricing markers).
 *   3. apps/web/public/llms.txt: the Tutor Calculator bullet (plain text, so the pricing
 *      sentence is replaced by pattern, not markers).
 *
 * Then it fails if any other file under apps/web/ (except dist/, changelog.html and
 * corrections.html, which record history) mentions an "N-day free trial" that doesn't
 * match trialDays.
 *
 * Rules:
 * - Single source of truth: apps/web/content/tutor-calculator.json.
 * - trialDays is a whole number of days; 0 means no trial and drops the trial wording.
 * - Prices are US dollar strings like "$2.99".
 * - Existing CRLF/LF line endings are kept.
 *
 * Usage:
 *   node scripts/build-tutor-meta.js         # write the pages
 *   node scripts/build-tutor-meta.js --check # verify the pages are in sync (CI)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'apps', 'web');
const CONFIG_PATH = path.join(WEB, 'content', 'tutor-calculator.json');
const CONFIG_REL = 'apps/web/content/tutor-calculator.json';

const SLOT_START = '<!-- dds-tutor-pricing:start -->';
const SLOT_END = '<!-- dds-tutor-pricing:end -->';
const SLOT_RE = new RegExp(`${SLOT_START}[\\s\\S]*?${SLOT_END}`, 'g');

const HERO_ASSETS = [
  'demo-540x960.mp4',
  'poster-540x960.webp',
  'screen-steps-360.webp',
  'screen-steps-720.webp',
];
const HERO_ASSET_RE = /\/tutor\/(demo-540x960\.mp4|poster-540x960\.webp|screen-steps-360\.webp|screen-steps-720\.webp)(\?v=\d+)?/g;

const LLMS_PRICING_RE =
  /Free to start; optional Pro is \$\d+(?:\.\d{2})?\/month or \$\d+(?:\.\d{2})?\/year(?: after a \d+-day free trial)?\./g;

// "7-day free trial", "7 day free trial", "seven-day free trial"
const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30,
};
const TRIAL_MENTION_RE = new RegExp(
  `\\b(\\d+|${Object.keys(NUMBER_WORDS).join('|')})[-\\s]day free trial`,
  'gi'
);
const DRIFT_EXCLUDE_DIRS = new Set(['dist', 'node_modules']);
const DRIFT_EXCLUDE_FILES = new Set(['changelog.html', 'corrections.html']);
const DRIFT_EXTENSIONS = new Set(['.html', '.txt', '.js', '.mjs', '.json', '.md', '.xml', '.webmanifest']);

function fail(message) {
  console.error(`tutor-meta: ${message}`);
  process.exit(1);
}

function loadConfig() {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8').replace(/^﻿/, ''));
  } catch (err) {
    fail(`could not read ${CONFIG_REL}: ${err.message}`);
  }

  const known = new Set(['packageId', 'trialDays', 'monthlyPrice', 'yearlyPrice', 'heroMediaVersion']);
  for (const key of Object.keys(raw)) {
    if (!known.has(key)) fail(`unknown key "${key}" in ${CONFIG_REL}.`);
  }

  const { packageId, trialDays, monthlyPrice, yearlyPrice, heroMediaVersion } = raw;
  if (typeof packageId !== 'string' || !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(packageId)) {
    fail(`invalid packageId "${packageId}" (expected an Android package name).`);
  }
  if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 365) {
    fail(`invalid trialDays "${trialDays}" (expected a whole number from 0 to 365; 0 = no trial).`);
  }
  for (const [name, value] of [['monthlyPrice', monthlyPrice], ['yearlyPrice', yearlyPrice]]) {
    if (typeof value !== 'string' || !/^\$\d{1,4}\.\d{2}$/.test(value)) {
      fail(`invalid ${name} "${value}" (expected US dollars like "$2.99").`);
    }
  }
  if (!Number.isInteger(heroMediaVersion) || heroMediaVersion < 1) {
    fail(`invalid heroMediaVersion "${heroMediaVersion}" (expected a positive whole number).`);
  }
  return { packageId, trialDays, monthlyPrice, yearlyPrice, heroMediaVersion };
}

/** "7-day free trial", or '' when there's no trial. */
function trialPhrase(meta) {
  return meta.trialDays > 0 ? `${meta.trialDays}-day free trial` : '';
}

/** "(7-day free trial, then $2.99/month or $29.99/year)" */
function pricingParenthetical(meta) {
  const prices = `${meta.monthlyPrice}/month or ${meta.yearlyPrice}/year`;
  return meta.trialDays > 0 ? `(${trialPhrase(meta)}, then ${prices})` : `(${prices})`;
}

function renderHomeProNote(meta, eol) {
  const lead = meta.trialDays > 0
    ? `starts with a ${trialPhrase(meta)}, then ${meta.monthlyPrice}/month or`
    : `is ${meta.monthlyPrice}/month or`;
  return [
    SLOT_START,
    '          <p class="pro-note">',
    `            Free to start. <strong class="ink">Pro</strong> ${lead}`,
    `            ${meta.yearlyPrice}/year for unlimited step-by-step solutions, no ads and PDF study sheets.`,
    '          </p>',
    `          ${SLOT_END}`,
  ].join(eol);
}

function renderInline(meta) {
  return `${SLOT_START}${pricingParenthetical(meta)}${SLOT_END}`;
}

function renderLlms(meta) {
  const trial = meta.trialDays > 0 ? ` after a ${trialPhrase(meta)}` : '';
  return `Free to start; optional Pro is ${meta.monthlyPrice}/month or ${meta.yearlyPrice}/year${trial}.`;
}

function replaceSlots(rel, html, expected, render) {
  const found = html.match(SLOT_RE)?.length ?? 0;
  if (found !== expected) {
    fail(`expected ${expected} ${SLOT_START} ... ${SLOT_END} block(s) in ${rel}, found ${found}.`);
  }
  return html.replace(SLOT_RE, () => render());
}

function versionHeroMedia(rel, html, meta) {
  const seen = new Set();
  const next = html.replace(HERO_ASSET_RE, (_, asset) => {
    seen.add(asset);
    return `/tutor/${asset}?v=${meta.heroMediaVersion}`;
  });
  const missing = HERO_ASSETS.filter((a) => !seen.has(a));
  if (missing.length) fail(`hero media not found in ${rel}: ${missing.join(', ')}.`);
  return next;
}

function requirePackageId(rel, text, meta) {
  if (!text.includes(`id=${meta.packageId}`)) {
    fail(`${rel} has no Google Play link for ${meta.packageId}.`);
  }
}

const SURFACES = [
  {
    rel: 'apps/web/index.html',
    build(text, meta, eol) {
      let next = replaceSlots(this.rel, text, 1, () => renderHomeProNote(meta, eol));
      next = versionHeroMedia(this.rel, next, meta);
      return next;
    },
  },
  {
    rel: 'apps/web/public/tutor-calculator/index.html',
    build(text, meta) {
      return replaceSlots(this.rel, text, 2, () => renderInline(meta));
    },
  },
  {
    rel: 'apps/web/public/llms.txt',
    build(text, meta) {
      const found = text.match(LLMS_PRICING_RE)?.length ?? 0;
      if (found !== 1) {
        fail(`expected 1 Tutor Calculator pricing sentence in ${this.rel}, found ${found}.`);
      }
      return text.replace(LLMS_PRICING_RE, () => renderLlms(meta));
    },
  },
];

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!DRIFT_EXCLUDE_DIRS.has(entry.name)) yield* walk(full);
    } else if (DRIFT_EXTENSIONS.has(path.extname(entry.name)) && !DRIFT_EXCLUDE_FILES.has(entry.name)) {
      yield full;
    }
  }
}

/** Every "N-day free trial" under apps/web/ that disagrees with trialDays. */
function findTrialDrift(meta, overrides = new Map()) {
  const problems = [];
  for (const file of walk(WEB)) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    const text = overrides.get(rel) ?? fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(TRIAL_MENTION_RE)) {
      const word = m[1].toLowerCase();
      const days = /^\d+$/.test(word) ? Number(word) : NUMBER_WORDS[word];
      if (meta.trialDays === 0 || days !== meta.trialDays) {
        const line = text.slice(0, m.index).split('\n').length;
        problems.push(`${rel}:${line}: "${m[0]}" (config says ${meta.trialDays === 0 ? 'no trial' : `${meta.trialDays} days`})`);
      }
    }
  }
  return problems;
}

const checkOnly = process.argv.includes('--check');
const meta = loadConfig();

const outdated = [];
const nextByRel = new Map();
for (const surface of SURFACES) {
  const file = path.join(ROOT, surface.rel);
  const original = fs.readFileSync(file, 'utf8');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  requirePackageId(surface.rel, original, meta);
  const next = surface.build(original, meta, eol);
  nextByRel.set(surface.rel, next);
  if (next !== original) {
    outdated.push(surface.rel);
    if (!checkOnly) fs.writeFileSync(file, next, 'utf8');
  }
}

const drift = findTrialDrift(meta, nextByRel);
if (drift.length) {
  console.error(
    `tutor-meta: these pages mention a free trial that doesn't match ${CONFIG_REL}. ` +
      'Put them between dds-tutor-pricing markers or reword them:'
  );
  for (const p of drift) console.error(`  ${p}`);
  process.exit(1);
}

const summary = `${trialPhrase(meta) || 'no trial'}, ${meta.monthlyPrice}/month, ${meta.yearlyPrice}/year, hero media v${meta.heroMediaVersion}`;
if (checkOnly) {
  if (outdated.length) {
    console.error(`Tutor Calculator pricing/trial/media is out of date in: ${outdated.join(', ')}. Run: npm run build:tutor-meta`);
    process.exit(1);
  }
  console.log(`Tutor Calculator meta up to date (${summary}).`);
} else {
  console.log(
    outdated.length
      ? `Tutor Calculator meta written (${summary}): ${outdated.join(', ')}.`
      : `Tutor Calculator meta already up to date (${summary}).`
  );
}
