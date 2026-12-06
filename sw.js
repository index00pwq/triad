/* Triad のオフライン用。
   index.html と見た目の部品だけを「まずネット、だめならキャッシュ」で返す。
   こうすると今までどおり開くたびに最新版になり、圏外でも前回の画面が出る。
   価格や残高のAPIには一切触らない（別オリジンなので素通し）。 */
const CACHE = 'triad-v1';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(ASSETS.map(a => c.add(a))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  let u;
  try { u = new URL(r.url); } catch (err) { return; }
  if (u.origin !== self.location.origin) return;   /* 外部API・フォントは素通し */
  e.respondWith((async () => {
    try {
      const res = await fetch(r);
      if (res && res.ok && res.type === 'basic') {
        /* ページは ?xxx を外して1つだけ入れる。クエリ違いでキャッシュが増え続けないように */
        const key = r.mode === 'navigate' ? new Request(u.origin + u.pathname) : r;
        const c = await caches.open(CACHE);
        c.put(key, res.clone()).catch(() => {});
      }
      return res;
    } catch (err) {
      const hit = await caches.match(r, {ignoreSearch:true});
      if (hit) return hit;
      if (r.mode === 'navigate') {
        const idx = await caches.match('./index.html', {ignoreSearch:true});
        if (idx) return idx;
      }
      throw err;
    }
  })());
});
