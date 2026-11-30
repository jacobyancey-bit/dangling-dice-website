# Schema Converter Benchmark Results

Run date: **2026-11-30**
Engine tested: `apps/api/engines/schema.js` (`inferFromJson`, behind `POST /v1/schema/infer`)
Baseline: `quicktype-core@26.0.0` (with date/integer-string/boolean-string inference off and `prefer-unions: true` so types describe the raw JSON as written)
Corpus: **220 JSON files** from `glideapps/quicktype` at commit `c39af7d` (Apache-2.0): `13` samples, `166` misc, `41` priority edge cases.

## Headline results (all 220 files)

| Check | Dangling Dice (`inferFromJson`) | `quicktype-core` 26.0.0 |
| --- | --- | --- |
| Generates without error | **220 / 220 (100.0%)** | 219 / 220 (99.5%) |
| TypeScript compiles (`tsc --strict`) | **173 / 220 (78.6%)** | 219 / 219 (100.0%) |
| Original JSON fits TypeScript root type | **139 / 220 (63.2%)** | 208 / 219 (95.0%) |
| Zod `safeParse` accepts original JSON | **113 / 220 (51.4%)** | 208 / 219 (95.0%) |
| Zod preserves every key unchanged | **112 / 220 (50.9%)** | 208 / 219 (95.0%) |
| JSON Schema validates original JSON (Ajv) | **110 / 220 (50.0%)** | 218 / 219 (99.5%) |
| Postgres `CREATE TABLE` runs (PGlite) | **204 / 220 (92.7%)** | — (no SQL output) |
| Median latency per file | **0.2 ms** | 4.5 ms |

## Breakdown by corpus set

| Set (files) | Tool | TS compiles | TS fits | Zod accepts | JSON Schema | SQL runs |
| --- | --- | --- | --- | --- | --- | --- |
| `samples` (13) | Ours | 7 / 13 | 7 / 13 | 7 / 13 | 7 / 13 | 12 / 13 |
| `samples` (13) | quicktype | 13 / 13 | 13 / 13 | 13 / 13 | 13 / 13 | — |
| `misc` (166) | Ours | 129 / 166 | 104 / 166 | 81 / 166 | 80 / 166 | 156 / 166 |
| `misc` (166) | quicktype | 165 / 165 | 158 / 165 | 158 / 165 | 165 / 165 | — |
| `priority` (41) | Ours | 37 / 41 | 28 / 41 | 25 / 41 | 23 / 41 | 36 / 41 |
| `priority` (41) | quicktype | 41 / 41 | 37 / 41 | 37 / 41 | 40 / 41 | — |

## What this shows honestly

### Where our converter does well
- **Speed & stability:** 220/220 generated without crashing at a median of **0.2 ms** (~22x faster than `quicktype-core`'s 4.5 ms; quicktype hit 1 internal union/enum error in `misc/`).
- **Postgres DDL:** **204/220 (92.7%)** of generated `CREATE TABLE` statements execute cleanly in real Postgres (PGlite) — a target quicktype does not provide.
- **Simple, uniform JSON:** On flat or consistent-shape JSON payloads, TypeScript, Zod, JSON Schema, and SQL all work cleanly.

### Where our converter falls short (exact root causes)
1. **Heterogeneous arrays (all 47 TypeScript compile failures, plus most `tsFits` / Zod / JSON Schema misses):**
   - For TypeScript, `inferFromJson` emits a separate `export interface` per array element with the same name (`RootItemsItem`), causing TypeScript's `"Subsequent property declarations must have the same type"` error whenever two elements differ.
   - For Zod and JSON Schema, the converter only inspects element `[0]` of an array, so optional fields, nullable fields, or union types appearing in later elements fail validation (`additionalProperties: false` / missing required property).
2. **Date vs. date-time mismatch (36 Zod failures, 27+ JSON Schema failures):**
   - `isIsoDateString` matches plain `YYYY-MM-DD` date strings (e.g. `"2020-01-01"`), but emits `z.string().datetime()` and `"format": "date-time"`, which require a full RFC 3339 timestamp with time and timezone.
3. **Unquoted SQL identifiers (16 Postgres failures):**
   - 15 syntax errors from unquoted reserved SQL keywords or keys starting with digits/symbols, and 1 duplicate column error when two JSON keys map to the same `snake_case` name.

## API body-size note
Seven of the 220 corpus files exceed `POST /v1/schema/infer`'s 250 KB request body limit (`misc/1b409.json`, `misc/33d2e.json`, `misc/5f7fe.json`, `misc/b4865.json`, `misc/dc44f.json`, `misc/dd1ce.json`, `priority/nbl-stats.json`). Calling `inferFromJson` directly lets the benchmark measure all 220 files.
