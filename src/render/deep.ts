import * as THREE from 'three/webgpu';
import * as TS from 'three/tsl';
import { Fn, vec2, vec3, vec4, float, positionWorld, cameraPosition, mix, smoothstep, exp, max, pow, dot, time, uniform, positionLocal, positionGeometry, attribute, varying, sin, cos, fract, cross, normalize, uv, clamp, normalView, abs, output, length, floor } from './tsl';
import * as TSL from 'three/tsl';
import { waterAt, surface, SEA, noise } from '../sim/terrain';
import { vents, Vent } from '../sim/deep';
import type { Player } from '../sim/player';
import { SUN } from './sun';
const { If, positionViewDirection } = TS as any;

/** 1 while the camera is under water; height of the water above it; sea water is bluer and darker than lake water; how strong the ray dance on the bed is */
/** 1 when the suit has a lamp */ export const torch = uniform(1);
export const wet = uniform(0), level = uniform(0), salt = uniform(0);
/** where the sun stands when you look up through the water */
export const SUNW = new THREE.Vector3(SUN.x / 1.33, 0, SUN.z / 1.33); SUNW.y = Math.sqrt(1 - SUNW.x ** 2 - SUNW.z ** 2);
const S = () => vec3(SUNW.x, SUNW.y, SUNW.z);
/** the glow of the water itself in a direction, seen from a depth */
export const murk = (d: any, deep: any) => {
  const up = smoothstep(-.7, 1, d.y), lake = mix(vec3(.004, .050, .072), vec3(.085, .40, .43), up.mul(up)), sea = mix(vec3(.002, .055, .095), vec3(.045, .38, .52), up.mul(up)), k = pow(max(dot(d, S()), 0), 10);
  return mix(lake, sea, salt).mul(exp(deep.mul(mix(vec3(.050, .026, .022), vec3(.085, .030, .023), salt).negate()))).add(vec3(.30, .72, .66).mul(k.mul(.55)).mul(exp(deep.mul(-.050))));
};
/** moving net of light that waves throw on everything below */
const net = (p: any) => { const t = time.mul(.55).add(23), q = p.mul(1.05).mod(6.2832).sub(250), i = vec2(q).toVar(), c = float(1).toVar(); for (let n = 1; n < 4; n++) { const a = t.mul(1 - 3.5 / n); i.assign(q.add(vec2(cos(a.sub(i.x)).add(sin(a.add(i.y))), sin(a.sub(i.y)).add(cos(a.add(i.x)))))); c.addAssign(float(1).div(length(vec2(q.x.div(sin(i.x.add(a)).mul(200)), q.y.div(cos(i.y.add(a)).mul(200)))))); } return pow(abs(float(1.17).sub(pow(c.div(3), 1.4))), 7).min(2.2); };
/** wraps the haze of the air: under water colours drown one after the other, red first, and the water glows */
export function drown(air: any) {
  return Fn(() => {
    const o = vec4(air).toVar(); If(wet.greaterThan(.5), () => {
      const v = positionWorld.sub(cameraPosition), l = v.length(), d = v.div(l), under = max(level.sub(positionWorld.y), 0), cd = max(level.sub(cameraPosition.y), 0), sig = mix(vec3(.078, .0165, .0155), vec3(.080, .0165, .0125), salt);
      const p = positionWorld.xz.add(vec2(SUNW.x / SUNW.y, SUNW.z / SUNW.y).mul(under)), c = net(p).mul(exp(under.mul(-.034))).mul(smoothstep(0, .8, under)).mul(smoothstep(95, 30, l));
      const lit = output.rgb.mul(exp(sig.negate().mul(l.add(under.mul(.55))))).mul(c.mul(2.3).add(.85)); /* the lamp of the suit: close things get their own colours back, more so the darker it is */ const aim = (TSL as any).cameraWorldMatrix.mul(vec4(0, 0, -1, 0)).xyz, lamp = (TSL as any).diffuseColor.rgb.mul(exp(sig.mul(-.9).mul(l))).mul(smoothstep(.70, .97, dot(d, aim))).mul(smoothstep(4, 34, cd)).mul(float(1.5).div(l.mul(l).mul(.006).add(1))).mul(smoothstep(46, 20, l)).mul(torch);
      o.assign(vec4(lit.add(lamp).add(murk(d, cd).mul(float(1).sub(exp(l.mul(mix(-.0235, -.0185, salt)))))), output.a));
    }); return o;
  })();
}

