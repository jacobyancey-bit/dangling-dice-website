// Runs the Dangling Dice schema converter (apps/api/engines/schema.js inferFromJson, the code behind
// POST /v1/schema/infer) and quicktype on every corpus file, and checks what each one generates.
//
//   node prepare.mjs && node run.mjs            # all 220 files
//   node run.mjs --only misc/00c36.json          # one file, keeping its work/ folder for a look
//
// For each file and tool:
//   generates      the tool produced output without an error
//   tsCompiles     the TypeScript types compile on their own (tsc --strict)
//   tsFits         the original JSON, written as a typed constant, type-checks against the root type
//   zodAccepts     the Zod schema's safeParse accepts the original JSON
//   zodKeepsAll    ...and returns it unchanged (Zod drops keys a schema doesn't list)
//   schemaValid    the original JSON validates against the generated JSON Schema (Ajv)
//   sqlRuns        the CREATE TABLE statement runs in Postgres (PGlite) (ours only; quicktype has no SQL)
//
// quicktype runs with date-time, integer-string and boolean-string inference off and string unions
// instead of enums ("prefer-unions"), so its types describe the JSON as written, like ours. Those
// features assume quicktype's own conversion code parses the JSON first.
//
// Writes results/results.jsonl (one line per file and tool) and summary.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { Ajv2020 } from 'ajv/dist/2020.js';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import draft06 from 'ajv/dist/refs/json-schema-draft-06.json' with { type: 'json' };
import { PGlite } from '@electric-sql/pglite';
import * as z from 'zod';
import { quicktype, InputData, jsonInputForTargetLanguage } from 'quicktype-core';
import { inferFromJson } from '../../apps/api/engines/schema.js';
import { SETS, COMMIT } from './prepare.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORK = path.join(HERE, 'work');
const RESULTS = path.join(HERE, 'results');
const onlyArg = process.argv.indexOf('--only');
const ONLY = onlyArg > 0 ? process.argv[onlyArg + 1] : null;
const API_BODY_LIMIT = 250 * 1024;

// ---------- Generators ----------
async function quicktypeRender(lang, text, rendererOptions = {}) {
  const input = jsonInputForTargetLanguage(lang);
  await input.addSource({ name: 'Root', samples: [text] });
  const data = new InputData();
  data.addInput(input);
  const out = await quicktype({
    inputData: data, lang, rendererOptions,
    inferDateTimes: false, inferIntegerStrings: false, inferBooleanStrings: false,
  });
  return out.lines.join('\n');
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error(`timed out after ${ms} ms`)), ms))]);

async function generate(tool, text) {
  const t0 = performance.now();
  if (tool === 'ours') {
    const r = inferFromJson({ jsonInput: text, rootName: 'Root' });
    return { ts: r.typescript, zod: r.zod, schema: r.jsonSchema, sql: r.sqlDdl, ms: performance.now() - t0 };
  }
  const tsCode = await withTimeout(quicktypeRender('typescript', text, { 'just-types': 'true', 'prefer-unions': 'true' }), 60000);
  const zod = await withTimeout(quicktypeRender('typescript-zod', text), 60000);
  const schema = JSON.parse(await withTimeout(quicktypeRender('schema', text), 60000));
  return { ts: tsCode, zod, schema, sql: null, ms: performance.now() - t0 };
}

// ---------- Helpers ----------
const declares = (code, name) => new RegExp(`export\\s+(interface|type|class|enum)\\s+${name}\\b`).test(code);
const declaresInterface = (code, name) => new RegExp(`export\\s+interface\\s+${name}\\b`).test(code);
function rootTypeFor(code, sample) {
  if (Array.isArray(sample)) {
    if (declaresInterface(code, 'Root')) return 'Root[]';
    if (declares(code, 'Root')) return 'Root';
    for (const n of ['RootItem', 'RootElement']) if (declares(code, n)) return `${n}[]`;
    return null;
  }
  if (declares(code, 'Root')) return 'Root';
  return null;
}
function canonical(v) {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical(v[k])]));
  return v;
}
const firstLine = (s) => String(s).split('\n')[0].slice(0, 200);

