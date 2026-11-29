#!/usr/bin/env python3
"""
Builds the Tutor Math Solver accuracy test set (trust plan, Phase 2A).

200 original problems written to follow the topics of the OpenStax Prealgebra 2e, Elementary
Algebra 2e, Intermediate Algebra 2e and Calculus Volume 1 textbooks (CC BY 4.0). Problems are
original, not copied. Every expected answer is computed here with SymPy from the problem's own
equation, never typed by hand, so the answer key can't contain a typo.

Each problem records how the app would answer it: "offline" if the prompt matches the app's
bundled worksheets library (assets/data/worksheets.db, answered on the phone without the
server), otherwise "server" (server cache, then the language model).

    python build_set.py                        # writes problems.json
    python build_set.py --worksheets-db PATH   # also marks offline-routed problems
"""
from __future__ import annotations

import argparse
import json
import re
import sqlite3
from pathlib import Path

from sympy import (
    E, Eq, Integer, Interval, Rational, S, diff, exp, factor, integrate, limit, log, oo, pi,
    simplify, solve, sqrt, symbols, sin, cos, expand, nsimplify,
)

x, y, t = symbols("x y t", real=True)
HERE = Path(__file__).resolve().parent

# OpenStax books whose chapter topics the problems follow
PRE = "OpenStax Prealgebra 2e"
ELEM = "OpenStax Elementary Algebra 2e"
INTER = "OpenStax Intermediate Algebra 2e"
CALC = "OpenStax Calculus Volume 1"

PROBLEMS: list[dict] = []


def add(topic, source, prompt, kind, answer, *, tol=None, note=None, units=None):
    """kind: number | set | pair | interval | expr | antiderivative | factored | text"""
    PROBLEMS.append(
        {
            "topic": topic,
            "source": source,
            "prompt": prompt,
            "kind": kind,
            "answer": answer,
            "tol": tol,
            "units": units,
            "note": note,
        }
    )


def roots(expr_or_eq, var=x):
    sol = solve(expr_or_eq, var)
    return sorted(sol, key=lambda v: float(v.evalf()))


def one_root(expr_or_eq, var=x):
    sol = solve(expr_or_eq, var)
    assert len(sol) == 1, (expr_or_eq, sol)
    return sol[0]