const R = Math.random;
/** one small fish, looking along +z, about one unit long; colour: x = back to belly, y = fin */
export function fishShape() {
  const P: number[] = [], C: number[] = [], I: number[] = [], n = 9, m = 8, prof = [[.50, .010, .012, 0], [.44, .050, .045, 0], [.32, .098, .066, .004], [.16, .130, .078, .006], [-.02, .122, .070, .004], [-.18, .084, .046, 0], [-.30, .046, .024, 0], [-.37, .030, .014, 0], [-.40, .034, .008, 0]];
  prof.forEach(([z, h, w, y]) => { for (let k = 0; k < m; k++) { const a = k / m * Math.PI * 2; P.push(Math.sin(a) * w, Math.cos(a) * h + y, z); C.push(Math.cos(a) * .5 + .5, 0); } }); for (let r = 0; r < n - 1; r++) for (let k = 0; k < m; k++) { const a = r * m + k, b = r * m + (k + 1) % m; I.push(a, b, a + m, b, b + m, a + m); }
  const fin = (q: number[][]) => { const o = P.length / 3; for (const [x, y, z] of q) { P.push(x, y, z); C.push(.5, 1); } for (let k = 1; k < q.length - 1; k++) I.push(o, o + k, o + k + 1); };
  fin([[0, 0, -.36], [0, .15, -.56], [0, .03, -.48], [0, -.03, -.48], [0, -.15, -.56]]); fin([[0, .11, .14], [0, .19, .02], [0, .13, -.14], [0, .09, -.18]]); fin([[.06, -.03, .24], [.15, -.09, .10], [.06, -.05, .14]]); fin([[-.06, -.03, .24], [-.15, -.09, .10], [-.06, -.05, .14]]); fin([[0, -.09, -.06], [0, -.15, -.16], [0, -.07, -.20]]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(C, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** a tuft of long water leaves; uv.y runs up the leaf */
function weedShape(blades: number, seg: number) {
  const P: number[] = [], U: number[] = [], N: number[] = [], I: number[] = []; for (let b = 0; b < blades; b++) { const a = b * 2.4, c = Math.cos(a), s = Math.sin(a), r = .10 + .16 * (b / blades), H = .62 + .38 * ((b * 37 % 11) / 10), o = P.length / 3; for (let k = 0; k <= seg; k++) { const f = k / seg, w = .5 * Math.sin(Math.min(1, f * 2.2 + .22) * Math.PI / 2) * Math.sqrt(1 - f * .97), lean = f * f * .55; for (const q of [-1, 1]) { P.push(c * (r + lean) - s * w * q * .17, f * H, s * (r + lean) + c * w * q * .17); U.push(q * .5 + .5, f); N.push(c * .8, .35, s * .8); } if (k < seg) I.push(o + k * 2, o + k * 2 + 1, o + k * 2 + 2, o + k * 2 + 1, o + k * 2 + 3, o + k * 2 + 2); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
interface Fish { p: THREE.Vector3; v: THREE.Vector3; s: number; a: number; r: number; y: number }

/** Everything that lives only under water: rays of light, floating specks, bubbles, weed and shoals of fish. */
export class DeepView {
  group = new THREE.Group(); private weed: THREE.Mesh; private weedG: THREE.InstancedBufferGeometry; private spot: THREE.InstancedBufferAttribute; private last = new THREE.Vector3(1e9, 0, 0); private fish: THREE.InstancedMesh; private shoals: { c: THREE.Vector3; t: number; list: Fish[]; home: THREE.Vector3 }[] = []; private air: THREE.InstancedMesh; private airA: THREE.InstancedBufferAttribute; private near: Vent[] = []; private free: { p: THREE.Vector3; v: THREE.Vector3; r: number; t: number }[] = []; private loose: THREE.InstancedMesh; private exhale = 3; private t = 0; deep = 0; ventAt = 99;
  constructor(scene: THREE.Scene, private many: number) {
    const G = this.group; G.visible = false; scene.add(G); const fine = many > 1;
    // rays: long thin sheets along the light, turned to the camera
    { const n = fine ? 34 : 16, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; const s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = R(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4));
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), k = attribute('seed', 'vec4') as any, box = 64, c = k.xy.mul(box).sub(fract(cameraPosition.xz.div(box)).mul(box)).add(box * 8).mod(box).sub(box / 2).add(cameraPosition.xz), top = vec3(c.x, level, c.y), L = k.z.mul(16).add(16), side = normalize(cross(S(), cameraPosition.sub(top)));
      const w = varying(top.sub(S().mul(positionGeometry.y.mul(L))).add(side.mul(positionGeometry.x.mul(k.w.mul(1.5).add(.45))))); m.positionNode = w; const far = varying(length(c.sub(cameraPosition.xz))), ph = varying(k.x.mul(40).add(k.y.mul(17)));
      m.colorNode = Fn(() => { const x = varying(positionGeometry.x), y = varying(positionGeometry.y), a = smoothstep(1, 0, abs(x)), fl = sin(time.mul(.9).add(ph)).mul(.35).add(sin(time.mul(.37).add(ph.mul(2.3))).mul(.35)).add(.55).max(0); return vec4(vec3(.24, .60, .56).mul(a.mul(a)).mul(float(1).sub(y).pow(1.4)).mul(smoothstep(0, .05, y)).mul(fl).mul(smoothstep(30, 12, far)).mul(smoothstep(1, 5, far)).mul(exp(level.sub(cameraPosition.y).mul(-.045))).mul(.34), 1); })();
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; G.add(mesh); }
    // specks that drift past and show how fast you swim
    { const n = fine ? 420 : 160, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; const s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = R(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4));
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), k = attribute('seed', 'vec4') as any, box = 15, q = k.xyz.mul(box).add(vec3(sin(time.mul(.23).add(k.w.mul(30))), time.mul(-.05), cos(time.mul(.19).add(k.w.mul(50)))).mul(.6)), c = q.sub(cameraPosition.mod(box)).add(box * 2).mod(box).sub(box / 2).add(cameraPosition), l = length(c.sub(cameraPosition)), cv = (TS as any).cameraViewMatrix, r = vec3(cv.element(0).x, cv.element(1).x, cv.element(2).x), u = vec3(cv.element(0).y, cv.element(1).y, cv.element(2).y), z = k.w.mul(.010).add(.005);
      m.positionNode = c.add(r.mul(positionGeometry.x.mul(z))).add(u.mul(positionGeometry.y.mul(z))); const f = varying(smoothstep(7.4, 3, l).mul(smoothstep(.5, 1.4, l)).mul(smoothstep(0, .3, level.sub(c.y)))), e = varying(positionGeometry.xy); m.colorNode = Fn(() => vec4(mix(vec3(.55, .85, .80), vec3(.25, .55, .75), salt).mul(exp(level.sub(cameraPosition.y).mul(-.035)).add(.08)), smoothstep(1, .2, length(e)).mul(f).mul(.7)))();
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; G.add(mesh); }
    // bubbles: columns over the vents move by themselves in the shader, loose ones are thrown by the hero
    const skin = () => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); m.colorNode = Fn(() => { const f = float(1).sub(max(dot(normalView, positionViewDirection), 0)), hi = smoothstep(.90, .97, dot(normalView, normalize(vec3(-.4, .75, .5)))); return vec4(mix(vec3(.20, .55, .62), vec3(.85, 1.1, 1.1), f.mul(f).add(hi)).mul(1.25), f.mul(f).mul(.85).add(hi).add(.07).min(1)); })(); return m; };
    { const per = fine ? 54 : 26, n = per * 6, g = new THREE.IcosahedronGeometry(1, fine ? 2 : 1), a = new Float32Array(n * 4), s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = R(); this.airA = new THREE.InstancedBufferAttribute(a, 4); this.airA.setUsage(THREE.DynamicDrawUsage); g.setAttribute('col', this.airA); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); const m = skin(), c = attribute('col', 'vec4') as any, k = attribute('seed', 'vec4') as any, f = fract(time.mul(k.y.mul(.035).add(.075)).add(k.x)), h = f.mul(c.w), sw = h.mul(.8).add(k.z.mul(6.28)), rad = k.w.mul(k.w).mul(.085).add(.018).mul(f.mul(.8).add(.6)).mul(smoothstep(0, .04, f)).mul(smoothstep(1, .985, f));
      m.positionNode = positionLocal.mul(vec3(1, .78, 1)).mul(rad).add(c.xyz).add(vec3(sin(sw).mul(.22).add(k.z.sub(.5).mul(f.mul(1.5).add(.35))), h, cos(sw.mul(1.2)).mul(.22).add(k.y.sub(.5).mul(f.mul(1.5).add(.35))))); this.air = new THREE.InstancedMesh(g, m, n); const I = new THREE.Matrix4(); for (let i = 0; i < n; i++) this.air.setMatrixAt(i, I); this.air.frustumCulled = false; this.air.renderOrder = 5; G.add(this.air); }
    this.loose = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), skin(), 90); this.loose.frustumCulled = false; this.loose.renderOrder = 5; this.loose.count = 0; G.add(this.loose);
    // weed
    { const n = fine ? 1500 : 420, g = this.weedG = weedShape(fine ? 6 : 4, fine ? 9 : 6); this.spot = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.spot.setUsage(THREE.DynamicDrawUsage); g.setAttribute('spot', this.spot); g.instanceCount = 0;
      const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .62 }), k = attribute('spot', 'vec4') as any, a = k.x.mul(3.1).add(k.z.mul(1.7)), ca = cos(a), sa = sin(a), H = k.w, p = positionGeometry, y = p.y.mul(H), sway = vec2(sin(time.mul(.75).add(k.x.mul(.35)).add(y.mul(.5))), cos(time.mul(.58).add(k.z.mul(.31)).add(y.mul(.42)))).mul(y.mul(p.y).mul(.13)), wide = H.mul(.10).add(.55);
      m.positionNode = vec3(p.x.mul(ca).sub(p.z.mul(sa)).mul(wide).add(k.x).add(sway.x), k.y.add(y), p.x.mul(sa).add(p.z.mul(ca)).mul(wide).add(k.z).add(sway.y)); const tone = varying(fract(a.mul(.37)));
      m.colorNode = Fn(() => { const u = uv(), rib = smoothstep(.10, .0, abs(u.x.sub(.5))), c = mix(mix(vec3(.045, .11, .030), vec3(.20, .30, .055), u.y), vec3(.34, .17, .045), smoothstep(.62, .95, tone).mul(.8)); return c.mul(rib.mul(.5).add(.85)).mul(smoothstep(0, .35, u.y).mul(.65).add(.35)); })(); m.emissiveNode = Fn(() => vec3(.05, .10, .015).mul(uv().y).mul(exp(level.sub(positionWorld.y).max(0).mul(-.05))).mul(2.2))();
      this.weed = new THREE.Mesh(g, m); this.weed.frustumCulled = false; this.weed.receiveShadow = fine; scene.add(this.weed); this.weed.visible = false; }
    // fish
    { const per = fine ? 46 : 20, n = per * 3, g = fishShape(), a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = R(); a[i * 2 + 1] = Math.floor(i / per); } g.setAttribute('who', new THREE.InstancedBufferAttribute(a, 2)); const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .28, metalness: .35 }), k = attribute('who', 'vec2') as any, p = positionLocal, wag = sin(time.mul(k.x.mul(4).add(9)).add(k.x.mul(40)).sub(positionGeometry.z.mul(6))).mul(smoothstep(.35, -.55, positionGeometry.z)).mul(.10); m.positionNode = p.add(vec3(wag, 0, 0)); void p;
      const part = varying(attribute('part', 'vec2')) as any, w = varying(k) as any, z = varying(positionGeometry.z); m.colorNode = Fn(() => { const kind = w.y, hot = smoothstep(1.4, .4, kind), sun = smoothstep(1.5, 2, kind), back = mix(mix(vec3(.02, .10, .16), vec3(.70, .16, .02), hot), vec3(.75, .52, .06), sun), belly = mix(vec3(.72, .80, .82), vec3(.95, .55, .22), hot.mul(.7)), band = smoothstep(.08, .02, abs(part.x.sub(.56))).mul(float(1).sub(hot)), c = mix(back, belly, smoothstep(.72, .30, part.x)).toVar(); c.assign(mix(c, vec3(.10, .75, .95), band.mul(.8))); const eye = length(vec2(z.sub(.385), part.x.sub(.62).mul(.14))); c.assign(mix(c, mix(vec3(.01), vec3(.9, .85, .6), smoothstep(.013, .017, eye)), smoothstep(.026, .021, eye).mul(float(1).sub(part.y)))); return mix(c, back.mul(1.3), part.y); })();
      this.fish = new THREE.InstancedMesh(g, m, n); this.fish.frustumCulled = false; this.fish.castShadow = false; G.add(this.fish); for (let s = 0; s < 3; s++) { const list: Fish[] = []; for (let i = 0; i < per; i++) list.push({ p: new THREE.Vector3(), v: new THREE.Vector3(0, 0, 1), s: (s === 2 ? .62 : s ? .34 : .24) * (.75 + R() * .5), a: R() * 6.28, r: .4 + 2.6 * Math.sqrt(R()), y: (R() - .5) * 2.2 }); this.shoals.push({ c: new THREE.Vector3(0, -1e5, 0), t: R() * 60, list, home: new THREE.Vector3() }); } }
    void vec2; void floor; void clamp; void pow;
  }
  /** a handful of loose bubbles */
  burst(p: { x: number; y: number; z: number }, n: number, v: { x: number; y: number; z: number }, size = 1) { for (let i = 0; i < n; i++) { if (this.free.length > 89) this.free.shift(); this.free.push({ p: new THREE.Vector3(p.x + (R() - .5) * .5, p.y + (R() - .5) * .6, p.z + (R() - .5) * .5), v: new THREE.Vector3(v.x + (R() - .5) * 2.4, v.y + (R() - .2) * 1.6, v.z + (R() - .5) * 2.4), r: (.014 + R() * R() * .06) * size, t: 2.4 + R() * 2 }); } }
  private place(x: number, z: number) {
    let n = 0; const A = this.spot.array as Float32Array, max = A.length / 4, r = this.many > 1 ? 46 : 30, s = this.many > 1 ? 1.35 : 2.1, i0 = Math.round(x / s), j0 = Math.round(z / s), k = Math.ceil(r / s), rn = (a: number, b: number, c: number) => { const q = Math.sin(a * 12.9898 + b * 78.233 + c * 37.7) * 43758.5453; return q - Math.floor(q); };
    for (let q = 0; q <= k && n < max; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i += Math.abs(j) === q ? 1 : 2 * q || 1) { if (n >= max) break; const a = i0 + i, b = j0 + j, X = (a + rn(a, b, 1) - .5) * s, Z = (b + rn(a, b, 2) - .5) * s; if (Math.hypot(X - x, Z - z) > r || noise(X * .045 + 9, Z * .045) + .35 * noise(X * .2, Z * .2) < -.02 + .4 * rn(a, b, 3)) continue; const W = waterAt(X, Z), y = surface(X, Z), d = W - y; if (d < 2.2 || d > 46) continue; const h = Math.min(d - .7, (1.1 + 6.5 * rn(a, b, 4) ** 2) * (.6 + .7 * Math.max(0, noise(X * .03, Z * .03 + 70) + .4))); A.set([X, y - .06, Z, h], n++ * 4); }
    this.weedG.instanceCount = n; this.spot.needsUpdate = true;
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private o = new THREE.Vector3(); private one = new THREE.Vector3(); private f = new THREE.Vector3(0, 0, 1);
  update(dt: number, cam: THREE.Vector3, me: Player, p: THREE.Vector3) {
    const W = waterAt(cam.x, cam.z), under = cam.y < W && me.state === 'swim'; wet.value = under ? 1 : 0; level.value = W; salt.value = W === SEA ? 1 : 0; this.deep = under ? W - cam.y : 0; this.t += dt; this.group.visible = under; const nearW = waterAt(p.x, p.z), show = under || p.y - nearW < 14 && nearW - surface(p.x, p.z) > -8; this.weed.visible = show;
    if (show && Math.hypot(p.x - this.last.x, p.z - this.last.z) > 5) { this.last.copy(p); this.place(p.x, p.z); }
    if (under) {
      vents(p.x, p.z, 110, this.near); this.near.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); this.ventAt = this.near[0] ? Math.hypot(this.near[0].x - p.x, this.near[0].z - p.z, Math.max(0, p.y - this.near[0].y - 14)) : 99; const A = this.airA.array as Float32Array, per = A.length / 24; for (let k = 0; k < 6; k++) { const v = this.near[k]; for (let i = 0; i < per; i++) A.set(v ? [v.x, v.y, v.z, Math.min(17, v.top - v.y)] : [0, -1e5, 0, 0], (k * per + i) * 4); } this.airA.needsUpdate = true;
      this.shoals.forEach((s, k) => { if (s.home.distanceTo(p) > 60 || s.c.y < -9e4) { for (let q = 0; q < 12; q++) { const a = R() * 6.28, r = 14 + R() * 26, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, b = surface(x, z), w = waterAt(x, z); if (w - b > 4) { s.home.set(x, b + (w - b) * (.3 + R() * .35), z); s.c.copy(s.home); for (const f of s.list) f.p.set(x + (R() - .5) * 6, s.c.y + f.y, z + (R() - .5) * 6); break; } } }
        s.t += dt * (.16 - k * .03); this.o.set(s.home.x + Math.cos(s.t) * 9, s.home.y + Math.sin(s.t * 1.7) * 1.3, s.home.z + Math.sin(s.t * .8) * 9); const b = surface(this.o.x, this.o.z) + 1.6, w = waterAt(this.o.x, this.o.z) - 1.2; this.o.y = Math.max(b, Math.min(w, this.o.y)); s.c.copy(this.o);
        s.list.forEach((f, i) => { f.a += dt * (.35 + (i % 5) * .05); this.o.set(s.c.x + Math.cos(f.a) * f.r, s.c.y + f.y + Math.sin(f.a * 1.3) * .4, s.c.z + Math.sin(f.a) * f.r).sub(f.p).multiplyScalar(1.1); const dx = f.p.x - p.x, dy = f.p.y - p.y - 1, dz = f.p.z - p.z, d = Math.hypot(dx, dy, dz); if (d < 4.5) { const k = (4.5 - d) * 5 / (d + .1); this.o.x += dx * k; this.o.y += dy * k * .5; this.o.z += dz * k; } const l = this.o.length(), mx = d < 5 ? 7 : 2.6; if (l > mx) this.o.multiplyScalar(mx / l); f.v.lerp(this.o, Math.min(1, (d < 5 ? 6 : 1.8) * dt)); f.p.addScaledVector(f.v, dt); const top = waterAt(f.p.x, f.p.z) - .3; if (f.p.y > top) f.p.y = top;
          if (f.v.lengthSq() > .01) { this.one.copy(f.v).normalize(); this.one.y *= .6; this.one.normalize(); this.m.lookAt(this.one, this.o.set(0, 0, 0), this.f.set(0, 1, 0)); this.q.setFromRotationMatrix(this.m); } this.m.compose(f.p, this.q, this.one.setScalar(f.s)); this.fish.setMatrixAt(k * s.list.length + i, this.m); }); }); this.fish.instanceMatrix.needsUpdate = true;
      if ((this.exhale -= dt) < 0 && me.dead <= 0) { this.exhale = 2.6 + R() * 1.6; this.burst({ x: p.x - Math.sin(me.yaw) * .7, y: p.y + 1.3, z: p.z - Math.cos(me.yaw) * .7 }, 7, { x: 0, y: .8, z: 0 }); }
    }
    let n = 0; this.free = this.free.filter(b => (b.t -= dt) > 0 && b.p.y < waterAt(b.p.x, b.p.z)); for (const b of this.free) { b.v.x *= 1 - 2.4 * dt; b.v.z *= 1 - 2.4 * dt; b.v.y += (1.5 + b.r * 14 - b.v.y) * 2.6 * dt; b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(b.t * 7 + b.r * 900) * dt * .25; this.m.compose(b.p, this.q.identity(), this.one.setScalar(b.r * Math.min(1, b.t * 3))); this.loose.setMatrixAt(n++, this.m); } this.loose.count = n; this.loose.instanceMatrix.needsUpdate = true;
  }
}
