import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateOgCard } from '../controllers/ogController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webPublicDir = path.join(__dirname, '..', '..', 'web', 'public');

test('🔍 SEO, Social Graph & AI Discoverability Suite', async (t) => {
  await t.test('SEO-01: Sitemap XML lists the public sites (media retired, API host noindexed)', () => {
    const sitemapPath = path.join(webPublicDir, 'sitemap.xml');
    assert.ok(fs.existsSync(sitemapPath), 'sitemap.xml must exist');

    const content = fs.readFileSync(sitemapPath, 'utf8');
    assert.ok(content.includes('https://dangling-dice-studios.com/'));
    assert.ok(content.includes('https://beats.dangling-dice-studios.com/'));
    assert.ok(!content.includes('media.dangling-dice-studios.com'));
    assert.ok(content.includes('https://dev.dangling-dice-studios.com/'));
    assert.ok(content.includes('https://games.dangling-dice-studios.com/'));
    assert.ok(content.includes('https://rx.dangling-dice-studios.com/'));
    // The API host sends X-Robots-Tag: noindex, so listing it in the sitemap would contradict that
    assert.ok(!content.includes('https://api.dangling-dice-studios.com/'));
  });

  await t.test('SEO-02: llms.txt provides accurate context on subdomains, R2 storage, and APIs', () => {
    const llmsPath = path.join(webPublicDir, 'llms.txt');
    assert.ok(fs.existsSync(llmsPath), 'llms.txt must exist');

    const content = fs.readFileSync(llmsPath, 'utf8');
    assert.ok(content.includes('Dangling Dice Studios™'));
    assert.ok(content.includes('https://beats.dangling-dice-studios.com/'));
    assert.ok(!content.includes('media.dangling-dice-studios.com'));
    assert.ok(content.includes('https://dev.dangling-dice-studios.com/'));
    assert.ok(content.includes('https://games.dangling-dice-studios.com/'));
    assert.ok(content.includes('dangling-dice-assets'));
    assert.ok(content.includes('Cloudflare R2'));
  });

  await t.test('SEO-03: Dynamic OpenGraph card generator renders valid SVG with custom themes', () => {
    let outputSvg = '';
    const headers = {};

    const req = {
      query: {
        title: 'Dangling Beats Studio',
        subtitle: 'In-Browser Audio Workstation',
        theme: 'purple',
        badge: 'AUDIO LAB',
      },
    };
    const res = {
      setHeader: (name, val) => {
        headers[name] = val;
      },
      status: (code) => {
        assert.strictEqual(code, 200);
        return res;
      },
      send: (svg) => {
        outputSvg = svg;
      },
    };

    generateOgCard(req, res);

    assert.ok(headers['Content-Type'].includes('image/svg+xml'));
    assert.ok(headers['Cache-Control'].includes('public, max-age=86400'));
    assert.ok(outputSvg.includes('<svg'));
    assert.ok(outputSvg.includes('Dangling Beats Studio'));
    assert.ok(outputSvg.includes('#8b5cf6')); // Purple primary theme
    assert.ok(outputSvg.includes('AUDIO LAB'));
  });

  await t.test('SEO-04: HTML entrypoints include JSON-LD Schema.org structured data', () => {
    const apps = ['web', 'beats', 'dev', 'games'];
    for (const app of apps) {
      const htmlPath = path.join(__dirname, '..', '..', app, 'index.html');
      assert.ok(fs.existsSync(htmlPath), `${app}/index.html must exist`);
      const html = fs.readFileSync(htmlPath, 'utf8');
      assert.ok(html.includes('application/ld+json'), `${app}/index.html must contain JSON-LD Schema`);
      assert.ok(html.includes('schema.org'), `${app}/index.html schema must reference schema.org`);
    }
  });
});

test('🎯 App install page guardrails', async (t) => {
  const root = path.join(__dirname, '..', '..', '..');
  const pages = [
    'apps/web/index.html', 'apps/web/tools.html', 'apps/web/privacy.html', 'apps/web/terms.html', 'apps/web/about.html',
    'apps/web/public/tutor-calculator/index.html', 'apps/beats/index.html', 'apps/dev/index.html', 'apps/games/index.html',
  ];
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  // Visible links only: JSON-LD install/sameAs URLs identify the app and stay untagged
  const withoutJsonLd = (html) => html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');

  await t.test('APP-01: Every Google Play link carries utm_source and utm_campaign', () => {
    for (const rel of pages) {
      const hrefs = [...withoutJsonLd(read(rel)).matchAll(/href="(https:\/\/play\.google\.com\/[^"]+)"/g)].map((m) => m[1].replace(/&amp;|&#38;/g, '&'));
      for (const href of hrefs) {
        const u = new URL(href);
        assert.ok(u.searchParams.get('utm_source'), `${rel}: ${href} is missing utm_source`);
        assert.ok(u.searchParams.get('utm_campaign'), `${rel}: ${href} is missing utm_campaign`);
      }
    }
  });

  await t.test('APP-02: No page links to the retired media converter', () => {
    for (const rel of pages) assert.ok(!read(rel).includes('media.dangling-dice-studios.com'), `${rel} links to the media converter`);
  });

  await t.test('APP-03: Homepage has no JavaScript-only placeholder text', () => {
    const html = read('apps/web/index.html');
    for (const text of ['Loading', '0 items', '>Ready<', 'Sub-15ms', 'Zero-log', 'Free forever', 'No subscriptions']) {
      assert.ok(!html.includes(text), `homepage still contains "${text}"`);
    }
  });

  await t.test('APP-04: Draft legal pages stay noindex until approved', () => {
    for (const rel of ['apps/web/privacy.html', 'apps/web/terms.html', 'apps/web/about.html']) {
      const html = read(rel);
      if (html.includes('DRAFT')) assert.ok(html.includes('content="noindex'), `${rel} is a draft and must be noindex`);
    }
  });
});
