import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { MATH_GUIDES, TEST_DATE } from '../../web/content/mathGuides.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

// The per-topic table of the run the guides quote: the evals/tutor-accuracy/RESULTS.md section headed
// "(the figure to publish)", which must carry TEST_DATE
function publishedRunTable() {
  const md = read('evals/tutor-accuracy/RESULTS.md');
  const heading = md.match(/^## Run .*\(the figure to publish\)$/m);
  assert.ok(heading, 'RESULTS.md marks one run "(the figure to publish)"');
  const start = heading.index;
  const section = md.slice(start, md.indexOf('\n## ', start + 1));
  assert.ok(section.split('\n')[0].includes(TEST_DATE), `the published run is dated ${TEST_DATE}`);
  const rows = {};
  for (const m of section.matchAll(/^\| ([^|]+?) \| \**(\d+)\/(\d+)\** \|$/gm)) rows[m[1].trim()] = [Number(m[2]), Number(m[3])];
  return rows;
}

describe('Step-by-step math guides (/math/)', () => {
  it('MATH-01: every worked example’s answer checks out', () => {
    for (const g of MATH_GUIDES) {
      assert.ok(g.examples.length >= 3, `${g.slug} has at least 3 examples`);
      for (const ex of g.examples) assert.equal(ex.check(), true, `${g.slug}: ${ex.problem} → ${ex.answer}`);
    }
  });

  it('MATH-02: each guide quotes the Tutor’s score for its topic exactly as RESULTS.md reports it', () => {
    const table = publishedRunTable();
    for (const g of MATH_GUIDES) {
      assert.deepEqual(table[g.tested.topic], [g.tested.correct, g.tested.total], `${g.slug}: ${g.tested.topic}`);
      if (g.tested.correct < g.tested.total) assert.ok(g.testedNote, `${g.slug} explains its miss`);
    }
  });

  it('MATH-03: pages are up to date, in the sitemap, and free of Product structured data', () => {
    execFileSync(process.execPath, [path.join(root, 'scripts', 'build-math-pages.js'), '--check'], { stdio: 'pipe' });
    const sitemap = read('apps/web/public/sitemap.xml');
    assert.ok(sitemap.includes('<loc>https://dangling-dice-studios.com/math/</loc>'));
    for (const g of MATH_GUIDES) {
      assert.ok(sitemap.includes(`<loc>https://dangling-dice-studios.com/math/${g.slug}</loc>`), g.slug);
      const html = read(`apps/web/math/${g.slug}.html`);
      assert.ok(!html.includes('"@type":"Product"'), `${g.slug}: Product needs offers/review/rating, which these pages don't have`);
      assert.ok(html.includes(`<link rel="canonical" href="https://dangling-dice-studios.com/math/${g.slug}" />`));
    }
  });

  it('MATH-04: every Google Play link carries utm_source and a per-guide utm_campaign', () => {
    for (const file of fs.readdirSync(path.join(root, 'apps/web/math'))) {
      const html = read(`apps/web/math/${file}`);
      const hrefs = [...html.matchAll(/href="(https:\/\/play\.google\.com\/[^"]+)"/g)].map((m) => new URL(m[1].replace(/&amp;|&#38;/g, '&')));
      // Every link is tagged (the shared header's "Get the app" uses nav_cta); the guide's own link uses guide_<slug>
      for (const u of hrefs) {
        assert.equal(u.searchParams.get('utm_source'), 'website', `${file}: ${u}`);
        assert.ok(u.searchParams.get('utm_campaign'), `${file}: ${u}`);
      }
      assert.ok(hrefs.some((u) => /^guide_[a-z_]+$/.test(u.searchParams.get('utm_campaign'))), `${file} has a guide link to the app`);
    }
  });

  it('MATH-05: the homepage footer links to the guides', () => {
    assert.ok(read('apps/web/index.html').includes('<a href="/math/">Math guides</a>'));
  });
});
