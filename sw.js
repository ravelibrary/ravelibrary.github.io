// Keeps the app opening quickly and working on a weak signal. Audio always streams live from the original site.
const VERSION = 'rl-27';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/data.js', 'js/songs.js', 'js/words.js', 'js/tapes.js', 'js/store.js', 'js/player.js', 'js/board.js', 'js/ui.js', 'manifest.webmanifest', 'manifest-browser.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/qr.svg', 'fonts/unbounded-latin-800-normal.woff2', 'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-500-normal.woff2', 'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'rl-data').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // The app looks after its own copy of the full list (js/data.js), and covers and track lists are no use without a signal.
  if (/\/data\/(?:(?:lib|rest)\.json|[xt]\/)/.test(url.pathname)) return;
  // Newest copy first, saved copy if offline. The browser would otherwise hold on to an old copy for ten minutes.
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
  );
});
