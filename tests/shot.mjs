// usage: node tests/shot.mjs <url path> <out.png> <w> <h> [js to run]
import { chromium } from 'playwright-core'; import { existsSync, readdirSync } from 'node:fs';
const [,, path, out, w = '1500', h = '1100', js] = process.argv;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message|404/.test(m.text())) console.log(m.type(), m.text().slice(0, 700)); }); p.on('pageerror', e => { console.log('PAGEERROR', e.message, (e.stack||'').slice(0,600)); if (!process.env.KEEP) process.exit(1); });
await p.goto('http://localhost:5199/' + path); await p.waitForFunction('window.ready', null, { timeout: 45000 }); if (js) console.log(JSON.stringify(await p.evaluate(js))); await p.screenshot({ path: out }); await b.close();
