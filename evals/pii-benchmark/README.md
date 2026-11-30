# PII redactor benchmark

This directory measures how well the Dangling Dice PII redactor finds personal data, and compares it with **Microsoft Presidio**, the free, open-source baseline. The redactor is `apps/api/engines/privacy.js`, the code behind `POST /v1/privacy/redact`. The results are in [RESULTS.md](RESULTS.md). This is part of the trust plan (Phase 2D).

| File | What it does |
|---|---|
| `prepare.py` | Downloads the dataset at a pinned revision and writes `data/records.jsonl` (texts) and `data/gold.jsonl` (labelled spans) |
| `run_redactor.mjs` | Runs the redactor over the records and writes the spans it found |
| `run_presidio.py` | Runs Presidio, as shipped, over the same records |
| `score.py` | Scores each detector against the labels and prints precision, recall, F1 and what was missed |
| `test_score.py` | Unit tests for the scorer. The span finder is tested in `apps/api/tests/piiBenchmark.test.js` |
| `audit-unlabelled-false-positives.csv` | 60 of the redactor's "false positives" checked by hand (see [RESULTS.md](RESULTS.md)) |
| `summary.json` | The full scored results that RESULTS.md is written from |

## The dataset

The benchmark uses the test split of [**Nemotron-PII**](https://huggingface.co/datasets/nvidia/Nemotron-PII) by NVIDIA, at revision `b70ffaf5`. It holds 100,000 synthetic English documents (50,000 US and 50,000 international), each labelled character by character with 55 types of personal data. Half are forms, tables and config files, and half are emails, letters and notes. Nemotron-PII is licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The trust plan named the **ai4privacy pii-masking** datasets. Their license allows academic and non-commercial use only, and needs written permission for anything else. A benchmark published to support a paid product is commercial use, so we didn't use them.

The data and the raw detector output aren't committed. `prepare.py` downloads the dataset again.

## Running it

Node 20+ and Python 3.10+:

```powershell
cd evals/pii-benchmark
python -m venv .venv; .venv\Scripts\activate
pip install presidio-analyzer pyarrow
python -m spacy download en_core_web_lg

python prepare.py                    # all 100,000 records; --sample 5000 for a quick run
node run_redactor.mjs data/records.jsonl results/redactor.jsonl          # about 3 s
python run_presidio.py data/records.jsonl results/presidio.jsonl          # about 1 hour
python score.py data/gold.jsonl data/records.jsonl redactor=results/redactor.jsonl presidio=results/presidio.jsonl --threshold presidio=0.5 --json summary.json
python -m unittest test_score
```

**Getting the redactor's positions.** The redactor returns redacted text, not positions. `run_redactor.mjs` runs it in `hash` mode, where each value is replaced with `[TYPE:hash of the value]`. It then lines up the redacted text with the original and finds each replaced span by its hash. If a record doesn't line up, it's reported as failed rather than guessed. None failed. The engine itself isn't changed.

**Presidio as shipped.** `AnalyzerEngine()` with its default recognizers and spaCy `en_core_web_lg`, language `en`, every entity type and no score threshold. RESULTS.md also shows it at a 0.5 score threshold.

## How it's scored

Only the six types the redactor looks for are scored. Fax numbers count as phone numbers.

| Redactor | Nemotron-PII label | Presidio |
|---|---|---|
| `email` | `email` | `EMAIL_ADDRESS` |
| `phone` | `phone_number`, `fax_number` | `PHONE_NUMBER` |
| `ssn` | `ssn` | `US_SSN` |
| `credit_card` | `credit_debit_card` | `CREDIT_CARD` |
| `ipv4` | `ipv4` | `IP_ADDRESS` (IPv4 only) |
| `api_key` | `api_key` | none |

| Measure | Meaning |
|---|---|
| Recall | Share of labelled values the detector found: a detection of the same type overlaps the label |
| Precision | Share of detections that overlap a labelled value of the same type |
| Exact | Recall, counting only detections with exactly the same start and end |
| Hidden | Share of labelled values completely covered by detections of any type, so the value is gone from the redacted text. This is what matters most for a redactor |

A false positive is split into two kinds: one that hit another kind of personal data (for example, an account number flagged as a phone number), and one that hit no labelled personal data at all.

**Card numbers.** Only 11.9% of the dataset's card numbers pass the Luhn checksum. Every real card number passes it, and both detectors require it, so cards are also scored on just the Luhn-valid ones.

**Offsets** are in Unicode code points (Python string indexes). The dataset's offsets were all checked against its texts: every one is correct. The dataset's own copy of each value is sometimes lowercased, so the scorer reads values from the text.
