#!/usr/bin/env python3
"""
A stand-in Tutor server for a dry run: answers POST /api/solve over server-sent events with the
answer key, written as LaTeX the way the model writes it. A dry run should score 100%; anything
less is a bug in run.py or score.py, not in the Tutor.

    python mock_server.py            # listens on 127.0.0.1:3059
    python run.py --base http://127.0.0.1:3059 --delay 0
"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from sympy import latex, sympify

from score import LOCALS

HERE = Path(__file__).resolve().parent
KEY = {p["prompt"]: p for p in json.loads((HERE / "problems.json").read_text(encoding="utf-8"))["problems"]}


def render(p):
    a, k = p["answer"], p["kind"]
    if k == "text":
        return f"There is {a['accept'][0]}."
    if k == "interval":
        return f"$${latex(sympify(a['sympy']))}$$"
    if k == "set":
        return " or ".join(f"$x = {latex(sympify(v, locals=LOCALS))}$" for v in a["sympy"])
    if k == "pair":
        vx, vy = (latex(sympify(v, locals=LOCALS)) for v in a["sympy"])
        return f"$({vx}, {vy})$"
    expr = latex(sympify(a["sympy"], locals=LOCALS))
    return f"$${expr} + C$$" if k == "antiderivative" else f"$${expr}$$"


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        p = KEY.get(body.get("prompt", ""))
        text = f"Step 1: set up the problem.\n\n### Final Answer\n{render(p) if p else 'unknown'}\n"
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        half = len(text) // 2
        for chunk, done in ((text[:half], False), (text, False), (text, True)):
            evt = {"cached": False, "fullText": chunk, "done": done}
            self.wfile.write(f"data: {json.dumps(evt)}\n\n".encode())
        self.wfile.flush()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 3059), Handler).serve_forever()
