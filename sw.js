'use strict';

const CACHE_NAME = 'obd2-redesign-v1';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './app.css',
  './ui.js',
  './vin-database.js',
  './fonts/Barlow-400-latin-ext.woff2',
  './fonts/Barlow-400-latin.woff2',
  './fonts/Barlow-500-latin-ext.woff2',
  './fonts/Barlow-500-latin.woff2',
  './fonts/Barlow-600-latin-ext.woff2',
  './fonts/Barlow-600-latin.woff2',
  './fonts/Barlow-700-latin-ext.woff2',
  './fonts/Barlow-700-latin.woff2',
  './fonts/BarlowSemiCondensed-500-latin-ext.woff2',
  './fonts/BarlowSemiCondensed-500-latin.woff2',
  './fonts/BarlowSemiCondensed-600-latin-ext.woff2',
  './fonts/BarlowSemiCondensed-600-latin.woff2',
  './fonts/BarlowSemiCondensed-700-latin-ext.woff2',
  './fonts/BarlowSemiCondensed-700-latin.woff2',
  './fonts/fonts.css',
  './db-store.js',
  './vin-garage.js',
  './gforce-engine.js',
  './ble-core.js',
  './telemetry-engine.js',
  './diagnostics-guard.js',
  './trip-recorder.js',
  './demo-sim.js',
  './manifest.json',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon.svg',
  './lib/leaflet/leaflet.js',
  './lib/leaflet/leaflet.css'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL_ASSETS.map(async (asset) => {
          try {
            const response = await fetch(asset, { cache: 'reload' });
            if (response && response.ok) {
              await cache.put(asset, response);
            }
          } catch (_) {
            // Ignore individual offline pre-cache misses during install.
          }
        })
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

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (!request || request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }

  // Only intercept same-origin app shell; external APIs/tiles go direct to network
  if (url.origin !== self.location.origin) return;

  event.respondWith(staleWhileRevalidateWithTimeout(request));
});

async function fetchWithTimeout(request, timeoutMs) {
  if (typeof AbortController === 'undefined') {
    return fetch(request);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function staleWhileRevalidateWithTimeout(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });

  const networkPromise = fetchWithTimeout(request, 2500)
    .then((networkResponse) => {
      if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
        cache.put(request, networkResponse.clone()).catch(() => {});
      }
      return networkResponse;
    })
    .catch(() => null);

  if (cached) {
    // Return cached shell immediately for 0ms mountain/offline startup, refresh in background
    return cached;
  }

  const net = await networkPromise;
  if (net) return net;

  if (request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html')) {
    const fallback = (await cache.match('./index.html')) || (await cache.match('./'));
    if (fallback) return fallback;
  }

  return new Response('Offline — OBD 2.0 Telemetry cache unavailable.', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
