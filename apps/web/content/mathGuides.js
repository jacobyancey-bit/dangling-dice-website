/**
 * Step-by-step math guides (trust plan, Phase 4: "SEO problem-type pages that funnel to the app").
 * Each guide becomes a static page at /math/<slug> via `node scripts/build-math-pages.js`.
 *
 * Every worked example carries a `check` that recomputes its answer; apps/api/tests/mathGuides.test.js runs
 * them, so a typo in an example fails the tests. `tested` quotes evals/tutor-accuracy/RESULTS.md (the run
 * marked "the figure to publish", currently run 5, 2026-12-02, typed problems). Update both together after a new run.
 */

export const RESULTS_URL = 'https://github.com/jacobyancey-bit/dangling-dice-website/blob/main/evals/tutor-accuracy/RESULTS.md';
export const TEST_DATE = '2026-12-02';

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
// Central-difference derivative, for checking derivative examples numerically
const dNum = (f, x, h = 1e-5) => (f(x + h) - f(x - h)) / (2 * h);
const derivOk = (f, fp) => [-1.7, 0.4, 2.3, 3.1].every((x) => near(dNum(f, x), fp(x), 1e-4 * Math.max(1, Math.abs(fp(x)))));
const sameExpr = (f, g) => [-2.5, -1, 0.5, 1.5, 3, 4.25].every((x) => near(f(x), g(x), 1e-9 * Math.max(1, Math.abs(f(x)))));

