"""Run Microsoft Presidio (the free, open-source baseline) over the benchmark records.

    pip install presidio-analyzer pyarrow
    python -m spacy download en_core_web_lg
    python run_presidio.py data/records.jsonl results/presidio.jsonl

Presidio runs as shipped: AnalyzerEngine() with its default recognizers and spaCy en_core_web_lg,
language "en", every entity type, no score threshold. Every result keeps its score, so score.py
can also report Presidio at a threshold.
"""
import argparse
import json
import sys
import time
from importlib.metadata import version
from pathlib import Path

from presidio_analyzer import BatchAnalyzerEngine, AnalyzerEngine


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("records")
    ap.add_argument("output")
    ap.add_argument("--batch", type=int, default=64)
    args = ap.parse_args()

    records = [json.loads(line) for line in open(args.records, encoding="utf-8") if line.strip()]
    engine = BatchAnalyzerEngine(AnalyzerEngine())
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)

    t0 = time.perf_counter()
    with open(args.output, "w", encoding="utf-8") as out:
        for i in range(0, len(records), args.batch):
            chunk = records[i:i + args.batch]
            results = engine.analyze_iterator([r["text"] for r in chunk], language="en", batch_size=args.batch)
            for rec, found in zip(chunk, results):
                spans = [{"start": f.start, "end": f.end, "label": f.entity_type, "score": round(f.score, 3)} for f in found]
                out.write(json.dumps({"id": rec["id"], "spans": spans}) + "\n")
            done = i + len(chunk)
            if done % (args.batch * 50) == 0 or done == len(records):
                rate = (time.perf_counter() - t0) / done
                print(f"{done}/{len(records)}  {rate * 1000:.1f} ms per record", file=sys.stderr, flush=True)
    secs = time.perf_counter() - t0
    print(f"presidio-analyzer {version('presidio-analyzer')}, spaCy {version('spacy')}, "
          f"en_core_web_lg {version('en_core_web_lg')}: {len(records)} records in {secs:.0f} s "
          f"({secs / len(records) * 1000:.1f} ms per record)")


if __name__ == "__main__":
    main()
