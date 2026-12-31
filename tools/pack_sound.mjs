// The sounds as the game loads them. assets/sound/**.json (written by the sound tools, never sent) become public/sound/*.pk:
//   bank.json   the effects, in five files: near (the first minute), world, nine and tow (one for each guardian), both (what the guardians share)
//   voice/*     one file for each language and one for Nuvok
//   a folder    the music of one guardian: its parts
//   islands/*   the music between the fights: a file for each piece, because only one of them is needed at a time
//   NAME.json   any other list of sounds: a file of its own (snd.bring('NAME') fetches it)
// A file is a list of names (its length in four bytes, then JSON) and after it the mp3 bytes of all of them. vite.config.ts calls this by itself whenever a source is newer.
import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
/** needed at once, or so often that they must never be late */
const NEAR = ['shot', 'shot3', 'charged', 'starburst', 'ready', 'chargeup', 'chargeloop', 'step', 'stepgrass', 'steprock', 'jump', 'land', 'wind', 'ui', 'hitworld', 'hitmark', 'b_far', 'b_drop', 'flip', 'switch', 'guardon', 'block', 'parry', 'guardbreak', 'throwback', 'plunge', 'emerge', 'd_heart', 'd_wave', 'd_breath', 'd_claw', 'd_cough', 'd_push', 'd_shake'];
const NINE = /^(slam|servo|roar|beam|beamcharge|beamstart|nova|novacharge|warn|swing|machine|collapse|salvo|mpop|saw\w+|magnet|bloom|bell|doom\w*|sunout|bigboom|rocket|ping)$/, TOW = /^u_/, BOTH = /^(swarm|fall|crit|armor|hush|name)$/;
const group = n => NEAR.includes(n) ? 'near' : BOTH.test(n) ? 'both' : NINE.test(n) ? 'nine' : TOW.test(n) ? 'tow' : 'world';

export function packSounds(from = 'assets/sound', to = 'public/sound', say = false) {
  const found = fs.readdirSync(from, { recursive: true }).map(f => String(f).replaceAll('\\', '/')), files = found.filter(f => f.endsWith('.json')).sort(), time = f => fs.statSync(f).mtimeMs, done = `${to}/near.pk`;
  /* a file that is gone changes the time of its folder */ if (!say && fs.existsSync(done) && time(done) > Math.max(time(new URL(import.meta.url)), time(from), ...found.map(f => time(`${from}/${f}`)))) return;
  fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(to)) if (f.endsWith('.pk')) fs.unlinkSync(`${to}/${f}`); const J = f => JSON.parse(fs.readFileSync(`${from}/${f}`, 'utf8')), P = {}; let sum = 0;
  for (const f of files) { const [a, b] = f.slice(0, -5).split('/'); if (f === 'bank.json') for (const [n, v] of Object.entries(J(f))) (P[group(n)] ??= {})[n] = v; else if (a === 'voice') for (const [n, v] of Object.entries(J(f))) (P[b === 'nuvok' && NEAR.includes(n) ? 'near' : b] ??= {})[n] = v; else if (a === 'islands') P[`islands-${b}`] = J(f); else if (b) (P[a] ??= {})[b] = J(f); else P[a] = J(f); }
  for (const n of NEAR) if (!P.near?.[n]) throw new Error(`pack_sound: there is no sound "${n}"`);
  for (const [name, L] of Object.entries(P).sort(([a], [b]) => +(a === 'near') - +(b === 'near'))) { // near.pk last: its time says that all are done
    const list = {}, bytes = []; let at = 0; for (const [n, { d, ...rest }] of Object.entries(L)) list[n] = { ...rest, at: [d].flat().map(s => { const b = Buffer.from(s, 'base64'), was = at; bytes.push(b); at += b.length; return [was, b.length]; }) };
    const head = Buffer.from(JSON.stringify(list)), size = Buffer.alloc(4); size.writeUInt32LE(head.length); const all = Buffer.concat([size, head, ...bytes]); fs.writeFileSync(`${to}/${name}.pk`, all); sum += all.length; if (say) console.log(name.padEnd(9), String(Object.keys(L).length).padStart(4), 'sounds', String(Math.round(all.length / 1e3)).padStart(6), 'KB');
  }
  if (say) console.log('together', (sum / 1e6).toFixed(1), 'MB');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) packSounds(process.argv[2], process.argv[3], true);
