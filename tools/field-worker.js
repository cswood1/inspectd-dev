/* The inspector app's offline worker. Its version and file list are filled in at build time (vite.config.js).
   It keeps the page, its code, styles, fonts and the client's reference photo. Inspection data is not here:
   photos, recordings and answers live in the page's own storage. */
const CACHE = "inspectd-field-__VERSION__";
const PAGE = "/field.html";
const FILES = __FILES__;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([PAGE, ...FILES].map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith("inspectd-field-") && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

/* Weak signal is worse than none: after three seconds the kept page is used. */
async function page(request) {
  const kept = await caches.match(PAGE);
  if (!kept) return fetch(request);
  const wait = new Promise((resolve) => setTimeout(() => resolve(null), 3000));
  const fresh = fetch(request).then((res) => (res.ok ? res : null)).catch(() => null);
  return (await Promise.race([fresh, wait])) || kept;
}

async function file(request) {
  const kept = await caches.match(request, { ignoreVary: true });
  if (kept) return kept;
  const res = await fetch(request);
  if (/^https:\/\/fonts\.(googleapis|gstatic)\.com$/.test(new URL(request.url).origin)) {
    const copy = res.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.mode === "navigate") {
    event.respondWith(page(request));
    return;
  }
  const url = new URL(request.url);
  const mine = url.origin === self.location.origin && FILES.includes(url.pathname);
  const font = /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (mine || font) event.respondWith(file(request));
});
