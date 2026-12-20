// Offline cache: page, scripts, fonts, engine and data. Nothing about the user is cached.
const V = "raksha-v5", FILES = ["./", "./index.html", "./styles.css", "./app.js", "./i18n.js", "./offlinemap.js", "../src/engine/rank.js", "../public/hospitals.json", "../public/tn_districts.json", "../public/tn_highways_ne.json",
  "./logo.svg", "./fonts/noto-sans-tamil-tamil-400-normal.woff2", "./fonts/noto-sans-tamil-tamil-700-normal.woff2", "./fonts/atkinson-hyperlegible-latin-400-normal.woff2", "./fonts/atkinson-hyperlegible-latin-700-normal.woff2"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => Promise.all(FILES.map((f) => c.add(f).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const k = r.clone(); caches.open(V).then((c) => c.put(e.request, k)); return r; }).catch(() => caches.match(e.request)));
});
