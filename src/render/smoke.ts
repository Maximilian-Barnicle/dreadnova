import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, attribute, positionLocal, smoothstep, varying, texture, float, floor, fract, mix, cameraViewMatrix, cameraProjectionMatrix, clamp, pow, exp } from './tsl';
import { SUN } from './sky'; import { surface } from '../sim/terrain'; import type { V3 } from '../sim/world';
const dyn = (n: number, k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
interface S { p: V3; v: V3; life: number; max: number; s0: number; s1: number; c: number[]; g: number; drag: number; rot: number; spin: number; f0: number; f1: number; gy: number; d: number }
/** Smoke, dust and fire from simulated gas (tools/fx/burst.py). The picture holds heat, light and thickness, so one texture
 *  gives glowing fire that turns into smoke lit by the sun. */
export class Smoke {
  list: S[] = []; mesh: THREE.Mesh; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private side = new THREE.Vector3();
  constructor(scene: THREE.Scene, public n: number, T: THREE.Texture, private fire: boolean) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('sa', this.a = dyn(n, 4)); g.setAttribute('sb', this.b = dyn(n, 4)); g.setAttribute('sc', this.c = dyn(n, 4)); g.instanceCount = 0;
    const id = fire ? 'F' : 'D', q = varying(positionLocal.xy, 'sq' + id), B = varying(attribute('sb', 'vec4'), 'sB' + id), C = varying(attribute('sc', 'vec4'), 'sC' + id), PA = attribute('sa', 'vec4'), PB = attribute('sb', 'vec4'), O = positionLocal.xy, up = varying(PA.y.add(O.x.mul(PB.y.sin()).add(O.y.mul(PB.y.cos())).mul(PA.w).mul(.94)).sub(PB.z), 'sU' + id), near = varying(smoothstep(PA.w.abs().mul(.35).add(.4), PA.w.abs().mul(1.35).add(2.2), cameraViewMatrix.mul(vec4(PA.xyz, 1)).z.negate()), 'sN' + id);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    // sa: position and size, sb: frame, turn, ground height, brightness, sc: colour and thickness
    m.vertexNode = Fn(() => { const p = attribute('sa', 'vec4'), t = attribute('sb', 'vec4'), v = cameraViewMatrix.mul(vec4(p.xyz, 1)), s = t.y.sin(), k = t.y.cos(), o = positionLocal.xy, r = vec2(o.x.mul(k).sub(o.y.mul(s)), o.x.mul(s).add(o.y.mul(k))).mul(p.w.abs()); return cameraProjectionMatrix.mul(vec4(v.xy.add(r), v.z.add(p.w.abs().mul(.35)), 1)); })();
    m.colorNode = Fn(() => {
      const f = B.x, u = q.mul(vec2(C.w.sign(), 1)).mul(.485).add(.5), cell = (n: any) => vec2(n.mod(8), float(7).sub(floor(n.div(8)))).add(u).div(8), i = floor(f), x = mix(texture(T, cell(i)), texture(T, cell(clamp(i.add(1), 0, 63))), fract(f)).toVar();
      const e = q.abs(), soft = smoothstep(-.12, .75, up).mul(near).mul(smoothstep(1, .74, e.x)).mul(smoothstep(1, .74, e.y)), cov = x.b.mul(C.w.abs()).mul(soft).toVar(), lit = mix(vec3(.30, .36, .44), vec3(1.55, 1.42, 1.22), pow(x.g, 1.25)).mul(C.rgb); let col = lit.mul(cov);
      if (fire) { const h = x.r.sub(.05).max(0).mul(1.05).mul(B.w); col = col.add(vec3(pow(h, .75).mul(7.5), pow(h, 1.6).mul(4.4), pow(h, 3.2).mul(2.6)).mul(soft)); } else col = col.add(C.rgb.mul(exp(B.w).sub(1)).mul(cov)); return vec4(col, cov); })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = fire ? 6 : 5; scene.add(this.mesh);
  }
  /** size is the radius at the start and at the end; f0..f1 the part of the film that plays */
  add(p: V3, v: V3, life: number, s0: number, s1: number, c: number[], g = 0, drag = 2, f0 = this.fire ? 0 : 5, f1 = 62) { if (this.list.length >= this.n) this.list.shift(); this.list.push({ p: { ...p }, v: { ...v }, life, max: life, s0, s1, c, g, drag, f0, f1, rot: this.fire ? (Math.random() - .5) * .5 : (Math.random() - .5) * 1.6, spin: (Math.random() - .5) * .25, gy: surface(p.x, p.z), d: 0 }); }
  update(dt: number, cam: THREE.Camera) {
    this.side.set(1, 0, 0).applyQuaternion(cam.quaternion); const sun = this.side.dot(SUN) >= 0 ? 1 : -1, P = cam.position; let k = 0;
    for (const x of this.list) { x.life -= dt; if (x.life <= 0) continue; const f = Math.exp(-x.drag * dt); x.v.x *= f; x.v.y = x.v.y * f - x.g * dt; x.v.z *= f; x.p.x += x.v.x * dt; x.p.y += x.v.y * dt; x.p.z += x.v.z * dt; x.rot += x.spin * dt; x.d = (x.p.x - P.x) ** 2 + (x.p.y - P.y) ** 2 + (x.p.z - P.z) ** 2; }
    this.list = this.list.filter(x => x.life > 0).sort((a, b) => b.d - a.d);
    for (const x of this.list) { const t = 1 - x.life / x.max, e = 1 - (1 - t) ** 2.2, s = x.s0 + (x.s1 - x.s0) * e, al = x.c[3] * Math.min(1, t * 14 + .3) * (1 - Math.max(0, t - .45) / .55) ** 1.4, fr = x.f0 + (x.f1 - x.f0) * (this.fire ? t ** .78 : t ** .7); this.a.setXYZW(k, x.p.x, x.p.y, x.p.z, s); this.b.setXYZW(k, Math.min(62.99, fr), x.rot, x.gy, this.fire ? 1.15 : 0); this.c.setXYZW(k, x.c[0], x.c[1], x.c[2], Math.max(.001, al) * sun); k++; }
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = k; this.mesh.visible = k > 0; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
}
/** Flying pieces of rock that bounce and roll out. */
export class Chunks {
  private im: THREE.InstancedMesh; private L: { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; s: number; life: number }[] = []; private M = new THREE.Matrix4(); private S = new THREE.Vector3(); private D = new THREE.Quaternion(); private A = new THREE.Vector3();
  constructor(scene: THREE.Scene, private n: number, map: THREE.Texture) { const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = .72 + .5 * Math.abs(Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 + x)); P.setXYZ(i, x * k * 1.2, y * k * .8, z * k); } g.computeVertexNormals(); this.im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map, color: 0x9a8f80, roughness: .95 }), n); this.im.castShadow = true; this.im.frustumCulled = false; this.im.count = 0; scene.add(this.im); }
  burst(p: V3, k: number, speed: number, size: number) { for (let i = 0; i < k; i++) { if (this.L.length >= this.n) this.L.shift(); const a = Math.random() * 6.283, u = .35 + Math.random() * .9, s = speed * (.35 + Math.random() * .75); this.L.push({ p: new THREE.Vector3(p.x + Math.cos(a) * size, p.y + .2, p.z + Math.sin(a) * size), v: new THREE.Vector3(Math.cos(a) * s * .7, u * s, Math.sin(a) * s * .7), q: new THREE.Quaternion().random(), w: new THREE.Vector3().randomDirection().multiplyScalar(4 + Math.random() * 9), s: size * (.10 + Math.random() ** 2.5 * .42), life: 2.4 + Math.random() * 1.6 }); } }
  update(dt: number) {
    if (!this.L.length) { this.im.visible = false; return; } this.L = this.L.filter(c => (c.life -= dt) > 0); let k = 0;
    for (const c of this.L) { c.v.y -= 20 * dt; c.p.addScaledVector(c.v, dt); const g = surface(c.p.x, c.p.z) + c.s * .5; if (c.p.y < g) { c.p.y = g; if (c.v.y < 0) c.v.y *= -.34; c.v.x *= .6; c.v.z *= .6; c.w.multiplyScalar(.55); if (Math.abs(c.v.y) < .8) c.v.y = 0; } const w = c.w.length(); if (w > .01) c.q.premultiply(this.D.setFromAxisAngle(this.A.copy(c.w).divideScalar(w), w * dt)); this.im.setMatrixAt(k++, this.M.compose(c.p, c.q, this.S.setScalar(c.s * Math.min(1, c.life * 2.5)))); }
    this.im.count = k; this.im.visible = k > 0; this.im.instanceMatrix.needsUpdate = true;
  }
}
/** Burnt and cracked patches that lie on the ground and fade after a while. */
export class Scars {
  private g = new THREE.BufferGeometry(); private life: number[]; private next = 0; private P: THREE.BufferAttribute; private K: THREE.BufferAttribute; mesh: THREE.Mesh; private C = 7;
  constructor(scene: THREE.Scene, private n: number, noise: THREE.Texture) {
    const C = this.C, V = (C + 1) ** 2, uv = new Float32Array(n * V * 2), I: number[] = []; this.life = Array(n).fill(0); for (let k = 0; k < n; k++) for (let j = 0; j <= C; j++) for (let i = 0; i <= C; i++) { const o = k * V + j * (C + 1) + i; uv[o * 2] = i / C * 2 - 1; uv[o * 2 + 1] = j / C * 2 - 1; if (i < C && j < C) I.push(o, o + C + 1, o + 1, o + 1, o + C + 1, o + C + 2); }
    this.g.setAttribute('position', this.P = new THREE.BufferAttribute(new Float32Array(n * V * 3), 3)); this.g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); this.g.setAttribute('age', this.K = new THREE.BufferAttribute(new Float32Array(n * V * 3), 3)); this.g.setIndex(I); this.P.setUsage(THREE.DynamicDrawUsage); this.K.setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); const q = varying(attribute('uv', 'vec2'), 'scQ'), a = varying(attribute('age', 'vec3'), 'scA');
    m.colorNode = Fn(() => { const t = texture(noise, q.mul(.31).add(a.z)).g, t2 = texture(noise, q.mul(.9).add(a.z.mul(1.7))).g, d = q.length().add(t.sub(.45).mul(.75)), burn = smoothstep(.95, .1, d), crack = smoothstep(.10, .02, t2.sub(.42).abs()).mul(smoothstep(1, .35, d)), rim = smoothstep(1, .74, q.length()), k = clamp(burn.mul(.82).add(crack.mul(.3)), 0, .92).mul(a.x).mul(rim), hot = crack.mul(smoothstep(.75, .1, d)).mul(a.y).mul(rim); return vec4(vec3(.012, .010, .009).mul(k).add(vec3(5, 1.1, .18).mul(hot)), k); })();
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; scene.add(this.mesh);
  }
  put(x: number, z: number, r: number, heat = 1) { const C = this.C, V = (C + 1) ** 2, k = this.next; this.next = (k + 1) % this.n; this.life[k] = 14; const a = Math.random() * 6.28, c = Math.cos(a) * r, s = Math.sin(a) * r, w = Math.random() * 9; for (let j = 0; j <= C; j++) for (let i = 0; i <= C; i++) { const u = i / C * 2 - 1, v = j / C * 2 - 1, X = x + u * c - v * s, Z = z + u * s + v * c, o = k * V + j * (C + 1) + i; this.P.setXYZ(o, X, surface(X, Z) + .035, Z); this.K.setXYZ(o, 1, heat, w); } this.P.needsUpdate = this.K.needsUpdate = true; }
  update(dt: number) { const V = (this.C + 1) ** 2; let any = false, ch = false; for (let k = 0; k < this.n; k++) if (this.life[k] > 0) { any = true; ch = true; const l = this.life[k] = Math.max(0, this.life[k] - dt), f = Math.min(1, l / 4), h0 = this.K.getY(k * V), h = h0 * Math.exp(-dt * 1.1); for (let i = 0; i < V; i++) { this.K.setX(k * V + i, f); this.K.setY(k * V + i, h); } } this.mesh.visible = any; if (ch) this.K.needsUpdate = true; }
}
