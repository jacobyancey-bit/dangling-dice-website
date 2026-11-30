"""Score detector output against the Nemotron-PII gold spans.

    python score.py data/gold.jsonl data/records.jsonl redactor=results/redactor.jsonl presidio=results/presidio.jsonl
    python score.py ... --threshold presidio=0.5 --json summary.json

Scored types are the six the Dangling Dice redactor detects. For each type and detector:
  precision / recall  a prediction and a gold span of the same type that overlap (also: exact boundaries)
  hidden              share of gold spans of that type completely covered by predictions of any type,
                      i.e. the value is gone from the redacted text
False positives are split into "other PII" (overlaps a gold span of another type, so something
sensitive was still removed) and "not PII" (overlaps no gold span at all).
"""
import argparse
import json
import re
from collections import Counter, defaultdict

TYPES = ["email", "phone", "ssn", "credit_card", "ipv4", "api_key"]
# Only 11.9% of the dataset's card numbers pass the Luhn checksum, which every real card number does
# and both detectors require, so cards are also scored on the Luhn-valid ones. Recall only.
LUHN_ROW = "credit_card_luhn"
ROWS = TYPES[:4] + [LUHN_ROW] + TYPES[4:]

# Dataset labels -> scored types. A fax number is a phone number as far as redaction goes.
GOLD_MAP = {"email": "email", "phone_number": "phone", "fax_number": "phone", "ssn": "ssn",
            "credit_debit_card": "credit_card", "ipv4": "ipv4", "api_key": "api_key"}
REDACTOR_MAP = {t: t for t in TYPES}
PRESIDIO_MAP = {"EMAIL_ADDRESS": "email", "PHONE_NUMBER": "phone", "US_SSN": "ssn",
                "CREDIT_CARD": "credit_card", "IP_ADDRESS": "ipv4"}  # Presidio has no API-key recognizer
MAPS = {"redactor": REDACTOR_MAP, "presidio": PRESIDIO_MAP}


def load(path):
    return {r["id"]: r for r in (json.loads(line) for line in open(path, encoding="utf-8") if line.strip())}


def overlaps(a, b):
    return a["start"] < b["end"] and b["start"] < a["end"]


def covered(span, preds):
    """True if the union of preds covers every character of span."""
    pos = span["start"]
    for p in sorted(preds, key=lambda p: p["start"]):
        if p["start"] > pos:
            break
        pos = max(pos, p["end"])
        if pos >= span["end"]:
            return True
    return pos >= span["end"]


def luhn_valid(value):
    digits = re.sub(r"\D", "", value)
    if not 12 <= len(digits) <= 19:
        return False
    total = 0
    for i, c in enumerate(reversed(digits)):
        d = int(c) * (2 if i % 2 else 1)
        total += d - 9 if d > 9 else d
    return total % 10 == 0


def shape(value):
    """A value's format: digits -> 9, letters -> a, runs collapsed. '+1 (555) 010-0199' -> '+9 (9) 9-9'."""
    s = re.sub(r"[0-9]+", "9", value)
    s = re.sub(r"[A-Za-z]+", "a", s)
    return s


def map_preds(spans, mapping, text, threshold=None):
    out = []
    for p in spans or []:
        if threshold is not None and p.get("score", 1) < threshold:
            continue
        t = mapping.get(p["label"])
        if t == "ipv4" and ":" in text[p["start"]:p["end"]]:
            t = None  # Presidio's IP_ADDRESS also matches IPv6, which isn't a scored type
        out.append({"start": p["start"], "end": p["end"], "type": t})
    return out


def new_stats():
    return {"gold": 0, "pred": 0, "tp_gold": 0, "tp_pred": 0, "exact": 0, "hidden": 0,
            "fp_other_pii": 0, "fp_not_pii": 0}


