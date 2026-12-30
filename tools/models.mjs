// node tools/models.mjs assets/models public/models: makes the files that the game loads, out of the models as they come from Blender
// name.dn = for computers, name_s.dn = for phones (fewer triangles, smaller pictures). A .dn file is a gzipped .glb with meshopt-packed numbers.
// needs @gltf-transform/core, extensions, functions, meshoptimizer and sharp in the folder it runs from
import fs from 'node:fs'; import zlib from 'node:zlib'; import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'; import { dedup, prune, quantize, reorder, resample, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const [, , from, to, only] = process.argv, io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
/** clips: only the animations whose names stand in the code stay in the file. less: [share of the triangles, largest error] for phones. pic: longest side of the pictures [computer, phone]. pos: bits for the places of the points. whole: a material that keeps all its triangles and larger pictures on phones too, because the camera comes close to it */
const LIST = {
  hero: { clips: true, less: [.42, .004], pic: [1024, 512], pos: 14, whole: 'MI_Superhero_Male' },
  nova: { pos: 13 }, boulder_01: { pic: [1024, 512], pos: 14 }, coast_rocks_05: { pic: [1024, 512], pos: 14 }, flora: { pos: 14 }, relief: { pos: 14 },
  pod: { less: [.4, .004], pos: 14 }, colossus: { less: [.6, .003], pos: 14 }, undertow: { pos: 14 }, stalker: { less: [.5, .004], pos: 14 }, yard: { pic: [1024, 512], pos: 14 },
};
const src = `${from}/../../src/render`, code = fs.readdirSync(src).map(f => fs.readFileSync(`${src}/${f}`, 'utf8')).join('\n'), tris = d => d.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0), 0), verts = d => d.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + p.getAttribute('POSITION').getCount(), 0), 0);
for (const [name, o] of Object.entries(LIST)) { if (only && !only.split(',').includes(name)) continue; for (const small of [false, true]) {
  const own = small && fs.existsSync(`${from}/${name}_s.glb`) /* some have a simpler model of their own for phones */, d = await io().read(`${from}/${name}${own ? '_s' : ''}.glb`), R = d.getRoot(), t0 = tris(d), v0 = verts(d);
  if (o.clips) for (const a of R.listAnimations()) if (!code.includes(`'${a.getName()}'`)) { a.listSamplers().forEach(s => s.dispose()); a.listChannels().forEach(c => c.dispose()); a.dispose(); }
  if (small && o.less && !own) for (const m of R.listMeshes()) for (const p of m.listPrimitives()) if (p.getIndices() && p.getIndices().getCount() >= 900 && p.getMaterial()?.getName() !== o.whole) { weldPrimitive(p); simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: o.less[0], error: o.less[1], lockBorder: false }); }
  const near = new Set(R.listMaterials().filter(m => o.whole && m.getName() === o.whole).flatMap(m => [m.getBaseColorTexture(), m.getNormalTexture()]));
  if (o.pic) for (const x of R.listTextures()) { const s = o.pic[small && !near.has(x) ? 1 : 0], i = sharp(Buffer.from(x.getImage())), m = await i.metadata(); const b = await (Math.max(m.width, m.height) > s ? i.resize({ width: s, height: s, fit: 'inside' }) : i).webp({ quality: small ? 80 : 86 }).toBuffer(); x.setImage(new Uint8Array(b)).setMimeType('image/webp'); }
  // places stay plain numbers in metres where they were (the shaders paint by them), only rounded to a fine grid, which packs almost as well
  let plain = true; for (const m of R.listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), v = a.getArray(); if (!(v instanceof Float32Array)) { plain = false; continue; } let s = 0; for (const x of v) s = Math.max(s, Math.abs(x)); const g = 2 ** (o.pos - Math.ceil(Math.log2(s))); a.setArray(v.map(x => Math.round(x * g) / g)); }
  await d.transform(dedup({ keepUniqueNames: true }), resample(), prune({ keepAttributes: true, keepLeaves: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: plain ? /^(?!POSITION)/ : /.*/, quantizePosition: o.pos, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: name === 'hero' ? 16 : 8, quantizeWeight: 8, quantizeGeneric: 12 }));
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const b = Buffer.from(await io().writeBinary(d)), z = zlib.gzipSync(b, { level: 9 }); fs.writeFileSync(`${to}/${name}${small ? '_s' : ''}.dn`, z); console.log(`${name}${small ? '_s' : ''}`.padEnd(18), `triangles ${t0} -> ${tris(d)}, points ${v0} -> ${verts(d)}, ${(fs.statSync(`${from}/${name}.glb`).size / 1e3).toFixed(0)} -> ${(b.length / 1e3).toFixed(0)} -> ${(z.length / 1e3).toFixed(0)} KB`);
} }
