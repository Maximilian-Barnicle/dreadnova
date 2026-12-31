// runs a test, and once more if it fails: some tests use random players, who are unlucky now and then.   node tests/twice.mjs node tests/run.mjs boss:duel
// Both results are printed, on GitHub also on the page of the check. Only a test that fails twice is red.
import { spawn } from 'node:child_process'; import fs from 'node:fs';
const [cmd, ...args] = process.argv.slice(2), name = args.join(' ').replace('tests/', ''), run = () => new Promise(done => { const t = Date.now(), p = spawn(cmd, args); let o = ''; for (const s of [p.stdout, p.stderr]) s.on('data', d => { o += d; process.stdout.write(d); }); p.on('error', e => done({ c: 1, o: e.message, s: 0 })); p.on('close', c => done({ c: c ?? 1, o, s: Math.round((Date.now() - t) / 1000) })); });
const R = [await run()]; if (R[0].c) { console.log('\n---- failed, once more ----\n'); R.push(await run()); }
const say = (r, i) => `${i ? 'Second' : 'First'} try: ${r.c ? 'failed' : 'passed'} after ${r.s} s`, lines = r => r.o.split('\n').filter(l => /FAIL|rror/.test(l)).slice(0, 20); console.log('\n' + R.map(say).join('\n'));
const page = process.env.GITHUB_STEP_SUMMARY; if (page) fs.appendFileSync(page, `### ${name}\n\n` + R.map((r, i) => `- ${say(r, i)}\n` + (r.c ? '\n```\n' + (lines(r).join('\n') || r.o.slice(-1500)).replaceAll('```', "'''") + '\n```\n' : '')).join('') + '\n');
if (R.length > 1 && !R[1].c && process.env.GITHUB_ACTIONS) console.log(`::warning title=${name}::Failed the first time and passed the second time`);
process.exit(R.at(-1).c ? 1 : 0);
