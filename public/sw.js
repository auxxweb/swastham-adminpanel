/**
 * Swastam Studio service worker.
 *
 * Caches ONLY the app itself (HTML shell, hashed JS/CSS, icons, fonts) so the
 * studio opens quickly and offline. It never caches API responses or anything
 * from another origin: leads, content and account data always come fresh from
 * the server and are never stored by this worker.
 *
 * Works at the domain root or under a sub-path (e.g. /swastham-adminpanel/).
 */
const BUILD = "__BUILD_ID__";
const CACHE = `swastam-studio-${BUILD}`;
const BASE = new URL(self.registration.scope).pathname; // "/" or "/swastham-adminpanel/"
const SHELL = ["", "index.html", "offline.html", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png"].map((p) => BASE + p);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("swastam-studio-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The page asks the new version to take over when the user clicks "Update".
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API, Cloudinary, website: never touched
  if (!url.pathname.startsWith(BASE)) return;
  const rel = url.pathname.slice(BASE.length);
  if (rel.startsWith("api/")) return;

  // Pages: network first, fall back to the cached app shell, then the offline page.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(BASE + "index.html", res.clone()));
          return res;
        })
        .catch(async () => (await caches.match(BASE + "index.html")) || (await caches.match(BASE + "offline.html")))
    );
    return;
  }

  // Hashed build files, icons and fonts never change: cache first.
  if (/^(assets|icons)\//.test(rel) || rel === "manifest.webmanifest") {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok && res.type === "basic") {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
  }
});
