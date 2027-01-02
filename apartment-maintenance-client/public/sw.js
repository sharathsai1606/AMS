// Lets the installed app open quickly and say "offline" properly.
// Only the app's own files are kept. Nothing from /api is ever stored: money
// figures must be current, and must not stay on a shared phone.
const CACHE = "sv-prime-shell-v1";
const SHELL = ["/", "/favicon.svg", "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const keep = async (key, response) => {
  if (response.ok) await (await caches.open(CACHE)).put(key, response.clone());
  return response;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api")) return;

  if (request.mode === "navigate") {
    // Newest page when online; the saved one when not.
    event.respondWith(fetch(request).then((res) => keep("/", res)).catch(() => caches.match("/")));
  } else if (url.pathname.startsWith("/assets/")) {
    // Build files are named by their content, so a saved copy never goes stale.
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => keep(request, res))));
  } else {
    event.respondWith(fetch(request).then((res) => keep(request, res)).catch(() => caches.match(request)));
  }
});
