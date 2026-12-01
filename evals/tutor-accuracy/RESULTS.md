# Results

## Run 4: the current live version, 2026-12-01 (the figure to publish)

**Typed problems: 199 of 200 fully correct (99.5%).** Photos: **10 of 14 correct.**

The run used a local copy of the exact version students use, with an empty cache. That version adds one fix since run 3: photo answers now get the `### Final Answer` heading. Standard persona.

| Topic | Correct |
|---|---|
| Arithmetic & order of operations | 12/12 |
| Fractions, decimals & percents | 18/18 |
| Linear equations | 20/20 |
| Linear inequalities | 8/8 |
| Systems of equations | 14/14 |
| Exponents & radicals | 14/14 |
| Polynomials | **11/12** |
| Quadratic equations | 16/16 |
| Rational equations | 6/6 |
| Exponents & logarithms | 10/10 |
| Functions & lines | 12/12 |
| Geometry | 20/20 |
| Word problems | 20/20 |
| Calculus | 18/18 |

The 6 answers from the app's offline worksheet library were correct. Model answers took a median of 12.5 s (slowest 28.1 s).

**The one miss (T091):** `Factor 6x^2 + x - 2` was answered `(2x + 1)(3x - 2)`, the known factoring sign slip. The right answer is `(2x - 1)(3x + 2)`. The run 3 miss, T060's swapped pair, was right this time. The same score with a different miss shows the run-to-run variation on the hardest problems.

The Tutor's automatic factoring check should have caught this slip but didn't check the answer. It read the sentence above the factors ("The factored form … is:") instead of the factors themselves.

**Photos (14 handwritten problems): 10 correct, 4 not.**
- P04: a system solved wrong, `(16/7, -10/7)`.
- P05: factoring answered with roots, `x = 1/3, -1`, instead of the factors.
- P12: a limit answered "There is no solution to the equation."
- P14: misread `2½ + 3⅔` again, answering `7/6`.

Every photo answer now has the `### Final Answer` heading. In run 3, 10 of 14 were missing it.

**Manual review: 4 overrides.**
- Marked correct where the scorer couldn't read the format:
  - T084: "The exponent of 10 is −4".
  - T114: "No real solutions" for "how many".
  - T166: `t = 2.5` followed by a sentence.
- T091 confirmed wrong.

A fifth answer, T156's "Each interior angle of a regular hexagon measures 120°", first scored wrong: the scorer read "a 120" as a variable times 120. The scorer now drops that article and sends answers left with unknown letters to review instead of marking them wrong, with a test from this answer. Re-scoring runs 1 to 3 gives the same results.

## Run 3: the live version before the photo heading fix, 2026-11-29

**Typed problems: 199 of 200 fully correct (99.5%).** Photos: **10 of 14 correct.**

The run used a local copy of the exact version students use, with an empty cache. That version includes the final-answer fixes, the factoring fix, and an automatic check on factored and simplified answers. Standard persona.

| Topic | Correct |
|---|---|
| Arithmetic & order of operations | 12/12 |
| Fractions, decimals & percents | 18/18 |
| Linear equations | 20/20 |
| Linear inequalities | 8/8 |
| Systems of equations | **13/14** |
| Exponents & radicals | 14/14 |
| Polynomials | 12/12 |
| Quadratic equations | 16/16 |
| Rational equations | 6/6 |
| Exponents & logarithms | 10/10 |
| Functions & lines | 12/12 |
| Geometry | 20/20 |
| Word problems | 20/20 |
| Calculus | 18/18 |

**The one miss (T060):** `x + y = 10` and `x - y = 4` was answered `(3, 7)`, with x and y swapped. The right answer is `(7, 3)`.

**Photos (14 handwritten problems): 10 correct, 4 not.**
- P04: a system solved wrong.
- P05: a factoring sign slip, `(3x - 2)(2x + 1)`.
- P13: kept the extraneous root `x = 1`.
- P14: misread `2½ + 3⅔`.

