const CACHE_NAME = 'aether-drift-device-v2';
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
  './src/device-compat.mjs',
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

// Only versioned public assets are served from cache; APIs and arbitrary URLs
// always go to the network. Never store partial media responses.
const ASSET_URLS = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));
async function rangeResponse(response, header) {
  const bytes = await response.arrayBuffer(), size = bytes.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header);
  let start = 0, end = size - 1;
  if (match && match[1]) {
    start = Number(match[1]);
    if (match[2]) end = Math.min(end, Number(match[2]));
  } else if (match && match[2]) start = Math.max(0, size - Number(match[2]));
  else start = size;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || start > end) {
    return new Response(null, {status:416, headers:{'Content-Range':'bytes */' + size}});
  }
  const headers = new Headers({'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
    'Accept-Ranges':'bytes', 'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
    'Content-Length': String(end - start + 1)});
  return new Response(bytes.slice(start, end + 1), {status:206, headers});
}
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  url.search = ''; url.hash = '';
  if (!ASSET_URLS.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(url.href);
    if (!cached) return fetch(event.request);
    const range = event.request.headers.get('Range');
    return range ? rangeResponse(cached, range) : cached;
  })());
});
