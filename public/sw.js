// Minimal network-first Service Worker so CiteFlow is installable as a PWA
// without caching API responses or interfering with live NDJSON/SSE streaming.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/api/")) return;
  // Pass through directly to network (keeps auth, streaming & data always fresh)
  event.respondWith(fetch(event.request));
});
