import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Fn, vec3, texture, uv, mix, attribute, varying, vec2, time, sin, smoothstep, instanceIndex, float } from './tsl';
import type { World } from '../sim/world';
import { checkpoints } from '../sim/level';
import { surface } from '../sim/terrain';
import type { Tex } from './ground';

const attr = (g: THREE.BufferGeometry, name: string, v: number) => { g.setAttribute(name, new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(v), 1)); return g; };
export class Props {
  barrels: THREE.InstancedMesh; staves: THREE.InstancedMesh; hoops: THREE.InstancedMesh; drones: THREE.InstancedMesh; lamps: THREE.InstancedMesh; hitA: THREE.InstancedBufferAttribute; lit: THREE.InstancedBufferAttribute;
  private M = new THREE.Matrix4(); private P = new THREE.Vector3(); private Q = new THREE.Quaternion(); private S = new THREE.Vector3(1, 1, 1);
  constructor(scene: THREE.Scene, t: Tex, public w: World) {
    const bulge = (y: number) => .275 + .055 * (1 - Math.pow(y / .46, 2));
    const stave = (a: number, part: number) => { const g = new THREE.BoxGeometry(.196, .92, .034, 1, 5, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = bulge(y) / .33; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) + (part ? 0 : bulge(y)) + (part ? bulge(y) - .33 : 0)); } const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * .55 + a * .37, u.getX(i) * .13 + a * .211); g.rotateY(a); g.computeVertexNormals(); return attr(g, 'iron', 0); };
    const hoop = (y: number, r: number) => { const o = new THREE.CylinderGeometry(r, r, .055, 26, 1, true); o.translate(0, y, 0); return attr(o, 'iron', 1); };
    const lid = (y: number) => { const g = new THREE.CylinderGeometry(.27, .27, .03, 22); g.translate(0, y, 0); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .8, p.getZ(i) * .8); return attr(g, 'iron', 0); };
    const gB = mergeGeometries([...Array.from({ length: 11 }, (_, i) => stave(i / 11 * Math.PI * 2, 0)), lid(.41), lid(-.41), hoop(.36, .318), hoop(.16, .345), hoop(-.16, .345), hoop(-.36, .318)])!;
    const m = new THREE.MeshStandardNodeMaterial(), iron = varying(attribute('iron', 'float')) as any; m.colorNode = Fn(() => mix(texture(t.wood_c, uv()).rgb.mul(vec3(.80, .62, .45)), mix(vec3(.10, .095, .09), vec3(.26, .13, .06), texture(t.rock_c, uv().mul(vec2(3, 1))).g), iron))(); m.metalnessNode = iron.mul(.6); m.roughnessNode = mix(.78, .55, iron); m.normalMap = t.wood_n; m.normalScale.set(.7, .7);
    const inst = (g: THREE.BufferGeometry, n: number, mat: THREE.Material) => { const x = new THREE.InstancedMesh(g, mat, n); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(x); return x; };
    this.barrels = inst(gB, w.barrels.length, m); this.staves = inst(stave(0, 1), w.pieces.length, m); const h = new THREE.TorusGeometry(.32, .014, 5, 26); h.rotateX(Math.PI / 2); h.scale(1, 2, 1); this.hoops = inst(attr(h, 'iron', 1), w.pieces.length, m);
    // practice drone: a brass gyroscope around a dark core
    const lathe = (p: [number, number][], n = 28) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n).toNonIndexed(), ring = (r: number, w2: number) => lathe([[r, -w2], [r + .045, -w2 * .7], [r + .045, w2 * .7], [r, w2], [r - .03, w2 * .6], [r - .03, -w2 * .6], [r, -w2]]);
    const core = new THREE.IcosahedronGeometry(.27, 2), eye = lathe([[.0, .30], [.10, .285], [.13, .25]], 20).rotateX(Math.PI / 2), gD = mergeGeometries([attr(core, 'kind', 0), attr(eye, 'kind', 2), attr(ring(.48, .05), 'kind', 1), attr(ring(.40, .035).rotateX(1.2), 'kind', 1), ...[0, 1, 2].map(i => attr(new THREE.BoxGeometry(.05, .02, .30).toNonIndexed().translate(0, 0, .33).rotateY(i * 2.094 + .5), 'kind', 1))].map(g => { g.deleteAttribute('uv'); return g; }))!;
    gD.computeVertexNormals(); this.hitA = new THREE.InstancedBufferAttribute(new Float32Array(w.drones.length), 1); this.hitA.setUsage(THREE.DynamicDrawUsage); gD.setAttribute('hit', this.hitA);
    const dm = new THREE.MeshStandardNodeMaterial(), kind = varying(attribute('kind', 'float')) as any, hit = varying(attribute('hit', 'float')) as any, brass = smoothstep(.5, 1, kind).mul(smoothstep(2, 1.5, kind)), ey = smoothstep(1.5, 2, kind); dm.colorNode = mix(vec3(.05, .058, .066), vec3(.62, .38, .14), brass); dm.metalnessNode = brass.mul(.9).add(.1); dm.roughnessNode = float(.34); dm.emissiveNode = vec3(.5, 3.2, 2.6).mul(ey).mul(sin(time.mul(3).add(float(instanceIndex))).mul(.25).add(1)).add(vec3(3, 1.6, .7).mul(hit));
    this.drones = inst(gD, w.drones.length, dm);
    // checkpoints: cairns with a lantern that lights up when reached
    const st: THREE.BufferGeometry[] = []; let y = 0; [.62, .52, .44, .34, .25].forEach((r, i) => { const h2 = .24 - i * .02, g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), e = 1 + .09 * Math.sin(a * 3 + i * 2) + .06 * Math.sin(a * 7 + i); p.setXYZ(k, Math.sign(p.getX(k)) * Math.pow(Math.abs(p.getX(k)), .8) * r * e, Math.sign(p.getY(k)) * Math.pow(Math.abs(p.getY(k)), .55) * h2 / 2, Math.sign(p.getZ(k)) * Math.pow(Math.abs(p.getZ(k)), .8) * r * e); } g.translate(Math.sin(i * 2.3) * .06, y + h2 / 2, Math.cos(i * 1.9) * .06); y += h2 * .93; g.deleteAttribute('uv'); st.push(attr(g, 'lamp', 0)); });
    const lampG = lathe([[0, 0], [.09, .02], [.11, .12], [.075, .26], [0, .32]], 10).translate(0, y + .03, 0), cap = lathe([[0, .40], [.13, .30], [.145, .28], [0, .28]], 10).translate(0, y + .03, 0); for (const g of [lampG, cap]) g.deleteAttribute('uv'); st.push(attr(lampG, 'lamp', 1), attr(cap, 'lamp', .5));
    const gC = mergeGeometries(st)!; gC.computeVertexNormals(); this.lit = new THREE.InstancedBufferAttribute(new Float32Array(checkpoints.length), 1); this.lit.setUsage(THREE.DynamicDrawUsage); gC.setAttribute('lit', this.lit);
    const cm = new THREE.MeshStandardNodeMaterial({ roughness: .85 }), lamp = varying(attribute('lamp', 'float')) as any, lit = varying(attribute('lit', 'float')) as any; cm.colorNode = mix(vec3(.30, .30, .29), vec3(.10, .075, .05), smoothstep(0, .5, lamp)); cm.emissiveNode = vec3(5.5, 2.7, .9).mul(smoothstep(.6, 1, lamp)).mul(lit.mul(.96).add(.04));
    this.lamps = inst(gC, checkpoints.length, cm); checkpoints.forEach(([x, z, y], i) => this.lamps.setMatrixAt(i, this.M.makeRotationY(i * 1.7).setPosition(x, (y ?? surface(x, z)) - .06, z)));
  }
  update(reached: Set<number>) {
    const put = (im: THREE.InstancedMesh, i: number, b: { translation(): any; rotation(): any }, s: number) => { const p = b.translation(), q = b.rotation(); im.setMatrixAt(i, this.M.compose(this.P.set(p.x, p.y, p.z), this.Q.set(q.x, q.y, q.z, q.w), this.S.setScalar(s))); };
    this.w.barrels.forEach((b, i) => put(this.barrels, i, b.body, b.alive ? 1 : 0)); this.barrels.instanceMatrix.needsUpdate = true;
    let a = 0, c = 0; for (const s of this.w.pieces) if (s.live) { const k = Math.min(1, s.life); if (s.kind === 0) put(this.staves, a++, s.body, k); else put(this.hoops, c++, s.body, k); } this.staves.count = a; this.hoops.count = c; this.staves.visible = a > 0; this.hoops.visible = c > 0; this.staves.instanceMatrix.needsUpdate = this.hoops.instanceMatrix.needsUpdate = true;
    this.w.drones.forEach((d, i) => { const p = d.body.translation(), t = this.w.time; this.Q.setFromEuler(new THREE.Euler(Math.sin(t * .9 + i) * .35, t * .8 + i, Math.cos(t * 1.1 + i) * .3)); this.drones.setMatrixAt(i, this.M.compose(this.P.set(p.x, p.y, p.z), this.Q, this.S.setScalar(d.alive ? 1 + d.hit * .12 : 0))); this.hitA.setX(i, d.hit); }); this.drones.instanceMatrix.needsUpdate = this.hitA.needsUpdate = true;
    for (const k of reached) if (this.lit.getX(k) < 1) { this.lit.setX(k, 1); this.lit.needsUpdate = true; }
  }
}
