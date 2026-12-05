"""Self-test for score.py: realistic model answers, right and wrong. Run: python -m unittest test_score"""
import json
import unittest
from pathlib import Path

from score import grade

HERE = Path(__file__).resolve().parent
PROBLEMS = {p["prompt"]: p for p in json.loads((HERE / "problems.json").read_text(encoding="utf-8"))["problems"]}


def resp(final, body="Step 1: work it out.\n$$a = b$$\n"):
    return {"full_text": f"{body}\n### Final Answer\n{final}\n", "error": None}


def verdict(prompt, final, **kw):
    return grade(PROBLEMS[prompt], resp(final, **kw))["verdict"]


class ScoreTest(unittest.TestCase):
    def test_numbers(self):
        self.assertEqual(verdict("What is 3/4 + 5/6?", "$$\\frac{19}{12}$$"), "correct")
        self.assertEqual(verdict("What is 3/4 + 5/6?", "$1\\frac{7}{12}$"), "correct")
        self.assertEqual(verdict("What is 3/4 + 5/6?", "$$\\frac{8}{10}$$"), "wrong")
        self.assertEqual(verdict("Solve 3(x - 4) + 2 = 5x - 6", "$x = -2$"), "correct")
        self.assertEqual(verdict("Solve 3(x - 4) + 2 = 5x - 6", "$x = 2$"), "wrong")
        self.assertEqual(verdict("A shirt costs $40 and is on sale for 25% off. What is the sale price?",
                                 "The sale price is **\\$30**."), "correct")
        self.assertEqual(verdict("What percent of 80 is 28?", "$35\\%$"), "correct")
        self.assertEqual(verdict("$1,000 is invested at 5% interest compounded annually. How much is in the account after 2 years?",
                                 "\\$1,102.50"), "correct")
        self.assertEqual(verdict("Simplify √72", "$6\\sqrt{2}$"), "correct")
        self.assertEqual(verdict("Simplify √72", "$3\\sqrt{8}$"), "correct")  # equal value; style isn't graded
        self.assertEqual(verdict("Find the circumference of a circle with radius 6. Leave the answer in terms of pi.",
                                 "$12\\pi$ units"), "correct")
        self.assertEqual(verdict("Find the circumference of a circle with radius 6. Leave the answer in terms of pi.",
                                 "$C = 12\\pi \\approx 37.70$"), "correct")
        self.assertEqual(verdict("Solve e^(2x) = 7. Give the exact answer.", "$x = \\frac{\\ln 7}{2}$"), "correct")
        self.assertEqual(verdict("Two angles are supplementary. One is 47°. What is the other?", "$133^\\circ$"), "correct")
        # Run 4: the article "a" survived the prose filter and made "a*120"
        hexagon = "Each interior angle of a regular hexagon measures how many degrees?"
        self.assertEqual(verdict(hexagon, "Each interior angle of a regular hexagon measures $120^\\circ$."), "correct")
        self.assertEqual(verdict(hexagon, "Each interior angle of a regular hexagon measures $108^\\circ$."), "wrong")

    def test_sets(self):
        p = "Solve 2x^2 - 5x - 3 = 0"
        self.assertEqual(verdict(p, "$x = 3$ or $x = -\\frac{1}{2}$"), "correct")
        self.assertEqual(verdict(p, "$x = -\\frac{1}{2}, 3$"), "correct")
        self.assertEqual(verdict(p, "$x = 3$"), "partial")
        self.assertEqual(verdict(p, "$x = 1, 2$"), "wrong")
        self.assertEqual(verdict("Solve using the quadratic formula: x^2 + 4x - 1 = 0", "$x = -2 \\pm \\sqrt{5}$"), "correct")
        self.assertEqual(verdict("Solve √(2x - 1) = x - 2", "$x = 5$"), "correct")
        self.assertEqual(verdict("Solve √(2x - 1) = x - 2", "$x = 1$ or $x = 5$"), "partial")

    def test_pairs_intervals(self):
        self.assertEqual(verdict("Solve: 3x + 2y = 16, 2x - y = 6", "$(4, 2)$"), "correct")
        self.assertEqual(verdict("Solve: 3x + 2y = 16, 2x - y = 6", "$x = 4, y = 2$"), "correct")
        self.assertEqual(verdict("Solve: 3x + 2y = 16, 2x - y = 6", "$(2, 4)$"), "wrong")
        self.assertEqual(verdict("Solve 3x - 7 > 11", "$x > 6$"), "correct")
        self.assertEqual(verdict("Solve 3x - 7 > 11", "$(6, \\infty)$"), "correct")
        self.assertEqual(verdict("Solve 3x - 7 > 11", "$x \\geq 6$"), "wrong")
        self.assertEqual(verdict("Solve -3 < 2x + 1 ≤ 9", "$-2 < x \\leq 4$"), "correct")
        self.assertEqual(verdict("Solve 5 - 3x ≥ -10", "$x \\le 5$"), "correct")

    def test_expressions(self):
        self.assertEqual(verdict("Differentiate y = x^2 sin(x)", "$2x\\sin(x) + x^2\\cos(x)$"), "correct")
        self.assertEqual(verdict("Differentiate y = x^2 sin(x)", "$2x\\cos(x)$"), "wrong")
        self.assertEqual(verdict("Find dy/dx if y = ln(x^2 + 1)", "$\\frac{dy}{dx} = \\frac{2x}{x^2 + 1}$"), "correct")
        self.assertEqual(verdict("Integrate cos(x) + 1/x", "$\\sin(x) + \\ln|x| + C$"), "correct")
        self.assertEqual(verdict("Find ∫ e^(2x) dx", "$\\frac{1}{2}e^{2x} + C$"), "correct")
        self.assertEqual(verdict("Factor 6x^2 + x - 2", "$(2x - 1)(3x + 2)$"), "correct")
        self.assertEqual(verdict("Factor 6x^2 + x - 2", "$6x^2 + x - 2$"), "wrong")
        self.assertEqual(verdict("Write the equation of the line with slope 3 through (1, 4) in slope-intercept form.",
                                 "$y = 3x + 1$"), "correct")

    def test_bare_values_from_real_run(self):
        # Formats the Tutor model produced in run 1 (2026-11-29)
        self.assertEqual(verdict("Solve the system: x + y = 10 and x - y = 4", "7 3"), "correct")
        self.assertEqual(verdict("Solve the system: x + y = 10 and x - y = 4", "3 7"), "wrong")
        self.assertEqual(verdict("Solve by elimination: 4x - 3y = 25 and 2x + 5y = -13",
                                 "\\(\\frac{43}{13}, -\\frac{51}{13}\\)"), "correct")
        self.assertEqual(verdict("Solve 5x^2 + 2x - 7 = 0", "1 -1.4"), "correct")
        self.assertEqual(verdict("Solve x(x - 3) = 18", "6 -3"), "correct")
        self.assertEqual(verdict("Solve by completing the square: x^2 - 8x + 3 = 0", "4 + \\sqrt{13} 4 - \\sqrt{13}"), "correct")
        self.assertEqual(verdict("What is 3 3/4 times 1 1/5?", "4 1/2"), "correct")
        self.assertEqual(verdict("Calculate 4.6 × 0.35", "1.61"), "correct")  # not a mixed number
        self.assertEqual(verdict("Solve 3x - 7 > 11", "6"), "needs_review")  # bare number for an inequality
        # Run 1b (new prompt rule 8)
        self.assertEqual(verdict("Solve: 6x - 5y = -4 and 4x + 3y = 26",
                                 "\\((x, y) = \\left(\\frac{59}{19}, \\frac{86}{19}\\right)\\)"), "correct")
        self.assertEqual(verdict("Solve by elimination: 4x - 3y = 25 and 2x + 5y = -13",
                                 "$x = \\frac{43}{13}$, $y = \\frac{-51}{13}$"), "correct")

    def test_photo_run_formats(self):
        # Vision model answers from the photo run (2026-11-29)
        self.assertEqual(verdict("Solve: 3x + 2y = 16, 2x - y = 6",
                                 "The solution to the system of equations is x = 4 and y = 2."), "correct")
        self.assertEqual(verdict("Solve: 3x + 2y = 16, 2x - y = 6", "x = 2 and y = 4"), "wrong")

    def test_compound_inequalities(self):
        # Run 2: rule 8 makes the model write both bounds
        self.assertEqual(verdict("Solve -3 < 2x + 1 ≤ 9", "$x > -2$ and $x \\le 4$"), "correct")
        self.assertEqual(verdict("Solve |x - 4| < 3",
                                 "$x > 1$ and $x < 7$ can be written as the interval \\( 1 < x < 7 \\)."), "correct")
        self.assertEqual(verdict("Solve |x - 4| < 3", "$x > 1$ and $x < 8$"), "wrong")

    def test_run3_formats(self):
        # Run 3 (2026-11-29): a unit with an exponent, and photo answers under a bold "Final Answer" label
        self.assertEqual(verdict("Find the area of a rectangle 12 cm long and 7.5 cm wide.",
                                 "\\[ A = 90 \\text{ cm}^2 \\]"), "correct")
        p = PROBLEMS["Differentiate y = x^2 sin(x)"]
        bold = "Step 1: product rule.\n\n**Final Answer**\n\ndy/dx = 2xsin(x) + x^2cos(x)"
        self.assertEqual(grade(p, {"full_text": bold, "error": None})["verdict"], "correct")
        wrong = "Step 1.\n\n**Final Answer**\n\ndy/dx = 2xcos(x)"
        self.assertEqual(grade(p, {"full_text": wrong, "error": None})["verdict"], "wrong")

    def test_lead_in_restates_problem(self):
        # Smoke run (2026-12-05), T097: a lead-in sentence repeats the problem in inline math, then
        # the answer follows in display math. Only the display math is the answer.
        p = "Factor by grouping: x^3 + 3x^2 + 2x + 6"
        lead = "The factored form of the polynomial \\( x^3 + 3x^2 + 2x + 6 \\) is:\n"
        self.assertEqual(verdict(p, lead + "\\[ (x + 3)(x^2 + 2) \\]"), "correct")
        self.assertEqual(verdict(p, lead + "$$(x + 3)(x^2 + 2)$$"), "correct")
        self.assertEqual(verdict(p, lead + "\\[ (x + 3)(x^2 - 2) \\]"), "wrong")
        self.assertEqual(verdict(p, lead + "\\[ x^3 + 3x^2 + 2x + 6 \\]"), "wrong")
        # Two display blocks are two roots, not a lead-in: both still count
        self.assertEqual(verdict("Solve 2x^2 - 5x - 3 = 0", "\\[ x = 3 \\] or \\[ x = -\\frac{1}{2} \\]"), "correct")

    def test_text_and_failures(self):
        self.assertEqual(verdict("Solve 3(x + 2) = 3x - 7", "There is **no solution**."), "correct")
        self.assertEqual(verdict("Solve 3(x + 2) = 3x - 7", "$x = 0$"), "wrong")
        p = PROBLEMS["Solve 3x - 7 > 11"]
        self.assertEqual(grade(p, {"full_text": "", "error": "HTTP 500"})["verdict"], "error")
        self.assertEqual(grade(p, {"full_text": "Let me think about it.", "error": None})["verdict"], "no_answer")
        offline = "To solve this addition:\n$$347 + 589 = 936$$\n\nTherefore, the answer is $$936$$."
        self.assertEqual(grade(PROBLEMS["347 + 589"], {"full_text": offline, "error": None})["verdict"], "correct")


if __name__ == "__main__":
    unittest.main()
