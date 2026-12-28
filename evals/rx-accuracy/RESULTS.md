# Clinical Accuracy & Search Benchmark: Results

## Latest Automated Production Run (2026-12-28)

**Overall: 59 of 59 cases passed.** Full metrics in [results/latest.scored.json](results/latest.scored.json); misses in [results/latest.review.csv](results/latest.review.csv). Dosage-form drift vs. baseline: **0**.

- **Search recall:** Top-1 **53/53**, negative rejection **6/6**.
- **Generic launch status:** `TP=22, FP=0, FN=0, TN=15`.
- **NADAC pricing sanity:** **15/15** valid, **0** stale or undated.
- **Live latency:** search **144.26 ms** p50 / **181.46 ms** p95; check-updates **155.84 ms** p50 / **202.01 ms** p95.

---
## Production Run 10: Live production verification (`2026-12-08`)

**Overall: 59 of 59 cases passed (100.0%).** Zero misses in [results/prod-10.review.csv](results/prod-10.review.csv); full metrics in [results/prod-10.scored.json](results/prod-10.scored.json). Baseline comparison against `prod-9.jsonl`: **0 dosage-form drift** across all 53 positive queries.

| Category | Passed |
|---|---|
| Commercial generic available (`G01`–`G22`) | **22 / 22** |
| Brand-only / patent-protected (`B01`–`B15`, incl. Eliquis) | **15 / 15** |
| Generic ingredient lookup (`I01`–`I08`) | **8 / 8** |
| Patient typo resilience (`T01`–`T08`) | **8 / 8** |
| Negative non-drug rejection (`N01`–`N06`) | **6 / 6** |
| **Total** | **59 / 59** |

### Headline metrics (Production Run 10, `https://rx.dangling-dice-studios.com`)

- **Generic launch status (37 labeled drugs):** Precision **100.0%**, Recall **100.0%**, F1 **100.0%** (`TP=22, FP=0, FN=0, TN=15`). Zero false-positive generic launches on brand-only or biologic drugs.
- **Search recall (53 positive queries):** Top-1 **53/53**, Top-3 **53/53**.
- **Negative rejection (6 non-drug queries):** **6/6** — no hallucinated matches.
- **NADAC pricing sanity:** **15/15** commercial generics with both brand and generic NADAC benchmarks had `generic <= brand`, non-negative savings %, and `0` stale or undated price records (45-day freshness limit).
- **Dosage-form stability:** **0** drift cases vs. `prod-9`.
- **Live latency:**
  - `POST /api/drugs/search`: **161.8 ms** p50 / **277.9 ms** p95.
  - `POST /api/check-updates`: **162.4 ms** p50 / **187.7 ms** p95.

---

## Run 2: With local bounded Levenshtein typo fallback (`2026-11-30`)

**Overall: 54 of 54 cases passed (100.0%).** Zero misses in [results/run-2.review.csv](results/run-2.review.csv); full metrics in [results/run-2.scored.json](results/run-2.scored.json).

Added a strict local bounded-edit-distance matcher (`findFuzzyCatalogMatches` in `server/src/routes/drugs.js`) before external RxNorm/openFDA discovery: single alphabetic tokens ≥ 4 chars, same starting letter, edit distance ≤ 1 (4–7 chars) or ≤ 2 (8+ chars), and edit ratio ≤ 0.25.

| Category | Run 1 | Run 2 |
|---|---|---|
| Commercial generic available (`G01`–`G18`) | 18 / 18 (100.0%) | **18 / 18 (100.0%)** |
| Brand-only / patent-protected (`B01`–`B14`) | 14 / 14 (100.0%) | **14 / 14 (100.0%)** |
| Generic ingredient lookup (`I01`–`I08`) | 8 / 8 (100.0%) | **8 / 8 (100.0%)** |
| Patient typo resilience (`T01`–`T08`) | 7 / 8 (87.5%) | **8 / 8 (100.0%)** |
| Negative non-drug rejection (`N01`–`N06`) | 6 / 6 (100.0%) | **6 / 6 (100.0%)** |
| **Total** | **53 / 54 (98.2%)** | **54 / 54 (100.0%)** |

### Headline metrics (Run 2)

- **Generic launch status (32 labeled drugs):** Precision **100.0%**, Recall **100.0%**, F1 **100.0%** (`TP=18, FP=0, FN=0, TN=14`). Zero false-positive generic launches on brand-only/biologic drugs.
- **Search recall (48 positive queries):** Top-1 **48/48 (100.0%)**, Top-3 **48/48 (100.0%)**.
- **Negative rejection (6 non-drug queries):** **6/6 (100.0%)** — zero hallucinated matches.
- **NADAC pricing sanity:** **13/13 (100.0%)** of commercial generics with both brand and generic NADAC benchmarks had `generic <= brand` and non-negative savings %.
- **Latency:**
  - `POST /api/drugs/search`: **1.49 ms** p50 / **18.82 ms** p95 (down from **1,216.09 ms** p95 in Run 1 — **64× faster** on catalog typos).
  - `POST /api/check-updates`: **1.85 ms** p50 / **2.85 ms** p95.

---

## Run 1: Baseline before local fuzzy matcher (`2026-11-30`)

**Overall: 53 of 54 cases passed (98.2%).** Full metrics in [results/run-1.scored.json](results/run-1.scored.json); miss logged in [results/run-1.review.csv](results/run-1.review.csv).

- **The one miss:** `T07` (`atorvastin`) returned 0 hits from external RxNorm/openFDA spelling fallback (expected `atorvastatin` / `Lipitor`).
- **Latency:** `POST /api/drugs/search` **1.72 ms** p50 / **1,216.09 ms** p95; `POST /api/check-updates` **2.08 ms** p50 / **3.18 ms** p95.
