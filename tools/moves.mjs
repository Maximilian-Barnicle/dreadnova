// node tools/moves.mjs: packs the recordings that the hero uses: assets/anim/moves.json -> public/anim/moves.dn
// a .dn file is gzipped. Inside: length of the list (uint32), the list, then for every clip the difference of each number to the frame before, low bytes and high bytes apart
import fs from 'node:fs'; import zlib from 'node:zlib';
const j = JSON.parse(fs.readFileSync('assets/anim/moves.json', 'utf8')), used = eval(fs.readFileSync('src/render/body.ts', 'utf8').match(/export const RECORDED = (\[[^\]]*\])/)[1]), W = 91, clips = {}, all = []; let at = 0;
for (const n of used) {
  const { data, src, strikes, ...c } = j.clips[n], b = Buffer.from(data, 'base64'), I = new Int16Array(b.buffer, b.byteOffset, b.length / 2), z = new Uint16Array(I.length); if (I.length !== c.n * W) throw new Error(n);
  for (let k = 0, o = 0; k < W; k++) for (let f = 0; f < c.n; f++, o++) { const r = (I[f * W + k] - (f ? I[(f - 1) * W + k] : 0)) << 16 >> 16; z[o] = r >= 0 ? 2 * r : -2 * r - 1; }
  clips[n] = { ...c, at }; at += z.length; all.push(z);
}
const v = new Uint16Array(at); { let o = 0; for (const z of all) { v.set(z, o); o += z.length; } } const lo = Buffer.alloc(at), hi = Buffer.alloc(at); v.forEach((x, i) => { lo[i] = x & 255; hi[i] = x >> 8; });
const head = Buffer.from(JSON.stringify({ fps: j.fps, bones: j.bones, n: at, clips })), len = Buffer.alloc(4); len.writeUInt32LE(head.length); fs.mkdirSync('public/anim', { recursive: true });
const out = zlib.gzipSync(Buffer.concat([len, head, lo, hi]), { level: 9 }); fs.writeFileSync('public/anim/moves.dn', out); console.log(used.length, 'clips', (out.length / 1e3).toFixed(0), 'KB');
