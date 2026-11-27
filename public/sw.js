const CACHE_NAME = 'cheema-apex-cache-v2';

const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-maskable.svg',
  '/favicon.ico',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/assets/aistudio/file_00000000086882089177811289b678e4_dbb0fcd3.png',
  '/audio/track-01.mp3',
  '/audio/track-02.mp3',
  '/audio/track-03.mp3',
  '/audio/track-04.mp3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        PRECACHE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

// Support HTTP Range requests cleanly from cached audio files when offline
async function createRangeResponse(request, cachedResponse) {
  const rangeHeader = request.headers.get('range');
  if (!rangeHeader || !cachedResponse) {
    return cachedResponse;
  }

  const buffer = await cachedResponse.arrayBuffer();
  const bytesMatch = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
  if (!bytesMatch) {
    return cachedResponse;
  }

  const start = Number(bytesMatch[1]);
  const end = bytesMatch[2] ? Math.min(Number(bytesMatch[2]), buffer.byteLength - 1) : buffer.byteLength - 1;
  const sliced = buffer.slice(start, end + 1);

  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cachedResponse.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${buffer.byteLength}`,
      'Content-Length': String(sliced.byteLength),
      'Accept-Ranges': 'bytes'
    }
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Handle Range requests (used by <audio> playback)
  if (request.headers.has('range')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cleanUrl = url.pathname;
        const cached = await cache.match(cleanUrl);
        if (cached) {
          return createRangeResponse(request, cached);
        }
        try {
          const networkResponse = await fetch(request);
          return networkResponse;
        } catch {
          return new Response('', { status: 503, statusText: 'Service Unavailable' });
        }
      })
    );
    return;
  }

  // Navigation requests: network first, fall back to cached index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || (await caches.match('/index.html')) || (await caches.match('/'));
        })
    );
    return;
  }

  // Static assets, JS/CSS bundles, 3D assets, images, audio, and Google Fonts: Cache-First + background refresh
  const isCacheableOrigin =
    url.origin === self.location.origin ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com';

  if (!isCacheableOrigin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) {
        // Quietly refresh in background for non-audio same-origin files
        if (url.origin === self.location.origin && !url.pathname.startsWith('/audio/')) {
          fetch(request)
            .then((fresh) => {
              if (fresh && fresh.status === 200) {
                cache.put(request, fresh.clone());
              }
            })
            .catch(() => undefined);
        }
        return cached;
      }

      try {
        const networkResponse = await fetch(request);
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
          cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        return new Response('', { status: 503, statusText: 'Service Unavailable' });
      }
    })
  );
});
