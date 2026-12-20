const CACHE_NAME = 'fuzion-static-v1';

const PRECACHE_ASSETS = [
  '/manifest.webmanifest',
  '/logo/Icon.png',
  '/logo/Icon.svg',
  '/fuzion-logo.jpg',
];

const BYPASS_PREFIXES = [
  '/api/',
  '/auth/',
  '/admin/',
  '/teacher/',
  '/student/',
  '/parent/',
  '/crm/',
];

const BYPASS_EXACT = new Set([
  '/api',
  '/auth',
  '/admin',
  '/teacher',
  '/student',
  '/parent',
  '/crm',
]);

function isBypassPath(pathname) {
  if (BYPASS_EXACT.has(pathname)) return true;
  return BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isImmutableStaticAsset(pathname) {
  return pathname.startsWith('/_next/static/');
}

function isBrandStaticAsset(pathname) {
  return (
    pathname === '/manifest.webmanifest' ||
    pathname === '/fuzion-logo.jpg' ||
    pathname.startsWith('/logo/')
  );
}

function isCacheableResponse(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') {
    return false;
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    return false;
  }
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('fuzion-static-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET requests (POST/PUT/PATCH/DELETE, auth mutations, etc.)
  if (request.method !== 'GET') return;

  // Never intercept navigation/HTML document requests so auth cookies & roles stay fresh
  if (request.mode === 'navigate') return;

  // Respect explicit no-store and authenticated Authorization requests
  if (request.cache === 'no-store' || request.headers.has('authorization')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return;

  // Always network-only bypass for API, auth, role portals, and CRM paths
  if (isBypassPath(url.pathname)) return;

  // Cache-first for content-hashed Next.js static bundles
  if (isImmutableStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;

        const response = await fetch(request);
        if (isCacheableResponse(response)) {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      })
    );
    return;
  }

  // Network-first with static fallback for manifest and brand icons
  if (isBrandStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetch(request);
          if (isCacheableResponse(response)) {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return Response.error();
        }
      })
    );
  }
});
