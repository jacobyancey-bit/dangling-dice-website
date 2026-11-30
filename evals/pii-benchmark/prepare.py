"""Download NVIDIA Nemotron-PII (test split, pinned revision) and write the benchmark records.

    python prepare.py                 # all 100,000 test records
    python prepare.py --sample 5000   # a fixed random sample, for a quick run

Writes data/records.jsonl ({id, text}) for the detectors and data/gold.jsonl ({id, locale, format,
domain, spans}) for the scorer. Gold spans come from text[start:end]: the offsets are all correct,
but the dataset's own "text" field is sometimes lowercased (6,195 of 850,340 spans).

Nemotron-PII is CC BY 4.0: https://huggingface.co/datasets/nvidia/Nemotron-PII
"""
import argparse
import ast
import json
import random
import urllib.request
from pathlib import Path

import pyarrow.parquet as pq

REVISION = "b70ffaf5ff39e079776134c5bf4381f00a9fd1ed"
URL = f"https://huggingface.co/datasets/nvidia/Nemotron-PII/resolve/{REVISION}/data/test-00000-of-00001.parquet"
HERE = Path(__file__).parent
DATA = HERE / "data"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sample", type=int, help="keep this many records (seeded, so always the same ones)")
    ap.add_argument("--seed", type=int, default=2026)
    args = ap.parse_args()

    DATA.mkdir(exist_ok=True)
    parquet = DATA / f"nemotron-pii-test-{REVISION[:8]}.parquet"
    if not parquet.exists():
        print(f"downloading {URL}")
        urllib.request.urlretrieve(URL, parquet)

    rows = pq.read_table(parquet).to_pylist()
    # A uid is shared by a US record and a different international one, so the id includes the locale
    for r in rows:
        r["id"] = f"{r['uid']}-{r['locale']}"
    assert len({r["id"] for r in rows}) == len(rows), "ids must be unique"
    if args.sample:
        rows = random.Random(args.seed).sample(rows, args.sample)
        rows.sort(key=lambda r: r["id"])

    n_spans = 0
    with open(DATA / "records.jsonl", "w", encoding="utf-8") as rec, open(DATA / "gold.jsonl", "w", encoding="utf-8") as gold:
        for r in rows:
            text = r["text"]
            spans = []
            for s in ast.literal_eval(r["spans"]):
                value = text[s["start"]:s["end"]]
                assert value.lower() == str(s["text"]).lower(), (r["id"], s)
                spans.append({"start": s["start"], "end": s["end"], "label": s["label"]})
            n_spans += len(spans)
            rec.write(json.dumps({"id": r["id"], "text": text}, ensure_ascii=False) + "\n")
            gold.write(json.dumps({"id": r["id"], "locale": r["locale"], "format": r["document_format"],
                                   "domain": r["domain"], "spans": spans}, ensure_ascii=False) + "\n")
    print(f"{len(rows)} records, {n_spans} labelled spans -> {DATA}")


if __name__ == "__main__":
    main()
