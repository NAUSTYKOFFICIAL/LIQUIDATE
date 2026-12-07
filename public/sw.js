/* Liquidate service worker: the app opens offline. Data and photos are handled by the app itself
   (IndexedDB + sync queue), so only the app's own files are cached here. Bump VERSION on every deploy. */
const VERSION = "liq-v1";
const SHELL = ["./", "index.html", "app.js", "platform.js", "go.js", "config.js", "vendor/supabase.js", "vendor/qrcode.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/maskable-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: "reload"})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k.startsWith("liq-")).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  // Fonts: cache after first use.
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(VERSION + "-fonts").then(async c => (await c.match(req)) || fetch(req).then(r => { c.put(req, r.clone()); return r; }).catch(() => Response.error())));
    return;
  }
  if (url.origin !== location.origin) return; // Supabase, AI, storage: always live
  // App files: network first (so updates land), cache when offline. Strip ?v= so one copy is kept.
  const key = new Request(url.origin + url.pathname);
  // cache: "no-cache" revalidates with the server, so GitHub Pages' 10-minute browser cache can't mix old and new files.
  e.respondWith(fetch(req, {cache: "no-cache"}).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put(key, r.clone())); return r; })
    .catch(async () => (await caches.match(key)) || (req.mode === "navigate" ? caches.match("index.html") : Response.error())));
});
