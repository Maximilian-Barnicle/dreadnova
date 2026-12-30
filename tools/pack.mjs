// after the build: turns dist/models/*.glb into .json text files that every host serves
import fs from 'node:fs';
for (const f of fs.readdirSync('dist/models')) if (f.endsWith('.glb')) { fs.writeFileSync(`dist/models/${f.slice(0, -4)}.json`, JSON.stringify({ b: fs.readFileSync(`dist/models/${f}`).toString('base64') })); fs.unlinkSync(`dist/models/${f}`); }
// only the recordings that the hero uses go into the game
{ const f = 'dist/anim/moves.json', j = JSON.parse(fs.readFileSync(f, 'utf8')), used = eval(fs.readFileSync('src/render/body.ts', 'utf8').match(/export const RECORDED = (\[[^\]]*\])/)[1]); j.clips = Object.fromEntries(used.map(n => [n, j.clips[n]])); fs.writeFileSync(f, JSON.stringify(j)); }
