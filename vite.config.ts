import { defineConfig, type Plugin } from 'vite';
import { execSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import zlib from 'node:zlib'; import { packSounds } from './tools/pack_sound.mjs';
// the page that shows what went wrong names the exact version
let version = (process.env.GITHUB_SHA ?? 'dev').slice(0, 7); try { version = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* built without git */ }

/** The physics engine carries its program as four million letters inside the script. In the built game it is a file of its own, which a phone compiles while it comes in. */
const TEXT = /\w+\.toByteArray\("(AGFz[^"]+)"\)\.buffer/, engine = () => zlib.gzipSync(Buffer.from(TEXT.exec(fs.readFileSync('node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs', 'utf8'))![1], 'base64'), { level: 9 });
const physics = (file: Buffer): Plugin => ({
  name: 'physics-file', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'rapier.dn', source: file }); },
  transform(code, id) { if (!/rapier3d-compat.dist.rapier\.mjs$/.test(id)) return; if (!TEXT.test(code)) throw new Error('rapier.mjs is made in another way now'); return { code: code.replace(TEXT, 'globalThis.__rapier()'), map: null }; },
});

/** every file that the game fetches: what it holds in eight signs and its size, see src/files.ts */
const files = (dir = 'public', L: Record<string, [string, number]> = {}) => { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${f.name}`; if (f.isDirectory()) files(p, L); else if (dir !== 'public') L[p.slice(7)] = sign(fs.readFileSync(p)); } return L; }, sign = (b: Buffer): [string, number] => [createHash('sha256').update(b).digest('hex').slice(0, 8), b.length];

// the recordings are packed by hand (tools/moves.mjs); one that is missing would only show in the middle of the game
const moves = () => { const b = zlib.gunzipSync(fs.readFileSync('public/anim/moves.dn')), have = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).clips, want: string[] = JSON.parse(fs.readFileSync('src/render/body.ts', 'utf8').match(/export const RECORDED = (\[[^\]]*\])/)![1].replaceAll("'", '"')), gone = want.filter(n => !have[n]); if (gone.length) throw new Error(`not in public/anim/moves.dn: ${gone}. Run node tools/moves.mjs`); };

export default defineConfig(({ command }) => {
  packSounds(); /* assets/sound -> public/sound, when a source is newer */
  const built = command === 'build', wasm = built ? engine() : null; if (built) moves();
  return { base: './', define: { __VERSION__: JSON.stringify(version), __FILES__: JSON.stringify(built ? { ...files(), 'rapier.dn': sign(wasm!) } : {}) }, plugins: built ? [physics(wasm!)] : [], build: { target: 'es2022', chunkSizeWarningLimit: 6000, assetsInlineLimit: 0 }, server: { host: true } };
});
