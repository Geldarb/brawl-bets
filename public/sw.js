const CACHE = 'brawlbets-v0.9.3';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'index.html', 'style.css?v=0.9.3', 'js/sim.js?v=0.9.3', 'js/art.js?v=0.9.3', 'js/audio.js?v=0.9.3', 'js/champ.js?v=0.9.3', 'js/draft.js?v=0.9.3', 'js/uf.js?v=0.9.3', 'js/duel.js?v=0.9.3', 'js/main.js?v=0.9.3', 'manifest.webmanifest']).catch(() => {}))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
// Network first, so a new build is always picked up; cache is only a fallback when offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.url.indexOf('/healthz') >= 0) return;
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)).catch(() => {}); return r; }).catch(() => caches.match(e.request)));
});
