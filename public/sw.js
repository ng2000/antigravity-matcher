const CACHE_NAME = "sutra-pwa-v3";
const OFFLINE_URL = "/offline";
const PRECACHE_URLS = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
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
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic API or authentication routes
  if (url.pathname.startsWith("/api/")) return;

  // Navigation requests: network-first, fall back to cached offline page
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL).then((res) => res || Response.error())
      )
    );
    return;
  }

  // Static icons / Next static assets: stale-while-revalidate
  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/_next/static/")
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetched = fetch(request)
          .then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    );
  }
});

// A notification carries nothing, so the phone asks what it is for. These four lines are the only
// words it ever shows: no name, no message, no profile detail.
const LINES = {
  interest: "You have a new interest on Sutra.",
  match: "You have a new match on Sutra.",
  message: "You have a new message on Sutra.",
};
const OTHER_LINE = "Something new is waiting for you on Sutra.";

self.addEventListener("push", (event) => {
  event.waitUntil(
    fetch("/api/me/summary?push=1", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({}))
      .then(({ notice }) =>
        self.registration.showNotification(LINES[notice] || OTHER_LINE, {
          tag: "sutra",
          renotify: true,
          icon: "/icons/icon-192.png",
          data: { url: notice === "message" ? "/dashboard?tab=chats" : "/dashboard?tab=interests" },
        })
      )
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((open) => (open.length ? open[0].focus() : self.clients.openWindow(event.notification.data.url)))
  );
});
