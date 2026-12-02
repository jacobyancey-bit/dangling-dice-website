// Dangling Beats Studio™ Service Worker
// v2: v1 could store the Beats page under a missing sample's URL and never refreshed anything, so
// its whole cache is deleted.
const CACHE_PREFIX = 'dds-beats-';
const CACHE_NAME = 'dds-beats-v2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

const CACHEABLE = /\.(js|css|png|jpg|svg|woff2|wav|mp3|ogg|opus|m4a)$/;
const AUDIO = /\.(wav|mp3|ogg|opus|m4a)$/;
// URLs whose content never changes: hashed build files and versioned instrument packs
const IMMUTABLE = /^\/(assets|packs)\//;

function cacheable(url, res) {
  if (!res.ok || !CACHEABLE.test(url.pathname)) return false;
  const type = res.headers.get('content-type') || '';
  if (/text\/html/i.test(type)) return false;
  return !AUDIO.test(url.pathname) || /^(audio\/|application\/(ogg|octet-stream))/i.test(type);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  // Instrument packs from the sounds host: src/engine/loader.js keeps its own copies
  if (url.origin !== self.location.origin && url.pathname.startsWith('/packs/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(request).then((hit) => hit || Response.error())));
    return;
  }
  if (!CACHEABLE.test(url.pathname)) return;

  const update = async () => {
    const res = await fetch(request);
    if (cacheable(url, res)) {
      const copy = res.clone();
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, copy).catch(() => {}); // e.g. storage full, or a partial response
    }
    return res;
  };

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached && IMMUTABLE.test(url.pathname)) return cached;
    const fresh = update();
    if (!cached) return fresh;
    event.waitUntil(fresh.catch(() => {})); // refreshed for next time
    return cached;
  })());
});
