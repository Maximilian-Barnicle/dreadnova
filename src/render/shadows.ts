import * as THREE from 'three/webgpu';
/** Shadow maps look at their own layers: CAST is seen by all of them, NEAR only by the sharp one around the player. */
export const CAST = 5, NEAR = 6;
/** the wide maps skip small things and the hero, who is always inside the near one */
export function casts(o: THREE.Object3D, near: (m: THREE.Mesh) => boolean = () => false) { o.traverse(x => { const m = x as THREE.Mesh; if (m.isMesh && m.castShadow && !m.layers.isEnabled(CAST)) m.layers.enable(near(m) ? NEAR : CAST); }); }
export function maskMap(l: THREE.Layers, i: number) { l.mask = 1 << CAST | (i ? 0 : 1 << NEAR); }
