import { IS_PREVIEW } from './config/previewEnv.js'; // first: it must run before anything reads a setting
import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import compression from 'compression';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import redisClient from './config/redis.js';
import { resolveTrustProxy } from './config/trustProxy.js';

import connectDB from './config/db.js';
import { serveAudioAssets } from './middleware/audioAssets.js';
import apiRoutes from './routes/api.js';
import v1ComputeRoutes from './routes/v1Compute.js';
import itemRoutes from './routes/itemRoutes.js';
import affiliateRoutes from './routes/affiliateRoutes.js';
import showcaseRoutes from './routes/showcaseRoutes.js';
import { getOEmbed } from './controllers/oembedController.js';
import { redirectPartner } from './controllers/affiliateController.js';
import { generateOgCard } from './controllers/ogController.js';
import { findAndTrackShortUrl } from './models/ShortUrl.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { planLimits } from './middleware/planLimits.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { analyticsMiddleware } from './middleware/analytics.js';

// Resolve __dirname in ES module scope
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Connect to Database tier
connectDB();

const app = express();
let isShuttingDown = false;

// A pull request preview has one onrender.com address. It shows Beats, kept out of search results
if (IS_PREVIEW) {
  app.use((req, res, next) => {
    req.headers.host = 'beats.preview';
    delete req.headers['x-forwarded-host'];
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
}

// Security: strip Express fingerprint from response headers
app.disable('x-powered-by');

// Reverse-proxy awareness (Cloudflare -> Render). Without this, req.ip is the proxy's address and
// every visitor shares one rate-limit bucket / transcode slot. TRUST_PROXY=cloudflare (recommended)
// trusts only internal hops + Cloudflare edge ranges, so req.ip is the real, unspoofable visitor IP.
const trustProxySetting = resolveTrustProxy(process.env.TRUST_PROXY);
if (trustProxySetting !== undefined) {
  app.set('trust proxy', trustProxySetting);
}

// Fast-fail blocker for automated vulnerability scanners & malicious bot probes
const MALICIOUS_PROBE_REGEX = /^\/(wp-admin|wp-login|xmlrpc\.php|phpmyadmin|\.env|\.git|\.aws|\.svn|actuator|cgi-bin|autodiscover|setup\.cgi|solr)/i;
app.use((req, res, next) => {
  if (MALICIOUS_PROBE_REGEX.test(req.path)) {
    return res.status(404).send('Not found');
  }
  next();
});

// Hardware & browser feature Permissions-Policy
app.use((req, res, next) => {
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(self), geolocation=(), payment=(self), display-capture=()'
  );
  next();
});

// High-performance gzip/brotli payload compression (reduces text/json/html bandwidth by 65-80%)
app.use(
  compression({
    filter: (req, res) => compression.filter(req, res),
    threshold: 1024, // only compress responses above 1KB
  })
);

// Disable HTTP 304 ETag caching so all API endpoints return fresh 200 OK payloads
app.set('etag', false);

// Prevent dynamic API responses from being cached as 304 Not Modified
app.use(
  ['/api', '/v1', '/items', '/affiliates', '/health', '/showcase', '/orders', '/oembed'],
  (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  }
);

/**
 * ----------------------------------------------------
 * Enterprise Security & Hardening Middleware
 * ----------------------------------------------------
 */

// 1. HTTP Security Headers with custom Content Security Policy (CSP) & Referrer-Policy
// A fresh nonce per response replaces 'unsafe-inline' in script-src and style-src. Our pages have no inline
// <script> blocks; the nonce is for the script Cloudflare injects (JavaScript Detections / Bot
// Fight Mode), which Cloudflare tags with the nonce it reads from this header.
app.use((req, res, next) => {
  res.locals.cspNonce = crypto.randomBytes(16).toString('base64');
  next();
});
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        formAction: ["'self'", 'https://buttondown.com'],
        workerSrc: ["'self'", 'blob:'],
        manifestSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          // Per-request nonce, plus 'wasm-unsafe-eval' on Beats only (its SoundFont reader's
          // Vorbis decoder is WebAssembly). One entry, so other hosts get no placeholder value.
          (req, res) =>
            /^(beats|music|radio)\./i.test(req.hostname || '')
              ? `'nonce-${res.locals.cspNonce}' 'wasm-unsafe-eval'`
              : `'nonce-${res.locals.cspNonce}'`,
          'https://*.dangling-dice-studios.com',
          'https://dangling-dice-studios.com',
          'https://www.youtube.com',
          'https://www.youtube-nocookie.com',
          'https://challenges.cloudflare.com',
          'https://static.cloudflareinsights.com',
          // Google tag (Google Ads) on /tutor-calculator/
          'https://www.googletagmanager.com',
          'https://www.googleadservices.com',
          'https://googleads.g.doubleclick.net',
          'https://pagead2.googlesyndication.com',
          'https://www.google.com',
        ],
        scriptSrcAttr: ["'unsafe-inline'"],
        // No 'unsafe-inline': page styles live in .css files; the two server-rendered pages
        // (/api/docs and the retired media page) tag their <style> with the nonce.
        // style="" attributes stay allowed through styleSrcAttr below.
        styleSrc: ["'self'", (req, res) => `'nonce-${res.locals.cspNonce}'`, 'https://fonts.googleapis.com'],
        styleSrcAttr: ["'unsafe-inline'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://*.dangling-dice-studios.com',
          'https://dangling-dice-studios.com',
          // Showcase / Beats catalog thumbnails for YouTube items
          'https://i.ytimg.com',
          // Google tag (Google Ads) conversion pixels on /tutor-calculator/
          'https://www.googletagmanager.com',
          'https://www.googleadservices.com',
          'https://*.doubleclick.net',
          'https://*.google.com',
          'https://google.com',
          'https://pagead2.googlesyndication.com',
        ],
        mediaSrc: [
          "'self'",
          'blob:',
          'data:',
          'https://*.dangling-dice-studios.com',
          'https://dangling-dice-studios.com',
          // Beats General MIDI SoundFont samples
          'https://gleitz.github.io',
        ],
        frameSrc: [
          "'self'",
          'https://www.youtube.com',
          'https://youtube.com',
          'https://www.youtube-nocookie.com',
          'https://youtube-nocookie.com',
          'https://js.stripe.com',
          'https://*.dangling-dice-studios.com',
          'https://dangling-dice-studios.com',
          'https://challenges.cloudflare.com',
          'https://www.googletagmanager.com',
          'https://td.doubleclick.net',
          'https://bid.g.doubleclick.net',
        ],
        connectSrc: [
          "'self'",
          'https://api.stripe.com',
          'https://*.dangling-dice-studios.com',
          'https://dangling-dice-studios.com',
          'https://www.youtube.com',
          'https://www.youtube-nocookie.com',
          'https://gleitz.github.io',
          'https://cdn.jsdelivr.net',
          'https://challenges.cloudflare.com',
          'https://cloudflareinsights.com',
          'https://www.googletagmanager.com',
          'https://www.googleadservices.com',
          'https://googleads.g.doubleclick.net',
          'https://ad.doubleclick.net',
          'https://pagead2.googlesyndication.com',
          'https://www.google.com',
          'https://google.com',
        ],
        upgradeInsecureRequests: [],
      },
    },
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);

