// Minimal network-first service worker enabling PWA installation ("Add to Home Screen").
// Intentionally does NOT call skipWaiting() or clients.claim() automatically so new
// deployments never hijack or freeze an active camera session; updates are announced
// in-app and only applied when the user explicitly taps Update.
self.addEventListener("install", () => {
  // Wait peacefully until the user chooses to apply the update.
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", () => {
  // Do not force-claim active clients mid-session.
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  // Let cross-origin requests and version.json checks bypass the SW thread completely.
  if (url.origin !== self.location.origin || url.pathname.endsWith("/version.json")) {
    return;
  }
  event.respondWith(fetch(event.request));
});
