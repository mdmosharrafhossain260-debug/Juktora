/* Juktora Facebook-Style Offline Service Worker */
try {
  importScripts('/sw-notifications.js');
} catch {}
const CACHE_NAME = 'juktora-fb-offline-v5';

const CORE_SHELL_URLS = [
  '/',
  '/index.html',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/custom-theme.css',
];

const OFFLINE_SVG_PLACEHOLDER =
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" fill="#242526"/><circle cx="200" cy="165" r="56" fill="#3a3b3c"/><path d="M96 336c12-56 54-92 104-92s92 36 104 92" fill="#3a3b3c"/></svg>';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of CORE_SHELL_URLS) {
        try {
          const res = await fetch(url, { cache: 'no-cache' });
          if (res && res.ok) {
            await cache.put(url, res.clone());
          }
        } catch {
          // Ignore individual pre-cache failure if installing offline
        }
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('juktora-fb-offline-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

// Handle instant app updates & warm offline cache messages
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'PURGE_APP_SHELL_CACHE') {
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(CACHE_NAME);
          const requests = await cache.keys();
          for (const req of requests) {
            try {
              const u = new URL(req.url);
              const isMediaVault = u.pathname.startsWith('/api/media/');
              if (!isMediaVault) {
                await cache.delete(req);
              }
            } catch {}
          }
          for (const shellUrl of ['/', '/index.html']) {
            try {
              const fresh = await fetch(shellUrl, { cache: 'no-store' });
              if (fresh && fresh.ok) {
                await cache.put(shellUrl, fresh.clone());
              }
            } catch {}
          }
        } catch {}
      })()
    );
    return;
  }

  if (data.type !== 'WARM_OFFLINE_CACHE' || !Array.isArray(data.urls)) return;

  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const rawUrl of data.urls) {
        if (typeof rawUrl !== 'string' || !rawUrl.startsWith('http')) continue;
        try {
          const parsed = new URL(rawUrl);
          if (parsed.pathname.startsWith('/api/live')) continue;
          const existing = await cache.match(rawUrl);
          if (existing) continue;
          const isSameOrigin = parsed.origin === self.location.origin;
          const res = await fetch(
            rawUrl,
            isSameOrigin ? { credentials: 'same-origin' } : { mode: 'no-cors' }
          );
          if (res && (res.ok || res.type === 'opaque')) {
            await cache.put(rawUrl, res.clone());
          }
        } catch {
          // Safe ignore when offline
        }
      }
    })
  );
});

function shouldCacheResponse(request, response) {
  if (!response) return false;
  if (response.type === 'opaque') {
    return request.destination === 'image' || request.destination === 'font';
  }
  return response.status === 200;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Skip real-time live stream frame polling
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/live')) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(JSON.stringify({ streams: [], offline: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
      )
    );
    return;
  }

  // 1. Navigation requests (opening app / refreshing URL with data OFF)
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request, { cache: 'no-store' });
          if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put('/', networkResponse.clone());
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const cachedExact = await cache.match(request);
          if (cachedExact) return cachedExact;
          const cachedRoot = (await cache.match('/')) || (await cache.match('/index.html'));
          if (cachedRoot) return cachedRoot;
          return new Response('Offline', { status: 503 });
        }
      })()
    );
    return;
  }

  // 2. API GET state endpoints (/api/users, /api/platform/state, etc.) -> strictly fresh network when online, cached JSON only when truly offline
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request, { cache: 'no-store' });
          const contentType = (networkResponse.headers.get('content-type') || '').toLowerCase();
          if (networkResponse && networkResponse.ok && contentType.includes('application/json')) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(url.pathname, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          if (url.searchParams.get('force') !== '1') {
            const cache = await caches.open(CACHE_NAME);
            const cached = (await cache.match(url.pathname)) || (await cache.match(request, { ignoreSearch: true }));
            if (cached) return cached;
          }
          return new Response(JSON.stringify({ offline: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      })()
    );
    return;
  }

  // 3. Scripts, Vite modules, CSS, Fonts, Icons, and Images -> NetworkFirst when online, instant Cache when data is OFF
  event.respondWith(
    (async () => {
      try {
        const isAppAsset =
          request.destination === 'script' ||
          request.destination === 'style' ||
          request.destination === 'worker' ||
          url.pathname.startsWith('/src/') ||
          url.pathname.startsWith('/assets/');
        const networkResponse = await fetch(
          request,
          isAppAsset ? { cache: 'no-cache' } : undefined
        );
        if (shouldCacheResponse(request, networkResponse)) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        const exactMatch = await cache.match(request);
        if (exactMatch) return exactMatch;

        const ignoreSearchMatch = await cache.match(request, { ignoreSearch: true });
        if (ignoreSearchMatch) return ignoreSearchMatch;

        if (request.destination === 'image') {
          return new Response(OFFLINE_SVG_PLACEHOLDER, {
            status: 200,
            headers: {
              'Content-Type': 'image/svg+xml',
              'Cache-Control': 'no-store',
            },
          });
        }

        return new Response('', { status: 504 });
      }
    })()
  );
});
