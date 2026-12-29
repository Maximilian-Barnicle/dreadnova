// after the build: turns dist/models/*.glb into .json text files that every host serves
import fs from 'node:fs';
for (const f of fs.readdirSync('dist/models')) if (f.endsWith('.glb')) { fs.writeFileSync(`dist/models/${f.slice(0, -4)}.json`, JSON.stringify({ b: fs.readFileSync(`dist/models/${f}`).toString('base64') })); fs.unlinkSync(`dist/models/${f}`); }
