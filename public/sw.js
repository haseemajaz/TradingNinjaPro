// TradingNinjaPro service worker (v37).
//
// Deliberately minimal, because the app is a live-data terminal:
//   - Navigations are NETWORK-FIRST, so a deploy is picked up immediately;
//     the cached shell is only a fallback when the network is unreachable.
//     Market data is never served from this cache — offline, the app's own
//     feed guards pause trading, exactly as designed.
//   - Content-hashed build assets (/assets/*) are CACHE-FIRST: their names
//     change when their content does, so a cached copy can never go stale.
//   - Cross-origin requests (Binance, TradingView) are never intercepted.
// Account data lives in localStorage, not here; this worker caches only the
// static shell and bundles. Bump CACHE_VERSION on any change to this file's
// strategy so old caches are dropped on activate.
//
// v42: the asset cache is also TRIMMED on activate. Hashed names mean a
// changed file lands under a new URL, so without a bound every deploy's
// superseded assets would accumulate in the cache forever; the trim keeps
// the newest MAX_ASSET_ENTRIES asset responses (a single deploy ships
// roughly 75) and deletes the rest, oldest first.

const CACHE_VERSION = "tnp-shell-v1";
const CORE = ["./", "./index.html", "./manifest.json", "./brand.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting()),
  );
});

const MAX_ASSET_ENTRIES = 150;

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => caches.open(CACHE_VERSION))
      .then(async (cache) => {
        const requests = await cache.keys();
        const assets = requests.filter((request) => new URL(request.url).pathname.includes("/assets/"));
        const excess = assets.slice(0, Math.max(0, assets.length - MAX_ASSET_ENTRIES));
        await Promise.all(excess.map((request) => cache.delete(request)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          void caches.open(CACHE_VERSION).then((cache) => cache.put("./index.html", copy));
          return response;
        })
        .catch(() => caches.match("./index.html")),
    );
    return;
  }

  if (url.pathname.includes("/assets/")) {
    event.respondWith(
      caches.match(request).then((hit) => hit ?? fetch(request).then((response) => {
        const copy = response.clone();
        void caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        return response;
      })),
    );
  }
});
