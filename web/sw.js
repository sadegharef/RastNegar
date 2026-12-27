/* RastNegar Offline PWA Service Worker
 * Cache-first for local fonts, icons, and branding assets.
 * Stale-while-revalidate for HTML, CSS, JS, and web manifest.
 */

const CACHE_NAME = "rastnegar-web-v4";

const PRECACHE_PATHS = [
  "./",
  "./index.html",
  "./landing.css",
  "./landing.js",
  "./shared/tokens.css",
  "./app/",
  "./app/index.html",
  "./app/app.css",
  "./app/app.js",
  "./app/markdown.js",
  "./app/manifest.webmanifest",
  "./assets/fonts/Vazirmatn-Regular.ttf",
  "./assets/fonts/Vazirmatn-Bold.ttf",
  "./assets/branding/app-icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        const urls = PRECACHE_PATHS.map((p) => new URL(p, self.registration.scope).href);
        return cache.addAll(urls);
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isAsset = url.pathname.includes("/assets/");

  if (isAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone());
        }
        return fresh;
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      const networkPromise = fetch(req)
        .then((fresh) => {
          if (fresh && fresh.ok) {
            cache.put(req, fresh.clone());
          }
          return fresh;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const fresh = await networkPromise;
      return fresh || Response.error();
    })
  );
});
