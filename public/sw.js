// Keeps the game on the device. An address with a mark in it (tex/sky.webp?12ab34cd, assets/index-HASH.js) never shows anything else later, so a copy is as good as the original.
// The page itself is always asked for in the network first: a new version is there with the next start. Without a network the copies are enough to play.
const SHELF = 'dreadnova', fixed = u => /^\?[0-9a-f]{8}$/.test(u.search) || /\/assets\/[^/]+-[\w-]{8}\.\w+$/.test(u.pathname), open = () => caches.open(SHELF);
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== SHELF) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin || q.headers.has('range')) return;
  if (fixed(u)) e.respondWith(copy(e, q)); else if (q.mode === 'navigate') e.respondWith(page(e, u));
});
async function copy(e, q) {
  const c = await open().catch(() => null), hit = await c?.match(q.url).catch(() => null); if (hit) return hit;
  const r = await fetch(q); if (c && r.status === 200) e.waitUntil(c.put(q.url, r.clone()).catch(() => { /* no room: then it is loaded every time */ })); return r;
}
async function page(e, u) {
  const at = u.origin + u.pathname, c = await open().catch(() => null), late = new Promise((_, no) => setTimeout(() => no(new Error('slow')), 5000)), net = fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' });
  try { const r = await Promise.race([net, late]); if (r.status === 200) e.waitUntil((c ? c.put(at, plain(r.clone())) : Promise.resolve()).catch(() => {})); return r.redirected ? plain(r) : r; }
  catch { return await c?.match(at) ?? net; }
}
/** a page that came over a detour may not be handed on as it is */ const plain = r => r.redirected ? new Response(r.body, { status: r.status, headers: r.headers }) : r;
self.addEventListener('message', e => { const m = e.data; if (m?.mine) e.waitUntil(tidy(m).catch(() => {})); });
/** what belongs to an older version goes; what this device has just loaded is taken over from the memory of the browser, without the network */
async function tidy({ mine, had, page: at }) {
  const c = await open(), good = new Set(mine), here = new Set(); for (const q of await c.keys()) if (fixed(new URL(q.url)) && !good.has(q.url)) await c.delete(q); else here.add(q.url);
  for (const u of had.filter(u => good.has(u) && fixed(new URL(u)))) if (!here.has(u)) try { const r = await fetch(u, { cache: 'only-if-cached', mode: 'same-origin' }); if (r.status === 200) await c.put(u, r); } catch { /* it comes with the next start */ }
  if (!await c.match(at)) { const r = await fetch(at); if (r.status === 200) await c.put(at, plain(r)); }
}
