import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const methodology = read('apps/web/methodology.html');
const changelog = read('apps/web/changelog.html');
const corrections = read('apps/web/corrections.html');

// Every figure on these pages comes from a result file or the code. These tie them together, so a
// new result can't leave the page saying the old one.
describe('How we test (apps/web/methodology.html) matches the published results', () => {
  it('TRUST-01: the Tutor figures match the run marked for publishing in RESULTS.md', () => {
    const results = read('evals/tutor-accuracy/RESULTS.md');
    const run = results.slice(results.indexOf('(the figure to publish)'));
    const typed = run.match(/Typed problems: (\d+) of (\d+) fully correct/);
    const photos = run.match(/Photos: \*\*(\d+) of (\d+) correct/);
    assert.ok(typed && photos, 'RESULTS.md format changed');
    assert.ok(methodology.includes(`${typed[1]} of ${typed[2]} fully correct`));
    assert.ok(methodology.includes(`${photos[1]} of ${photos[2]} correct`));
    const overrides = run.match(/Manual review: (\d+) overrides/);
    assert.ok(methodology.includes(`${overrides[1]} answers were scored by hand`));
  });

  it('TRUST-02: the Beats timing figures match evals/beats/README.md', () => {
    const readme = read('evals/beats/README.md');
    const row = (bpm) => readme.match(new RegExp(`\\| ${bpm} BPM \\|[^|]*\\|[^|]*\\| ([+−-][\\d.]+) ms \\| [\\d.]+ ms RMS, ([\\d.]+) ms worst`));
    const r120 = row(120);
    const r85 = row(85);
    assert.ok(r120 && r85, 'README table format changed');
    const ms = (v) => String(Math.round(Math.abs(parseFloat(v.replace('−', '-'))) * 100) / 100);
    assert.ok(methodology.includes(`drifted ${ms(r120[1])} ms`));
    assert.ok(methodology.includes(`more than ${ms(r120[2])} ms off`));
    assert.ok(methodology.includes(`the drift was ${ms(r85[1])} ms and the largest wobble ${ms(r85[2])} ms`));
  });

  it('TRUST-03: the count of API endpoints with captured examples matches openapi.json', () => {
    const spec = JSON.parse(read('apps/api/public/openapi.json'));
    let ops = 0;
    let captured = 0;
    for (const methods of Object.values(spec.paths)) {
      for (const [m, op] of Object.entries(methods)) {
        if (!['get', 'post', 'put', 'patch', 'delete'].includes(m)) continue;
        ops++;
        if (Object.values(op.responses || {}).some((r) => r.content?.['application/json']?.examples?.captured)) captured++;
      }
    }
    assert.ok(methodology.includes(`(${captured} of the ${ops})`), `expected "(${captured} of the ${ops})"`);
  });
});

describe('Changelog and corrections', () => {
  it('TRUST-04: every pull request linked is one of this repository\'s, and dates are newest first', () => {
    for (const page of [changelog, corrections]) {
      const links = [...page.matchAll(/href="https:\/\/github\.com\/([^"]+)\/pull\/(\d+)"/g)];
      assert.ok(links.length > 5);
      for (const [, repo] of links) assert.equal(repo, 'jacobyancey-bit/dangling-dice-website');
      const dates = [...page.matchAll(/<h2 id="[^"]+"><time datetime="(\d{4}-\d{2}-\d{2})">/g)].map((m) => m[1]);
      assert.deepEqual(dates, [...dates].sort().reverse(), 'sections must be newest first');
    }
  });

  it('TRUST-05: each correction says what was true and what was fixed', () => {
    const entries = corrections.split('<li>').slice(1).filter((e) => e.includes('<h3>'));
    assert.ok(entries.length >= 10);
    for (const e of entries) {
      assert.ok(e.includes('<strong>What was true:</strong>'), e.slice(0, 80));
      assert.ok(e.includes('<strong>Fixed:</strong>'), e.slice(0, 80));
    }
  });

  it('TRUST-06: About links all three pages and carries a dated "Recently" line; the sitemap lists them', () => {
    const about = read('apps/web/about.html');
    for (const href of ['/methodology', '/changelog', '/corrections']) {
      assert.ok(about.includes(`href="${href}"`), href);
      assert.ok(read('apps/web/public/sitemap.xml').includes(`https://dangling-dice-studios.com${href}`), href);
    }
    assert.match(about, /Recently \(<time datetime="\d{4}-\d{2}-\d{2}">/);
  });
});
