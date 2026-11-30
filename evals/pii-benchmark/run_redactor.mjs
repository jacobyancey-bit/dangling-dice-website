/**
 * Runs the Dangling Dice PII redactor (apps/api/engines/privacy.js, the code behind
 * POST /v1/privacy/redact) over the benchmark records and writes the spans it found.
 *
 *   node evals/pii-benchmark/run_redactor.mjs data/records.jsonl results/redactor.jsonl
 *
 * Input: one {"id", "text"} per line. Output: one {"id", "spans": [{start, end, label}]} per line,
 * with offsets in Unicode code points (Python string indexes), the same as the dataset's.
 *
 * The redactor returns the redacted text, not positions. In "hash" mode each replacement is
 * [CATEGORY:fnv1a(original text)], so findSpans() walks the original and the redacted text side by
 * side and finds each replaced span by its hash. The engine itself is unchanged.
 */
import fs from 'node:fs';
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { redactText } from '../../apps/api/engines/privacy.js';

export const CATEGORIES = ['email', 'phone', 'ssn', 'credit_card', 'ipv4', 'api_key'];

/** FNV-1a 32-bit as hex: the same digest privacy.js uses for hash mode. */
export function fnv1aHex(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const TOKEN = /\[([A-Z0-9_]+):([0-9a-f]{8})\]/g;

/**
 * Spans the redactor replaced, as UTF-16 offsets into `text`.
 * Throws if the redacted text can't be lined up with the original, so a bad alignment never
 * becomes a silent scoring error.
 */
export function findSpans(text, redacted) {
  // Split the redacted text into literal pieces and replacement tokens
  const parts = [];
  let last = 0;
  for (const m of redacted.matchAll(TOKEN)) {
    parts.push({ literal: redacted.slice(last, m.index) });
    parts.push({ label: m[1].toLowerCase(), hash: m[2] });
    last = m.index + m[0].length;
  }
  parts.push({ literal: redacted.slice(last) });

  const spans = [];
  // Depth-first over possible span ends; in practice the first candidate whose hash matches is right
  const walk = (p, pos) => {
    if (p === parts.length) return pos === text.length;
    const part = parts[p];
    if ('literal' in part) {
      return text.startsWith(part.literal, pos) && walk(p + 1, pos + part.literal.length);
    }
    for (let end = pos + 1; end <= text.length; end++) {
      if (fnv1aHex(text.slice(pos, end)) !== part.hash) continue;
      spans.push({ start: pos, end, label: part.label });
      if (walk(p + 1, end)) return true;
      spans.pop();
    }
    return false;
  };
  if (!walk(0, 0)) throw new Error('could not line up the redacted text with the original');
  return spans;
}

/** UTF-16 offset to code-point offset, so offsets match Python's and the dataset's. */
function toCodePoints(text) {
  const map = new Int32Array(text.length + 1);
  let cp = 0;
  for (let i = 0; i < text.length; i++) {
    map[i] = cp;
    const c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) map[++i] = cp; // low surrogate
    cp++;
  }
  map[text.length] = cp;
  return (i) => map[i];
}

/** The redactor's detections for one text, with code-point offsets. */
export function detect(text) {
  const { sanitizedText, redactionCount } = redactText({ text, mode: 'hash', categories: CATEGORIES });
  const spans = findSpans(text, sanitizedText);
  if (spans.length !== redactionCount) throw new Error(`found ${spans.length} spans, redactor reported ${redactionCount}`);
  const cp = toCodePoints(text);
  return spans.map((s) => ({ start: cp(s.start), end: cp(s.end), label: s.label }));
}

async function main(input, output) {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const out = fs.createWriteStream(output);
  const lines = readline.createInterface({ input: fs.createReadStream(input), crlfDelay: Infinity });
  let n = 0;
  let failed = 0;
  const t0 = performance.now();
  for await (const line of lines) {
    if (!line.trim()) continue;
    const { id, text } = JSON.parse(line);
    let spans;
    try {
      spans = detect(text);
    } catch (err) {
      failed++;
      spans = null;
      console.error(`${id}: ${err.message}`);
    }
    out.write(JSON.stringify({ id, spans }) + '\n');
    n++;
  }
  out.end();
  const ms = performance.now() - t0;
  console.log(`${n} records, ${failed} failed, ${(ms / 1000).toFixed(1)} s (${(ms / n).toFixed(3)} ms per record)`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) {
    console.error('usage: node run_redactor.mjs <records.jsonl> <predictions.jsonl>');
    process.exit(2);
  }
  await main(input, output);
}
