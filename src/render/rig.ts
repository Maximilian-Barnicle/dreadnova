import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { attribute, cross, int, mix, normalize, positionGeometry, normalGeometry, transformNormalToView, uniformArray, varying, vec3 } from './tsl';

// Fewer drawing steps: a phone needs time for every single mesh, however small it is.

/** all of them as one, with the points they have in common */
function join(list: THREE.BufferGeometry[]) {
  const all = list.map(g => new Set(Object.keys(g.attributes))), keep = [...all[0]].filter(k => all.every(s => s.has(k))); for (const g of list) { for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k); g.morphAttributes = {}; }
  return mergeGeometries(list.some(g => !g.index) ? list.map(g => g.index ? g.toNonIndexed() : g) : list)!;
}
/** a copy that can be moved: packed models keep places and normals as small whole numbers, which end at 1 */
const loose = (g: THREE.BufferGeometry) => { const c = g.clone(); for (const k of ['position', 'normal']) { const a = g.attributes[k], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); c.setAttribute(k, new THREE.BufferAttribute(f, 3)); } return c; };
/** the same number for every point */
export const stamp = (g: THREE.BufferGeometry, name: string, v: number[]) => { const n = g.attributes.position.count, a = new Float32Array(n * v.length); for (let i = 0; i < n; i++) a.set(v, i * v.length); return g.setAttribute(name, new THREE.BufferAttribute(a, v.length)); };

/** Pieces with plain colours: what their materials say is written into the points, so one material serves all of them.
 *  heat (0..1) turns them into hot liquid metal, glow makes their lights stronger or gives them another colour */
export function plainMaterial(heat: any = null, hot = [1, 1, 1], glow: any = null) {
  const m = new THREE.MeshStandardNodeMaterial(), tint = varying(attribute('tint', 'vec4')) as any, lit = varying(attribute('lit', 'vec4')) as any, own = glow ? lit.xyz.mul(glow) : lit.xyz; m.colorNode = tint.xyz; m.roughnessNode = tint.w; m.metalnessNode = lit.w; m.emissiveNode = heat ? mix(own, vec3(...(hot as [number, number, number])), heat) : own; m.name = 'plain'; return m;
}
export function plain(g: THREE.BufferGeometry, from: THREE.Material) {
  const m = from as THREE.MeshStandardMaterial, n = g.attributes.position.count, c = m.vertexColors ? g.attributes.color : null, t = new Float32Array(n * 4), E = m.emissive, k = m.emissiveIntensity;
  for (let i = 0; i < n; i++) t.set([m.color.r * (c ? c.getX(i) : 1), m.color.g * (c ? c.getY(i) : 1), m.color.b * (c ? c.getZ(i) : 1), m.roughness], i * 4); g.setAttribute('tint', new THREE.BufferAttribute(t, 4)); stamp(g, 'lit', [E.r * k, E.g * k, E.b * k, m.metalness]); for (const a of ['color', 'color_1', 'uv', 'uv1', 'tangent']) g.deleteAttribute(a); return g;
}
/** a whole object of plain pieces as one mesh */
export function solid(o: THREE.Object3D, mat: THREE.Material): THREE.Mesh {
  o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(), list: THREE.BufferGeometry[] = []; o.traverse(x => { const m = x as THREE.Mesh; if (m.isMesh) list.push(plain(loose(m.geometry).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)), m.material as THREE.Material)); });
  return new THREE.Mesh(join(list), mat);
}

/** Many stiff parts that move on their own, drawn together: one mesh for each material instead of one for each part.
 *  Every point knows its part, and every part has a place and a turn. Inside the materials `positionGeometry` and `normalGeometry` are still the ones of the single part. */
export class Rig {
  meshes: THREE.Mesh[] = []; /** how far each part reaches */ private size: number[] = []; /** around all of them, so that no camera draws what it can't see */ private ball = new THREE.Sphere(); private box = new THREE.Box3(); private at: any; private spin: any; private place: any; private turn: any;
  constructor(private parts: THREE.Object3D[]) {
    const V = () => Array.from({ length: parts.length }, () => new THREE.Vector4(0, 0, 0, 1)); this.at = uniformArray(V()); this.spin = uniformArray(V());
    const id = int((attribute('part', 'float') as any).add(.5)), q = this.spin.element(id), a = this.at.element(id); this.place = Rig.rotate(q, positionGeometry.mul(a.w)).add(a.xyz); this.turn = varying(q, 'vRigQ');
  }
  private static rotate(q: any, v: any) { return v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)); }
  /** a direction of the single part, as the camera sees it */
  seen(n: any) { return normalize(transformNormalToView(Rig.rotate(normalize(this.turn), n))); }
  /** makes one mesh for each material. `own`: materials that bring their own normals (made with `seen`); `dye`: all of them have plain colours and get this material */
  fuse(into: THREE.Object3D, own: (m: THREE.Material) => boolean = () => false, dye: THREE.Material | null = null): THREE.Mesh[] {
    const by = new Map<THREE.Material, THREE.BufferGeometry[]>(), inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), old: THREE.Object3D[] = [];
    this.parts.forEach((p, i) => { p.updateMatrixWorld(true); inv.copy(p.matrixWorld).invert(); p.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const mat = dye ?? m.material as THREE.Material, g = loose(m.geometry); if (o !== p) g.applyMatrix4(rel.multiplyMatrices(inv, m.matrixWorld)); if (dye) plain(g, m.material as THREE.Material); { const P = g.attributes.position; let r = 0; for (let k = 0; k < P.count; k++) r = Math.max(r, Math.hypot(P.getX(k), P.getY(k), P.getZ(k))); this.size[i] = Math.max(this.size[i] ?? 0, r); } stamp(g, 'part', [i]); by.set(mat, [...by.get(mat) ?? [], g]); old.push(m); }); });
    for (const o of old) o.removeFromParent();
    for (const [mat, list] of by) { const m = mat as THREE.MeshStandardNodeMaterial; m.positionNode = this.place; if (!own(mat)) m.normalNode = this.seen(normalGeometry); const mesh = new THREE.Mesh(join(list), mat); mesh.name = mat.name || 'rig'; mesh.geometry.boundingSphere = this.ball; mesh.castShadow = mesh.receiveShadow = true; into.add(mesh); this.meshes.push(mesh); } return this.meshes;
  }
  /** after the parts have moved. Their places count from the object that holds the meshes */
  update() {
    const b = this.box.makeEmpty(), c = this.ball.center; for (const p of this.parts) b.expandByPoint(p.position); b.getCenter(c); let r = 0; this.parts.forEach((p, i) => { r = Math.max(r, p.position.distanceTo(c) + (this.size[i] ?? 0) * p.scale.x); }); this.ball.radius = r * 1.02;
    const A = this.at.array as THREE.Vector4[], Q = this.spin.array as THREE.Vector4[]; this.parts.forEach((p, i) => { A[i].set(p.position.x, p.position.y, p.position.z, p.scale.x); Q[i].set(p.quaternion.x, p.quaternion.y, p.quaternion.z, p.quaternion.w); });
  }
}
