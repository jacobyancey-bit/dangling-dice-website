# Results

## Run 6: photos on the current live version, 2026-12-04

**Photos: 30 of 30 correct**, the same as run 5. Typed problems weren't re-run; the published typed figure is still run 5's.

The run used a local copy of the server with an empty cache, the code that went live on 2026-12-04 (tutor-calculator PR #32), and the production photo model, `mistral-small-3.1-24b-instruct`. Standard persona. Median 12 s, slowest 35.6 s. No overrides.

What changed since run 5: a photo with several problems is now split into separate problems.
- **How it splits:** the vision model writes the problems out with their worksheet numbers ("1)", "2.") on separate lines, and the server splits on a run of consecutive numbers.
- **Free users:** get the first problem solved, with a note saying how many problems the photo has.
- **Pro users on the latest app:** get every problem, up to 5, solved and checked separately.
- **Reading instructions:** they also changed, to ask for the numbers.

This run checks that single-problem photos still work: none of the 30 was split or got the note.

**Separate check, not part of the score:** 4 rendered worksheets with 2 to 4 numbered problems each, including a system of equations (which must stay one problem). They're built the same way as the photo set but aren't in `photos.json`.
- All 4 were split into the right problems.
- All 11 answers in Pro mode were correct.
- In free mode, each got the first problem right, with the note.

**Other photo models on the same code:**
- `llama-4-scout-17b-16e-instruct`: 29 of 30. P25 kept the extraneous root x = 3, which makes a denominator zero. It also got the 4 worksheets right.
- `llama-3.2-11b-vision-instruct`, the model before run 5: 28 of 30. It misread P01 (`3/4` read as `3 5/4`) and P14 (`2 1/2 + 3 2/3` read as `1/2 + 3/2`), as in earlier runs.

The caveat from run 5 still applies: the photo model was chosen partly because it read photos in this set correctly, so 30 of 30 is optimistic.

## Run 5: the current live version, 2026-12-02 (the figure to publish)

**Typed problems: 199 of 200 fully correct (99.5%).** Photos: **30 of 30 correct**, on a new 30-photo set.

The run used a local copy of the server with an empty cache. That code went live on 2026-12-02 (tutor-calculator PR #20), with the photo model below set in production. Standard persona. The version adds three things:
- An automatic check that substitutes the answer back into the problem for one-variable equations and two-variable systems. It catches swapped pairs (the run 3 miss), arithmetic slips and kept extraneous roots. When a check fails, the retry is told which answer failed.
- The factoring check now finds the factors even when a sentence comes before them. That's the gap that let run 4's T091 slip through.
- Photos are read in two steps. A vision model (`mistral-small-3.1-24b-instruct`) copies down the problem, and the text model solves it, with the same checks as typed problems.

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

The 6 answers from the app's offline worksheet library were correct. Model answers took a median of 13.1 s (slowest 30.5 s).

**The one miss (T095):** `Factor x^2 - 10x + 25` was worked out correctly as `(x - 5)^2` in the steps. But the final answer came out as `$x - 5)^2$`, with the opening bracket lost and broken formatting. That's what a student reads, so it counts as wrong. T091, missed in run 4, was factored correctly this time.

**Manual review: 5 overrides.**
- 4 marked correct where the scorer couldn't read the format. Each is the right answer written as a sentence:
  - T028: "The largest number is 0.625." (5/8)
  - T091: "The factored form of 6x² + x − 2 is (2x − 1)(3x + 2)."
  - T097: "The factored form … is (x + 3)(x² + 2)."
  - T114: "No real solutions" for "how many".
- T095 confirmed wrong.

The overrides are in `results/run5-typed.overrides.csv`.

**Photos (30 problems): 30 correct.** The photo set grew from 14 to 30 problems and now covers 13 of the 14 topics. Arithmetic & order of operations has no photo yet. The 16 new photos (P15–P30) are built the same way as the first 14: handwriting-style fonts on lined paper. They aren't real photos of handwriting. P11 is now drawn in a different font, because the new build script picks fonts by the symbols each one can draw. So P11 isn't the exact image earlier runs used.

How the 30/30 was reached, on the same development build:
- **Cycle 1 (old photo reader, `llama-3.2-11b-vision-instruct`): 26 of 30.** All 16 new photos were right. The misses:
  - P01: misread `3/4 + 5/6`, answering `23/4`.
  - P05: the factoring sign slip again. The new check caught it, but the retry didn't fix it.
  - P13: misread the square root as an integral.
  - P14: misread `2½ + 3⅔`, answering `2`.
- **Cycle 2 (retries now name the answer that failed, plus clearer reading instructions): P05 fixed.** P01, P13 and P14 were still misread.
- **Cycle 3 (new photo reader): 30 of 30, with no overrides.** Median 15.7 s, slowest 52.5 s.

**Caveat on the photo score.** The new photo reader was chosen because it read P01, P13 and P14 correctly, and those photos are in the set it was then scored on. The 30/30 is therefore more optimistic than a score on photos not used to pick the model. A few new photos should be checked before treating it as the photo accuracy.

## Run 4: the live version before the answer checks, 2026-12-01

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