// 2. Enable Smart Origin-Verifying Cross-Origin Resource Sharing (CORS)
const ALLOWED_ORIGIN_REGEX = /^(https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|([a-z0-9-]+\.)*dangling-dice-studios\.com|([a-z0-9-]+\.)*pages\.dev|([a-z0-9-]+\.)*railway\.app|([a-z0-9-]+\.)*onrender\.com))$/i;

app.use((req, res, next) => {
  const origin = req.headers.origin;
  const isPublicMachinePath =
    req.path.startsWith('/v1/') ||
    req.path === '/health' ||
    req.path === '/oembed' ||
    req.path.startsWith('/go/l/') ||
    req.path.startsWith('/api/og/') ||
    req.path === '/og-card.svg' ||
    req.path.startsWith('/.well-known/') ||
    req.path === '/llms.txt' ||
    req.path === '/evals-summary.json' ||
    req.path === '/robots.txt' ||
    req.path === '/sitemap.xml';

  // A request without an Origin header is a top-level navigation or a non-browser client, so it
  // needs no CORS headers. Skip them for documents (no extension or .html) so pages are not served
  // with a blanket `Access-Control-Allow-Origin: *` (ZAP 10098). Static files keep their headers:
  // Cloudflare caches them without varying on Origin, so dropping the header there could cache a
  // copy that breaks a later cross-origin load.
  const ext = path.extname(req.path).toLowerCase();
  const isDocumentRequest = ext === '' || ext === '.html';
  if (!origin && !isPublicMachinePath && isDocumentRequest) {
    return next();
  }

  if (!origin || ALLOWED_ORIGIN_REGEX.test(origin) || isPublicMachinePath) {
    cors({
      origin: origin ? (ALLOWED_ORIGIN_REGEX.test(origin) ? origin : '*') : '*',
      credentials: origin && ALLOWED_ORIGIN_REGEX.test(origin) ? true : false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'X-Api-Key'],
    })(req, res, next);
  } else {
    cors({ origin: false })(req, res, next);
  }
});

