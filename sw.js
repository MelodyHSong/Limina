// Offline-first, cache-first PWA Service Worker for Limina.
// Precaches the entire local app shell so Limina boots & shoots 100% locally
// (including in Airplane Mode / zero-signal locations) without network errors.
// Strips Cloudflare Pages' /index.html -> / redirect flag so iOS Safari never
// throws "Response served by service worker has redirections".
const CACHE_NAME = "limina-shell-2026-12-15.65";

const PRECACHE_URLS = [
  "./",
  "./darkroom/",
  "./manifest.webmanifest",
  "./manifest.webmanifest?v=65",
  "./css/styles.css?v=65",
  "./css/darkroom.css?v=65",
  "./js/dev-lock.js?v=65",
  "./js/filters.js?v=65",
  "./js/audio-fx.js?v=65",
  "./js/tapes-db.js?v=65",
  "./js/camera.js?v=65",
  "./js/main.js?v=65",
  "./js/darkroom-atmo.js?v=65",
  "./js/darkroom.js?v=65",
  "./assets/favicon.svg",
  "./assets/favicon.svg?v=65",
  "./assets/logo.png",
  "./assets/logo.png?v=65",
  "./assets/paper-saucer-logo.png",
  "./assets/paper-saucer-logo.png?v=65",
  "./assets/gold-sakura.png",
  "./assets/gold-sakura.png?v=65",
  "./assets/arym.jpg",
  "./assets/arym.jpg?v=65",
  "./assets/mark.svg"
];

// iOS Safari rejects any navigation Response whose `.redirected` flag is true.
// Rebuilding the Response with its body + headers produces a clean non-redirected Response.
async function toCleanResponse(resp) {
  if (!resp || !resp.redirected) return resp;
  const body = await resp.arrayBuffer();
  const headers = new Headers(resp.headers);
  return new Response(body, {
    status: resp.status,
    statusText: resp.statusText,
    headers
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          try {
            const resp = await fetch(new Request(url, { cache: "reload" }));
            if (resp && resp.ok) {
              const clean = await toCleanResponse(resp);
              await cache.put(url, clean);
            }
          } catch {
            // Skip individual non-critical precache misses so install remains resilient
          }
        })
      );
    })
  );
  // Intentionally do NOT call skipWaiting() here; wait for explicit user Update action.
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  // Do not force-claim active camera sessions mid-recording.
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  // Bypass SW for cross-origin URLs (e.g. GitHub avatar) and live version.json update checks
  if (url.origin !== self.location.origin || url.pathname.endsWith("/version.json")) {
    return;
  }

  // App navigation: serve clean non-redirected cached "./" or "./darkroom/" for Airplane Mode launch
  if (event.request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const isDarkroom = url.pathname.includes("/darkroom");
        const cacheKey = isDarkroom ? "./darkroom/" : "./";
        const cached = (await cache.match(cacheKey)) || (await caches.match(cacheKey));
        if (cached) return toCleanResponse(cached);

        try {
          const networkResp = await fetch(event.request);
          if (networkResp && networkResp.ok) {
            const clean = await toCleanResponse(networkResp);
            cache.put(cacheKey, clean.clone()).catch(() => { });
            return clean;
          }
          return toCleanResponse(networkResp);
        } catch {
          return new Response(
            "<!doctype html><meta charset='utf-8'><title>Limina Offline</title><body style='background:#121519;color:#f5f2dc;font-family:sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:2rem;text-align:center'><div><h1>Limina</h1><p>Open once while online to finish saving offline files.</p></div></body>",
            { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        }
      })()
    );
    return;
  }

  // Same-origin static assets: cache-first with clean non-redirected responses & safe offline fallback
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached =
        (await cache.match(event.request)) ||
        (await cache.match(event.request, { ignoreSearch: true })) ||
        (await caches.match(event.request, { ignoreSearch: true }));
      if (cached) return toCleanResponse(cached);

      try {
        const networkResp = await fetch(event.request);
        if (networkResp && networkResp.ok && networkResp.type === "basic") {
          const clean = await toCleanResponse(networkResp);
          cache.put(event.request, clean.clone()).catch(() => { });
          return clean;
        }
        return networkResp;
      } catch {
        return new Response("", { status: 504, statusText: "Offline" });
      }
    })()
  );
});
