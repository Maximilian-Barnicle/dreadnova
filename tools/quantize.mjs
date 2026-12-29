// node quantize.mjs in.glb out.glb ["name pattern" ratio]: smaller numbers, and fewer triangles for the meshes whose material matches
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { quantize, dedup, prune, weldPrimitive, simplifyPrimitive } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer';
const [, , src, out, pat, ratio] = process.argv, io = new NodeIO().registerExtensions(ALL_EXTENSIONS), d = await io.read(src); await MeshoptSimplifier.ready;
const n = p => (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3; let all = 0;
for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const k = p.getMaterial()?.getName() ?? '', a = n(p); if (pat && new RegExp(pat).test(k)) { weldPrimitive(p); simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: +ratio, error: .004, lockBorder: false }); } console.log(k, a, '->', n(p)); all += n(p); }
console.log('triangles', all); await d.transform(dedup(), prune(), quantize({ quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 14 })); await io.write(out, d);
