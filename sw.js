const CACHE_NAME = 'aether-drift-intel-v1';
const ASSETS = [
  './',
  './index.html',
  './privacy.html',
  './manifest.webmanifest',
  './src/styles.css',
  './src/engine3d.js',
  './src/audio.js',
  './src/tracks.js',
  './src/lore.js',
  './src/coop.js',
  './src/game.js',
  './src/player-intel.mjs',
  './src/intel-ui.js',
  './src/intel-ui.css',
  './command/index.html',
  './command/command.css',
  './command/command.js',
  './audio/kalidescope-p1.mp3',
  './audio/mindfall-p4.mp3',
  './audio/mysong35.mp3',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('aether-drift-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-first so players always receive the newest music/features when online,
// with automatic offline cache fallback.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/.well-known/') || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(event.request).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
      }
      return res;
    }).catch(() => caches.match(event.request).then((cached) => cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
