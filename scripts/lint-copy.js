#!/usr/bin/env node
/**
 * Copy lint: fails when user-facing text uses claims we can't back up (trust plan, Phase 1).
 *
 * It checks what a visitor reads, not code: HTML text plus the alt/title/aria-label/placeholder and
 * meta description attributes, and the string literals in the data files that render as page copy.
 * Scripts, styles, comments, ids, classes and URLs are ignored.
 *
 * A line can opt out with a trailing `lint-copy-allow` comment (HTML or JS) when the word is used
 * literally, e.g. a product name. Keep these rare and say why next to them.
 *
 *   node scripts/lint-copy.js          # lint, exit 1 on any hit
 *   node scripts/lint-copy.js --list   # print the banned list
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// [pattern, why]. Word boundaries keep "making" from matching "King", etc.
export const BANNED = [
  [/\bundisputed\b/i, 'superlative we cannot prove'],
  [/\bKing\b/, 'superlative ("King of ...")'],
  // A bare setting value like "Slowdown: ON (100%)" is fine; "100% safe" is not
  [/\b100\s?%\s*[A-Za-z]/, 'absolute claim ("100% safe")'],
  // "Zero:RED" (a Truthear IEM) and Fortnite's "Zero Build" mode are names, not claims
  [/\bzero\b(?!:RED|\s+Build)/i, 'absolute claim ("zero delay", "zero risk")'],
  [/\bultra-/i, 'hype prefix'],
  [/\bpin-?drop\b/i, 'unmeasured audio claim'],
  [/\bverified\b/i, 'only say verified when there is published evidence'],
  [/\bstudio-grade\b/i, 'unmeasured quality claim'],
  [/\bMPC\b/, 'trademark; say "16-pad drum kit"'],
  [/\bStaff only\b/i, 'internal tooling on a public page'],
  [/\bMatches the RapidAPI\b/i, 'internal note'],
  [/\beliminat(e|es|ed|ing)\b/i, 'absolute claim; say "reduces"'],
  [/\bguarantee(d|s)?\b/i, 'absolute claim'],
  [/\bunbeatable\b/i, 'superlative'],
  [/\bbest-in-class\b/i, 'superlative'],
];

export const FILES = [
  'apps/web/index.html',
  'apps/web/apps.html',
  'apps/web/about.html',
  'apps/web/methodology.html',
  'apps/web/changelog.html',
  'apps/web/corrections.html',
  'apps/beats/index.html',
  'apps/games/index.html',
  'apps/games/abx.html',
  'apps/games/omnisound-security.html',
  'apps/dev/index.html',
  'apps/dev/pii-benchmark.html',
  'apps/dev/schema-benchmark.html',
  'apps/dev/limits.html',
  'apps/games/src/gameData.js',
  'apps/beats/src/studioCatalog.js',
  'apps/web/content/mathGuides.js',
  // Generated math guide pages (scripts/build-math-pages.js)
  ...(fs.existsSync(path.join(ROOT, 'apps/web/math'))
    ? fs.readdirSync(path.join(ROOT, 'apps/web/math')).filter((f) => f.endsWith('.html')).map((f) => `apps/web/math/${f}`)
    : []),
];

const ALLOW = 'lint-copy-allow';
const TEXT_ATTRS = ['alt', 'title', 'aria-label', 'placeholder', 'content'];

const blank = (s) => s.replace(/[^\n]/g, ' ');

/** HTML -> same-length text where only visitor-facing words remain (keeps line numbers). */
export function htmlVisibleText(html) {
  let s = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, blank)
    .replace(/<style\b[\s\S]*?<\/style>/gi, blank)
    .replace(/<!--[\s\S]*?-->/g, blank);
  return s.replace(/<[^>]*>/g, (tag) => {
    const keep = [];
    for (const a of TEXT_ATTRS) {
      const m = tag.match(new RegExp(`\\s${a}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
      if (m) keep.push(m[2] ?? m[3]);
    }
    const out = keep.join(' ');
    // Pad back to the tag's shape so line numbers survive
    return out + blank(tag.slice(out.length));
  });
}

/** JS -> same-length text keeping only string-literal contents (no comments, identifiers, URLs). */
export function jsStringText(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') {
      const end = src.indexOf('\n', i);
      const stop = end === -1 ? src.length : end;
      out += blank(src.slice(i, stop));
      i = stop;
    } else if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out += blank(src.slice(i, stop));
      i = stop;
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      const body = src.slice(i + 1, j);
      // URLs, paths and slug ids ("iem-truthear-zero") are not copy
      const notCopy = /^(https?:|\/|#|\.\/)/.test(body) || /^[a-z0-9]+(-[a-z0-9]+)+$/.test(body);
      out += ' ' + (notCopy ? blank(body) : body) + ' ';
      i = j + 1;
    } else {
      out += c === '\n' ? '\n' : ' ';
      i += 1;
    }
  }
  return out;
}

export function lintText(text, rawLines, file) {
  const hits = [];
  text.split('\n').forEach((line, idx) => {
    if ((rawLines[idx] || '').includes(ALLOW)) return;
    for (const [re, why] of BANNED) {
      const m = line.match(re);
      if (m) hits.push({ file, line: idx + 1, word: m[0], why, context: line.trim().slice(0, 120) });
    }
  });
  return hits;
}

export function lintFile(rel) {
  const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
  const text = rel.endsWith('.html') ? htmlVisibleText(raw) : jsStringText(raw);
  return lintText(text, raw.split('\n'), rel);
}

function main() {
  if (process.argv.includes('--list')) {
    for (const [re, why] of BANNED) console.log(`${re}  ${why}`);
    return;
  }
  const hits = FILES.flatMap(lintFile);
  if (hits.length === 0) {
    console.log(`Copy lint passed (${FILES.length} files, ${BANNED.length} banned phrases).`);
    return;
  }
  for (const h of hits) {
    console.error(`${h.file}:${h.line}  "${h.word}" (${h.why})\n    ${h.context}`);
  }
  console.error(`\nCopy lint failed: ${hits.length} banned phrase(s). Reword, or mark a literal use with "${ALLOW}".`);
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
