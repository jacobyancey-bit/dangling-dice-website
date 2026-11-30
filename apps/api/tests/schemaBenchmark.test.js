import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DIR = path.join(ROOT, 'evals', 'schema-benchmark');

describe('Schema converter benchmark artifacts (evals/schema-benchmark)', () => {
  const summary = JSON.parse(fs.readFileSync(path.join(DIR, 'summary.json'), 'utf8'));
  const resultsMd = fs.readFileSync(path.join(DIR, 'RESULTS.md'), 'utf8');

  it('SCHB-01: summary.json covers all 220 corpus files with consistent bySet totals', () => {
    assert.equal(summary.corpus.files, 220);
    assert.equal(summary.tools.ours.files, 220);
    assert.equal(summary.tools.quicktype.files, 220);

    const setTotal = Object.values(summary.bySet).reduce((sum, s) => sum + s.ours.files, 0);
    assert.equal(setTotal, summary.corpus.files);
    assert.equal(summary.overApiLimit.length, 7);
  });

  it('SCHB-02: RESULTS.md headline numbers stay in sync with summary.json', () => {
    const ours = summary.tools.ours;
    const qt = summary.tools.quicktype;

    for (const [label, stat] of [
      ['ours generates', ours.generates],
      ['ours tsCompiles', ours.tsCompiles],
      ['ours tsFits', ours.tsFits],
      ['ours zodAccepts', ours.zodAccepts],
      ['ours zodKeepsAll', ours.zodKeepsAll],
      ['ours schemaValid', ours.schemaValid],
      ['ours sqlRuns', ours.sqlRuns],
      ['quicktype generates', qt.generates],
      ['quicktype tsCompiles', qt.tsCompiles],
      ['quicktype tsFits', qt.tsFits],
      ['quicktype schemaValid', qt.schemaValid],
    ]) {
      const needle = `${stat.pass} / ${stat.of}`;
      assert.ok(resultsMd.includes(needle), `RESULTS.md missing ${label} figure "${needle}"`);
    }
  });
});
