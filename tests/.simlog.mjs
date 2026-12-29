// quick duel log without pictures
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } }); p.on('pageerror', e => console.log('ERR', e.message));
await p.addInitScript(() => localStorage.setItem('mt-settings', JSON.stringify({ quality: 'low' }))); await p.goto('http://localhost:5199/?webgl'); await p.waitForFunction('window.ready', null, { timeout: 60000 }); await p.evaluate('G.clothe()');
const r = await p.evaluate(process.argv[2]); fs.writeFileSync(process.argv[3], JSON.stringify(r)); console.log(r.length, 'calls', JSON.stringify(r.filter(x => x[1] !== 'listen' && x[1] !== 'update').reduce((a, x) => (a[x[1]] = (a[x[1]] ?? 0) + 1, a), {}))); await b.close();
