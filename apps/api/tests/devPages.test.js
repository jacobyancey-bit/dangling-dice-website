import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Dev site: PII benchmark page (apps/dev/pii-benchmark.html)', () => {
  const html = read('apps/dev/pii-benchmark.html');
  const summary = JSON.parse(read('evals/pii-benchmark/summary.json'));

  // 99.5% / 100% / — , formatted the way the page writes them
  const pct = (a, b) => {
    if (!b) return '—';
    const v = Math.round((1000 * a) / b) / 10;
    return `${Number.isInteger(v) ? v : v.toFixed(1)}%`;
  };

  it('DEVP-01: every number in the results table matches evals/pii-benchmark/summary.json', () => {
    const rows = [...html.matchAll(/<tr data-type="([a-z0-9_]+)">(.*?)<\/tr>/g)];
    assert.equal(rows.length, 7);
    for (const [, type, row] of rows) {
      const cells = [...row.matchAll(/<td>(.*?)<\/td>/g)].map((m) => m[1]);
      const r = summary.redactor.all[type];
      const p = summary.presidio.all[type];
      const expected = [
        r.gold.toLocaleString('en-US'),
        pct(r.tp_gold, r.gold), type === 'credit_card_luhn' ? '—' : pct(r.tp_pred, r.pred),
        pct(p.tp_gold, p.gold), type === 'credit_card_luhn' ? '—' : pct(p.tp_pred, p.pred),
      ];
      assert.deepEqual(cells, expected, type);
    }
  });

  it('DEVP-02: the US and international phone figures and coverage in the text match the results', () => {
    const loc = (tool, l) => pct(summary[tool].by_locale[l].phone.tp_gold, summary[tool].by_locale[l].phone.gold);
    assert.ok(html.includes(`US phone numbers:</strong> ${loc('redactor', 'us')}`));
    assert.ok(html.includes(`only ${loc('redactor', 'intl')}`));
    assert.ok(html.includes(`where Presidio finds ${loc('presidio', 'intl')}`));
    const touched = (tool) => pct(summary[tool].any_pii.touched, summary[tool].any_pii.gold);
    assert.ok(html.includes(`touched ${touched('redactor')} of all`));
    assert.ok(html.includes(`touched ${touched('presidio')}.`));
  });

  it('DEVP-03: the page credits the dataset as its CC BY license requires, and is linked from the Dev home page', () => {
    assert.ok(html.includes('https://huggingface.co/datasets/nvidia/Nemotron-PII'));
    assert.ok(html.includes('by NVIDIA'));
    assert.ok(html.includes('https://creativecommons.org/licenses/by/4.0/'));
    const home = read('apps/dev/index.html');
    assert.ok(home.includes('href="/pii-benchmark"'));
    assert.ok(read('apps/dev/public/sitemap.xml').includes('https://dev.dangling-dice-studios.com/pii-benchmark'));
  });
});

describe('security.txt (RFC 9116)', () => {
  for (const [site, host] of [['dev', 'dev.dangling-dice-studios.com'], ['web', 'dangling-dice-studios.com']]) {
    it(`SECTXT-01: apps/${site} has a valid, current security.txt`, () => {
      const txt = read(`apps/${site}/public/.well-known/security.txt`);
      const field = (name) => (txt.match(new RegExp(`^${name}: (.+)$`, 'm')) || [])[1];
      assert.match(field('Contact') || '', /^(mailto:|https:\/\/)/);
      assert.equal(field('Canonical'), `https://${host}/.well-known/security.txt`);
      const expires = new Date(field('Expires'));
      assert.ok(!Number.isNaN(expires.getTime()), 'Expires must be an ISO 8601 date');
      const days = (expires - Date.now()) / 86400000;
      assert.ok(days > 30, `security.txt expires in ${Math.floor(days)} days: set a new Expires date (under a year away)`);
      assert.ok(days < 400, 'Expires should be under a year away');
    });
  }
});
