const CACHE_NAME = 'passhash-cache-v1';
const ASSETS = [
  './',
  './index.html',
  './main.js',
  './style.css',
  './passhash-component.js',
  './passhash.js',
  './manifest.webmanifest',
  './icons/icon.svg',
];

const sw = globalThis;

sw.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => sw.skipWaiting()),
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        const deletions = keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key));
        return Promise.all(deletions);
      })
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener('fetch', (event) => {
  const matchNavigateFallback = () => caches
    .match(event.request)
    .then((cached) => cached || caches.match('./index.html'));

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          return response;
        })
        .catch(matchNavigateFallback),
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request)),
  );
});
