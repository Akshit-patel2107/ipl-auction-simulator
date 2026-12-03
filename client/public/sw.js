const CACHE_NAME = 'ipl-auction-shell-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-only pass-through for multiplayer/live API/Socket requests; light fallback only on navigation error
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.url.includes('/api/') || req.url.includes('/socket.io/')) {
    return;
  }
  event.respondWith(
    fetch(req).catch(() => caches.match(req))
  );
});
