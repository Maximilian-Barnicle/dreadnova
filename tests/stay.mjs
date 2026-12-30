// The game stays on the device (public/sw.js): node tests/stay.mjs DIST   (DIST = a finished build)
// first start, second start without the memory of the browser, start without a network, a new version, ?reset
import { chromium } from 'playwright-core'; import { createServer } from 'node:http'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { join, extname } from 'node:path';
const dist = process.argv[2] ?? 'dist', type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
let asked = [], off = false, swap = s => s, bad = 0; const ok = (name, yes, more = '') => { console.log(yes ? 'ok  ' : 'FAIL', name, more); if (!yes) bad++; }, t0 = Date.now(), say = s => console.log(`      ${((Date.now() - t0) / 1000).toFixed(0)} s: ${s}`);
const srv = createServer((q, r) => {
  if (off) return q.socket.destroy(); const u = new URL(q.url, 'http://x'); let p = u.pathname.replace(/^\/game\//, '/'); if (p.endsWith('/')) p += 'index.html'; if (p.startsWith('/assets/new-')) p = p.replace('/assets/new-', '/assets/index-'); const f = join(dist, p);
  if (!u.pathname.startsWith('/game/') || !existsSync(f) || statSync(f).isDirectory()) { asked.push({ p: u.pathname, n: 0 }); r.writeHead(404); return r.end(); }
  let b = readFileSync(f); if (p === '/index.html') b = Buffer.from(swap(b.toString())); asked.push({ p: u.pathname + u.search, n: b.length }); r.writeHead(200, { 'content-type': type[extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', 'content-length': b.length }); r.end(b);
}).listen(0), base = `http://localhost:${srv.address().port}/game/`;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: 320, height: 180 }, hasTouch: true, isMobile: true });
const start = async (q, all) => {
  asked = []; const p = await c.newPage(), err = []; p.on('pageerror', e => err.push(String(e).slice(0, 200))); await p.goto(base + q, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready && !document.body.classList.contains('loading'), null, { timeout: 150000 });
  if (all) await p.waitForFunction(() => window.STAY, null, { timeout: 400000, polling: 1000 }); return { p, err, menu: asked.length };
};
const held = p => p.evaluate(async () => { const o = []; for (const k of await caches.keys()) for (const q of await (await caches.open(k)).keys()) o.push(q.url); return o; }), mb = () => (asked.reduce((s, a) => s + a.n, 0) / 1e6).toFixed(2) + ' MB in ' + asked.length;
const clear = async p => { const s = await c.newCDPSession(p); await s.send('Network.clearBrowserCache'); };

let { p, err } = await start('?webgl', true); await p.waitForTimeout(2500); const one = await held(p), files = asked.filter(a => /\?[0-9a-f]{8}$|\/assets\//.test(a.p)); say('first start ' + mb()); ok('first start: no errors', !err.length, err.join(' | '));
ok('every file this device loaded is kept', files.every(a => one.some(u => u.endsWith(a.p))), `${files.length} loaded, ${one.length} kept ${files.filter(a => !one.some(u => u.endsWith(a.p))).slice(0, 5).map(a => a.p)}`); ok('the page itself is kept', one.includes(base)); ok('nothing was loaded twice', new Set(asked.map(a => a.p)).size === asked.length, asked.map(a => a.p).filter((x, i, l) => l.indexOf(x) !== i).join(' '));
await clear(p); await p.close();
({ p, err } = await start('?webgl', true)); say('second start ' + mb()); ok('second start: no errors', !err.length, err.join(' | ')); ok('second start asks only for the page and the helpers', asked.filter(a => /\?[0-9a-f]{8}$|\/assets\//.test(a.p)).length === 0, asked.map(a => a.p).join(' ')); await clear(p); await p.close();
off = true; ({ p, err } = await start('?webgl', false)); say('start without a network'); ok('without a network the menu comes', true); ok('without a network: no errors', !err.length, err.join(' | ')); await p.close(); off = false;
swap = s => s.replace(/assets\/index-([\w-]{8}\.js)/, 'assets/new-$1'); ({ p, err } = await start('?webgl', true)); await p.waitForTimeout(2500); const two = await held(p); say('new version ' + mb()); ok('a new version is there with the next start', asked.some(a => /assets\/new-/.test(a.p)), asked.map(a => a.p).join(' ')); ok('the old program is thrown away', !two.some(u => /assets\/index-[\w-]+\.js/.test(u)), two.filter(u => /assets/.test(u)).map(u => u.split('/').pop()).join(' ')); ok('the new one is kept', two.some(u => /assets\/new-/.test(u))); await p.close();
({ p, err } = await start('?webgl&reset', false)); const three = await held(p), regs = await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length); ok('?reset takes everything off the device', !three.length && !regs, `${three.length} files, ${regs} workers`); await p.close();
await b.close(); srv.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
