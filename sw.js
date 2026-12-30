/* Chantis Lager – Service Worker: App-Shell offline verfügbar machen.
   version.json wird NIE aus dem Cache beantwortet (Update-Prüfung braucht den Serverstand). */
const CACHE = 'chantis-lager-v1.0';
const DATEIEN = [
  './',
  './index.html',
  './style.css',
  './logik.js',
  './app.js',
  './manifest.json',
  './angebote.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(DATEIEN)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.pathname.endsWith('version.json')) {
    /* Update-Prüfung: immer Netz, nie Cache */
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then(antwort => {
        const kopie = antwort.clone();
        caches.open(CACHE).then(cache => cache.put(event.request, kopie));
        return antwort;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