def score(gold, records, preds, mapping, threshold=None, examples=5):
    """Returns {"all": {type: stats}, "by_locale": ..., "by_format": ..., "misses": ..., "false_positives": ...}."""
    total = defaultdict(new_stats)
    by_locale = defaultdict(lambda: defaultdict(new_stats))
    by_format = defaultdict(lambda: defaultdict(new_stats))
    miss_shapes = defaultdict(Counter)
    miss_examples = defaultdict(list)
    fp_examples = defaultdict(list)
    fp_gold_labels = defaultdict(Counter)
    any_pii = {"gold": 0, "touched": 0}
    failed = 0

    for rid, g in gold.items():
        text = records[rid]["text"]
        p = preds.get(rid)
        if p is None or p["spans"] is None:
            failed += 1
        pr = map_preds(p and p["spans"], mapping, text, threshold)
        gs = [{"start": s["start"], "end": s["end"], "type": GOLD_MAP.get(s["label"]), "label": s["label"]} for s in g["spans"]]
        buckets = [total, by_locale[g["locale"]], by_format[g["format"]]]

        for s in gs:
            any_pii["gold"] += 1
            any_pii["touched"] += any(overlaps(s, q) for q in pr)
            if s["type"] is None:
                continue
            same = [q for q in pr if q["type"] == s["type"] and overlaps(s, q)]
            hit = bool(same)
            exact = any(q["start"] == s["start"] and q["end"] == s["end"] for q in same)
            hidden = covered(s, [q for q in pr if overlaps(s, q)])
            keys = [s["type"]]
            if s["type"] == "credit_card" and luhn_valid(text[s["start"]:s["end"]]):
                keys.append(LUHN_ROW)
            for b in buckets:
                for key in keys:
                    st = b[key]
                    st["gold"] += 1
                    st["tp_gold"] += hit
                    st["exact"] += exact
                    st["hidden"] += hidden
            if not hit:
                value = text[s["start"]:s["end"]]
                miss_shapes[s["type"]][shape(value)] += 1
                if len(miss_examples[s["type"]]) < examples:
                    miss_examples[s["type"]].append(value)

        for q in pr:
            if q["type"] is None:
                continue
            same = any(s["type"] == q["type"] and overlaps(s, q) for s in gs)
            other = [s for s in gs if overlaps(s, q)]
            for b in buckets:
                st = b[q["type"]]
                st["pred"] += 1
                st["tp_pred"] += same
                if not same:
                    st["fp_other_pii" if other else "fp_not_pii"] += 1
            if not same:
                if other:
                    fp_gold_labels[q["type"]][other[0]["label"]] += 1
                if len(fp_examples[q["type"]]) < examples:
                    fp_examples[q["type"]].append({"value": text[q["start"]:q["end"]],
                                                   "actually": other[0]["label"] if other else None})

    return {
        "all": dict(total),
        "by_locale": {k: dict(v) for k, v in by_locale.items()},
        "by_format": {k: dict(v) for k, v in by_format.items()},
        "any_pii": any_pii,
        "failed_records": failed,
        "missed_formats": {t: c.most_common(8) for t, c in miss_shapes.items()},
        "missed_examples": dict(miss_examples),
        "false_positive_examples": dict(fp_examples),
        "false_positives_were": {t: c.most_common(5) for t, c in fp_gold_labels.items()},
    }


def ratios(st):
    def div(a, b):
        return a / b if b else None
    p, r = div(st["tp_pred"], st["pred"]), div(st["tp_gold"], st["gold"])
    return {"precision": p, "recall": r,
            "f1": (2 * p * r / (p + r)) if p and r else (0.0 if p is not None and r is not None else None),
            "exact_recall": div(st["exact"], st["gold"]), "hidden": div(st["hidden"], st["gold"])}


def pct(x):
    return "—" if x is None else f"{x * 100:.1f}%"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("gold")
    ap.add_argument("records")
    ap.add_argument("runs", nargs="+", help="name=predictions.jsonl, name being redactor or presidio")
    ap.add_argument("--threshold", action="append", default=[], help="name=score: also score that run at a threshold")
    ap.add_argument("--json", help="write the full results here")
    args = ap.parse_args()

    gold, records = load(args.gold), load(args.records)
    runs = []
    for spec in args.runs:
        name, path = spec.split("=", 1)
        runs.append((name, name, path, None))
    for spec in args.threshold:
        name, t = spec.split("=", 1)
        path = next(p for n, _, p, _ in runs if n == name)
        runs.append((f"{name}@{t}", name, path, float(t)))

    results = {}
    for label, kind, path, threshold in runs:
        res = score(gold, records, load(path), MAPS[kind], threshold)
        res["metrics"] = {t: ratios(res["all"][t]) for t in ROWS if t in res["all"]}
        results[label] = res

    print(f"{len(gold)} records")
    print(f"{'type':<16} {'gold':>7}  " + "  ".join(f"{label:>38}" for label in results))
    print(f"{'':<16} {'':>7}  " + "  ".join(f"{'prec':>7} {'recall':>7} {'F1':>7} {'exact':>7} {'hidden':>7}" for _ in results))
    for t in ROWS:
        n = next((r["all"][t]["gold"] for r in results.values() if t in r["all"]), 0)
        cells = []
        for r in results.values():
            m = r["metrics"].get(t)
            cells.append("  ".join(f"{pct(m and m[k]):>7}" for k in ("precision", "recall", "f1", "exact_recall", "hidden")) if m else f"{'not detected':>38}")
        print(f"{t:<16} {n:>7}  " + "  ".join(cells))
    for label, r in results.items():
        a = r["any_pii"]
        print(f"{label}: touched {pct(a['touched'] / a['gold'])} of all {a['gold']} labelled spans; {r['failed_records']} failed records")

    if args.json:
        with open(args.json, "w", encoding="utf-8") as f:
            json.dump(results, f, indent=1, ensure_ascii=False)


if __name__ == "__main__":
    main()
