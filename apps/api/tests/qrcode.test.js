import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { generateSvgQrCode } from '../engines/tools.js';

process.env.NODE_ENV = 'test';
const { default: v1Routes } = await import('../routes/v1Compute.js');

/** Renders an SVG to pixels and decodes it with jsQR, an independent QR decoder. */
async function scan(svg) {
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const found = jsQR(new Uint8ClampedArray(data), info.width, info.height, { inversionAttempts: 'attemptBoth' });
  return found ? found.data : null;
}

describe('QR codes scan (apps/api/engines/tools.js generateSvgQrCode)', () => {
  const cases = [
    ['a URL, default colors', { text: 'https://dangling-dice-studios.com' }],
    ['a long URL with a query string', { text: `https://example.com/path?${'q=1&'.repeat(60)}end=yes` }],
    ['non-ASCII text', { text: 'Dangling Dice Studios™ — dés, 骰子, 🎲' }],
    ['custom dark-on-light colors at a small size', { text: 'WIFI:T:WPA;S:test;P:secret;;', color: '#1e3a8a', bg: '#fef3c7', size: 96 }],
    ['light-on-dark (inverted) colors, as in the API Studio sample', { text: 'https://dangling-dice-studios.com', color: '#10b981', bg: '#0f172a' }],
  ];
  for (const [name, args] of cases) {
    it(`QR-01: ${name} decodes back to the same text`, async () => {
      const qr = generateSvgQrCode(args);
      assert.equal(await scan(qr.svg), args.text);
      assert.ok(qr.dataUrl.startsWith('data:image/svg+xml;utf8,'));
      assert.equal(qr.modules, qr.version * 4 + 17);
    });
  }

  it('QR-02: longer text gets a larger QR version', () => {
    assert.equal(generateSvgQrCode({ text: 'hi' }).version, 1);
    assert.ok(generateSvgQrCode({ text: 'x'.repeat(500) }).version > 10);
  });

  it('QR-03: text too long for a QR code, and colors that are not hex, are rejected', () => {
    assert.throws(() => generateSvgQrCode({ text: 'x'.repeat(3000) }));
    assert.throws(() => generateSvgQrCode({ text: 'hi', color: 'red" onload="alert(1)' }), /hex colors/);
  });
});

describe('GET /v1/tools/qrcode', () => {
  let server;
  let base;
  before(async () => {
    const app = express();
    app.use('/v1', v1Routes);
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => new Promise((r) => server.close(r)));

  it('QR-04: the SVG download and the JSON response both scan', async () => {
    const text = 'https://dangling-dice-studios.com/beats';
    const svgRes = await fetch(`${base}/v1/tools/qrcode?text=${encodeURIComponent(text)}&format=svg`);
    assert.equal(svgRes.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
    assert.equal(await scan(await svgRes.text()), text);

    const json = await (await fetch(`${base}/v1/tools/qrcode?text=${encodeURIComponent(text)}&color=10b981&bg=0f172a`)).json();
    assert.equal(await scan(json.data.svg), text);
  });

  it('QR-05: a color that is not hex gets 400', async () => {
    const res = await fetch(`${base}/v1/tools/qrcode?text=hi&color=${encodeURIComponent('red"/><script>')}`);
    assert.equal(res.status, 400);
  });
});