# ---------------------------------------------------------------------------------------------
# 1. Arithmetic and order of operations (12)
# ---------------------------------------------------------------------------------------------
T = "Arithmetic & order of operations"
add(T, PRE, "347 + 589", "number", Integer(347 + 589), note="worksheet format")
add(T, PRE, "912 - 478", "number", Integer(912 - 478), note="worksheet format")
add(T, PRE, "36 * 24", "number", Integer(36 * 24), note="worksheet format")
add(T, PRE, "What is 18 + 6 × 3 − 4?", "number", Integer(18 + 6 * 3 - 4))
add(T, PRE, "Evaluate 48 ÷ 6 × 2 + 5", "number", Integer(48 // 6 * 2 + 5))
add(T, PRE, "simplify 3(4 + 2)^2 - 10", "number", Integer(3 * (4 + 2) ** 2 - 10))
add(T, PRE, "What is -7 - (-12) + 3?", "number", Integer(-7 + 12 + 3))
add(T, PRE, "Evaluate (−4)^3 + 2^4", "number", Integer((-4) ** 3 + 2 ** 4))
add(T, PRE, "what is 15% of 240", "number", Rational(15, 100) * 240)
add(T, PRE, "Find the greatest common factor of 84 and 126.", "number", Integer(42))
add(T, PRE, "What is the least common multiple of 12, 18 and 30?", "number", Integer(180))
add(T, PRE, "Round 7.4862 to the nearest hundredth.", "number", Rational(749, 100))

# ---------------------------------------------------------------------------------------------
# 2. Fractions, decimals and percents (18)
# ---------------------------------------------------------------------------------------------
T = "Fractions, decimals & percents"
add(T, PRE, "What is 3/4 + 5/6?", "number", Rational(3, 4) + Rational(5, 6))
add(T, PRE, "Subtract: 7/8 - 1/3", "number", Rational(7, 8) - Rational(1, 3))
add(T, PRE, "Multiply 2/3 by 9/14 and simplify.", "number", Rational(2, 3) * Rational(9, 14))
add(T, PRE, "Divide 5/12 by 10/9", "number", Rational(5, 12) / Rational(10, 9))
add(T, PRE, "What is 2 1/2 + 3 2/3? Give the answer as a mixed number.", "number",
    Rational(5, 2) + Rational(11, 3))
add(T, PRE, "Simplify the fraction 84/126", "number", Rational(84, 126))
add(T, PRE, "Convert 0.375 to a fraction in lowest terms.", "number", Rational(3, 8))
add(T, PRE, "Write 7/20 as a decimal.", "number", Rational(7, 20))
add(T, PRE, "What is 3 3/4 times 1 1/5?", "number", Rational(15, 4) * Rational(6, 5))
add(T, PRE, "What percent of 80 is 28?", "number", Integer(35), units="%")
add(T, PRE, "A shirt costs $40 and is on sale for 25% off. What is the sale price?", "number",
    Integer(30), units="$")
add(T, PRE, "A price went from $50 to $62. What is the percent increase?", "number",
    Integer(24), units="%")
add(T, PRE, "Calculate 4.6 × 0.35", "number", Rational(46, 10) * Rational(35, 100))
add(T, PRE, "What is 12.5 divided by 0.25?", "number", Rational(125, 10) / Rational(25, 100))
add(T, PRE, "Simplify (2/3)^2 + 1/9", "number", Rational(2, 3) ** 2 + Rational(1, 9))
add(T, PRE, "Order from least to greatest: 0.6, 5/8, 3/5, 0.58. Which is the largest?", "number",
    Rational(5, 8))
add(T, PRE, "A recipe needs 3/4 cup of sugar per batch. How much sugar for 5 batches?", "number",
    Rational(15, 4), units="cups")
add(T, PRE, "If 40% of a number is 18, what is the number?", "number", Integer(45))

# ---------------------------------------------------------------------------------------------
# 3. Linear equations (20)
# ---------------------------------------------------------------------------------------------
T = "Linear equations"
add(T, ELEM, "solve for x: 7x - 9 = 40", "number", one_root(Eq(7 * x - 9, 40)), note="worksheet format")
add(T, ELEM, "solve for x: 4x + 13 = -15", "number", one_root(Eq(4 * x + 13, -15)), note="worksheet format")
add(T, ELEM, "Solve 3(x - 4) + 2 = 5x - 6", "number", one_root(Eq(3 * (x - 4) + 2, 5 * x - 6)))
add(T, ELEM, "Solve for x: 2x/3 + 5 = 11", "number", one_root(Eq(Rational(2, 3) * x + 5, 11)))
add(T, ELEM, "5 - 2(x + 1) = 3x + 18", "number", one_root(Eq(5 - 2 * (x + 1), 3 * x + 18)))
add(T, ELEM, "Solve: 0.4x + 1.2 = 0.1x - 0.6", "number",
    one_root(Eq(Rational(4, 10) * x + Rational(12, 10), Rational(1, 10) * x - Rational(6, 10))))
add(T, ELEM, "Solve for y: (y - 3)/4 = (y + 1)/6", "number",
    one_root(Eq((y - 3) / 4, (y + 1) / 6), y))
add(T, ELEM, "Solve 8x - 3(2x - 5) = 4(x + 1)", "number", one_root(Eq(8 * x - 3 * (2 * x - 5), 4 * (x + 1))))
add(T, ELEM, "x/5 - 2 = x/3", "number", one_root(Eq(x / 5 - 2, x / 3)))
add(T, ELEM, "Solve 6x + 4 = 2(3x + 2). How many solutions are there?", "text",
    {"accept": ["infinitely many", "infinite", "all real", "identity", "every real", "any real"]})
add(T, ELEM, "Solve 3(x + 2) = 3x - 7", "text",
    {"accept": ["no solution", "no real solution", "contradiction", "empty set", "∅", "\\emptyset", "\\varnothing"]})
add(T, ELEM, "Solve for x: 12 = -3(x - 2) + x", "number", one_root(Eq(12, -3 * (x - 2) + x)))
add(T, ELEM, "Solve for t: 1.5t - 4 = 0.5t + 3", "number",
    one_root(Eq(Rational(3, 2) * t - 4, Rational(1, 2) * t + 3), t))
add(T, ELEM, "Solve the formula A = (1/2)bh for h when A = 54 and b = 12.", "number", Integer(9))
add(T, ELEM, "Solve for x: |2x - 5| = 9", "set", roots(Eq(2 * x - 5, 9)) + roots(Eq(2 * x - 5, -9)))
add(T, ELEM, "Solve |x + 3| = 7", "set", sorted([Integer(4), Integer(-10)], key=float))
add(T, ELEM, "Solve for C: F = (9/5)C + 32 when F = 95", "number", Integer(35))
add(T, ELEM, "Solve 2(3x - 1) - (x + 4) = 4", "number", one_root(Eq(2 * (3 * x - 1) - (x + 4), 4)))
add(T, ELEM, "Solve for x: 3/(x) = 12", "number", Rational(1, 4))
add(T, ELEM, "Solve 7 - x = 2x + 1", "number", one_root(Eq(7 - x, 2 * x + 1)))

# ---------------------------------------------------------------------------------------------
# 4. Linear inequalities (8)  answer = solution set as an interval
# ---------------------------------------------------------------------------------------------
T = "Linear inequalities"
add(T, ELEM, "Solve 3x - 7 > 11", "interval", Interval.open(6, oo))
add(T, ELEM, "Solve the inequality -2x + 5 ≤ 13", "interval", Interval(-4, oo))
add(T, ELEM, "Solve 4(x - 1) < 2x + 6", "interval", Interval.open(-oo, 5))
add(T, ELEM, "Solve and give the answer in interval notation: x/3 + 2 ≥ 5", "interval", Interval(9, oo))
add(T, ELEM, "Solve -3 < 2x + 1 ≤ 9", "interval", Interval.Lopen(-2, 4))
add(T, ELEM, "Solve 5 - 3x ≥ -10", "interval", Interval(-oo, 5))
add(T, INTER, "Solve |x - 4| < 3", "interval", Interval.open(1, 7))
add(T, ELEM, "Solve 0.5x - 2 < 1.5x + 4", "interval", Interval.open(-6, oo))

# ---------------------------------------------------------------------------------------------
# 5. Systems of linear equations (14)  answer = (x, y)
# ---------------------------------------------------------------------------------------------
T = "Systems of equations"


def system(e1, e2):
    s = solve([e1, e2], [x, y], dict=True)
    assert len(s) == 1, s
    return [s[0][x], s[0][y]]


add(T, ELEM, "solve system: 2x + 3y = 12, 1x - 1y = 1", "pair", system(Eq(2 * x + 3 * y, 12), Eq(x - y, 1)),
    note="worksheet format")
add(T, ELEM, "Solve the system: x + y = 10 and x - y = 4", "pair", system(Eq(x + y, 10), Eq(x - y, 4)))
add(T, ELEM, "Solve: 3x + 2y = 16, 2x - y = 6", "pair", system(Eq(3 * x + 2 * y, 16), Eq(2 * x - y, 6)))
add(T, ELEM, "y = 2x - 3 and y = -x + 9. Find x and y.", "pair", system(Eq(y, 2 * x - 3), Eq(y, -x + 9)))
add(T, ELEM, "Solve by elimination: 4x - 3y = 25 and 2x + 5y = -13", "pair",
    system(Eq(4 * x - 3 * y, 25), Eq(2 * x + 5 * y, -13)))
add(T, ELEM, "Solve by substitution: x = 3y + 2, 2x + y = 18", "pair", system(Eq(x, 3 * y + 2), Eq(2 * x + y, 18)))
add(T, ELEM, "Solve the system 5x + 2y = 1 and 3x - 4y = 24", "pair", system(Eq(5 * x + 2 * y, 1), Eq(3 * x - 4 * y, 24)))
add(T, ELEM, "x/2 + y/3 = 4 and x - y = 3", "pair", system(Eq(x / 2 + y / 3, 4), Eq(x - y, 3)))
add(T, ELEM, "Solve the system 2x + 4y = 8 and x + 2y = 3. How many solutions?", "text",
    {"accept": ["no solution", "inconsistent", "parallel", "empty set", "∅", "\\emptyset"]})
add(T, ELEM, "Solve 0.2x + 0.5y = 3.1 and x + y = 11", "pair",
    system(Eq(Rational(2, 10) * x + Rational(5, 10) * y, Rational(31, 10)), Eq(x + y, 11)))
add(T, ELEM, "Find the intersection of the lines 3x - y = 7 and x + 2y = 7", "pair",
    system(Eq(3 * x - y, 7), Eq(x + 2 * y, 7)))
add(T, ELEM, "Solve: 6x - 5y = -4 and 4x + 3y = 26", "pair", system(Eq(6 * x - 5 * y, -4), Eq(4 * x + 3 * y, 26)))
add(T, ELEM, "Tickets cost $5 for kids and $9 for adults. 40 tickets sold for $276. How many adult tickets were sold?",
    "number", system(Eq(x + y, 40), Eq(5 * x + 9 * y, 276))[1])
add(T, ELEM, "Two numbers add to 52 and differ by 18. What is the larger number?", "number", Integer(35))

# ---------------------------------------------------------------------------------------------
# 6. Exponents and radicals (14)
# ---------------------------------------------------------------------------------------------
T = "Exponents & radicals"
add(T, ELEM, "Simplify √72", "number", sqrt(72))
add(T, ELEM, "Simplify sqrt(50) + sqrt(18)", "number", sqrt(50) + sqrt(18))
add(T, ELEM, "Evaluate 27^(2/3)", "number", Integer(27) ** Rational(2, 3))
add(T, ELEM, "What is 2^-3?", "number", Rational(1, 8))
add(T, ELEM, "Simplify (x^3)^4 · x^2", "expr", (x ** 3) ** 4 * x ** 2)
add(T, ELEM, "Simplify (6x^5)/(2x^2)", "expr", 3 * x ** 3)
add(T, ELEM, "Rationalize the denominator: 6/√3", "number", 6 / sqrt(3))
add(T, ELEM, "Evaluate 16^(-1/2)", "number", Rational(1, 4))
add(T, ELEM, "Simplify (2√3)(5√6)", "number", 2 * sqrt(3) * 5 * sqrt(6))
add(T, INTER, "Solve √(x + 7) = 5", "number", Integer(18))
add(T, INTER, "Solve √(2x - 1) = x - 2", "set", [Integer(5)], note="x = 1 is extraneous")
add(T, ELEM, "Write 0.00042 in scientific notation and give the exponent of 10.", "number", Integer(-4))
add(T, ELEM, "Simplify (3x^2 y)^3", "expr", 27 * x ** 6 * y ** 3)
add(T, ELEM, "Evaluate ∛(-125)", "number", Integer(-5))

# ---------------------------------------------------------------------------------------------
# 7. Polynomials: expand and factor (12)
# ---------------------------------------------------------------------------------------------
T = "Polynomials"
add(T, ELEM, "Expand (x + 5)(x - 3)", "expr", expand((x + 5) * (x - 3)))
add(T, ELEM, "Multiply (2x - 1)^2", "expr", expand((2 * x - 1) ** 2))
add(T, ELEM, "Factor x^2 + 7x + 12", "factored", factor(x ** 2 + 7 * x + 12))
add(T, ELEM, "Factor completely: 2x^2 - 8", "factored", factor(2 * x ** 2 - 8))
add(T, ELEM, "Factor 6x^2 + x - 2", "factored", factor(6 * x ** 2 + x - 2))
add(T, ELEM, "Factor x^3 - 27", "factored", factor(x ** 3 - 27))
add(T, ELEM, "Factor out the GCF: 12x^3 - 18x^2 + 6x", "factored", factor(12 * x ** 3 - 18 * x ** 2 + 6 * x))
add(T, ELEM, "Simplify (3x^2 - 2x + 5) - (x^2 + 4x - 1)", "expr", 2 * x ** 2 - 6 * x + 6)
add(T, ELEM, "Factor x^2 - 10x + 25", "factored", factor(x ** 2 - 10 * x + 25))
add(T, INTER, "Divide (x^2 + 5x + 6) by (x + 2)", "expr", x + 3)
add(T, ELEM, "Factor by grouping: x^3 + 3x^2 + 2x + 6", "factored", factor(x ** 3 + 3 * x ** 2 + 2 * x + 6))
add(T, ELEM, "Expand (x + 2)^3", "expr", expand((x + 2) ** 3))

# ---------------------------------------------------------------------------------------------
# 8. Quadratic equations (16)  answer = set of real roots
# ---------------------------------------------------------------------------------------------
T = "Quadratic equations"
add(T, ELEM, "solve for x: x^2 - 7x + 12 = 0", "set", roots(x ** 2 - 7 * x + 12), note="worksheet format")
add(T, ELEM, "solve for x: x^2 + 3x - 10 = 0", "set", roots(x ** 2 + 3 * x - 10), note="worksheet format")
add(T, ELEM, "Solve 2x^2 - 5x - 3 = 0", "set", roots(2 * x ** 2 - 5 * x - 3))
add(T, ELEM, "Solve x^2 = 49", "set", roots(x ** 2 - 49))
add(T, ELEM, "Solve using the quadratic formula: x^2 + 4x - 1 = 0", "set", roots(x ** 2 + 4 * x - 1))
add(T, ELEM, "Solve 3x^2 + 6x = 0", "set", roots(3 * x ** 2 + 6 * x))
add(T, ELEM, "Solve (x - 4)^2 = 25", "set", roots((x - 4) ** 2 - 25))
add(T, ELEM, "Solve 4x^2 - 9 = 0", "set", roots(4 * x ** 2 - 9))
add(T, ELEM, "Solve x^2 - 6x + 9 = 0", "set", roots(x ** 2 - 6 * x + 9))
add(T, ELEM, "Find the real solutions of x^2 + 2x + 5 = 0", "text",
    {"accept": ["no real solution", "no real roots", "no real-number solution", "complex", "-1 + 2i", "-1+2i", "−1 ± 2i", "-1 \\pm 2i", "-1 \\pm 2 i"]})
add(T, ELEM, "Solve 5x^2 + 2x - 7 = 0", "set", roots(5 * x ** 2 + 2 * x - 7))
add(T, ELEM, "Solve x(x - 3) = 18", "set", roots(x * (x - 3) - 18))
add(T, INTER, "Solve by completing the square: x^2 - 8x + 3 = 0", "set", roots(x ** 2 - 8 * x + 3))
add(T, INTER, "Solve x^4 - 13x^2 + 36 = 0", "set", roots(x ** 4 - 13 * x ** 2 + 36))
add(T, ELEM, "What is the vertex of y = x^2 - 6x + 5? Give the x-coordinate.", "number", Integer(3))
add(T, ELEM, "How many real solutions does 3x^2 - 2x + 4 = 0 have?", "number", Integer(0))

# ---------------------------------------------------------------------------------------------
# 9. Rational equations and expressions (6)
# ---------------------------------------------------------------------------------------------
T = "Rational equations"
add(T, INTER, "Solve 3/x + 1/2 = 2", "number", one_root(Eq(3 / x + Rational(1, 2), 2)))
add(T, INTER, "Solve (x + 1)/(x - 2) = 4", "number", one_root(Eq((x + 1) / (x - 2), 4)))
add(T, INTER, "Solve x/(x - 3) = 3/(x - 3) + 2", "text",
    {"accept": ["no solution", "extraneous", "empty set", "∅", "\\emptyset", "\\varnothing"]},
    note="x = 3 is excluded")
add(T, INTER, "Simplify (x^2 - 9)/(x^2 + 6x + 9)", "expr", (x - 3) / (x + 3))
add(T, INTER, "Solve 1/x + 1/(2x) = 1/4", "number", one_root(Eq(1 / x + 1 / (2 * x), Rational(1, 4))))
add(T, INTER, "Add and simplify: 2/(x + 1) + 3/(x - 1)", "expr", simplify(2 / (x + 1) + 3 / (x - 1)))

# ---------------------------------------------------------------------------------------------
# 10. Exponentials and logarithms (10)
# ---------------------------------------------------------------------------------------------
T = "Exponents & logarithms"
add(T, INTER, "evaluate log2(32)", "number", Integer(5), note="worksheet-like")
add(T, INTER, "Solve 2^x = 64", "number", Integer(6))
add(T, INTER, "Solve 3^(x + 1) = 81", "number", Integer(3))
add(T, INTER, "Evaluate log base 3 of 1/9", "number", Integer(-2))
add(T, INTER, "Solve log(x) + log(x - 3) = 1 (log base 10)", "number", Integer(5), note="x = -2 is extraneous")
add(T, INTER, "Solve e^(2x) = 7. Give the exact answer.", "number", log(7) / 2)
add(T, INTER, "Expand ln(x^3 y) using log properties. What is the coefficient of ln(x)?", "number", Integer(3))
add(T, INTER, "Solve 5^(2x - 1) = 125", "number", Integer(2))
add(T, INTER, "Evaluate ln(e^4)", "number", Integer(4))
add(T, INTER, "Solve log_2(x + 6) = 4", "number", Integer(10))

# ---------------------------------------------------------------------------------------------
# 11. Functions and lines (12)
# ---------------------------------------------------------------------------------------------
T = "Functions & lines"
add(T, ELEM, "If f(x) = 3x^2 - 2x + 1, find f(-2).", "number", Integer(3 * 4 + 4 + 1))
add(T, ELEM, "Find the slope of the line through (2, 5) and (6, -3).", "number", Rational(-8, 4))
add(T, ELEM, "Write the equation of the line with slope 3 through (1, 4) in slope-intercept form.", "expr",
    3 * x + 1, note="answer is the right-hand side y = ...")
add(T, ELEM, "What is the y-intercept of 4x - 2y = 10?", "number", Integer(-5))
add(T, ELEM, "Find the slope of a line perpendicular to y = (2/3)x + 4.", "number", Rational(-3, 2))
add(T, INTER, "If f(x) = 2x + 3 and g(x) = x^2, find f(g(3)).", "number", Integer(21))
add(T, INTER, "Find the inverse of f(x) = (x - 5)/2. Give f^-1(x).", "expr", 2 * x + 5)
add(T, INTER, "What is the domain of f(x) = √(x - 4)? Give it in interval notation.", "interval", Interval(4, oo))
add(T, ELEM, "Find the x-intercept of y = -2x + 8.", "number", Integer(4))
add(T, ELEM, "Line through (0, -2) and (3, 4): find its equation in the form y = mx + b.", "expr", 2 * x - 2)
add(T, INTER, "f(x) = x^2 - 4x. Find f(a + 1) - f(a) when a = 2.", "number", Integer((3 ** 2 - 12) - (4 - 8)))
add(T, ELEM, "What is the distance between (1, 2) and (4, 6)?", "number", Integer(5))

# ---------------------------------------------------------------------------------------------
# 12. Geometry (20)
# ---------------------------------------------------------------------------------------------
T = "Geometry"
add(T, PRE, "Find the area of a rectangle 12 cm long and 7.5 cm wide.", "number", Integer(90), units="cm^2")
add(T, PRE, "What is the area of a triangle with base 14 and height 9?", "number", Integer(63))
add(T, PRE, "Find the circumference of a circle with radius 6. Leave the answer in terms of pi.", "number", 12 * pi)
add(T, PRE, "Area of a circle with diameter 10 (use exact value with π).", "number", 25 * pi)
add(T, ELEM, "A right triangle has legs 9 and 12. How long is the hypotenuse?", "number", Integer(15))
add(T, ELEM, "A right triangle has hypotenuse 13 and one leg 5. Find the other leg.", "number", Integer(12))
add(T, PRE, "Find the volume of a box 4 ft by 3 ft by 2.5 ft.", "number", Integer(30), units="ft^3")
add(T, PRE, "Volume of a cylinder with radius 3 and height 10, exact answer.", "number", 90 * pi)
add(T, PRE, "Two angles are supplementary. One is 47°. What is the other?", "number", Integer(133), units="°")
add(T, PRE, "In a triangle two angles are 38° and 71°. Find the third angle.", "number", Integer(71), units="°")
add(T, PRE, "What is the perimeter of a square with area 64 square inches?", "number", Integer(32), units="in")
add(T, PRE, "Find the area of a trapezoid with bases 8 and 14 and height 5.", "number", Integer(55))
add(T, INTER, "Volume of a sphere with radius 3, in terms of pi.", "number", 36 * pi)
add(T, PRE, "Each interior angle of a regular hexagon measures how many degrees?", "number", Integer(120), units="°")
add(T, PRE, "The sum of the interior angles of a pentagon is how many degrees?", "number", Integer(540), units="°")
add(T, ELEM, "A 20 ft ladder leans against a wall with its base 12 ft from the wall. How high up the wall does it reach?",
    "number", Integer(16), units="ft")
add(T, PRE, "Surface area of a cube with side 5 cm.", "number", Integer(150), units="cm^2")
add(T, PRE, "A rectangle's length is 3 more than its width and its perimeter is 46. What is the width?", "number", Integer(10))
add(T, INTER, "What is the midpoint of the segment from (-2, 7) to (6, -1)? Give the x-coordinate.", "number", Integer(2))
add(T, INTER, "Find the area of a circle with circumference 18π.", "number", 81 * pi)

# ---------------------------------------------------------------------------------------------
# 13. Word problems (20)
# ---------------------------------------------------------------------------------------------
T = "Word problems"
add(T, ELEM, "A phone plan costs $25 a month plus $0.10 per text. Last month the bill was $41.50. How many texts were sent?",
    "number", one_root(Eq(25 + Rational(1, 10) * x, Rational(83, 2))))
add(T, ELEM, "A train travels 270 miles in 4.5 hours. What is its average speed in miles per hour?", "number",
    Integer(60), units="mph")
add(T, ELEM, "Maria is 4 years older than twice her brother's age. Their ages add up to 31. How old is Maria?", "number",
    Integer(22))
add(T, ELEM, "Two cars leave the same town in opposite directions at 55 mph and 65 mph. After how many hours are they 300 miles apart?",
    "number", Rational(5, 2), units="hours")
add(T, PRE, "You invest $2,000 at 4% simple interest per year. How much interest do you earn in 3 years?", "number",
    Integer(240), units="$")
add(T, INTER, "$1,000 is invested at 5% interest compounded annually. How much is in the account after 2 years?",
    "number", Rational(110250, 100), units="$", tol=0.01)
add(T, ELEM, "The sum of three consecutive integers is 72. What is the largest?", "number", Integer(25))
add(T, ELEM, "A store marks up a $60 jacket by 35%. What is the selling price?", "number", Integer(81), units="$")
add(T, ELEM, "Pipe A fills a tank in 6 hours and pipe B in 3 hours. How many hours to fill it with both open?",
    "number", Integer(2), units="hours")
add(T, ELEM, "How many liters of a 20% acid solution must be mixed with 10 liters of a 50% solution to get a 30% solution?",
    "number", one_root(Eq(Rational(2, 10) * x + 5, Rational(3, 10) * (x + 10))), units="liters")
add(T, PRE, "A map scale is 1 inch = 25 miles. Two cities are 3.2 inches apart on the map. How far apart are they?",
    "number", Integer(80), units="miles")
add(T, PRE, "If 5 notebooks cost $8.75, how much do 12 notebooks cost?", "number", Rational(21), units="$")
add(T, ELEM, "A rectangle's area is 96 and its length is 4 more than its width. Find the width.", "number", Integer(8))
add(T, INTER, "A ball is thrown up; its height is h = -16t^2 + 64t. After how many seconds does it hit the ground?",
    "number", Integer(4), units="seconds")
add(T, PRE, "A class has 12 boys and 18 girls. What fraction of the class are girls, in lowest terms?", "number",
    Rational(3, 5))
add(T, ELEM, "Jenna has $3.40 in dimes and quarters, 19 coins in all. How many quarters does she have?", "number",
    system(Eq(x + y, 19), Eq(10 * x + 25 * y, 340))[1])
add(T, PRE, "A car uses 12 gallons to drive 342 miles. How many miles per gallon does it get?", "number",
    Rational(342, 12), units="mpg")
add(T, ELEM, "Working alone, Sam paints a room in 5 hours. With Alex they take 3 hours. How long would Alex take alone?",
    "number", Rational(15, 2), units="hours")
add(T, INTER, "A population of 500 bacteria doubles every 3 hours. How many are there after 12 hours?", "number",
    Integer(8000))
add(T, PRE, "The average of 82, 90, 75 and x is 85. What is x?", "number", Integer(93))

# ---------------------------------------------------------------------------------------------
# 14. Calculus (18)
# ---------------------------------------------------------------------------------------------
T = "Calculus"
add(T, CALC, "derivative of 6x^3", "expr", diff(6 * x ** 3, x), note="worksheet format")
add(T, CALC, "Find the derivative of f(x) = 4x^3 - 5x^2 + 7x - 2", "expr", diff(4 * x ** 3 - 5 * x ** 2 + 7 * x - 2, x))
add(T, CALC, "Differentiate y = x^2 sin(x)", "expr", diff(x ** 2 * sin(x), x))
add(T, CALC, "What is d/dx of e^(3x)?", "expr", diff(exp(3 * x), x))
add(T, CALC, "Find dy/dx if y = ln(x^2 + 1)", "expr", diff(log(x ** 2 + 1), x))
add(T, CALC, "Derivative of (2x + 1)^5", "expr", diff((2 * x + 1) ** 5, x))
add(T, CALC, "Differentiate f(x) = (x^2 + 1)/(x - 1)", "expr", diff((x ** 2 + 1) / (x - 1), x))
add(T, CALC, "Find the slope of the tangent line to y = x^3 at x = 2.", "number", Integer(12))
add(T, CALC, "integral of 8x^3", "antiderivative", integrate(8 * x ** 3, x), note="worksheet format")
add(T, CALC, "Find the indefinite integral of 3x^2 + 4x - 5", "antiderivative", integrate(3 * x ** 2 + 4 * x - 5, x))
add(T, CALC, "Integrate cos(x) + 1/x", "antiderivative", integrate(cos(x) + 1 / x, x))
add(T, CALC, "Evaluate the definite integral of 2x from 1 to 4.", "number", integrate(2 * x, (x, 1, 4)))
add(T, CALC, "Compute ∫ from 0 to π of sin(x) dx", "number", integrate(sin(x), (x, 0, pi)))
add(T, CALC, "Find ∫ e^(2x) dx", "antiderivative", integrate(exp(2 * x), x))
add(T, CALC, "Find the limit as x approaches 3 of (x^2 - 9)/(x - 3)", "number", limit((x ** 2 - 9) / (x - 3), x, 3))
add(T, CALC, "lim x→0 of sin(5x)/x", "number", limit(sin(5 * x) / x, x, 0))
add(T, CALC, "Find the limit as x goes to infinity of (3x^2 + 1)/(2x^2 - x)", "number",
    limit((3 * x ** 2 + 1) / (2 * x ** 2 - x), x, oo))
add(T, CALC, "Find the x-value where f(x) = x^2 - 8x + 1 has a minimum.", "number", Integer(4))


# ---------------------------------------------------------------------------------------------
# Serialisation and routing
# ---------------------------------------------------------------------------------------------
def to_json_answer(kind, ans):
    if kind == "text":
        return ans
    if kind == "interval":
        return {"sympy": str(ans)}
    if kind in ("set", "pair"):
        return {"sympy": [str(v) for v in ans], "decimal": [float(v.evalf()) for v in ans]}
    if kind in ("expr", "antiderivative", "factored"):
        return {"sympy": str(ans)}
    return {"sympy": str(ans), "decimal": float(S(ans).evalf())}


def normalize_problem_key(text: str) -> str:
    """Port of TutorState.normalizeProblemKey in the Tutor app (lib/core/state/tutor_state.dart)."""
    s = text.replace("²", "^2").replace("³", "^3").lower()
    s = re.sub("[×✕✖]", "*", s).replace("÷", "/")
    s = re.sub("[−–—]", "-", s)
    s = re.sub(r"\s+", "", s)
    s = re.sub(r"[?.!]+$", "", s)
    s = re.sub(r"=+$", "", s)
    return s


def worksheet_index(db_path: Path) -> dict[str, int]:
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    rows = con.execute("SELECT id, question FROM worksheets WHERE lower(persona) = 'standard'").fetchall()
    con.close()
    return {normalize_problem_key(q): i for i, q in rows}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--worksheets-db", type=Path, help="the app's assets/data/worksheets.db")
    ap.add_argument("--out", type=Path, default=HERE / "problems.json")
    args = ap.parse_args()

    assert len(PROBLEMS) == 200, f"expected 200 problems, have {len(PROBLEMS)}"
    prompts = [p["prompt"] for p in PROBLEMS]
    assert len(set(prompts)) == len(prompts), "duplicate prompt"

    index = worksheet_index(args.worksheets_db) if args.worksheets_db else None
    out = []
    for i, p in enumerate(PROBLEMS, 1):
        route = None
        if index is not None:
            route = "offline" if normalize_problem_key(p["prompt"]) in index else "server"
        out.append(
            {
                "id": f"T{i:03d}",
                "topic": p["topic"],
                "source": p["source"],
                "prompt": p["prompt"],
                "kind": p["kind"],
                "answer": to_json_answer(p["kind"], p["answer"]),
                "tol": p["tol"],
                "units": p["units"],
                "route": route,
                "note": p["note"],
            }
        )

    meta = {
        "name": "Tutor Math Solver accuracy set",
        "version": 1,
        "count": len(out),
        "license_note": "Original problems following OpenStax (CC BY 4.0) chapter topics; answers computed with SymPy.",
        "routing_checked_against": "the app's assets/data/worksheets.db" if args.worksheets_db else None,
    }
    args.out.write_text(json.dumps({"meta": meta, "problems": out}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    by_topic: dict[str, int] = {}
    for p in out:
        by_topic[p["topic"]] = by_topic.get(p["topic"], 0) + 1
    print(f"Wrote {len(out)} problems to {args.out}")
    for k, v in by_topic.items():
        print(f"  {v:3d}  {k}")
    if index is not None:
        offline = [p["id"] for p in out if p["route"] == "offline"]
        print(f"  routed offline (worksheets library): {len(offline)} -> {', '.join(offline)}")


if __name__ == "__main__":
    main()
