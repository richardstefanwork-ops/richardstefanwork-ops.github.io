/* NaučMa web – service worker. Build: 20261210174623
 * Network first (revalidated with the server on every launch), so a new deploy is picked up on the
 * next launch. The cache is only a fallback for offline use. */
const CACHE = 'naucma-runtime-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;           // AI APIs and other hosts go straight to the network
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  if (url.pathname.endsWith('/sw.js')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = url.origin + url.pathname;                    // ?v= queries share one cache entry
    try {
      const fresh = await fetch(req, { cache: 'no-cache' });  // revalidates with GitHub Pages (304 when unchanged)
      if (fresh && fresh.ok && fresh.type === 'basic') cache.put(key, fresh.clone()).catch(() => {});
      return fresh;
    } catch (err) {
      const cached = await cache.match(key) || (req.mode === 'navigate' ? await cache.match(scope.href) : undefined);
      if (cached) return cached;
      throw err;
    }
  })());
});
