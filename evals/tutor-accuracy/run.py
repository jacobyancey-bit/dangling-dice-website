#!/usr/bin/env python3
"""
Sends every problem in problems.json to a Tutor server's POST /api/solve and saves each streamed
answer, so score.py can grade it. Standard library only.

It answers the way the app does: problems that match the bundled worksheets library are answered
from that library (as on the phone), everything else goes to the server.

    python run.py --worksheets-db <path to the app's assets/data/worksheets.db>
    python run.py --base http://127.0.0.1:3050 --only T010,T042

Run it against a LOCAL, non-production copy of the Tutor server (see README.md). Test answers
must never reach real students, and the eval shouldn't use production capacity. Remote hosts are
refused unless you pass --allow-remote.
"""
from __future__ import annotations

import argparse
import base64
import json
import sqlite3
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

from build_set import normalize_problem_key

HERE = Path(__file__).resolve().parent
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "10.0.2.2"}


def solve_stream(base: str, prompt: str, persona: str, device_id: str, timeout: float, image: Path | None = None) -> dict:
    """POST /api/solve and read the server-sent events until done. Returns a result dict.

    With an image, sends it the way the app sends a photo: an empty prompt plus the base64 image.
    """
    payload = {"prompt": prompt, "persona": persona, "deviceId": device_id}
    if image is not None:
        payload = {"prompt": "", "persona": persona, "deviceId": device_id,
                   "imageBase64": base64.b64encode(image.read_bytes()).decode(),
                   "mimeType": "image/png" if image.suffix.lower() == ".png" else "image/jpeg"}
    body = json.dumps(payload).encode()
    req = urllib.request.Request(
        f"{base}/api/solve",
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Accept": "text/event-stream",
            "X-Device-Id": device_id,
            "User-Agent": "tutor-accuracy-eval/1",
        },
    )
    started = time.perf_counter()
    first_byte = None
    full_text = ""
    cached = None
    error = None
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            status = res.status
            for raw in res:
                if first_byte is None:
                    first_byte = time.perf_counter() - started
                line = raw.decode("utf-8", "replace").strip()
                if not line.startswith("data:"):
                    continue
                try:
                    evt = json.loads(line[5:].strip())
                except json.JSONDecodeError:
                    continue
                if "fullText" in evt and evt["fullText"] is not None:
                    full_text = evt["fullText"]
                if "cached" in evt:
                    cached = bool(evt["cached"])
                if evt.get("error"):
                    error = str(evt["error"])
                if evt.get("done"):
                    break
    except urllib.error.HTTPError as e:
        status = e.code
        try:
            error = json.loads(e.read().decode("utf-8", "replace")).get("error") or f"HTTP {e.code}"
        except Exception:
            error = f"HTTP {e.code}"
    except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
        status = None
        error = f"{type(e).__name__}: {getattr(e, 'reason', e)}"
    return {
        "http_status": status,
        "answered_by": "server-cache" if cached else "model",
        "full_text": full_text,
        "error": error,
        "seconds_total": round(time.perf_counter() - started, 2),
        "seconds_first_byte": round(first_byte, 2) if first_byte is not None else None,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="http://127.0.0.1:3050", help="Tutor server base URL")
    ap.add_argument("--problems", type=Path, default=HERE / "problems.json")
    ap.add_argument("--worksheets-db", type=Path, help="answer offline-routed problems from the app's library")
    ap.add_argument("--persona", default="Standard", choices=["Standard", "College", "ELI5"])
    ap.add_argument("--only", help="comma-separated problem ids")
    ap.add_argument("--delay", type=float, default=3.5, help="seconds between requests (server allows 20/min)")
    ap.add_argument("--timeout", type=float, default=120)
    ap.add_argument("--allow-remote", action="store_true",
                    help="allow a non-local server (not for production)")
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()

    base = args.base.rstrip("/")
    host = urlparse(base).hostname or ""
    if host not in LOCAL_HOSTS and not args.allow_remote:
        sys.exit(
            f"Refusing to run against {host}: test answers must not reach real students or use production "
            "capacity. Run a local Tutor server (README.md), or pass --allow-remote if you really mean it."
        )

    data = json.loads(args.problems.read_text(encoding="utf-8"))
    problems = data["problems"]
    if args.only:
        wanted = {s.strip() for s in args.only.split(",")}
        problems = [p for p in problems if p["id"] in wanted]

    library = None
    if args.worksheets_db:
        con = sqlite3.connect(f"file:{args.worksheets_db}?mode=ro", uri=True)
        library = {
            normalize_problem_key(q): a
            for q, a in con.execute(
                "SELECT question, answer FROM worksheets WHERE lower(persona) = ?", (args.persona.lower(),)
            )
        }
        con.close()

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = args.out or HERE / "results" / f"run-{stamp}.jsonl"
    out.parent.mkdir(parents=True, exist_ok=True)
    # One device id per run, so the server's per-device quota and history stay separate from real users
    device_id = f"eval-{uuid.uuid4()}"

    print(f"{len(problems)} problems -> {base}  (persona {args.persona})  writing {out}")
    with out.open("w", encoding="utf-8") as fh:
        fh.write(json.dumps({"meta": {
            "started": stamp, "base": base, "persona": args.persona, "device_id": device_id,
            "set_version": data["meta"]["version"], "offline_library": str(args.worksheets_db) if library else None,
        }}) + "\n")
        for i, p in enumerate(problems, 1):
            offline = library.get(normalize_problem_key(p["prompt"])) if library else None
            if offline is not None:
                res = {"http_status": None, "answered_by": "offline-library", "full_text": offline,
                       "error": None, "seconds_total": 0.0, "seconds_first_byte": None}
            else:
                image = (args.problems.parent / p["image"]) if p.get("image") else None
                res = solve_stream(base, p["prompt"], args.persona, device_id, args.timeout, image)
            fh.write(json.dumps({"id": p["id"], "prompt": p["prompt"], **res}, ensure_ascii=False) + "\n")
            fh.flush()
            flag = res["error"] or f"{len(res['full_text'])} chars"
            print(f"[{i:3d}/{len(problems)}] {p['id']} {res['answered_by']:<15} {res['seconds_total']:>6.1f}s  {flag}")
            if res["http_status"] == 429 or (res["error"] and "quota" in res["error"].lower()):
                print("Stopped: the server's rate limit was hit. Raise the local server's limits and re-run with --only.")
                break
            if offline is None and i < len(problems):
                time.sleep(args.delay)
    print(f"Done. Score it with: python score.py {out}")


if __name__ == "__main__":
    main()
