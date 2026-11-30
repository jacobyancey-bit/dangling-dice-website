# Schema Converter Benchmark Results

Run date: **2026-11-30**
Engine tested: `apps/api/engines/schema.js` (`inferFromJson`, behind `POST /v1/schema/infer`)
Baseline: `quicktype-core@26.0.0` (with date/integer-string/boolean-string inference off and `prefer-unions: true` so types describe the raw JSON as written)
Corpus: **220 JSON files** from `glideapps/quicktype` at commit `c39af7d` (Apache-2.0): `13` samples, `166` misc, `41` priority edge cases.

## Headline results (all 220 files)

| Check | Dangling Dice (Before IR) | Dangling Dice (Current) | `quicktype-core` 26.0.0 |
| --- | --- | --- | --- |
| Generates without error | 220 / 220 (100.0%) | **220 / 220 (100.0%)** | 219 / 220 (99.5%) |
| TypeScript compiles (`tsc --strict`) | 173 / 220 (78.6%) | **220 / 220 (100.0%)** | 219 / 219 (100.0%) |
| Original JSON fits TypeScript root type | 139 / 220 (63.2%) | **220 / 220 (100.0%)** | 208 / 219 (95.0%) |
| Zod `safeParse` accepts original JSON | 113 / 220 (51.4%) | **220 / 220 (100.0%)** | 208 / 219 (95.0%) |
| Zod preserves every key unchanged | 112 / 220 (50.9%) | **220 / 220 (100.0%)** | 208 / 219 (95.0%) |
| JSON Schema validates original JSON (Ajv) | 110 / 220 (50.0%) | **220 / 220 (100.0%)** | 218 / 219 (99.5%) |
| Postgres `CREATE TABLE` runs (PGlite) | 204 / 220 (92.7%) | **220 / 220 (100.0%)** | — (no SQL output) |
| Median latency per file | 0.2 ms | **0.2 ms** | 4.3 ms |

## Breakdown by corpus set (Current)

| Set (files) | Tool | TS compiles | TS fits | Zod accepts | JSON Schema | SQL runs |
| --- | --- | --- | --- | --- | --- | --- |
| `samples` (13) | Ours | **13 / 13** | **13 / 13** | **13 / 13** | **13 / 13** | **13 / 13** |
| `samples` (13) | quicktype | 13 / 13 | 13 / 13 | 13 / 13 | 13 / 13 | — |
| `misc` (166) | Ours | **166 / 166** | **166 / 166** | **166 / 166** | **166 / 166** | **166 / 166** |
| `misc` (166) | quicktype | 165 / 165 | 158 / 165 | 158 / 165 | 165 / 165 | — |
| `priority` (41) | Ours | **41 / 41** | **41 / 41** | **41 / 41** | **41 / 41** | **41 / 41** |
| `priority` (41) | quicktype | 41 / 41 | 37 / 41 | 37 / 41 | 40 / 41 | — |

## What was fixed to go from baseline to 220 / 220
1. **Unified IR Type Merger:** Replaced four separate single-element walks with one structural Intermediate Representation that merges all array elements into deduplicated interfaces with optional (`?`) properties, nullable/heterogeneous unions, and `Record<string, T>` collapsing for >100-key maps.
2. **Strict RFC 3339 & Safe Integer Inference:** Separated plain `YYYY-MM-DD` (`z.string().date()`, `format: "date"`) from full timestamps (`z.string().datetime({ offset: true })`, `format: "date-time"`), validated calendar dates and URLs, and used `Number.isSafeInteger()` so integers above `2^53 - 1` widen to `number` for Zod 4.
3. **Safe Postgres DDL:** Double-quoted all SQL table and column identifiers, deduplicated `snake_case` column collisions, used `BIGINT` for integers, and wrapped >100-key dictionary JSONs cleanly into `JSONB`.

## API body-size note
Seven of the 220 corpus files exceed `POST /v1/schema/infer`'s 250 KB request body limit (`misc/1b409.json`, `misc/33d2e.json`, `misc/5f7fe.json`, `misc/b4865.json`, `misc/dc44f.json`, `misc/dd1ce.json`, `priority/nbl-stats.json`). Calling `inferFromJson` directly lets the benchmark measure all 220 files.
