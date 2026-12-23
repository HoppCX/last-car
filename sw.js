// Two things GitHub Pages cannot do. Worker threads need two headers that say this page keeps to itself: they are added here to everything the page gets. And what carries its contents
// in its name (f/...) is kept for good, so the second visit and the next world of the same land send nothing. shell.html registers this and loads itself once more when it is new.
const KEPT = 'last-car-files';
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
const alone = r => { if (r.status === 0) return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    if (!u.pathname.includes('/f/')) return alone(await fetch(e.request));
    const cache = await caches.open(KEPT), there = await cache.match(u.pathname); if (there) return alone(there);
    const r = await fetch(e.request); if (r.ok && r.status === 200) e.waitUntil(cache.put(u.pathname, r.clone()).catch(() => {})); // no room: then not
    return alone(r);
  })());
});
// The page says what there is now; anything else is from an older build.
addEventListener('message', e => { if (e.data?.keep) e.waitUntil(caches.open(KEPT).then(async c => { const base = new URL('.', location.href).pathname; for (const r of await c.keys()) if (!e.data.keep.includes(new URL(r.url).pathname.slice(base.length))) c.delete(r); })); });
