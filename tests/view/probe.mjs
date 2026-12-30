// runs a piece of code inside the viewer page and prints what it returns: node tests/view/probe.mjs "code"   (needs vite on 5199)
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 400, height: 500 } }); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto((process.env.BASE ?? 'http://localhost:5199/') + 'tests/view/index.html'); await p.waitForFunction('window.ready', null, { timeout: 60000 });
const code = process.argv[2].endsWith('.js') ? fs.readFileSync(process.argv[2], 'utf8') : process.argv[2]; const r = await p.evaluate(`(async () => { ${code} })()`); console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1)); await b.close();
