import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('📜 Pillar 8: Compliance, Privacy & Governance Suite', () => {
  it('CMP-02: Verifies telemetry IP masking conforms to GDPR/CCPA /24 subnets', async () => {
    const { maskIpForTesting: mask } = await import('../middleware/analytics.js');
    assert.equal(typeof mask, 'function');
    // IPv4 /24
    assert.equal(mask('203.0.113.77'), '203.0.113.xxx');
    assert.equal(mask('::ffff:198.51.100.9'), '198.51.100.xxx');
    // Raw X-Forwarded-For hop list: the client (first hop) must never leak unmasked
    const xff = mask('203.0.113.77, 10.0.0.1');
    assert.equal(xff, '203.0.113.xxx');
    assert.ok(!xff.includes('203.0.113.77'));
    // IPv6 /48 including compressed forms that put '::' inside the first 3 hextets
    assert.equal(mask('2001:db8:abcd:12::1'), '2001:db8:abcd::xxx');
    assert.equal(mask('2001::5:6:7:8'), '2001:0:0::xxx');
    assert.equal(mask('[2001:db8:1::2]:443'), '2001:db8:1::xxx');
    assert.equal(mask('not-an-ip'), 'masked');
    assert.equal(mask(''), 'unknown');
  });

  it('CMP-03: Retired media converter and /compliance route stay removed', async () => {
    assert.equal(fs.existsSync(path.resolve(__dirname, '../../media')), false, 'apps/media must not exist');
    const apiRouter = (await import('../routes/api.js')).default;
    const paths = apiRouter.stack.filter((l) => l.route).map((l) => l.route.path);
    assert.equal(paths.includes('/compliance'), false, '/compliance route must not exist');
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'));
    for (const dep of ['@distube/ytdl-core', 'fluent-ffmpeg', 'ffmpeg-static']) {
      assert.equal(pkg.dependencies?.[dep], undefined, `${dep} must not be a dependency`);
    }
  });

  it('CMP-04: Developer suite index.html contains Privacy by Design and privacy policy link', () => {
    const devHtmlPath = path.resolve(__dirname, '../../dev/index.html');
    const content = fs.readFileSync(devHtmlPath, 'utf8');
    assert.ok(content.includes('Privacy by Design'), 'Dev index.html must feature Privacy by Design disclosure');
    assert.ok(content.includes('dangling-dice-studios.com/privacy'), 'Dev index.html must link to the privacy policy');
    assert.ok(content.includes('Cookie-free analytics'), 'Dev index.html must declare cookie-free analytics');
  });
});
