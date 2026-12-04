// Service worker for the whole collection. It makes the site installable and
// lets games that were opened once start again without a connection.
//
// Everything goes to the network first, so a new deployment shows up at once,
// and the answer is kept. When the network fails the kept copy is used. Module
// URLs carry a ?v= hash; only the newest copy of each file is kept.
const CACHE = 'mini-games-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // the update check must always ask the network
  if (url.pathname.endsWith('/version.json')) return;
  if (url.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  e.respondWith(fromNetwork(req, url));
});

async function fromNetwork(req, url) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') {
      const copy = res.clone();
      (async () => {
        if (url.origin === location.origin && url.search) await cache.delete(req, { ignoreSearch: true });
        await cache.put(req, copy);
      })().catch(() => {});
    }
    return res;
  } catch (err) {
    const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const home = await cache.match('./');
      if (home) return home;
    }
    throw err;
  }
}