Photo reading is the weaker part of the Tutor. The same 14 photos scored 12/14 on an earlier development build, so photo accuracy varies from run to run more than typed accuracy does.

**Manual review: 3 overrides.**
- Marked correct where the scorer couldn't read the format:
  - T084: `4.2 × 10^{-4}` for "give the exponent".
  - T114: "No real solutions" for "how many".
- T060 confirmed wrong.

The automatic factoring check found nothing to correct in this run, and it raised no false alarms.

## Run 2: the live version before the factoring fix, Standard persona, 2026-11-29

**198 of 200 problems fully correct (99.0%).** All 200 were answered by the version of the Tutor that students get, run on a local copy with an empty cache.

| Topic | Correct |
|---|---|
| Arithmetic & order of operations | 12/12 |
| Fractions, decimals & percents | 18/18 |
| Linear equations | 20/20 |
| Linear inequalities | 8/8 |
| Systems of equations | 14/14 |
| Exponents & radicals | 14/14 |
| Polynomials | **10/12** |
| Quadratic equations | 16/16 |
| Rational equations | 6/6 |
| Exponents & logarithms | 10/10 |
| Functions & lines | 12/12 |
| Geometry | 20/20 |
| Word problems | 20/20 |
| Calculus | 18/18 |

All 6 answers from the app's offline worksheet library were correct. Model answers took a median of 12.9 s (slowest 33.9 s).

### Where it struggles

**"Factor" problems answered with roots (2).** For `Factor x^2 + 7x + 12`, the final answer starts with the roots `x = -3 or x = -4`, then gives `(x + 3)(x + 4)`. `Factor x^2 - 10x + 25` does the same. Both count as wrong, because the first thing a student reads isn't what was asked for.

This is a side effect of the change that fixed inequalities. That change asks the model to name the variable in equation answers, and it now does that for factoring too. Run 1 had all 12 factoring answers clean.

**Follow-up (run 2b, 30 problems):** a further change asks for only the resulting expression on factoring, expanding and simplifying problems. It was re-checked on a development build:
- Every factoring answer is now just the expression.
- 29 of 30 were correct, including 10 spot checks across other topics.
- The one miss is a sign slip on `6x^2 + x - 2`, written as `(2x + 1)(3x - 2)`. The model makes this slip on roughly 1 in 5 tries on that problem, with or without the change. Over 15 samples each, the old instructions were right 13 times and the new ones 11 times, which is within chance.
- Factoring is the Tutor's weakest spot. Checking factored answers by multiplying them back out would catch these slips.

**Manual review: 4 overrides.**
- 2 marked correct where the scorer couldn't read the format:
  - T084: "The exponent of 10 is −4".
  - T114: "No real solutions", where the answer key expects the number 0.
- The 2 factoring answers above, confirmed as wrong.

### Photos (14 problems)

The photo set is 14 problems from the main set drawn as handwritten photos: three handwriting-style fonts on lined paper, with a slight tilt, blur and JPEG compression. It's in `photos/` and built by `build_photos.py`. The app reads clean printed photos itself and sends them as text, so these test the harder case the vision model handles.

Run on a development build of the Tutor server: **12 of 14 correct.** Both misses were misreadings of the photo rather than maths errors:
- P11: it read the indefinite integral `∫(3x² + 4x − 5) dx` as a definite integral from 0 to 1.
- P14: it read `2½ + 3⅔` as `½ + ⅔`.

## Earlier runs

**Run 1 (2026-11-29, before the final-answer fix):**
- 181 of the 186 that got an answer were correct.
- 5 inequality answers dropped the sign: `6` instead of `x > 6`.
- 14 calculus problems weren't answered, because of a usage limit since raised.

**Run 1b:** the 36 affected problems were re-run after the fix, and all 36 were correct.

**Scorer changes:** the scorer has since learned to read more answer formats, including unlabeled pairs, mixed numbers, `(x, y) = (…)` and compound inequalities. Each new format comes with a test from a real answer. Re-scoring runs 1 and 1b with it gives the same results.

The raw files are in `results/` and aren't committed to git.
