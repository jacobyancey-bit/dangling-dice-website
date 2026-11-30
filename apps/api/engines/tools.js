// ============================================================================
// Dangling Dice Studios™ — Developer Utilities & Tools Engine
// OpenGraph link previews, SSRF-safe scraper, QR code matrix, and audio waveforms
// ============================================================================

import { URL } from 'url';
import QRCode from 'qrcode';
import { fetchPublicText } from '../utils/safeFetch.js';

/**
 * Validates whether a target URL is safe for outbound fetch (SSRF Protection)
 */
export function isSafeOutboundUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return false;
    }

    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host === '::' ||
      host === '[::]' ||
      host.endsWith('.internal') ||
      host.endsWith('.local') ||
      host.endsWith('.localhost') ||
      host.endsWith('.arpa') ||
      host.startsWith('::ffff:') ||
      host.startsWith('[::ffff:') ||
      host.startsWith('fc00:') ||
      host.startsWith('[fc00:') ||
      host.startsWith('fd00:') ||
      host.startsWith('[fd00:') ||
      host.startsWith('fe80:') ||
      host.startsWith('[fe80:') ||
      /^(0x|0[0-7]|\d{8,})/.test(host) ||
      host.includes('nip.io') ||
      host.includes('sslip.io') ||
      host.includes('traefik.me') ||
      host.includes('localtest.me') ||
      host.includes('lvh.me') ||
      host.includes('vcap.me') ||
      host.includes('spoofed.net') ||
      host === 'metadata.google.internal'
    ) {
      return false;
    }

    // Check RFC1918 and reserved IPv4 ranges
    const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const match = host.match(ipv4Regex);
    if (match) {
      const b0 = parseInt(match[1], 10);
      const b1 = parseInt(match[2], 10);

      // 0.0.0.0/8
      if (b0 === 0) return false;
      // 10.0.0.0/8
      if (b0 === 10) return false;
      // 127.0.0.0/8
      if (b0 === 127) return false;
      // 172.16.0.0/12 (172.16.x.x - 172.31.x.x)
      if (b0 === 172 && b1 >= 16 && b1 <= 31) return false;
      // 192.168.0.0/16
      if (b0 === 192 && b1 === 168) return false;
      // 169.254.0.0/16 (Link Local / Cloud Metadata)
      if (b0 === 169 && b1 === 254) return false;
      // 100.64.0.0/10 (Carrier-Grade NAT)
      if (b0 === 100 && b1 >= 64 && b1 <= 127) return false;
      // 198.18.0.0/15 (Benchmarking)
      if (b0 === 198 && (b1 === 18 || b1 === 19)) return false;
      // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved)
      if (b0 >= 224) return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Scrapes OpenGraph & social preview metadata safely
 */
export async function scrapeOpenGraph(targetUrl, fetchOptions = {}) {
  if (!isSafeOutboundUrl(targetUrl)) {
    throw new Error('Target URL violates SSRF safety policy or is not an HTTP/HTTPS address.');
  }

  // fetchPublicText checks the resolved address of every hop, including redirects (see utils/safeFetch.js)
  const response = await fetchPublicText(targetUrl, {
    headers: {
      'User-Agent': 'DanglingDiceBot/1.0 (+https://dangling-dice-studios.com/docs)',
      Accept: 'text/html,application/xhtml+xml',
    },
    timeoutMs: 5000,
    maxBytes: 1024 * 1024,
    ...fetchOptions,
  });

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Upstream server responded with HTTP ${response.status}`);
  }

  const html = response.body;
  // Relative image and favicon links resolve against the page actually fetched, after any redirects
  const finalUrl = response.url;
  const parsed = new URL(finalUrl);

  // Helper regex extractors
  const getMeta = (property) => {
    const rx = new RegExp(
      `<meta[^>]*(?:property|name)=["'](?:og:|twitter:)?${property}["'][^>]*content=["']([^"']*)["']`,
      'i'
    );
    const m = html.match(rx);
    if (m) return m[1].trim();

    // Try reverse attribute order: content="..." property="..."
    const rx2 = new RegExp(
      `<meta[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["'](?:og:|twitter:)?${property}["']`,
      'i'
    );
    const m2 = html.match(rx2);
    return m2 ? m2[1].trim() : null;
  };

  // Extract page title
  let title = getMeta('title');
  if (!title) {
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    title = titleMatch ? titleMatch[1].trim() : parsed.hostname;
  }

  // Extract description
  let description = getMeta('description');
  if (!description) {
    const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i);
    description = descMatch ? descMatch[1].trim() : '';
  }

  // Extract image
  let image = getMeta('image');
  if (image && !image.startsWith('http')) {
    image = new URL(image, finalUrl).toString();
  }

  // Extract favicon
  let favicon = null;
  const iconMatch = html.match(/<link[^>]*rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']*)["']/i);
  if (iconMatch) {
    favicon = iconMatch[1].trim();
    if (!favicon.startsWith('http')) {
      favicon = new URL(favicon, finalUrl).toString();
    }
  } else {
    favicon = `${parsed.protocol}//${parsed.host}/favicon.ico`;
  }

  const siteName = getMeta('site_name') || parsed.hostname;
  const canonical = getMeta('url') || targetUrl;

  return {
    url: targetUrl,
    hostname: parsed.hostname,
    title,
    description,
    image,
    favicon,
    siteName,
    canonical,
    scrapedAt: new Date().toISOString(),
  };
}