export const MATH_GUIDES = [
  {
    slug: 'linear-equations',
    title: 'How to solve linear equations',
    short: 'Linear equations',
    description: 'Solve linear equations step by step: undo operations in reverse order, clear brackets and fractions, and check your answer. Worked examples included.',
    lead: 'A linear equation has the variable only to the first power, like 3x + 7 = 22. You solve it by doing the same thing to both sides until the variable is on its own.',
    method: [
      'Clear brackets by multiplying out (distributing).',
      'Clear fractions by multiplying every term by the lowest common denominator.',
      'Move all the variable terms to one side and the numbers to the other.',
      'Divide both sides by the number in front of the variable.',
      'Check: put your answer back into the original equation.',
    ],
    examples: [
      {
        problem: '3x + 7 = 22',
        steps: ['Subtract 7 from both sides: 3x = 15.', 'Divide both sides by 3: x = 5.', 'Check: 3(5) + 7 = 22. ✓'],
        answer: 'x = 5',
        check: () => 3 * 5 + 7 === 22,
      },
      {
        problem: '5(x − 2) = 3x + 4',
        steps: ['Multiply out the bracket: 5x − 10 = 3x + 4.', 'Subtract 3x from both sides: 2x − 10 = 4.', 'Add 10 to both sides: 2x = 14.', 'Divide by 2: x = 7.', 'Check: 5(7 − 2) = 25 and 3(7) + 4 = 25. ✓'],
        answer: 'x = 7',
        check: () => 5 * (7 - 2) === 3 * 7 + 4,
      },
      {
        problem: 'x/3 + 2 = x/2',
        steps: ['The lowest common denominator of 3 and 2 is 6. Multiply every term by 6: 2x + 12 = 3x.', 'Subtract 2x from both sides: 12 = x.', 'Check: 12/3 + 2 = 6 and 12/2 = 6. ✓'],
        answer: 'x = 12',
        check: () => near(12 / 3 + 2, 12 / 2),
      },
    ],
    mistakes: [
      'Multiplying only the first term inside a bracket: 5(x − 2) is 5x − 10, not 5x − 2.',
      'Forgetting to multiply every term, including whole numbers, when clearing fractions.',
      'Changing a sign when moving a term but not the operation: subtract 3x from both sides rather than "moving" it.',
    ],
    tested: { topic: 'Linear equations', correct: 20, total: 20 },
    testedNote: null,
  },
  {
    slug: 'quadratic-equations',
    title: 'How to solve quadratic equations',
    short: 'Quadratic equations',
    description: 'Solve quadratic equations by factoring or with the quadratic formula, and use the discriminant to tell how many real solutions there are. Worked examples included.',
    lead: 'A quadratic equation has an x² term, like x² − 5x + 6 = 0. It can have two real solutions, one, or none, and there are two main ways to find them.',
    method: [
      'Rearrange so one side is 0: ax² + bx + c = 0.',
      'Try factoring: find two numbers that multiply to ac and add to b.',
      'If it won’t factor neatly, use the quadratic formula: x = (−b ± √(b² − 4ac)) / 2a.',
      'Use the discriminant b² − 4ac: greater than 0 means two real solutions, equal to 0 means one, less than 0 means none.',
      'Check each solution in the original equation.',
    ],
    examples: [
      {
        problem: 'x² − 5x + 6 = 0 (by factoring)',
        steps: ['Find two numbers that multiply to 6 and add to −5: −2 and −3.', 'Factor: (x − 2)(x − 3) = 0.', 'Set each factor to 0: x − 2 = 0 or x − 3 = 0.'],
        answer: 'x = 2 or x = 3',
        check: () => [2, 3].every((x) => x * x - 5 * x + 6 === 0),
      },
      {
        problem: '2x² + 3x − 2 = 0 (quadratic formula)',
        steps: ['Here a = 2, b = 3, c = −2.', 'Discriminant: b² − 4ac = 9 − 4(2)(−2) = 9 + 16 = 25.', 'x = (−3 ± √25) / (2 × 2) = (−3 ± 5) / 4.', 'So x = 2/4 = 1/2, or x = −8/4 = −2.'],
        answer: 'x = 1/2 or x = −2',
        check: () => [0.5, -2].every((x) => near(2 * x * x + 3 * x - 2, 0)),
      },
      {
        problem: 'x² + 2x + 5 = 0',
        steps: ['Here a = 1, b = 2, c = 5.', 'Discriminant: 2² − 4(1)(5) = 4 − 20 = −16.', 'The discriminant is negative, so there are no real solutions. (The complex solutions are x = −1 ± 2i.)'],
        answer: 'No real solutions',
        check: () => 2 * 2 - 4 * 1 * 5 < 0,
      },
    ],
    mistakes: [
      'Not moving everything to one side first: x² = 5x − 6 must become x² − 5x + 6 = 0 before you factor.',
      'Dividing both sides by x, which throws away the solution x = 0.',
      'Using 2 instead of 2a under the whole numerator in the quadratic formula.',
    ],
    tested: { topic: 'Quadratic equations', correct: 16, total: 16 },
    testedNote: null,
  },
  {
    slug: 'systems-of-equations',
    title: 'How to solve systems of equations',
    short: 'Systems of equations',
    description: 'Solve a system of two linear equations by elimination or substitution, and spot systems with no solution or infinitely many. Worked examples included.',
    lead: 'A system of equations is two (or more) equations that must be true at the same time, like x + y = 10 and x − y = 4. The solution is the point where their lines cross.',
    method: [
      'Elimination: add or subtract the equations (after scaling one if needed) so one variable cancels.',
      'Substitution: rearrange one equation for a variable, then put that expression into the other equation.',
      'Solve for the remaining variable, then put it back in to find the other one.',
      'Write the answer as an ordered pair (x, y), with x first.',
      'If the variables cancel and you get something false (like 0 = 2), there is no solution; if you get something always true (like 0 = 0), there are infinitely many.',
    ],
    examples: [
      {
        problem: 'x + y = 10 and x − y = 4 (elimination)',
        steps: ['Add the two equations; y cancels: 2x = 14, so x = 7.', 'Put x = 7 into x + y = 10: y = 3.', 'Check: 7 + 3 = 10 and 7 − 3 = 4. ✓'],
        answer: '(7, 3)',
        check: () => 7 + 3 === 10 && 7 - 3 === 4,
      },
      {
        problem: 'y = 2x − 3 and y = −x + 9 (substitution)',
        steps: ['Both equal y, so set them equal: 2x − 3 = −x + 9.', 'Add x and 3 to both sides: 3x = 12, so x = 4.', 'Put x = 4 into y = 2x − 3: y = 5.'],
        answer: '(4, 5)',
        check: () => 2 * 4 - 3 === 5 && -4 + 9 === 5,
      },
      {
        problem: '2x + 4y = 8 and x + 2y = 3',
        steps: ['Multiply the second equation by 2: 2x + 4y = 6.', 'Subtract it from the first: 0 = 2, which is false.', 'The lines are parallel and never cross.'],
        answer: 'No solution',
        check: () => 2 * 3 !== 8 && 2 / 1 === 4 / 2,
      },
    ],
    mistakes: [
      'Swapping x and y in the final answer. (7, 3) and (3, 7) are different points.',
      'Multiplying only one side of an equation when scaling it for elimination.',
      'Stopping after finding one variable.',
    ],
    tested: { topic: 'Systems of equations', correct: 14, total: 14 },
    testedNote: 'In an earlier run it missed the first example on this page by answering (3, 7), with x and y swapped, so check the order of an ordered pair.',
  },
  {
    slug: 'factoring-polynomials',
    title: 'How to factor polynomials',
    short: 'Factoring polynomials',
    description: 'Factor polynomials step by step: take out the greatest common factor, factor trinomials with the ac method, and use special patterns like difference of squares and cubes.',
    lead: 'Factoring writes a polynomial as a product, like x² + 7x + 12 = (x + 3)(x + 4). It is the reverse of multiplying out brackets, and you can always check it by multiplying back.',
    method: [
      'Take out the greatest common factor (GCF) first.',
      'For x² + bx + c, find two numbers that multiply to c and add to b.',
      'For ax² + bx + c, use the ac method: find two numbers that multiply to ac and add to b, split the middle term, and factor by grouping.',
      'Look for patterns: a² − b² = (a − b)(a + b) and a³ − b³ = (a − b)(a² + ab + b²).',
      'Check by multiplying your factors back out.',
    ],
    examples: [
      {
        problem: 'Factor x² + 7x + 12',
        steps: ['Find two numbers that multiply to 12 and add to 7: 3 and 4.', 'Write the factors: (x + 3)(x + 4).', 'Check: (x + 3)(x + 4) = x² + 4x + 3x + 12 = x² + 7x + 12. ✓'],
        answer: '(x + 3)(x + 4)',
        check: () => sameExpr((x) => x * x + 7 * x + 12, (x) => (x + 3) * (x + 4)),
      },
      {
        problem: 'Factor 6x² + x − 2',
        steps: ['ac = 6 × (−2) = −12. Find two numbers that multiply to −12 and add to 1: 4 and −3.', 'Split the middle term: 6x² + 4x − 3x − 2.', 'Group: 2x(3x + 2) − 1(3x + 2).', 'Take out the common bracket: (2x − 1)(3x + 2).', 'Check: (2x − 1)(3x + 2) = 6x² + 4x − 3x − 2 = 6x² + x − 2. ✓'],
        answer: '(2x − 1)(3x + 2)',
        check: () => sameExpr((x) => 6 * x * x + x - 2, (x) => (2 * x - 1) * (3 * x + 2)),
      },
      {
        problem: 'Factor completely: 2x² − 8',
        steps: ['Take out the GCF, 2: 2(x² − 4).', 'x² − 4 is a difference of squares: (x − 2)(x + 2).'],
        answer: '2(x − 2)(x + 2)',
        check: () => sameExpr((x) => 2 * x * x - 8, (x) => 2 * (x - 2) * (x + 2)),
      },
      {
        problem: 'Factor x³ − 27',
        steps: ['27 = 3³, so this is a difference of cubes with a = x and b = 3.', 'Use a³ − b³ = (a − b)(a² + ab + b²).'],
        answer: '(x − 3)(x² + 3x + 9)',
        check: () => sameExpr((x) => x ** 3 - 27, (x) => (x - 3) * (x * x + 3 * x + 9)),
      },
    ],
    mistakes: [
      'Sign slips in the ac method: (3x − 2)(2x + 1) multiplies to 6x² − x − 2, not 6x² + x − 2.',
      'Stopping too early: 2(x² − 4) still has a difference of squares inside.',
      'Trying to factor a sum of squares like x² + 4. It doesn’t factor over the real numbers.',
    ],
    tested: { topic: 'Polynomials', correct: 11, total: 12 },
    testedNote: 'The one miss was x² − 10x + 25: it worked out (x − 5)² correctly but lost a bracket in the final answer. In earlier runs it sometimes made the sign slip above on the second example, so factoring is still the Tutor’s weakest area. Multiply its factors back out to check.',
  },
  {
    slug: 'derivatives',
    title: 'How to find derivatives',
    short: 'Derivatives',
    description: 'Find derivatives step by step with the power, product, quotient and chain rules. Worked examples with every step shown.',
    lead: 'A derivative gives the rate of change, or the slope, of a function at each point. Most problems come down to four rules applied one at a time.',
    method: [
      'Power rule: the derivative of xⁿ is nxⁿ⁻¹. Constants have derivative 0.',
      'Product rule: (uv)′ = u′v + uv′.',
      'Quotient rule: (u/v)′ = (u′v − uv′) / v².',
      'Chain rule: for f(g(x)), the derivative is f′(g(x)) · g′(x). Differentiate the outside, keep the inside, then multiply by the derivative of the inside.',
      'Simplify at the end, and differentiate term by term when a function is a sum.',
    ],
    examples: [
      {
        problem: 'f(x) = 4x³ − 5x² + 7x − 2',
        steps: ['Use the power rule on each term: 4 · 3x² − 5 · 2x + 7 − 0.'],
        answer: 'f′(x) = 12x² − 10x + 7',
        check: () => derivOk((x) => 4 * x ** 3 - 5 * x ** 2 + 7 * x - 2, (x) => 12 * x ** 2 - 10 * x + 7),
      },
      {
        problem: 'y = x² sin x (product rule)',
        steps: ['Let u = x² and v = sin x, so u′ = 2x and v′ = cos x.', 'y′ = u′v + uv′ = 2x sin x + x² cos x.'],
        answer: 'y′ = 2x sin x + x² cos x',
        check: () => derivOk((x) => x * x * Math.sin(x), (x) => 2 * x * Math.sin(x) + x * x * Math.cos(x)),
      },
      {
        problem: 'y = (2x + 1)⁵ (chain rule)',
        steps: ['Outside: ( )⁵ has derivative 5( )⁴. Inside: 2x + 1 has derivative 2.', 'y′ = 5(2x + 1)⁴ · 2.'],
        answer: 'y′ = 10(2x + 1)⁴',
        check: () => derivOk((x) => (2 * x + 1) ** 5, (x) => 10 * (2 * x + 1) ** 4),
      },
      {
        problem: 'f(x) = (x² + 1) / (x − 1) (quotient rule)',
        steps: ['Let u = x² + 1 and v = x − 1, so u′ = 2x and v′ = 1.', 'f′(x) = (2x(x − 1) − (x² + 1) · 1) / (x − 1)².', 'Simplify the top: 2x² − 2x − x² − 1 = x² − 2x − 1.'],
        answer: 'f′(x) = (x² − 2x − 1) / (x − 1)²',
        check: () => derivOk((x) => (x * x + 1) / (x - 1), (x) => (x * x - 2 * x - 1) / (x - 1) ** 2),
      },
    ],
    mistakes: [
      'Forgetting the chain rule’s last step: the derivative of (2x + 1)⁵ is not just 5(2x + 1)⁴.',
      'Treating the derivative of a product as the product of the derivatives.',
      'Getting the order wrong in the quotient rule: it is u′v − uv′, not uv′ − u′v.',
    ],
    tested: { topic: 'Calculus', correct: 18, total: 18 },
    testedNote: 'That covers 8 derivative problems (including the four examples on this page) plus integrals and limits.',
  },
  {
    slug: 'fractions',
    title: 'How to add, subtract, multiply and divide fractions',
    short: 'Fractions',
    description: 'Add, subtract, multiply and divide fractions and mixed numbers step by step, and simplify the answer. Worked examples included.',
    lead: 'Fractions follow a few fixed rules. Adding and subtracting need a common denominator; multiplying and dividing don’t.',
    method: [
      'To add or subtract, rewrite both fractions over a common denominator (the lowest common multiple of the denominators), then add or subtract the numerators.',
      'To multiply, multiply the numerators and multiply the denominators. Cancel common factors first to keep the numbers small.',
      'To divide, flip the second fraction and multiply.',
      'Turn mixed numbers into improper fractions before you start.',
      'Simplify the answer by dividing the top and bottom by their greatest common factor.',
    ],
    examples: [
      {
        problem: '3/4 + 5/6',
        steps: ['The lowest common multiple of 4 and 6 is 12.', '3/4 = 9/12 and 5/6 = 10/12.', '9/12 + 10/12 = 19/12.'],
        answer: '19/12 = 1 7/12',
        check: () => near(3 / 4 + 5 / 6, 19 / 12),
      },
      {
        problem: '2/3 × 9/14',
        steps: ['Cancel first: 2 and 14 share a factor of 2 (giving 1 and 7); 9 and 3 share a factor of 3 (giving 3 and 1).', 'Multiply what is left: (1 × 3) / (1 × 7) = 3/7.'],
        answer: '3/7',
        check: () => near((2 / 3) * (9 / 14), 3 / 7),
      },
      {
        problem: '5/12 ÷ 10/9',
        steps: ['Flip the second fraction and multiply: 5/12 × 9/10.', 'Cancel: 5 and 10 give 1 and 2; 9 and 12 give 3 and 4.', '(1 × 3) / (4 × 2) = 3/8.'],
        answer: '3/8',
        check: () => near(5 / 12 / (10 / 9), 3 / 8),
      },
      {
        problem: '2 1/2 + 3 2/3',
        steps: ['Convert to improper fractions: 2 1/2 = 5/2 and 3 2/3 = 11/3.', 'Common denominator 6: 15/6 + 22/6 = 37/6.', '37 ÷ 6 = 6 remainder 1.'],
        answer: '37/6 = 6 1/6',
        check: () => near(2.5 + 11 / 3, 37 / 6),
      },
    ],
    mistakes: [
      'Adding the denominators: 3/4 + 5/6 is not 8/10.',
      'Flipping the wrong fraction when dividing. Flip the one you are dividing by.',
      'Treating 2 1/2 as 2 × 1/2. It means 2 + 1/2.',
    ],
    tested: { topic: 'Fractions, decimals & percents', correct: 18, total: 18 },
    testedNote: 'Typed problems only. In the latest test it also read the last example on this page (2 1/2 + 3 2/3) correctly from a handwritten photo, but earlier versions misread it, so check that it read a handwritten mixed number correctly.',
  },
];
