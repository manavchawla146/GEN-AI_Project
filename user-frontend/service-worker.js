const APP_VERSION = 'v3::20251115';
const PRECACHE = `precache-${APP_VERSION}`;
const RUNTIME = `runtime-${APP_VERSION}`;

const PRECACHE_URLS = [
  '/',          // index.html
  '/offline.html',
  '/manifest.json'
];

function isStaticAssetRequest(req) {
  return req.destination === 'script' ||
         req.destination === 'style' ||
         req.destination === 'image' ||
         /\.((js|css|png|jpg|jpeg|svg|webp|woff2?))$/i.test(req.url);
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(PRECACHE)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== PRECACHE && k !== RUNTIME).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;

  if (req.method !== 'GET') {
    event.respondWith(fetch(req));
    return;
  }

  const url = new URL(req.url);

  // Cross-origin static assets -> try network then cache fallback for images/scripts served by CDN
  if (url.origin !== self.location.origin) {
    if (isStaticAssetRequest(req)) {
      event.respondWith(
        caches.open(RUNTIME).then(cache =>
          fetch(req).then(res => {
            if (res && res.status === 200) cache.put(req, res.clone());
            return res;
          }).catch(() => caches.match(req))
        )
      );
      return;
    }
    event.respondWith(fetch(req));
    return;
  }

  // Do not cache API endpoints or requests with Authorization
  if (url.pathname.startsWith('/api/') || req.headers.get('authorization')) {
    event.respondWith(
      fetch(req).catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // Static assets -> cache-first
  if (isStaticAssetRequest(req) || req.headers.get('accept')?.includes('text/css') || req.headers.get('accept')?.includes('application/javascript')) {
    event.respondWith(
      caches.match(req).then(cachedResp => {
        if (cachedResp) return cachedResp;
        return caches.open(RUNTIME).then(cache =>
          fetch(req).then(response => {
            if (response && response.status === 200) cache.put(req, response.clone());
            return response;
          }).catch(() => caches.match('/offline.html'))
        );
      })
    );
    return;
  }

  // Navigation requests -> network-first then fallback to cache/offline
  if (req.mode === 'navigate' || (req.headers.get('accept') && req.headers.get('accept').includes('text/html'))) {
    event.respondWith(
      fetch(req).then(resp => resp).catch(() => caches.match(req).then(cached => cached || caches.match('/offline.html')))
    );
    return;
  }

  // Default fallback
  event.respondWith(fetch(req).catch(() => caches.match(req)));
});