/**
 * SVG QR code generator. The `qrcode` package does the encoding (byte mode, error correction level
 * M, the smallest version that fits); this draws its module matrix as one SVG path with the standard
 * 4-module quiet zone. Throws if the text is too long for a QR code (about 2,300 bytes at level M).
 */
export function generateSvgQrCode({
  text = 'https://dangling-dice-studios.com',
  size = 256,
  color = '#000000',
  bg = '#ffffff',
}) {
  const safeSize = Math.max(64, Math.min(1024, Number(size) || 256));
  const safeText = String(text || 'https://dangling-dice-studios.com');
  const hex = /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/;
  if (!hex.test(color) || !hex.test(bg)) {
    throw new Error('color and bg must be hex colors such as #000000.');
  }

  const qr = QRCode.create(safeText, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const quiet = 4;
  const total = n + quiet * 2;

  // One 1x1 square per dark module, in module units; the viewBox scales it to `size` pixels
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${safeSize}" height="${safeSize}" shape-rendering="crispEdges">
  <rect width="${total}" height="${total}" fill="${bg}" />
  <path d="${d}" fill="${color}" />
</svg>`;

  return {
    text: safeText,
    size: safeSize,
    version: qr.version,
    modules: n,
    errorCorrectionLevel: 'M',
    color,
    bg,
    svg,
    dataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
  };
}

/**
 * Calculates audio waveform peaks for sound visualizer
 */
export function extractAudioWaveform({ samples = [], targetBars = 64 }) {
  const safeBars = Math.max(16, Math.min(256, Number(targetBars) || 64));

  // If no raw audio sample array provided, generate synthetic natural soundwave envelope
  let raw = samples;
  if (!Array.isArray(raw) || raw.length === 0) {
    raw = [];
    const sampleCount = 512;
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sampleCount;
      const decay = Math.exp(-t * 2.5);
      const wave =
        Math.sin(t * 50) * 0.4 +
        Math.sin(t * 120) * 0.3 +
        Math.cos(t * 15) * 0.3;
      raw.push(Math.abs(wave * decay));
    }
  }

  const blockSize = Math.floor(raw.length / safeBars) || 1;
  const peaks = [];

  for (let b = 0; b < safeBars; b++) {
    const start = b * blockSize;
    const slice = raw.slice(start, start + blockSize);
    let max = 0;
    let sumSq = 0;
    slice.forEach((v) => {
      const abs = Math.abs(Number(v) || 0);
      if (abs > max) max = abs;
      sumSq += abs * abs;
    });
    const rms = Math.sqrt(sumSq / (slice.length || 1));
    const peak = Math.max(max, rms);
    peaks.push(Math.round(Math.min(1.0, peak) * 1000) / 1000);
  }

  // Normalize so max peak is 1.0
  const highest = Math.max(...peaks, 0.001);
  const normalized = peaks.map((p) => Math.round((p / highest) * 100) / 100);

  return {
    targetBars: safeBars,
    inputLength: raw.length,
    peaks: normalized,
  };
}

