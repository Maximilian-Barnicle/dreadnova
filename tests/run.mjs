// usage: node tests/run.mjs [moves|boss|boss:attacks|boss:duel]; without a name everything runs side by side
import { build } from 'esbuild'; import { spawn } from 'node:child_process';
const want = process.argv[2] ? [process.argv[2]] : ['moves', 'boss:attacks', 'boss:duel'];
/* the duel also looks at the rhythm of the fight */ if (want.includes('boss:duel')) want.push('rhythm:quick'); if (want.includes('tow:duel')) want.push('rhythmtow:quick');
await Promise.all([...new Set(want.map(x => x.split(':')[0]))].map(n => build({ entryPoints: [`tests/${n}.ts`], bundle: true, platform: 'node', format: 'esm', outfile: `node_modules/.tmp/${n}.mjs`, logLevel: 'error' })));
const r = await Promise.all(want.map(x => new Promise(done => { const [n, a = ''] = x.split(':'), p = spawn('node', [`node_modules/.tmp/${n}.mjs`, a || 'all', process.argv[3] ?? '']); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', c => { console.log(`== ${x}\n${o}`); done(c); }); })));
process.exit(r.some(c => c) ? 1 : 0);
