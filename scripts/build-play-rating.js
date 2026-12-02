/**
 * Syncs the Google Play Store rating from apps/web/content/play-rating.json into
 * apps/web/index.html (both the hero rating slot next to the Play badge and the
 * MobileApplication JSON-LD aggregateRating).
 *
 * Rules:
 * - Single source of truth: apps/web/content/play-rating.json.
 * - If ratingValue or ratingCount is empty/null, or ratingCount < 20: render nothing
 *   (no HTML, no aggregateRating).
 * - If asOf is non-empty and not a valid YYYY-MM-DD date: fail (exit 1).
 * - If a rating is supplied and asOf is > 90 days old: hide the rating (no HTML,
 *   no aggregateRating) and print a clear warning (do not fail npm test).
 *
 * Usage:
 *   node scripts/build-play-rating.js         # write apps/web/index.html
 *   node scripts/build-play-rating.js --check # verify apps/web/index.html is in sync
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = path.join(ROOT, 'apps', 'web', 'content', 'play-rating.json');
const INDEX_PATH = path.join(ROOT, 'apps', 'web', 'index.html');

const MIN_RATING_COUNT = 20;
const MAX_AGE_DAYS = 90;

const SLOT_START = '<!-- dds-play-rating:start -->';
const SLOT_END = '<!-- dds-play-rating:end -->';
const SLOT_RE = new RegExp(`${SLOT_START}[\\s\\S]*?${SLOT_END}`);
const JSONLD_RE = /(<script type="application\/ld\+json">\r?\n)([\s\S]*?)(\r?\n  <\/script>)/;

function parseStrictIsoDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadRatingConfig() {
  const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8').replace(/^\uFEFF/, ''));
  const source = typeof raw.source === 'string' && raw.source.trim() ? raw.source.trim() : 'Google Play';
  const asOfRaw = raw.asOf == null ? '' : String(raw.asOf).trim();

  let asOfDate = null;
  if (asOfRaw !== '') {
    asOfDate = parseStrictIsoDate(asOfRaw);
    if (!asOfDate) {
      console.error(`play-rating: invalid asOf date "${asOfRaw}" in apps/web/content/play-rating.json (expected YYYY-MM-DD).`);
      process.exit(1);
    }
  }

  const hasValue = raw.ratingValue !== null && raw.ratingValue !== undefined && String(raw.ratingValue).trim() !== '';
  const hasCount = raw.ratingCount !== null && raw.ratingCount !== undefined && String(raw.ratingCount).trim() !== '';

  if (!hasValue || !hasCount) {
    return { active: false, source };
  }

  const ratingValue = Number(raw.ratingValue);
  const ratingCount = Number(raw.ratingCount);

  if (!Number.isFinite(ratingValue) || ratingValue <= 0 || ratingValue > 5) {
    console.error(`play-rating: invalid ratingValue "${raw.ratingValue}" (expected number in (0, 5]).`);
    process.exit(1);
  }
  if (!Number.isInteger(ratingCount) || ratingCount < 0) {
    console.error(`play-rating: invalid ratingCount "${raw.ratingCount}" (expected non-negative integer).`);
    process.exit(1);
  }

  if (ratingCount < MIN_RATING_COUNT) {
    return { active: false, source };
  }

  if (!asOfDate) {
    console.error('play-rating: asOf (YYYY-MM-DD) is required when ratingValue and ratingCount are set.');
    process.exit(1);
  }

  const nowUtc = new Date();
  const todayUtc = Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate());
  const ageDays = Math.floor((todayUtc - asOfDate.getTime()) / (24 * 60 * 60 * 1000));

  if (ageDays > MAX_AGE_DAYS) {
    console.warn(
      `WARNING: Play Store rating in apps/web/content/play-rating.json is ${ageDays} days old (asOf: ${asOfRaw}, limit: ${MAX_AGE_DAYS} days). Hiding rating and omitting aggregateRating until refreshed.`
    );
    return { active: false, source, stale: true, ageDays };
  }

  const formattedValue = Number.isInteger(ratingValue) ? ratingValue.toFixed(1) : String(ratingValue);
  const formattedCount = ratingCount.toLocaleString('en-US');

  return {
    active: true,
    ratingValue: formattedValue,
    ratingCount,
    formattedCount,
    asOf: asOfRaw,
    source,
  };
}

function renderHtmlSlot(rating, eol) {
  if (!rating.active) {
    return `${SLOT_START}${SLOT_END}`;
  }
  const label = `Rated ${rating.ratingValue} out of 5 from ${rating.formattedCount} ratings on ${rating.source}`;
  return [
    SLOT_START,
    `          <p class="play-rating" aria-label="${escHtml(label)}"><span class="play-rating-star" aria-hidden="true">&#9733;</span> <strong class="ink">${escHtml(rating.ratingValue)}</strong> <span aria-hidden="true">&middot;</span> ${escHtml(rating.formattedCount)} ratings on ${escHtml(rating.source)}</p>`,
    `          ${SLOT_END}`,
  ].join(eol);
}

function updateJsonLd(html, rating, eol) {
  const match = html.match(JSONLD_RE);
  if (!match) {
    console.error('play-rating: could not find JSON-LD <script> block in apps/web/index.html.');
    process.exit(1);
  }

  let data;
  try {
    data = JSON.parse(match[2]);
  } catch (err) {
    console.error(`play-rating: invalid JSON-LD in apps/web/index.html: ${err.message}`);
    process.exit(1);
  }

  const graph = Array.isArray(data['@graph']) ? data['@graph'] : [];
  const tutorApp = graph.find(
    (node) =>
      node['@type'] === 'MobileApplication' &&
      typeof node.installUrl === 'string' &&
      node.installUrl.includes('com.danglingdicestudios.aicalculator')
  );

  if (!tutorApp) {
    console.error('play-rating: could not find Tutor Calculator MobileApplication node in JSON-LD.');
    process.exit(1);
  }

  if (rating.active) {
    tutorApp.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: rating.ratingValue,
      ratingCount: rating.ratingCount,
      bestRating: '5',
      worstRating: '1',
    };
  } else {
    delete tutorApp.aggregateRating;
  }

  const formatted = JSON.stringify(data, null, 2)
    .split('\n')
    .map((line) => `  ${line}`)
    .join(eol);

  return html.replace(JSONLD_RE, `${match[1]}${formatted}${match[3]}`);
}

const checkOnly = process.argv.includes('--check');
const rating = loadRatingConfig();

const original = fs.readFileSync(INDEX_PATH, 'utf8');
const eol = original.includes('\r\n') ? '\r\n' : '\n';

if (!SLOT_RE.test(original)) {
  console.error(`play-rating: missing ${SLOT_START} ... ${SLOT_END} markers in apps/web/index.html.`);
  process.exit(1);
}

let next = original.replace(SLOT_RE, renderHtmlSlot(rating, eol));
next = updateJsonLd(next, rating, eol);

if (checkOnly) {
  if (next !== original) {
    console.error('Play Store rating markup/JSON-LD in apps/web/index.html is out of date. Run: npm run build:rating');
    process.exit(1);
  }
  console.log(
    rating.active
      ? `Play Store rating up to date (${rating.ratingValue} / ${rating.ratingCount} ratings, asOf ${rating.asOf}).`
      : 'Play Store rating up to date (hidden).'
  );
} else {
  fs.writeFileSync(INDEX_PATH, next, 'utf8');
  console.log(
    rating.active
      ? `Play Store rating written (${rating.ratingValue} / ${rating.ratingCount} ratings, asOf ${rating.asOf}).`
      : 'Play Store rating written (hidden).'
  );
}