// ---------- Run ----------
const files = [];
for (const set of SETS) {
  const dir = path.join(HERE, 'data', set);
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const id = `${set}/${name}`;
    if (!ONLY || ONLY === id) files.push({ id, set, file: path.join(dir, name) });
  }
}
if (!files.length) throw new Error('no data: run node prepare.mjs first');
fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(RESULTS, { recursive: true });

const rows = [];
const programFiles = [];
const ajv2020 = addFormats(new Ajv2020({ strict: false, allErrors: false }));
const ajv06 = addFormats(new Ajv({ strict: false, allErrors: false }));
ajv06.addMetaSchema(draft06);
const pg = new PGlite();

for (const { id, set, file } of files) {
  const text = fs.readFileSync(file, 'utf8');
  const sample = JSON.parse(text);
  for (const tool of ['ours', 'quicktype']) {
    const row = { id, set, tool, bytes: Buffer.byteLength(text), overApiLimit: Buffer.byteLength(text) > API_BODY_LIMIT, errors: {} };
    rows.push(row);
    let out;
    try {
      out = await generate(tool, text);
      row.generates = true;
      row.ms = Math.round(out.ms * 10) / 10;
    } catch (err) {
      row.generates = false;
      row.errors.generate = firstLine(err.message);
      continue;
    }
    const dir = path.join(WORK, tool, id.replace(/[/.]/g, '_'));
    fs.mkdirSync(dir, { recursive: true });

    // TypeScript: the types alone, and the sample checked against them (compiled together below)
    fs.writeFileSync(path.join(dir, 'types.ts'), out.ts);
    const root = rootTypeFor(out.ts, sample);
    row.rootType = root;
    if (root) {
      fs.writeFileSync(path.join(dir, 'check.ts'), `import type * as T from './types';\nexport const sample: ${root.replace(/^(\w+)/, 'T.$1')} = ${text.trim()};\n`);
      programFiles.push({ row, types: path.join(dir, 'types.ts'), check: path.join(dir, 'check.ts') });
    } else {
      row.tsCompiles = null;
      row.tsFits = false;
      row.errors.tsFits = 'no root type in the output';
      programFiles.push({ row, types: path.join(dir, 'types.ts'), check: null });
    }

    // Zod: compile to JS and run it on the sample
    try {
      const js = ts.transpileModule(out.zod, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
      const zodFile = path.join(dir, 'zod.mjs');
      fs.writeFileSync(zodFile, js);
      const mod = await import(pathToFileURL(zodFile).href);
      let schema = mod.RootSchema || mod.rootSchema;
      // An array at the top level: wrap the element schema if that's all the tool exports
      const element = mod.RootElementSchema || mod.RootItemSchema;
      if (!schema && Array.isArray(sample) && element) schema = z.array(element);
      if (!schema) throw new Error(`no root schema export (exports: ${Object.keys(mod).join(', ')})`);
      const parsed = schema.safeParse(sample);
      row.zodAccepts = parsed.success;
      if (!parsed.success) row.errors.zod = firstLine(JSON.stringify(parsed.error.issues[0]));
      row.zodKeepsAll = parsed.success && JSON.stringify(canonical(parsed.data)) === JSON.stringify(canonical(sample));
    } catch (err) {
      row.zodAccepts = false;
      row.zodKeepsAll = false;
      row.errors.zod = firstLine(err.message);
    }

    // JSON Schema
    try {
      const ajv = String(out.schema.$schema || '').includes('2020-12') ? ajv2020 : ajv06;
      const validate = ajv.compile(out.schema);
      row.schemaValid = validate(sample);
      if (!row.schemaValid) row.errors.schema = firstLine(`${validate.errors[0].instancePath} ${validate.errors[0].message}`);
    } catch (err) {
      row.schemaValid = false;
      row.errors.schema = firstLine(err.message);
    }

    // SQL (ours only)
    if (out.sql) {
      try {
        await pg.exec('BEGIN');
        await pg.exec(out.sql);
        row.sqlRuns = true;
      } catch (err) {
        row.sqlRuns = false;
        row.errors.sql = firstLine(err.message);
      } finally {
        await pg.exec('ROLLBACK');
      }
    } else {
      row.sqlRuns = null;
    }
  }
  if (!ONLY) process.stdout.write('.');
}
console.log('');

// One TypeScript program for everything: strict, no emit
const program = ts.createProgram(programFiles.flatMap((p) => [p.types, p.check].filter(Boolean)), {
  strict: true, noEmit: true, skipLibCheck: true, target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, types: [],
});
const diagsByFile = new Map();
for (const d of ts.getPreEmitDiagnostics(program)) {
  const f = d.file ? path.normalize(d.file.fileName) : '(global)';
  if (!diagsByFile.has(f)) diagsByFile.set(f, []);
  diagsByFile.get(f).push(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}
for (const { row, types, check } of programFiles) {
  const typeErrors = diagsByFile.get(path.normalize(types)) || [];
  row.tsCompiles = typeErrors.length === 0;
  if (typeErrors.length) row.errors.tsCompiles = firstLine(typeErrors[0]);
  if (check) {
    const fitErrors = diagsByFile.get(path.normalize(check)) || [];
    row.tsFits = row.tsCompiles && fitErrors.length === 0;
    if (fitErrors.length) row.errors.tsFits = firstLine(fitErrors[0]);
  }
}
await pg.close();

// ---------- Summary ----------
const CHECKS = ['generates', 'tsCompiles', 'tsFits', 'zodAccepts', 'zodKeepsAll', 'schemaValid', 'sqlRuns'];
const summary = { corpus: { repo: 'glideapps/quicktype', commit: COMMIT, files: files.length }, tools: {}, bySet: {} };
for (const tool of ['ours', 'quicktype']) {
  const rs = rows.filter((r) => r.tool === tool);
  const t = (summary.tools[tool] = { files: rs.length });
  for (const c of CHECKS) {
    const applicable = rs.filter((r) => r[c] !== null && r[c] !== undefined);
    t[c] = { pass: applicable.filter((r) => r[c] === true).length, of: applicable.length };
  }
  const ms = rs.filter((r) => r.ms !== undefined).map((r) => r.ms).sort((a, b) => a - b);
  t.medianMs = ms.length ? ms[Math.floor(ms.length / 2)] : null;
  for (const set of SETS) {
    const ss = rs.filter((r) => r.set === set);
    (summary.bySet[set] ||= {})[tool] = Object.fromEntries(CHECKS.map((c) => [c, ss.filter((r) => r[c] === true).length]).concat([['files', ss.length]]));
  }
  // The commonest failure messages per check, to show where each tool falls down
  t.topErrors = {};
  for (const [k, label] of [['generate', 'generates'], ['tsCompiles', 'tsCompiles'], ['tsFits', 'tsFits'], ['zod', 'zod'], ['schema', 'schema'], ['sql', 'sql']]) {
    const counts = new Map();
    for (const r of rs) if (r.errors[k]) {
      const key = r.errors[k].replace(/'[^']*'/g, "'…'").replace(/"[^"]*"/g, '"…"').replace(/\d+/g, 'N').slice(0, 120);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    t.topErrors[label] = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }
}
summary.overApiLimit = files.filter((f) => fs.statSync(f.file).size > API_BODY_LIMIT).map((f) => f.id);
fs.writeFileSync(path.join(RESULTS, 'results.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
if (!ONLY) fs.writeFileSync(path.join(HERE, 'summary.json'), JSON.stringify(summary, null, 1) + '\n');

const pct = (x) => (x.of ? `${x.pass}/${x.of} (${((100 * x.pass) / x.of).toFixed(1)}%)` : '—');
console.log(`${files.length} files`);
for (const c of CHECKS) console.log(`${c.padEnd(12)} ours ${pct(summary.tools.ours[c]).padEnd(18)} quicktype ${pct(summary.tools.quicktype[c])}`);
console.log(`median ms     ours ${summary.tools.ours.medianMs}   quicktype ${summary.tools.quicktype.medianMs}`);
if (ONLY) console.log(JSON.stringify(rows, null, 1));
