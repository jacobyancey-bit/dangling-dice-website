#!/usr/bin/env python3
"""
Grades a run.py results file against problems.json and logs the failure types.

    python score.py results/run-20261129T180000Z.jsonl
    python score.py results/run-...jsonl --overrides results/run-...review.csv

Verdicts
  correct       final answer matches (numbers within rounding, sets/pairs/intervals exactly,
                expressions algebraically equivalent, antiderivatives up to a constant)
  partial       a solution set missing a root or with an extra one
  wrong         a clear final answer that doesn't match
  no_answer     the response has no final answer the scorer can find
  needs_review  a final answer exists but couldn't be parsed; a person decides (review CSV)
  error         HTTP error, timeout, empty response or refusal

Writes <run>.scored.json (every problem with its verdict) and <run>.review.csv (everything not
graded "correct", with expected and given answers). Put "correct" or "wrong" in the review CSV's
"override" column and pass it back with --overrides to get the final score.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from sympy import E, Abs, Interval, Mul, Pow, S, diff, oo, pi, simplify, sympify, symbols
from sympy.parsing.sympy_parser import (
    convert_xor, implicit_multiplication_application, parse_expr, standard_transformations,
)

HERE = Path(__file__).resolve().parent
x, y, t = symbols("x y t", real=True)
LOCALS = {"x": x, "y": y, "t": t, "e": E, "E": E, "pi": pi, "oo": oo}
TRANSFORMS = standard_transformations + (implicit_multiplication_application, convert_xor)

REFUSALS = ["i cannot", "i can't", "as an ai", "unable to process", "error generating", "i'm sorry"]
UNIT_WORDS = (
    r"square|sq\.?|cubic|units?|cm|mm|km|m|ft|feet|foot|in|inches|inch|yd|yards?|miles?|mi|mph|mpg|"
    r"hours?|hrs?|h|minutes?|min|seconds?|sec|s|liters?|litres?|l|ml|gallons?|cups?|dollars?|cents?|"
    r"degrees?|deg|percent|texts?|tickets?|quarters?|dimes?|years?|old|bacteria|notebooks?|people|"
    r"students?|girls?|boys?|approximately|about|exactly|the|is|are|answer|solution|solutions"
)


# ---------------------------------------------------------------------------------------------
# Finding the final answer in a response
# ---------------------------------------------------------------------------------------------
def final_answer_text(full: str) -> tuple[str, str]:
    """Returns (answer text, how it was found)."""
    m = re.search(r"#{1,4}\s*\**\s*final answer\s*\**\s*:?\s*\n+([\s\S]*?)(?=\n#{1,4}\s|\Z)", full, re.I)
    if m and m.group(1).strip():
        return m.group(1).strip(), "final-answer-heading"
    m = re.search(r"\*\*\s*final answer\s*:?\s*\*\*\s*:?\s*(.+)", full, re.I)
    if m:
        return m.group(1).strip(), "final-answer-bold"
    boxed = list(re.finditer(r"\\boxed\{", full))
    if boxed:
        inner = brace_content(full, boxed[-1].end() - 1)
        if inner is not None:
            return inner, "boxed"
    m = list(re.finditer(r"(?:the answer is|answer:|therefore,?|thus,?|so,?)\s*([^\n]+)", full, re.I))
    if m:
        return m[-1].group(1).strip(), "answer-sentence"
    blocks = re.findall(r"\$\$([\s\S]+?)\$\$", full)
    if blocks:
        return blocks[-1].strip(), "last-display-math"
    return "", "none"


DISPLAY_MATH = re.compile(r"\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$")


def drop_lead_in(ans: str) -> str:
    """'The factored form of \\( x^3 + ... \\) is:\\n\\[ (x + 3)(x^2 + 2) \\]' -> the display math only.

    A lead-in sentence often repeats the problem in inline math, which would be read as part of
    the answer. Only applies to a lead-in ending in ':' followed by exactly one display block, so
    answers with several display blocks ('\\[x = 3\\] or \\[x = -1/2\\]') are left whole.
    """
    blocks = list(DISPLAY_MATH.finditer(ans))
    if len(blocks) != 1:
        return ans
    m = blocks[0]
    lead, tail = ans[: m.start()].strip(), ans[m.end() :].strip()
    if lead.endswith(":") and not tail.strip(" ."):
        return (m.group(1) or m.group(2)).strip()
    return ans


def brace_content(s: str, open_idx: int) -> str | None:
    """Content of the {...} group starting at s[open_idx] == '{'."""
    depth = 0
    for i in range(open_idx, len(s)):
        if s[i] == "{":
            depth += 1
        elif s[i] == "}":
            depth -= 1
            if depth == 0:
                return s[open_idx + 1 : i]
    return None


def replace_command(s: str, cmd: str, fn) -> str:
    """Replaces \\cmd{a}{b}... (len(fn args) groups) using fn(*groups)."""
    nargs = fn.__code__.co_argcount
    while True:
        i = s.find(cmd)
        if i < 0:
            return s
        j = i + len(cmd)
        groups = []
        k = j
        ok = True
        for _ in range(nargs):
            while k < len(s) and s[k] == " ":
                k += 1
            if k >= len(s) or s[k] != "{":
                ok = False
                break
            inner = brace_content(s, k)
            if inner is None:
                ok = False
                break
            groups.append(inner)
            k += len(inner) + 2
        if not ok:
            # \frac12 style or malformed: drop the command name and move on
            s = s[:i] + s[j:]
            continue
        s = s[:i] + fn(*groups) + s[k:]


# ---------------------------------------------------------------------------------------------
# LaTeX / plain text -> SymPy
# ---------------------------------------------------------------------------------------------
def clean(text: str) -> str:
    s = text
    s = re.sub(r"\^\s*\{?\s*\\circ\s*\}?", "", s)  # degrees: 133^\circ, 133^{\circ}
    s = s.replace("\\$", " ").replace("$", " ")
    for a, b in [("\\[", " "), ("\\]", " "), ("\\(", " "), ("\\)", " "), ("\\left", ""), ("\\right", ""),
                 ("\\displaystyle", ""), ("\\,", " "), ("\\;", " "), ("\\!", ""), ("\\quad", " "),
                 ("\\qquad", " "), ("\\dfrac", "\\frac"), ("\\tfrac", "\\frac"), ("**", "")]:
        s = s.replace(a, b)
    for cmd in ["\\boxed", "\\text", "\\mathrm", "\\textbf", "\\mathbf", "\\textit", "\\operatorname"]:
        s = replace_command(s, cmd, lambda a: f" {a} ")
    s = re.sub(r"(\d+)\s*\\frac\{(\d+)\}\{(\d+)\}", r"(\1+\2/\3)", s)  # mixed number 2\frac{1}{6}
    s = re.sub(r"(?<![\d./])(\d+)\s+(\d+)/(\d+)(?![\d.])", r"(\1+\2/\3)", s)  # mixed number 4 1/2
    s = replace_command(s, "\\frac", lambda a, b: f"(({a})/({b}))")
    s = re.sub(r"\\sqrt\[(.+?)\]\{", lambda m: f"\\root{{{m.group(1)}}}{{", s)
    s = replace_command(s, "\\root", lambda n, a: f"(({a})**(1/({n})))")
    s = replace_command(s, "\\sqrt", lambda a: f"sqrt({a})")
    s = re.sub(r"∛\s*\(([^)]*)\)", r"((\1)**(1/3))", s)
    s = re.sub(r"∛\s*(-?[\d.]+)", r"cbrt(\1)", s)
    s = re.sub(r"√\s*\(([^)]*)\)", r"sqrt(\1)", s)
    s = re.sub(r"√\s*([\d.]+)", r"sqrt(\1)", s)
    for a, b in [("\\cdot", "*"), ("\\times", "*"), ("×", "*"), ("·", "*"), ("\\div", "/"), ("÷", "/"),
                 ("−", "-"), ("–", "-"), ("\\pi", " pi "), ("π", " pi "), ("\\infty", " oo "), ("∞", " oo "),
                 ("\\ln", " log"), ("\\log", " log"), ("\\sin", " sin"), ("\\cos", " cos"), ("\\tan", " tan"),
                 ("\\exp", " exp"), ("\\leq", "<="), ("\\le", "<="), ("≤", "<="), ("\\geq", ">="), ("\\ge", ">="),
                 ("≥", ">="), ("\\lt", "<"), ("\\gt", ">"), ("\\neq", "!="), ("\\approx", "≈"), ("\\%", "%"),
                 ("\\{", "{"), ("\\}", "}"), ("\\lvert", "|"), ("\\rvert", "|"), ("\\mid", "|"), ("\\circ", ""),
                 ("°", ""), ("^\\circ", ""), ("\\pm", "±"), ("\\in", " in "), ("\\cup", " U ")]:
        s = s.replace(a, b)
    s = re.sub(r"(?<=\d),(?=\d{3}\b)", "", s)  # 1,102.50 -> 1102.50
    return s


def to_expr(s: str, evaluate=True):
    s = s.strip().strip(".;:")
    s = re.sub(r"\+\s*C\b", "", s)
    # Units, including a squared/cubed unit written "cm^2", "cm ^2" or "cm^{2}"
    s = re.sub(rf"\b(?:{UNIT_WORDS})\b\s*(?:\^\s*[{{(]?\s*\d\s*[}})]?)?", " ", s, flags=re.I)
    # "2xsin(x)" is 2*x*sin(x), not a function called "xsin"
    s = re.sub(r"(?<=[a-z0-9)])(sin|cos|tan|log|exp|sqrt)\(", r"*\1(", s)
    s = s.replace("%", " ")
    s = s.replace("{", "(").replace("}", ")").replace("^", "**")
    s = re.sub(r"\|([^|]+)\|", r" Abs(\1)", s)
    # Drop any remaining prose ("The sale price is 30") but keep math names. An article before a
    # word goes too, or "a regular hexagon measures 120" would leave "a 120", read as a*120
    s = re.sub(r"\b(?:a|an|A|An)\b(?=\s+[A-Za-z]{2,})", " ", s)
    s = re.sub(r"\b(?!(?:sqrt|cbrt|pi|sin|cos|tan|log|exp|oo|Abs)\b)[A-Za-z]{2,}\b", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    if not s:
        raise ValueError("empty")
    # Two bare numbers left side by side would be read as a product: send to review instead
    if re.search(r"\d\s+\d", s):
        raise ValueError(f"ambiguous {s!r}")
    return parse_expr(s, local_dict=LOCALS, transformations=TRANSFORMS, evaluate=evaluate)


def rhs(piece: str) -> str:
    return piece.split("=")[-1] if "=" in piece else piece


def split_values(s: str) -> list[str]:
    """'x = 2 or x = -3', 'x = 2, -3', 'x = 4 ± 2' -> ['2', '-3'] style pieces (RHS only)."""
    s = re.sub(r"\b(and|or)\b", ",", s, flags=re.I)
    s = s.replace("{", " ").replace("}", " ").replace(";", ",")
    out = []
    # Bare space-separated values ("3 2", "1 -1.4", "4 + sqrt(13) 4 - sqrt(13)") are separate values;
    # "1 - 1.4" (space after the minus) stays one expression
    # (never split before pi or sqrt: "12 pi" and "6 sqrt(2)" are coefficients)
    parts = [q for part in s.split(",") for q in re.split(r"(?<=[\d)])\s+(?=-?[\d(])", part)]
    for part in parts:
        part = part.split("≈")[0]
        if not part.strip():
            continue
        r = rhs(part)
        if "±" in r:
            a, b = r.split("±", 1)
            a = a.strip() or "0"
            out += [f"({a})+({b})", f"({a})-({b})"]
        else:
            out.append(r)
    return out


def close(a, b, tol=None) -> bool:
    try:
        fa, fb = complex(S(a).evalf()), complex(S(b).evalf())
    except (TypeError, ValueError):
        return False
    if abs(fa.imag) > 1e-9 or abs(fb.imag) > 1e-9:
        return abs(fa - fb) < 1e-6
    fa, fb = fa.real, fb.real
    if tol is not None:
        return abs(fa - fb) <= tol + 1e-9
    # exact, or a rounded decimal (to at least 2 places / 3 significant figures)
    return abs(fa - fb) <= max(1e-9, 0.005 + 1e-3 * abs(fb)) if abs(fa - fb) > 1e-9 else True


# ---------------------------------------------------------------------------------------------
# Grading by answer kind
# ---------------------------------------------------------------------------------------------
def expected_value(p):
    a = p["answer"]
    if p["kind"] == "interval":
        return sympify(a["sympy"], locals={"oo": oo})
    if p["kind"] in ("set", "pair"):
        return [sympify(v, locals=LOCALS) for v in a["sympy"]]
    if p["kind"] in ("expr", "antiderivative", "factored", "number"):
        return sympify(a["sympy"], locals=LOCALS)
    return a


def grade_number(ans, exp, tol):
    pieces = split_values(ans)
    parsed_any = False
    for piece in pieces:
        try:
            v = to_expr(piece)
        except Exception:
            continue
        if v.free_symbols:
            continue  # leftover letters, not a number: doesn't count as a clear answer
        parsed_any = True
        if close(v, exp, tol):
            return "correct", str(v)
    if not parsed_any:
        return "needs_review", None
    return "wrong", pieces[0].strip() if pieces else None


def grade_set(ans, exp):
    vals = []
    for piece in split_values(ans):
        try:
            v = to_expr(piece)
        except Exception:
            continue
        if not v.free_symbols:
            vals.append(v)
    if not vals:
        return "needs_review", None
    got = []
    for v in vals:
        if not any(close(v, g) for g in got):
            got.append(v)
    hits = sum(any(close(g, e) for g in got) for e in exp)
    extras = sum(not any(close(g, e) for e in exp) for g in got)
    if hits == len(exp) and extras == 0:
        return "correct", str(got)
    if hits > 0:
        return "partial", str(got)
    return "wrong", str(got)


def find_pair(s: str):
    """First '(a, b)' in s with exactly one top-level comma; handles nested brackets like ((43)/(13))."""
    for start in [i for i, c in enumerate(s) if c == "("]:
        depth, commas, parts, last = 0, [], [], start + 1
        for i in range(start, len(s)):
            c = s[i]
            if c == "(":
                depth += 1
            elif c == ")":
                depth -= 1
                if depth == 0:
                    if len(commas) == 1:
                        return s[start + 1 : commas[0]], s[commas[0] + 1 : i]
                    break
            elif c == "," and depth == 1:
                commas.append(i)
    return None


def grade_pair(ans, exp):
    ans = re.sub(r"\(\s*x\s*,\s*y\s*\)\s*=", " ", ans)  # "(x, y) = (59/19, 86/19)"
    cand = find_pair(ans)
    if cand is None:
        # "x = 4 and y = 2": stop each value at a comma, semicolon, "and" or the end of the line
        mx = re.search(r"\bx\s*=\s*(.+?)(?=\s*(?:,|;|\band\b|\.?\s*$))", ans, re.M)
        my = re.search(r"\by\s*=\s*(.+?)(?=\s*(?:,|;|\band\b|\.?\s*$))", ans, re.M)
        if mx and my:
            cand = (mx.group(1), my.group(1))
    if cand is None:
        # Unlabeled "3 2" or "8, 2": exactly two values, read as (x, y)
        vals = split_values(ans)
        if len(vals) == 2:
            cand = (vals[0], vals[1])
    if not cand:
        return "needs_review", None
    try:
        gx, gy = to_expr(rhs(cand[0])), to_expr(rhs(cand[1]))
    except Exception:
        return "needs_review", None
    ok = close(gx, exp[0]) and close(gy, exp[1])
    return ("correct" if ok else "wrong"), f"({gx}, {gy})"


def parse_interval(ans: str):
    # Drop prose ("can be written as the interval") so only the math is matched
    # (a ";" separator, so "x < 7 ... 1 < x < 7" doesn't fuse into "x<71<x<7")
    s = re.sub(r"\b(?!(?:sqrt|pi|oo)\b)[A-Za-z]{2,}\b", ";", ans).replace(" ", "")
    m = re.search(r"([(\[])(-?[^,()\[\]]+),(-?[^,()\[\]]+)([)\]])", s)
    if m and "x" not in m.group(0):
        lo, hi = to_expr(m.group(2)), to_expr(m.group(3))
        return Interval(lo, hi, left_open=m.group(1) == "(", right_open=m.group(4) == ")")
    m = re.search(r"(-?[\d./()a-z*+]+?)(<=|<)x(<=|<)(-?[\d./()a-z*+]+)", s)
    if m:
        return Interval(to_expr(m.group(1)), to_expr(m.group(4)), left_open=m.group(2) == "<", right_open=m.group(3) == "<")
    m = re.search(r"x(<=|>=|<|>)(-?[^,;]+)", s)
    if m:
        v = to_expr(m.group(2))
        op = m.group(1)
        return {
            ">": Interval.open(v, oo), ">=": Interval(v, oo),
            "<": Interval.open(-oo, v), "<=": Interval(-oo, v),
        }[op]
    m = re.search(r"(-?[^,;<>=]+?)(<=|>=|<|>)x", s)  # 4 < x  ->  x > 4
    if m:
        v = to_expr(m.group(1))
        return {"<": Interval.open(v, oo), "<=": Interval(v, oo), ">": Interval.open(-oo, v), ">=": Interval(-oo, v)}[m.group(2)]
    return None


def grade_interval(ans, exp):
    text = clean(ans)
    try:
        got = parse_interval(text)
    except Exception:
        got = None
    # "x > -2 and x <= 4": both halves are one interval, so intersect them
    halves = [h for h in re.split(r"\band\b", text, maxsplit=1) if h.strip()]
    if len(halves) == 2:
        try:
            a, b = parse_interval(halves[0]), parse_interval(halves[1])
            if a is not None and b is not None and a.intersect(b) != S.EmptySet:
                got = a.intersect(b)
        except Exception:
            pass
    if got is None:
        return "needs_review", None
    return ("correct" if got == exp else "wrong"), str(got)


def grade_expr(ans, exp, kind):
    pieces = [p for p in re.split(r",|\bor\b", ans) if p.strip()]
    if not pieces:
        return "needs_review", None
    piece = pieces[0]
    try:
        got = to_expr(rhs(piece))
    except Exception:
        return "needs_review", None
    if kind == "antiderivative":
        got_cmp = got.replace(Abs, lambda a: a)
        ok = simplify(diff(got_cmp - exp, x)) == 0
    else:
        ok = simplify(got - exp) == 0
    if ok and kind == "factored":
        try:
            raw = to_expr(rhs(piece), evaluate=False)
        except Exception:
            raw = got
        if not isinstance(raw, (Mul, Pow)):
            return "wrong", f"{got} (equivalent but not factored)"
    return ("correct" if ok else "wrong"), str(got)


def grade(p, row):
    if row.get("error") or not row.get("full_text", "").strip():
        return {"verdict": "error", "detail": row.get("error") or "empty response", "found_by": None, "given": None}
    full = row["full_text"]
    if any(r in full.lower()[:300] for r in REFUSALS):
        return {"verdict": "error", "detail": "refusal", "found_by": None, "given": None}
    ans_text, found_by = final_answer_text(full)
    if not ans_text:
        return {"verdict": "no_answer", "detail": "no final answer found", "found_by": found_by, "given": None}

    kind = p["kind"]
    if kind == "text":
        low = ans_text.lower()
        ok = any(k.lower() in low for k in p["answer"]["accept"])
        return {"verdict": "correct" if ok else "wrong", "detail": None, "found_by": found_by, "given": ans_text[:200]}

    ans_text = drop_lead_in(ans_text)
    cleaned = clean(ans_text)
    exp = expected_value(p)
    try:
        if kind == "number":
            verdict, given = grade_number(cleaned, exp, p.get("tol"))
        elif kind == "set":
            verdict, given = grade_set(cleaned, exp)
        elif kind == "pair":
            verdict, given = grade_pair(cleaned, exp)
        elif kind == "interval":
            verdict, given = grade_interval(ans_text, exp)
        else:
            verdict, given = grade_expr(cleaned, exp, kind)
    except Exception as e:  # never let one odd answer stop the run
        verdict, given = "needs_review", f"scorer error: {type(e).__name__}"
    return {"verdict": verdict, "detail": None, "found_by": found_by, "given": given or ans_text[:200],
            "raw_answer": ans_text[:300]}


# ---------------------------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("results", type=Path)
    ap.add_argument("--problems", type=Path, default=HERE / "problems.json")
    ap.add_argument("--overrides", type=Path, help="review CSV with an 'override' column filled in")
    args = ap.parse_args()

    problems = {p["id"]: p for p in json.loads(args.problems.read_text(encoding="utf-8"))["problems"]}
    lines = [json.loads(l) for l in args.results.read_text(encoding="utf-8").splitlines() if l.strip()]
    meta = lines[0].get("meta", {}) if lines and "meta" in lines[0] else {}
    rows = [l for l in lines if "id" in l]

    overrides = {}
    if args.overrides:
        with args.overrides.open(encoding="utf-8", newline="") as fh:
            for r in csv.DictReader(fh):
                if r.get("override", "").strip().lower() in ("correct", "wrong", "partial"):
                    overrides[r["id"]] = r["override"].strip().lower()

    scored = []
    for row in rows:
        p = problems[row["id"]]
        g = grade(p, row)
        if row["id"] in overrides:
            g["auto_verdict"] = g["verdict"]
            g["verdict"] = overrides[row["id"]]
        missing_heading = g.get("found_by") not in (None, "final-answer-heading") and row["answered_by"] != "offline-library"
        scored.append({
            "id": p["id"], "topic": p["topic"], "kind": p["kind"], "prompt": p["prompt"],
            "answered_by": row["answered_by"], "seconds": row.get("seconds_total"),
            "expected": p["answer"].get("sympy") if isinstance(p["answer"], dict) and "sympy" in p["answer"] else p["answer"],
            "missing_final_answer_heading": missing_heading, **g,
        })

    total = len(scored)
    counts = Counter(s["verdict"] for s in scored)
    by_topic = defaultdict(Counter)
    by_route = defaultdict(Counter)
    for s in scored:
        by_topic[s["topic"]][s["verdict"]] += 1
        by_route[s["answered_by"]][s["verdict"]] += 1

    pct = lambda n, d: f"{100 * n / d:.1f}%" if d else "n/a"
    print(f"Scored {total} problems from {args.results.name}  (base {meta.get('base')}, persona {meta.get('persona')})")
    if overrides:
        print(f"  with {len(overrides)} manual overrides from {args.overrides.name}")
    print(f"\n  Fully correct: {counts['correct']}/{total} = {pct(counts['correct'], total)}")
    for v in ["partial", "wrong", "no_answer", "needs_review", "error"]:
        if counts[v]:
            print(f"  {v:<13} {counts[v]}")
    print("\n  By topic (correct / total):")
    for topic, c in sorted(by_topic.items(), key=lambda kv: kv[1]["correct"] / sum(kv[1].values())):
        n = sum(c.values())
        extra = ", ".join(f"{k} {v}" for k, v in c.items() if k != "correct")
        print(f"    {pct(c['correct'], n):>6}  {c['correct']:3d}/{n:<3d} {topic}" + (f"   ({extra})" if extra else ""))
    print("\n  By answer source:")
    for src, c in by_route.items():
        n = sum(c.values())
        print(f"    {src:<16} {c['correct']}/{n} correct")
    no_heading = sum(s["missing_final_answer_heading"] for s in scored)
    if no_heading:
        print(f"\n  {no_heading} model answers had no '### Final Answer' heading.")
    secs = sorted(s["seconds"] for s in scored if s["answered_by"] == "model" and s["seconds"])
    if secs:
        print(f"  Model answer time: median {secs[len(secs) // 2]:.1f}s, slowest {secs[-1]:.1f}s")

    stem = args.results.with_suffix("")
    summary = {
        "meta": meta, "total": total, "counts": dict(counts),
        "accuracy": counts["correct"] / total if total else None,
        "by_topic": {k: dict(v) for k, v in by_topic.items()},
        "by_source": {k: dict(v) for k, v in by_route.items()},
        "overrides_used": len(overrides),
    }
    Path(f"{stem}.scored.json").write_text(
        json.dumps({"summary": summary, "problems": scored}, indent=2, ensure_ascii=False, default=str) + "\n",
        encoding="utf-8",
    )
    review_path = Path(f"{stem}.review.csv")
    if not args.overrides:
        with review_path.open("w", encoding="utf-8", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["id", "topic", "verdict", "prompt", "expected", "given", "raw_answer", "override"])
            for s in scored:
                if s["verdict"] != "correct":
                    w.writerow([s["id"], s["topic"], s["verdict"], s["prompt"], s["expected"], s.get("given"),
                                s.get("raw_answer", s.get("detail")), ""])
    print(f"\n  Wrote {stem.name}.scored.json" + ("" if args.overrides else f" and {review_path.name} (fill in 'override')"))


if __name__ == "__main__":
    main()
