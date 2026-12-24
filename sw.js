// Keeps a copy of the planner's own files so it opens without a connection. Your entries are not in here.
const CACHE = 'life-planner-app';
const FILES = ['./', 'app.css', 'config.js', 'store.js', 'mountain.js', 'backup.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'logo.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), own = u.origin === location.origin, font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || !(own || font)) return;
  e.respondWith((async () => { // newest version when online, saved copy when not
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }
    catch (err) { const r = await c.match(e.request, { ignoreSearch: own }); if (r) return r; throw err; }
  })());
});
