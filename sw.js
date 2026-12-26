// Keeps the app opening quickly and working on a weak signal. Audio always streams live from the original site.
const VERSION = 'rl-10';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/data.js', 'js/store.js', 'js/player.js', 'js/board.js', 'js/phone.js', 'js/ui.js', 'manifest.webmanifest', 'manifest-browser.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'fonts/unbounded-latin-800-normal.woff2', 'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-500-normal.woff2', 'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // The set list carries its version in the address, so a saved copy never goes stale: use it straight away.
  if (url.pathname.endsWith('/data/sets.json') && url.search.startsWith('?v=')) {
    e.respondWith(caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) {
        for (const old of await cache.keys()) if (new URL(old.url).pathname === url.pathname) cache.delete(old);
        cache.put(e.request, res.clone());
      }
      return res;
    }));
    return;
  }
  // Newest copy first, saved copy if offline. The browser would otherwise hold on to an old copy for ten minutes.
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
  );
});
