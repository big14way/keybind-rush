// The service worker. It keeps every page of the booth working with the network cable out.
// The build fills in the two lines below (see vite.config.ts); this file is not bundled.
const BUILD = '';
const FILES = [];

const CACHE = `keybind-rush-${BUILD}`;
const PAGE_WAIT_MS = 2500;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith('keybind-rush-') && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

/** A page: the network's copy if it answers quickly, otherwise the saved one. */
async function page(request) {
  const cache = await caches.open(CACHE);
  // Pages take settings in the query string, so the saved copy is found without it.
  const saved = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  const fresh = fetch(request).then((response) => {
    if (response.ok && !response.redirected) {
      const url = new URL(request.url);
      cache.put(url.origin + url.pathname, response.clone());
    }
    return response;
  });
  if (!saved) return fresh;
  const late = new Promise((resolve) => setTimeout(() => resolve(saved), PAGE_WAIT_MS));
  return Promise.race([fresh, late]).catch(() => saved);
}

/** Anything else: the saved copy first. Script and style file names change when their content does. */
async function file(request) {
  const cache = await caches.open(CACHE);
  // Some hosts answer with "Vary: Origin". These files are the same for everyone, so it is ignored;
  // without that the saved copy is not found and the page stays blank offline.
  const saved = await cache.match(request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request));
});
