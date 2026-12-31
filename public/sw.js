// Minimal network-first Service Worker so CiteFlow is installable as a PWA
// without caching API responses or intercepting cross-origin assets (e.g. Google avatars).
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  // Never intercept cross-origin requests (avoids CSP connect-src blocking Google avatars)
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }
  event.respondWith(fetch(event.request));
});
