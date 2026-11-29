# Tutor Math Solver accuracy test

This directory holds 200 math problems with a computed answer key, a runner that puts them to the Tutor the way the app does, and a scorer that grades the answers and logs the failure types. The results are in [RESULTS.md](RESULTS.md). It's part of the trust plan (Phase 2A), and the score will back the accuracy figure on the homepage.

| File | What it does |
|---|---|
| `build_set.py` | Defines the 200 problems and computes every expected answer with SymPy. Writes `problems.json` |
| `problems.json` | The test set: prompt, topic, OpenStax source, answer type, expected answer, and how the app routes it |
| `run.py` | Sends each problem to a Tutor server's `POST /api/solve` and saves the streamed answers to `results/` |
| `score.py` | Grades a run, prints the summary, and writes `<run>.scored.json` plus `<run>.review.csv` |
| `mock_server.py` | A fake Tutor that answers from the key, for checking the harness. A dry run must score 100% |
| `test_score.py` | Unit tests for the scorer, using realistic right and wrong answers, including formats the Tutor actually produced |
| `build_photos.py` / `photos/` / `photos.json` | 14 problems from the set drawn as handwritten photos, for the Tutor's photo path. Each reuses its text problem's answer key |

## The problems

There are 200 original problems across 14 topics, following the chapter topics of **OpenStax Prealgebra 2e, Elementary Algebra 2e, Intermediate Algebra 2e and Calculus Volume 1** (CC BY 4.0). They aren't copied from OpenStax or Khan Academy.

| Topic | Count |
|---|---|
| Arithmetic & order of operations | 12 |
| Fractions, decimals & percents | 18 |
| Linear equations | 20 |
| Linear inequalities | 8 |
| Systems of equations | 14 |
| Exponents & radicals | 14 |
| Polynomials | 12 |
| Quadratic equations | 16 |
| Rational equations | 6 |
| Exponents & logarithms | 10 |
| Functions & lines | 12 |
| Geometry | 20 |
| Word problems | 20 |
| Calculus | 18 |

The phrasing varies on purpose, the way students type: "solve 3(x - 4) + 2 = 5x - 6", "What is 3/4 + 5/6?", Unicode symbols such as `√72` and `≤`, and full-sentence word problems. Some problems test known traps: extraneous roots, no solution, infinitely many solutions, and results that must be written in factored form.

**Routing.** The app answers some problems on the phone from its bundled worksheet library before asking the server. Six of the 200 match that library (`route: "offline"`). `run.py --worksheets-db <the app's assets/data/worksheets.db>` answers those six from the library, just as the phone would, so the score is what a student actually sees.

## Running it

Run it only against a **local, non-production copy** of the Tutor server. Test answers must never reach real students. `run.py` refuses non-local hosts unless you pass `--allow-remote`. The setup notes for the local server are in the Tutor's own repo.

```powershell
$env:PYTHONIOENCODING = 'utf-8'
python run.py --base http://127.0.0.1:3050 --worksheets-db <path to worksheets.db>
python score.py results\run-<time>.jsonl
```

- **Other personas:** `--persona College` or `--persona ELI5`. The default is Standard.
- **Re-running problems:** `--only T042,T077` re-runs just those problems.
- **Photos:** `python run.py --problems photos.json`, then `python score.py <run> --problems photos.json`. Photos are sent the way the app sends them: an empty prompt plus the image.

## Reading the score

| Verdict | Meaning |
|---|---|
| `correct` | The final answer matches: numbers within rounding, solution sets, pairs and intervals exactly, expressions algebraically, antiderivatives up to a constant, and "factor" answers must actually be a product |
| `partial` | A solution set with a root missing or an extra one, such as keeping an extraneous root |
| `wrong` | A clear final answer that doesn't match |
| `no_answer` | No final answer the scorer can find |
| `needs_review` | An answer exists but couldn't be parsed. A person decides |
| `error` | HTTP error, timeout, empty response or refusal |

The scorer reads the answer under the `### Final Answer` heading. If there's no heading, it falls back to `\boxed{}`, then to "the answer is…", then to the last display-math block.

**Manual review.** Open `<run>.review.csv` and, for each `needs_review` row (and any `wrong` row you disagree with), write `correct`, `wrong` or `partial` in the `override` column. Then run:

```powershell
python score.py results\run-<time>.jsonl --overrides results\run-<time>.review.csv
```

Publish that final figure, along with how many overrides it used.

**Checking the harness.** Run `python -m unittest test_score`. Then start `python mock_server.py` and run `python run.py --base http://127.0.0.1:3059 --delay 0` followed by `score.py`. That must score 200/200.
