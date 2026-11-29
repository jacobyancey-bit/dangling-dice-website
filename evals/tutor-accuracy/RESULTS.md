# Results

## Standard persona, 2026-11-29: 200 of 200 correct

The 200 problems ran on a local copy of the Tutor server with an empty cache, in two passes:

- **Run 1: all 200 problems.**
  - 181 of the 186 that got an answer were correct.
  - The other 5 were inequalities whose final answer dropped the inequality sign, for example `6` instead of `x > 6`, even though the working was right.
  - 14 calculus problems got no answer because of a usage limit on the language model account, since raised.
- **Fix:** the Tutor's instructions now ask for the final answer as a complete statement. That means the variable and the inequality sign, every solution, and an ordered pair for systems.
- **Run 1b: the 36 affected problems re-run with the fix.** These were the 8 inequalities, the 14 systems and the 14 unanswered calculus problems. All 36 were correct, and none that were right before went wrong.

| Topic | Correct |
|---|---|
| Arithmetic & order of operations | 12/12 |
| Fractions, decimals & percents | 18/18 |
| Linear equations | 20/20 |
| Linear inequalities | 8/8 (3/8 before the fix) |
| Systems of equations | 14/14 |
| Exponents & radicals | 14/14 |
| Polynomials | 12/12 |
| Quadratic equations | 16/16 |
| Rational equations | 6/6 |
| Exponents & logarithms | 10/10 |
| Functions & lines | 12/12 |
| Geometry | 20/20 |
| Word problems | 20/20 |
| Calculus | 18/18 |

**Manual review: 9 overrides.**
- 5 inequality answers in run 1 were marked wrong: they gave a bare number.
- 4 answers were marked correct where the scorer couldn't read the format: T084, T104, T057 and T190.
  - T057 and T190 put a sentence on the final-answer line, for example "…can be written as the interval 1 < x < 7".

The raw files are in `results/` and aren't committed to git.

**Before this becomes the homepage figure:** 164 of the 200 were answered before the fix. Do one full 200-problem run on the version students actually get, then publish that.