// 2b. Request Telemetry & AI Crawler Analytics Engine
app.use(analyticsMiddleware);

// Retired media converter (media.dangling-dice-studios.com): 410 Gone so search engines drop it
const mediaGoneHtml = (nonce) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <title>This tool has been retired | Dangling Dice Studios</title>
  <style nonce="${nonce}">body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0b0b;color:#e8e8e6;font:16px/1.6 system-ui,sans-serif;padding:24px}main{max-width:32rem;text-align:center}a{color:#e8e8e6}</style>
</head>
<body>
  <main>
    <h1>This tool has been retired</h1>
    <p>The media converter is no longer available.</p>
    <p><a href="https://dangling-dice-studios.com/">Go to the Dangling Dice Studios homepage</a></p>
  </main>
</body>
</html>`;

app.use((req, res, next) => {
  const hostname = (req.hostname || '').toLowerCase();
  if (hostname.startsWith('media.') || req.query.subdomain === 'media') {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Robots-Tag', 'noindex');
    return res.status(410).type('html').send(mediaGoneHtml(res.locals.cspNonce));
  }
  next();
});

// Keep machine files and redirects out of search results (Search Console listed llms.txt, openapi.json,
// a font file, the API root and a /go/ link as "Crawled – currently not indexed"). This is a header, not a
// robots.txt Disallow, so crawlers can still fetch these files and see the noindex. HTML pages are unaffected.
const NOINDEX_PATH = /^\/(go\/|llms(-full)?\.txt$|\.well-known\/)|\.(json|webmanifest|woff2?|ttf|otf|map)$/i;
app.use((req, res, next) => {
  const hostname = (req.hostname || '').toLowerCase();
  if (hostname.startsWith('api.') || NOINDEX_PATH.test(req.path)) {
    res.setHeader('X-Robots-Tag', 'noindex');
  }
  next();
});

// AI Search Crawler Discovery Standards (llms.txt)
app.get(['/llms.txt', '/.well-known/llms.txt', '/llms-full.txt'], (req, res) => {
  const llmsPath = path.join(__dirname, '..', 'web', 'public', 'llms.txt');
  if (fs.existsSync(llmsPath)) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(llmsPath);
  }
  res.status(404).send('Not found');
});

// Discord Domain Verification Standard (HTTPS Verification)
app.get(['/.well-known/discord', '/.well-known/discord.txt'], (req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send('dh=1249865747f1f8a9daec742ba9b4bbc5dd950ae9');
});

// Dedicated Subdomain Sitemap, Robots & app-ads.txt Discovery Engine
// Ensures crawlers always receive valid XML/TXT payloads and never fall through to SPA index.html
app.get(['/sitemap.xml', '/sitemap-index.xml', '/robots.txt', '/app-ads.txt'], (req, res, next) => {
  const hostname = (req.hostname || '').toLowerCase();
  const filename = req.path.replace('/', '');
  
  let appName = 'web';
  if (hostname.startsWith('games.') || hostname.startsWith('gaming.') || req.query.subdomain === 'games') {
    appName = 'games';
  } else if (hostname.startsWith('beats.') || hostname.startsWith('music.') || req.query.subdomain === 'beats') {
    appName = 'beats';
  } else if (hostname.startsWith('dev.') || req.query.subdomain === 'dev') {
    appName = 'dev';
  }

  // Look in dist first, then fallback to public
  const candidatePaths = [
    path.join(__dirname, '..', appName, 'dist', filename),
    path.join(__dirname, '..', appName, 'public', filename),
    path.join(__dirname, '..', 'web', 'dist', filename),
    path.join(__dirname, '..', 'web', 'public', filename),
  ];

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      const isXml = filename.endsWith('.xml');
      res.setHeader('Content-Type', isXml ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.sendFile(candidate);
    }
  }

  next();
});

// 3. Prevent Denial of Service (DoS) by limiting JSON & URL-encoded request body size
// Preserves raw body for Stripe webhook cryptographic signature verification
app.use(
  express.json({
    limit: '250kb',
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '250kb' }));

// 4. Sanitize user data against NoSQL Query Injection (strips $ and . from keys).
// Express 5 makes req.query a getter-only property, so sanitize in-place instead of reassigning req.query.
app.use((req, _res, next) => {
  if (req.body && typeof req.body === 'object') mongoSanitize.sanitize(req.body);
  if (req.params && typeof req.params === 'object') mongoSanitize.sanitize(req.params);
  if (req.query && typeof req.query === 'object') mongoSanitize.sanitize(req.query);
  next();
});

// 5. Prevent HTTP Parameter Pollution (HPP)
app.use(hpp({ whitelist: ['category', 'tags', 'price'] }));

/**
 * ----------------------------------------------------
 * API Tier Routes (Protected by General API Limiter)
 * ----------------------------------------------------
 */
// Branded short link redirector
app.get('/go/l/:slug', async (req, res) => {
  try {
    const record = await findAndTrackShortUrl(req.params.slug);
    if (!record || !record.targetUrl) {
      return res.status(404).send('Short URL not found or expired.');
    }
    return res.redirect(302, record.targetUrl);
  } catch {
    return res.status(500).send('Redirect error.');
  }
});

// Privacy-preserving outbound affiliate & partner redirector
app.get('/go/:slug', redirectPartner);

// The /v1 compute API: planLimits applies each API key's plan (per-minute limit and monthly quota) and
// the per-IP limit to requests without a key. /api/v1 is mounted before /api so keyed requests aren't
// also held to the per-IP limit there.
app.use('/v1', planLimits, v1ComputeRoutes);
app.use('/api/v1', planLimits, v1ComputeRoutes);

// Mount central API router containing /auth, /items, /checkout, /orders, /affiliates with rate limiting
app.use('/api', apiLimiter, apiRoutes);

// Direct root aliases for OpenAPI, RapidAPI & developer convenience
// Guarantees calls like GET /health, GET /items, GET /oembed succeed instantly with pure JSON
app.get(['/live', '/livez'], (req, res) => {
  if (isShuttingDown) {
    return res.status(503).json({ status: 'shutting_down' });
  }
  res.status(200).json({ status: 'alive', uptime: Math.floor(process.uptime()), timestamp: new Date().toISOString() });
});

app.get(['/ready', '/readyz'], (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  if (!dbConnected || isShuttingDown) {
    return res.status(503).json({
      status: 'not_ready',
      database: dbConnected ? 'connected' : 'disconnected',
      shuttingDown: isShuttingDown,
    });
  }
  res.status(200).json({
    status: 'ready',
    database: 'connected',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get(['/health', '/status'], apiLimiter, (req, res, next) => {
  req.url = '/health';
  apiRoutes(req, res, next);
});
app.get(['/docs', '/docs/', '/api-docs'], apiLimiter, (req, res, next) => {
  req.url = '/docs';
  apiRoutes(req, res, next);
});
app.use('/items', apiLimiter, itemRoutes);
app.use('/affiliates', apiLimiter, affiliateRoutes);
app.use('/showcase', apiLimiter, showcaseRoutes);
app.get('/oembed', apiLimiter, getOEmbed);
app.get(['/api/og/card', '/og-card.svg', '/og-card'], apiLimiter, generateOgCard);
app.get(['/openapi.json', '/openapi-privacy.json', '/openapi-music.json', '/openapi-schema.json', '/openapi-geo.json', '/openapi-finance.json'], (req, res) => {
  let filename = 'openapi.json';
  if (req.path.includes('privacy')) filename = 'openapi-privacy.json';
  else if (req.path.includes('music')) filename = 'openapi-music.json';
  else if (req.path.includes('schema')) filename = 'openapi-schema.json';
  else if (req.path.includes('geo')) filename = 'openapi-geo.json';
  else if (req.path.includes('finance')) filename = 'openapi-finance.json';
  const specPath = path.join(__dirname, 'public', filename);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(specPath);
});

// Frontend Static Files (Supports main domain, beats, dev, and games subdomains)
const webDistPath = path.join(__dirname, '..', 'web', 'dist');
const beatsDistPath = path.join(__dirname, '..', 'beats', 'dist');
const devDistPath = path.join(__dirname, '..', 'dev', 'dist');
const gamesDistPath = path.join(__dirname, '..', 'games', 'dist');

// Multi-tenant subdomain static server
app.use((req, res, next) => {
  const p = req.originalUrl || req.path;
  if (
    p.startsWith('/api') ||
    p.startsWith('/v1') ||
    p.startsWith('/go') ||
    p.startsWith('/health') ||
    p.startsWith('/status') ||
    p.startsWith('/live') ||
    p.startsWith('/ready') ||
    p.startsWith('/items') ||
    p.startsWith('/affiliates') ||
    p.startsWith('/showcase') ||
    p.startsWith('/oembed') ||
    p.startsWith('/openapi')
  ) {
    return next();
  }

  // Reject malicious vulnerability probes for hidden dotfiles (.env, .git, etc.)
  if (req.path.startsWith('/.') && !req.path.startsWith('/.well-known/')) {
    return res.status(404).send('Not found');
  }

  // Admin Console Hardening: never cache admin HTML and block search engine indexing at HTTP layer
  if (req.path === '/admin' || req.path === '/admin.html') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }

  const hostname = (req.hostname || '').toLowerCase();
  const isApiSubdomain = hostname.startsWith('api.') || req.query.subdomain === 'api';
  const isAppsSubdomain = hostname.startsWith('apps.') || req.query.subdomain === 'apps';
  const isBeatsSubdomain = hostname.startsWith('beats.') || hostname.startsWith('music.') || hostname.startsWith('radio.') || req.query.subdomain === 'beats' || req.path === '/beats' || req.path.startsWith('/beats/');
  const isDevSubdomain = hostname.startsWith('dev.') || hostname.startsWith('api-docs.') || req.query.subdomain === 'dev' || req.path === '/dev' || req.path.startsWith('/dev/');
  const isGamesSubdomain = hostname.startsWith('games.') || hostname.startsWith('gaming.') || hostname.startsWith('tools.') || req.query.subdomain === 'games' || req.path === '/games' || req.path.startsWith('/games/');

  // Dedicated Machine API Gateway (Subdomain: api.dangling-dice-studios.com)
  // If a human browser visits directly, smoothly redirect to the interactive Developer Sandboxes UI;
  // machine clients (cURL, fetch, scripts) receive pure JSON payloads with zero HTML/CSS overhead.
  if (isApiSubdomain) {
    if (req.path === '/' || req.path === '/api') {
      const acceptsHtml = req.headers.accept && req.headers.accept.includes('text/html') && !req.headers.accept.includes('application/json');
      if (acceptsHtml && req.query.format !== 'json') {
        return res.redirect(302, 'https://dev.dangling-dice-studios.com/#sandboxes');
      }
      req.url = '/';
      return apiRoutes(req, res, next);
    }
    return res.status(404).json({
      success: false,
      service: 'Dangling Dice Studios™ API Gateway',
      error: `Endpoint '${req.path}' not found on api.dangling-dice-studios.com`,
      documentation: 'https://dev.dangling-dice-studios.com',
      openapi: 'https://api.dangling-dice-studios.com/openapi.json',
    });
  }

  // Aggressive long-term caching for static assets (CSS, JS bundles, images, icons, fonts)
  // Prevents browsers, CDNs, and crawlers from repeatedly re-downloading static files on Render / Cloudflare
  const staticOptions = {
    // Clean URLs: /tools, /privacy and /terms serve tools.html, privacy.html and terms.html
    extensions: ['html'],
    maxAge: '7d', // 7 days browser/CDN cache default
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      const normalizedPath = filePath.replace(/\\/g, '/');
      if (normalizedPath.endsWith('/sw.js') || normalizedPath.endsWith('service-worker.js')) {
        // Service workers must NEVER be cached long-term to ensure immediate app updates
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (normalizedPath.includes('/.well-known/')) {
        // Digital Asset Links / AASA / security.txt should refresh quickly when signing keys change
        res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      } else if (normalizedPath.endsWith('/evals-summary.json')) {
        // SSOT testing numbers refresh quickly across subdomains
        res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      } else if (normalizedPath.endsWith('/manifest.json') || normalizedPath.endsWith('.webmanifest')) {
        res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
      } else if (normalizedPath.includes('/assets/')) {
        // Fingerprinted Vite production assets in /assets/ can be cached immutably for 1 year
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (normalizedPath.endsWith('.html')) {
        // HTML entry files get short cache with revalidation
        res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      } else if (normalizedPath.match(/\.(png|jpg|jpeg|gif|webp|svg|ico|woff2|ttf|mp3|wav)$/i)) {
        // Media assets and logos get 7 days cache with 24hr stale-while-revalidate window
        res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      }
    },
  };

  if (isDevSubdomain && fs.existsSync(devDistPath)) {
    return express.static(devDistPath, staticOptions)(req, res, () => {
      res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      res.sendFile(path.join(devDistPath, 'index.html'));
    });
  }

  if (isGamesSubdomain && fs.existsSync(gamesDistPath)) {
    return express.static(gamesDistPath, staticOptions)(req, res, () => {
      res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      res.sendFile(path.join(gamesDistPath, 'index.html'));
    });
  }

  if (isBeatsSubdomain && fs.existsSync(beatsDistPath)) {
    return serveAudioAssets(beatsDistPath, staticOptions)(req, res, () =>
      express.static(beatsDistPath, staticOptions)(req, res, () => {
        res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
        res.sendFile(path.join(beatsDistPath, 'index.html'));
      })
    );
  }

  if (isAppsSubdomain && fs.existsSync(webDistPath)) {
    if (req.path === '/' || req.path === '/index.html') {
      res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      return res.sendFile(path.join(webDistPath, 'apps.html'));
    }
    return express.static(webDistPath, staticOptions)(req, res, () => {
      res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      res.sendFile(path.join(webDistPath, 'apps.html'));
    });
  }

  if (fs.existsSync(webDistPath)) {
    return express.static(webDistPath, staticOptions)(req, res, () => {
      res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      res.sendFile(path.join(webDistPath, 'index.html'));
    });
  }

  next();
});

// Root info fallback when running headless API without built web client
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'Dangling Dice Studios™ REST API',
    version: '1.0.0',
    documentation: '/api',
  });
});

/**
 * ----------------------------------------------------
 * Central Error Handling Middleware
 * ----------------------------------------------------
 */
// 404 handler for unmapped endpoints
app.use(notFound);

// Global exception and error transformer
app.use(errorHandler);

/**
 * ----------------------------------------------------
 * Server Initialization
 * ----------------------------------------------------
 */
const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';

const server = app.listen(PORT, () => {
  console.log(`[Server] Running in ${NODE_ENV} mode on http://localhost:${PORT}`);
  console.log(`[API Docs] Base endpoint active at http://localhost:${PORT}/api`);
});

