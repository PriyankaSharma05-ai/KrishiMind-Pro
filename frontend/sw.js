// KrishiMind Pro — Service Worker
// Strategy:
//  - App shell (html/css/js/icons): cache-first, so the site loads instantly
//    and works offline once visited.
//  - API calls (/api/...): network-first, since crop scans / sensor data /
//    login must always be fresh. Falls back to a friendly offline JSON error
//    if there's truly no connection.

const CACHE_VERSION = "krishimind-v1";
const APP_SHELL = [
  "/index.html",
  "/about.html",
  "/dashboard.html",
  "/features.html",
  "/login.html",
  "/register.html",
  "/scan.html",
  "/css/style.css",
  "/js/auth.js",
  "/js/dashboard.js",
  "/js/main.js",
  "/js/scan.js",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-512-maskable.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never cache cross-origin requests (fonts CDN, etc.) — let the browser
  // handle those normally.
  if (url.origin !== self.location.origin) return;

  // API calls: network-first, no caching of farmer data.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response(
          JSON.stringify({
            success: false,
            message: "You're offline. Reconnect to sync with KrishiMind.",
          }),
          { headers: { "Content-Type": "application/json" }, status: 503 }
        )
      )
    );
    return;
  }

  // App shell: cache-first, fall back to network, then update the cache.
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
