// Pocket Shot service worker: makes the app installable and lets it open without a connection.
// The page shell (index.html) is network-first so deploys show up at once; hashed /assets are cache-first.
// Rooms, rolls and sheets go over /ws and /api and are never cached here (sheets already have a local copy).

const CACHE = 'pocket-shot-v1';
const SHELL = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];
// pages of their own, without the app: saving one as the shell would replace the home screen offline
const RULES_PAGES = ['/regras', '/rules'];
const MAX_ASSETS = 40;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      // the scripts and styles the current page needs, so the very first install already works offline
      const html = await (await cache.match('/')).text();
      const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await cache.addAll(assets);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // only this site's GETs; never the live room traffic or the health check
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws' || url.pathname === '/healthz') return;
  if (RULES_PAGES.includes(url.pathname)) return;

  if (req.mode === 'navigate') return event.respondWith(shell(req));
  if (url.pathname.startsWith('/assets/')) return event.respondWith(asset(req));
  if (SHELL.includes(url.pathname)) return event.respondWith(staleWhileRevalidate(req));
});

/** Every page of the app (/, /r/CODE) is the same index.html: try the network, keep a copy, fall back to it offline. */
async function shell(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) await cache.put('/', res.clone());
    return res;
  } catch {
    return (await cache.match('/')) ?? Response.error();
  }
}

/** Hashed file names never change content: serve from cache, fetch once. Old builds are trimmed. */
async function asset(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
    const keys = (await cache.keys()).filter((k) => new URL(k.url).pathname.startsWith('/assets/'));
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ASSETS))) await cache.delete(k);
  }
  return res;
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  const update = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => undefined);
  return hit ?? (await update) ?? Response.error();
}
