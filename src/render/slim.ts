import type * as THREE from 'three/webgpu';
/** thins out the triangles of a model on weak devices, right after loading; the points stay, so nothing extra has to be downloaded */
export async function slim(root: THREE.Object3D, share: number, error: number) {
  // @ts-ignore three ships this one without types
  const { MeshoptSimplifier: S } = await import('three/examples/jsm/libs/meshopt_simplifier.module.js'); await S.ready;
  root.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry.index || m.geometry.index.count < 900) return; const g = m.geometry, p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a[i * 3] = p.getX(i); a[i * 3 + 1] = p.getY(i); a[i * 3 + 2] = p.getZ(i); }
    const ix = new Uint32Array(g.index!.array), [r] = S.simplify(ix, a, 3, Math.floor(ix.length / 3 * share) * 3, error) as [Uint32Array, number]; g.setIndex(Array.from(r));
  });
}
