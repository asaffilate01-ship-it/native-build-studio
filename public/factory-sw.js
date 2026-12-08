/* Cache only the public offline fallback, never authenticated responses. */
const CACHE = "native-build-studio-offline-v1";
const OFFLINE = "/factory-offline.html";
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.add(new Request(OFFLINE, { cache: "reload", credentials: "omit" }))
  ));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith("native-build-studio-offline-") && key !== CACHE)
      .map((key) => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate" ||
      new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(async () => {
    const fallback = await caches.match(OFFLINE);
    return fallback || Response.error();
  }));
});
