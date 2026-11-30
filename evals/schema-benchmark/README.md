# Schema Converter Benchmark

Measures `inferFromJson` (`apps/api/engines/schema.js`, the engine behind `POST /v1/schema/infer`) against real-world JSON documents and compares its output with `quicktype-core`.

## Corpus
- **Source:** [`glideapps/quicktype`](https://github.com/glideapps/quicktype) (`test/inputs/json/{samples,misc,priority}`)
- **Pinned commit:** `c39af7d303b025280e2668a1b2d29913093593c9`
- **License:** Apache-2.0
- **Size:** 220 valid JSON files (`13` typical API samples, `166` real-world documents in `misc`, `41` regression cases in `priority`). Seven files exceed the live API's 250 KB request body limit; the harness calls `inferFromJson` directly so all 220 are measured and lists those 7 separately in `summary.json`.

## Checks per file
1. **`generates`** — Tool returned output without throwing.
2. **`tsCompiles`** — Generated TypeScript compiles cleanly under `tsc --strict` (`typescript@5.9.3`).
3. **`tsFits`** — Original JSON, assigned to the generated root type, type-checks under `tsc --strict`.
4. **`zodAccepts`** — Generated Zod schema (`zod@4.6.7`) accepts the original JSON via `safeParse`.
5. **`zodKeepsAll`** — Parsed Zod output equals the original JSON (no silently stripped keys).
6. **`schemaValid`** — Original JSON validates against the generated JSON Schema (`ajv@8.20.0` + `ajv-formats@3.0.1`).
7. **`sqlRuns`** — Generated `CREATE TABLE` runs cleanly inside real PostgreSQL (`@electric-sql/pglite@0.6.1`). Ours only (`quicktype` has no SQL target).

To keep the comparison fair, `quicktype-core@26.0.0` runs with `inferDateTimes: false`, `inferIntegerStrings: false`, `inferBooleanStrings: false`, and `prefer-unions: true`, so its types describe the JSON as written rather than assuming quicktype's runtime converter ran first.

## Reproduce
```bash
cd evals/schema-benchmark
npm install --no-workspaces
npm run prepare-data
npm run bench
```

Downloaded corpus files (`data/`), generated scratch files (`work/`), per-file logs (`results/`), and `node_modules/` are gitignored; `summary.json` and `RESULTS.md` are committed.
