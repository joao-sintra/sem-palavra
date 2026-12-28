// Guarda o jogo no telemóvel para funcionar sem Internet.
// Abre sempre a cópia guardada e atualiza-a em segundo plano para a vez seguinte.
const CACHE = 'sem-palavra';
const FILES = [
  './', 'style.css', 'words.js', 'game.js', 'app.js', 'install.js',
  'manifest.webmanifest', 'fonts/anybody.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function refresh(request) {
  const response = await fetch(request, { cache: 'no-cache' });
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const updated = refresh(request);
  event.waitUntil(updated.catch(() => {}));
  event.respondWith(caches.match(request, { ignoreSearch: true }).then((saved) => saved || updated));
});
