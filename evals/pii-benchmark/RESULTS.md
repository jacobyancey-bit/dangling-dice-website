# PII redactor benchmark: results

Run on 2026-11-30 over all 100,000 test records of [Nemotron-PII](https://huggingface.co/datasets/nvidia/Nemotron-PII) (NVIDIA, CC BY 4.0, revision `b70ffaf5`), with 850,340 labelled values. Detectors:
- **Dangling Dice redactor:** `apps/api/engines/privacy.js`, as served by `POST /v1/privacy/redact`, with all six types on.
- **Microsoft Presidio:** presidio-analyzer 2.2.366, spaCy 3.8.18 and en_core_web_lg 3.8.0, as shipped. It's also shown at a 0.5 score threshold.

How the run works and how it's scored is in [README.md](README.md). The full numbers are in [summary.json](summary.json).

## In short

- **The redactor finds 99.5% or more of email addresses, SSNs and IPv4 addresses.** That's level with Presidio. On SSNs its precision is much higher than Presidio's as shipped: 80.9% against 31.6%.
- **On phone numbers, the redactor finds 99.7% of US numbers but 37.5% of international ones.** It misses formats like `+98 21 8837 1294`. Presidio finds 94.3% of all phone numbers, but half of what it flags as a phone number isn't one.
- **Neither detector finds API keys in this dataset.** The redactor only knows keys with a known prefix (`sk_live_`, `ghp_`, `AIza`…), and the dataset's keys are JWTs, UUIDs and generic tokens.
- **The redactor covers 6 of the dataset's 55 types.** It touched 11.1% of all labelled values. Presidio, which also finds names, places and dates, touched 68.3%. The redactor doesn't find names, street addresses, dates of birth or account numbers.
- **The redactor is about 1,200 times faster:** 0.03 ms per record against 33 ms for Presidio, both single-threaded on the same machine (Node 22, Python 3.14, an AMD desktop CPU).

## The six types

Recall: share of labelled values found. Precision: share of detections that were labelled as that type. Hidden: share of labelled values completely removed from the text by any detection.

| Type | Labelled | Redactor precision | Redactor recall | Redactor hidden | Presidio precision | Presidio recall | Presidio hidden | Presidio ≥0.5 precision | Presidio ≥0.5 recall |
|---|---|---|---|---|---|---|---|---|---|
| Email | 53,930 | 99.8% | **99.5%** | 99.4% | 99.8% | 99.3% | 99.3% | 99.8% | 99.3% |
| Phone and fax | 30,353 | **93.1%** | 67.8% | 65.4% | 48.4% | **94.3%** | 95.1% | 61.0% | 61.7% |
| US SSN | 6,062 | **80.9%** | 99.6% | 99.7% | 31.6% | 99.5% | 99.6% | 80.9% | 99.5% |
| Card number | 12,867 | 63.4% | 11.9% | 11.9% | **77.3%** | 11.8% | 36.0% | 77.3% | 11.8% |
| Card number, Luhn-valid | 1,525 | | **100%** | 100% | | 99.7% | 99.7% | | 99.7% |
| IPv4 address | 6,078 | 65.4% | 100% | 100% | 65.5% | 100% | 100% | 65.5% | 100% |
| API key | 4,667 | none detected | 0% | 0.1% | no recognizer | 0% | 17.4% | no recognizer | 0% |

**F1** (precision and recall combined) for the redactor against Presidio as shipped: email 99.6% vs 99.5%, phone 78.4% vs 63.9%, SSN 89.3% vs 48.0%, card 20.0% vs 20.5%, IPv4 79.1% vs 79.1%.

Boundaries are almost always exact. For the redactor, exact-boundary recall is within 2.5 points of overlap recall for every type. Phone numbers have the biggest gap, mostly because the redactor leaves off a country code or leading digits: `+1-555-555-1234` is found as `555-555-1234`.

### US and international records

| Type | Redactor recall, US | Redactor recall, international | Presidio recall, US | Presidio recall, international |
|---|---|---|---|---|
| Phone and fax | 99.7% | **37.5%** | 99.7% | 89.1% |
| Email | 99.5% | 99.5% | 99.5% | 99.1% |
| US SSN | 99.7% | 99.4% | 99.6% | 99.4% |
| IPv4 address | 100% | 99.9% | 100% | 100% |

The redactor's phone pattern is the US one: three digits, three digits, four digits, with an optional `+1`. That explains nearly all of its phone misses. The commonest missed formats, with real examples from the dataset, are four groups with a country code like `+98 21 8837 1294` (2,213), three groups like `026 3784 1238` (1,269), `+385 51 672-3811` (916) and three groups with a country code like `+49 341 2895674` (761).

Nothing else changes much between structured documents (forms, tables, config files) and unstructured ones (emails, letters, notes). The redactor's phone recall is 67.7% in structured documents and 67.9% in unstructured ones.

## Where it misses, and why some misses aren't

### Card numbers: a dataset artifact

Only 11.9% of the dataset's card numbers pass the Luhn checksum. Every real card number passes it. Both detectors check it to avoid flagging order numbers and other long numbers, so both "miss" the 88% of synthetic numbers that fail. On the Luhn-valid ones, the redactor finds 100% and Presidio 99.7%. The 11.9% recall says more about the synthetic data than about either detector. Text with mistyped card numbers would still be missed.

### False positives: mostly other personal data

Most of the redactor's false positives still remove personal data, just under a different type:

| Detected as | False positives | Hit another type of personal data | Hit nothing labelled | What the other data was |
|---|---|---|---|---|
| IPv4 | 3,208 | 3,046 | 162 | IPs inside URLs (3,039), labelled as URLs |
| Phone | 1,530 | 1,349 | 181 | Health plan and account numbers formatted like phone numbers |
| SSN | 1,422 | 992 | 430 | Tax IDs and national IDs, which share the SSN format |
| Card | 881 | 866 | 15 | Account numbers and device identifiers that pass the Luhn check |
| Email | 122 | 115 | 7 | Usernames and names around an email address |

**Checking the 795 that hit nothing labelled.** We read a random 60 of them in context. All 60 are in [audit-unlabelled-false-positives.csv](audit-unlabelled-false-positives.csv):

| Verdict | Count | Examples |
|---|---|---|
| Personal data the dataset didn't label | 37 | `SSN: 201-13-6708`, "my social security number is …", client IPs in web server logs, a named witness's phone number |
| The right type, but not personal | 21 | DNS servers like `8.8.8.8`, subnet masks, gateways, toll-free and police numbers |
| The wrong type | 2 | A device serial number in the SSN format; the end of a masked card number |

30 of the 32 sampled SSN "false positives" were real SSNs, given as SSNs, that the dataset left unlabelled. So SSN precision is understated. 80.9% is a floor, not the true figure.

### API keys: a real gap

The redactor recognizes keys only by known prefixes: `sk_live`, `sk_test`, `pk_live`, `pk_test`, `ap_live`, `ap_test`, `ghp`, `xoxb`, `xoxp` and `AIza`. The dataset's 4,667 keys are mostly JWTs (343 of the top formats), UUIDs and long random tokens without a prefix. Neither detector finds them. Catching these would need a "key-like token" rule: long, high-entropy strings next to words like `key`, `token` or `secret`.

### Not covered at all

The redactor looks for 6 of the dataset's 55 types. It doesn't look for first and last names (143,639 labelled), dates (73,867), company names, street addresses, dates of birth, account numbers, medical record numbers and so on. If you need those removed, use a tool with a named-entity model, such as Presidio, or the two together.

## What this means for the product

- **Claims we can make:** the redactor finds email addresses, US SSNs, IPv4 addresses and valid card numbers at 99.5% recall or better, and US phone numbers at 99.7%. It does this about 1,200 times faster than Presidio, with no model to load.
- **Claims we can't make:** it isn't a general PII detector. It misses most international phone numbers and every API key without a known prefix, and it doesn't touch names or addresses.
- **Worth fixing first:** international phone formats, then key-like tokens. Both are pattern changes, and this benchmark can measure them.