// In test environment, unref the server so the Node process can terminate cleanly when test assertions complete
if (NODE_ENV === 'test') {
  server.unref();
}

/**
 * ----------------------------------------------------
 * DevOps & SRE: Graceful Shutdown & Signal Trapping
 * ----------------------------------------------------
 */
export const gracefulShutdown = async (signal = 'SIGTERM') => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[Server] Received ${signal}. Draining connections for graceful shutdown...`);

  // Stop accepting new connections
  server.close(async () => {
    console.log('[Server] HTTP connections drained.');
    try {
      if (mongoose.connection.readyState === 1) {
        await mongoose.connection.close(false);
        console.log('[Database] MongoDB connection pool closed cleanly.');
      }
      if (redisClient && typeof redisClient.quit === 'function') {
        await redisClient.quit();
        console.log('[Cache] Redis connection closed cleanly.');
      }
      console.log('[Server] Graceful shutdown complete. Exiting.');
      if (process.env.NODE_ENV !== 'test') {
        process.exit(0);
      }
    } catch (err) {
      console.error('[Server] Error during graceful shutdown:', err.message);
      if (process.env.NODE_ENV !== 'test') {
        process.exit(1);
      }
    }
  });

  // Forced shutdown watchdog timer (10s maximum wait)
  setTimeout(() => {
    console.error('[Server] Forced shutdown timeout (10s) reached. Exiting immediately.');
    if (process.env.NODE_ENV !== 'test') {
      process.exit(1);
    }
  }, 10000).unref();
};

if (process.env.NODE_ENV !== 'test') {
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  process.on('unhandledRejection', (err) => {
    console.error(`[Unhandled Rejection Captured]:`, err?.message || err);
  });

  process.on('uncaughtException', (err) => {
    console.error(`[Uncaught Exception Captured]:`, err?.message || err);
    gracefulShutdown('uncaughtException');
  });
}

export default app;
export { server };
