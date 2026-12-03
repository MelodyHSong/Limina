// Offline-first, cache-first PWA Service Worker for Limina.
// Precaches the entire local app shell so Limina boots & shoots 100% locally
// (including in Airplane Mode / zero-signal locations) without network errors.
// New builds install quietly in the background and wait until the user taps
// Update in Settings — never hijacking an active camera session.
const CACHE_NAME = "limina-shell-2026-12-02.29";

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./manifest.webmanifest?v=29",
  "./css/styles.css?v=29",
  "./js/dev-lock.js?v=29",
  "./js/filters.js?v=29",
  "./js/camera.js?v=29",
  "./js/main.js?v=29",
  "./assets/favicon.svg",
  "./assets/favicon.svg?v=29",
  "./assets/logo.png",
  "./assets/logo.png?v=29",
  "./assets/mark.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Fetch fresh copies from network so the new cache never copies stale HTTP cache entries
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          try {
            const resp = await fetch(new Request(url, { cache: "reload" }));
            if (resp && resp.ok) {
              await cache.put(url, resp);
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

  // App navigation: serve cached index.html immediately so Airplane Mode & offline launch always work
  if (event.request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached =
          (await cache.match("./index.html")) ||
          (await cache.match("./")) ||
          (await caches.match("./index.html"));
        if (cached) return cached;

        try {
          const networkResp = await fetch(event.request);
          if (networkResp && networkResp.ok) {
            cache.put("./index.html", networkResp.clone()).catch(() => {});
          }
          return networkResp;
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

  // Same-origin static assets: cache-first with safe offline fallback (never rejects respondWith)
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached =
        (await cache.match(event.request)) ||
        (await cache.match(event.request, { ignoreSearch: true })) ||
        (await caches.match(event.request, { ignoreSearch: true }));
      if (cached) return cached;

      try {
        const networkResp = await fetch(event.request);
        if (networkResp && networkResp.ok && networkResp.type === "basic") {
          cache.put(event.request, networkResp.clone()).catch(() => {});
        }
        return networkResp;
      } catch {
        return new Response("", { status: 504, statusText: "Offline" });
      }
    })()
  );
});
