import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { htmlVisibleText, jsStringText, lintText } from '../../../scripts/lint-copy.js';

const lintHtml = (html) => lintText(htmlVisibleText(html), html.split('\n'), 'x.html').map((h) => h.word);
const lintJs = (js) => lintText(jsStringText(js), js.split('\n'), 'x.js').map((h) => h.word);

describe('Copy lint (scripts/lint-copy.js)', () => {
  it('COPY-01: catches banned words in visible HTML text and text attributes', () => {
    assert.deepEqual(lintHtml('<p>The undisputed choice</p>'), ['undisputed']);
    assert.deepEqual(lintHtml('<img alt="studio-grade mic" src="/a.png">'), ['studio-grade']);
    assert.deepEqual(lintHtml('<meta name="description" content="Verified by pros">'), ['Verified']);
  });

  it('COPY-02: ignores scripts, styles, comments, ids and classes', () => {
    assert.deepEqual(lintHtml('<script>const verified = true;</script>'), []);
    assert.deepEqual(lintHtml('<style>.zero { margin: 0 }</style>'), []);
    assert.deepEqual(lintHtml('<!-- verified later -->'), []);
    assert.deepEqual(lintHtml('<div id="verifiedBadge" class="zero-gap">Hi</div>'), []);
  });

  it('COPY-03: checks JS string literals but not identifiers, comments, slugs or URLs', () => {
    assert.deepEqual(lintJs("const s = 'Zero delay footsteps';"), ['Zero']);
    assert.deepEqual(lintJs('const verified = 1; // verified'), []);
    assert.deepEqual(lintJs("gear: ['iem-truthear-zero']"), []);
    assert.deepEqual(lintJs("link: 'https://example.com/verified'"), []);
  });

  it('COPY-04: allows names and plain setting values, and the opt-out marker', () => {
    assert.deepEqual(lintJs("t: 'Truthear Zero:RED'"), []);
    assert.deepEqual(lintJs("g: 'Build & Zero Build'"), []);
    assert.deepEqual(lintJs("a: 'Slowdown: ON (100%)'"), []);
    assert.deepEqual(lintJs("a: '100% safe'"), ['100% s']);
    assert.deepEqual(lintJs("t: 'Zero Hour DLC' // lint-copy-allow: product name"), []);
  });

  it('COPY-05: MPC and King are case-sensitive so ordinary words pass', () => {
    assert.deepEqual(lintHtml('<p>making music, booking time, mpc-style</p>'), []);
    assert.deepEqual(lintHtml('<p>Our MPC pads</p>'), ['MPC']);
  });
});
