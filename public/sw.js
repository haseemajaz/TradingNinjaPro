// TradingNinjaPro service worker (v37; precache strategy v44).
//
// Deliberately minimal, because the app is a live-data terminal:
//   - Navigations are NETWORK-FIRST, so a deploy is picked up immediately;
//     the cached shell is only a fallback when the network is unreachable.
//     Market data is never served from this cache — offline, the app's own
//     feed guards pause trading, exactly as designed.
//   - Content-hashed build assets (/assets/*) are CACHE-FIRST: their names
//     change when their content does, so a cached copy can never go stale.
//   - Cross-origin requests (Binance, TradingView) are never intercepted.
// Account data lives in IndexedDB (localStorage mirror), not here; this
// worker caches only the static shell and bundles. Bump CACHE_VERSION on
// any change to this file's strategy so old caches are dropped on
// activate — and whenever the precache SCOPE changes in vite.config.ts,
// even if this file's logic does not: browsers only reinstall the worker
// when this file itself changes (v46 F5; v45's scope change shipped
// without a bump and relied on the trim to self-heal).
//
// v42: the asset cache is also TRIMMED on activate. Hashed names mean a
// changed file lands under a new URL, so without a bound every deploy's
// superseded assets would accumulate in the cache forever; the trim keeps
// the newest MAX_ASSET_ENTRIES asset responses (a single deploy ships
// roughly 75) and deletes the rest, oldest first.
//
// v44: the entry chunks are PRECACHED at install from dist/precache.json
// (emitted by the build; see vite.config.ts). Runtime caching alone only
// sees requests made after this worker takes control, so on a first visit
// the entry chunks raced ahead of activation and were never cached — an
// offline reload then served the shell HTML with nothing to run it and
// rendered a blank page. Precaching closes that first-visit gap; deeper
// chunks (per-symbol demo data) still cache at runtime on first use.

const CACHE_VERSION = "tnp-shell-v3";
const CORE = ["./", "./index.html", "./manifest.json", "./brand.svg"];

// Best-effort per URL: one bad entry must not sink the whole precache.
async function addAllSettled(cache, urls) {
  await Promise.allSettled(urls.map((url) => cache.add(url)));
}

async function precacheEntryAssets(cache) {
  try {
    const response = await fetch("./precache.json", { cache: "reload" });
    if (response.ok) {
      const list = await response.json();
      if (Array.isArray(list) && list.length) {
        await addAllSettled(cache, list.map((f) => `./${f}`));
        return;
      }
    }
  } catch {
    // No manifest (older deploy): fall through to discovery.
  }
  // Fallback: discover the entry assets named by the served index.html.
  try {
    const response = await fetch("./index.html", { cache: "reload" });
    if (!response.ok) return;
    const html = await response.text();
    const assets = new Set();
    for (const match of html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)) {
      assets.add(new URL(match[1], self.location.href).href);
    }
    await addAllSettled(cache, [...assets]);
  } catch {
    // Discovery is best-effort: the CORE shell still installs, and runtime
    // caching fills the rest on the first controlled load.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(async (cache) => {
        await cache.addAll(CORE);
        await precacheEntryAssets(cache);
      })
      .then(() => self.skipWaiting()),
  );
});

const MAX_ASSET_ENTRIES = 150;

// The current precache list, resolved to absolute URLs. The activate trim
// must never evict these: cache keys are insertion-ordered, so the v42
// oldest-first trim would otherwise eat the precached shell chunks first
// once runtime caching (demo data bundles) fills the cache past the cap.
async function precacheUrls() {
  const urls = new Set(CORE.map((f) => new URL(f, self.location.href).href));
  try {
    const response = await fetch("./precache.json");
    if (response.ok) {
      const list = await response.json();
      if (Array.isArray(list)) for (const f of list) urls.add(new URL(`./${f}`, self.location.href).href);
    }
  } catch {
    // Offline activate: protect CORE only; the trim stays as bounded as v42.
  }
  return urls;
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => caches.open(CACHE_VERSION))
      .then(async (cache) => {
        const keep = await precacheUrls();
        const requests = await cache.keys();
        const assets = requests.filter((request) => new URL(request.url).pathname.includes("/assets/") && !keep.has(request.url));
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
      // ignoreVary: the preview/static servers answer `Vary: Origin`, and
      // the precache's install-time fetches carry different Origin headers
      // than the page's module requests — a plain match would miss every
      // precached chunk and the offline shell would render blank (v44).
      caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request).then((response) => {
        const copy = response.clone();
        void caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        return response;
      })),
    );
  }
});
