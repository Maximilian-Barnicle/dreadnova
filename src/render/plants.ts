import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, attribute, positionLocal, positionWorld, instanceIndex, texture, mix, smoothstep, fract, floor, sin, cos, uniform, time, step, varying, max, length, cameraPosition, cameraViewMatrix, uniformArray, Loop, normalLocal, uv, modelWorldMatrix } from './tsl';
import { grid, CELLS, SIZE, grassAt } from '../sim/terrain';
import { trees, rocks, barrels, blocks } from '../sim/level';
import { RANGE, Trample } from './trample';
import type { Tex } from './ground';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../config';

export const center = uniform(new THREE.Vector3());
export const pushers = uniformArray(Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 1)));   // things that push grass aside right now
let fieldTex: THREE.DataTexture;
function field() {   // height and grass density for the vertex shader
  const n = CELLS + 1, g = grid(), d = new Uint16Array(n * n * 4), h = THREE.DataUtils.toHalfFloat, s = SIZE / CELLS;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = -SIZE / 2 + i * s, z = -SIZE / 2 + j * s, o = (j * n + i) * 4; let a = grassAt(x, z); if (a > 0) for (const b of blocks) if (Math.abs(x - b.x) < b.w / 2 + .9 && Math.abs(z - b.z) < b.d / 2 + .9 && b.y - b.h / 2 < g[j * n + i]) { a = 0; break; } d[o] = h(g[j * n + i]); d[o + 1] = h(a); d[o + 3] = h(1); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export function buildGrass(scene: THREE.Scene, t: Tex, q: Quality, trample: Trample) {
  fieldTex ??= field();
  // one tuft: seven curved blades
  const P: number[] = [], C: number[] = [], I: number[] = [], blades = q.detail ? 7 : 6, S = q.detail ? 3 : 2;
  for (let b = 0; b < blades; b++) {
    const a = b * 2.4, r = .05 + .16 * ((b * .618) % 1), x0 = Math.cos(a) * r, z0 = Math.sin(a) * r, H = .30 + .30 * ((b * .37 + .2) % 1), lean = .10 + .18 * ((b * .73) % 1), w = .017 + .008 * (b % 3), dx = Math.cos(a + 1.3), dz = Math.sin(a + 1.3), base = P.length / 3;
    for (let k = 0; k <= S; k++) { const f = k / S, W = w * (1 - f * f * .96); for (const s of [-1, 1]) { P.push(x0 + dx * lean * f * f - dz * W * s, H * f, z0 + dz * lean * f * f + dx * W * s); C.push(f, (b * .37) % 1); } }
    for (let k = 0; k < S; k++) { const o = base + k * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('blade', new THREE.Float32BufferAttribute(C, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I); g.instanceCount = q.grass;
  const side = q.grassRange * 2, cells = Math.ceil(Math.sqrt(q.grass)), cell = side / cells, m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .78, metalness: 0 });
  const tint = varying(vec4(0), 'vTint') as any;
  m.positionNode = Fn(() => {
    const id = float(instanceIndex), ix = id.mod(cells), iz = floor(id.div(cells)), hsh = (k: number) => fract(sin(ix.mul(12.9898).add(iz.mul(78.233)).add(k)).mul(43758.5453));
    const px = ix.add(hsh(1)).mul(cell), pz = iz.add(hsh(2)).mul(cell);
    // the field of tufts wraps around the player, each tuft keeps its place in the world
    const wx = px.sub(center.x).add(side / 2).mod(side).sub(side / 2).add(center.x), wz = pz.sub(center.z).add(side / 2).mod(side).sub(side / 2).add(center.z);
    const f = texture(fieldTex, vec2(wx, wz).add(SIZE / 2).div(SIZE / CELLS).add(.5).div(CELLS + 1)).level(0), press = texture(trample.tex, vec2(wx, wz).div(RANGE)).level(0).r;
    const dist = length(vec2(wx.sub(center.x), wz.sub(center.z))), edge = smoothstep(side * .5, side * .36, dist), on = step(hsh(3).mul(.85).add(.08), f.g).mul(edge);
    const s = on.mul(hsh(4).mul(.75).add(.65)).mul(f.g.mul(.5).add(.5)), a = hsh(5).mul(6.283), c = cos(a), sn = sin(a), L = positionLocal, top = attribute('blade', 'vec2') as any;
    const q0 = vec3(L.x.mul(c).sub(L.z.mul(sn)), L.y.mul(press.mul(-.72).add(1)), L.x.mul(sn).add(L.z.mul(c))).mul(s).toVar(), k = top.x.mul(top.x);
    const gust = sin(wx.mul(.11).add(wz.mul(.07)).sub(time.mul(1.5))).mul(.5).add(.5), w = gust.mul(gust).mul(.24).add(sin(time.mul(4.3).add(hsh(6).mul(6.3)).add(wx)).mul(.035));
    q0.x.addAssign(w.mul(k).mul(s)); q0.z.addAssign(w.mul(.45).mul(k).mul(s)); q0.y.subAssign(w.mul(k).mul(.2).mul(s));
    Loop(4, ({ i }: any) => { const u = pushers.element(i), d = vec2(wx, wz).sub((u as any).xz), l = max(length(d), .05), near = smoothstep((u as any).w, float((u as any).w).mul(.25), l).mul(smoothstep(1.6, .4, f.r.sub((u as any).y).abs())); q0.x.addAssign(d.x.div(l).mul(near).mul(k).mul(.42)); q0.z.addAssign(d.y.div(l).mul(near).mul(k).mul(.42)); q0.y.mulAssign(near.mul(-.55).add(1)); });
    tint.assign(vec4(top.x, hsh(7), gust, press));
    return vec3(wx, f.r.sub(.03), wz).add(q0);
  })();
  m.colorNode = Fn(() => { const f = tint.x, dry = smoothstep(.45, 1, tint.y), lo = vec3(.040, .062, .014), hi = mix(vec3(.23, .30, .055), vec3(.46, .38, .11), dry); return mix(lo, hi, f.mul(f).mul(.65).add(f.mul(.35))).mul(tint.z.mul(.22).add(.95)).mul(tint.w.mul(-.3).add(1)); })();
  m.normalNode = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz.normalize();
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; scene.add(me); return me;
}

export function buildTrees(scene: THREE.Scene, t: Tex, share: number) {
  // fir: a trunk with whorls of drooping branch cards; each card is a photographed small fir lying on its side
  const parts: THREE.BufferGeometry[] = [], H = 11.5, tag = (g: THREE.BufferGeometry, v: number) => { g.setAttribute('bark', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(v), 1)); return g; };
  const trunk = new THREE.CylinderGeometry(.02, .15, H, 7, 4, true); trunk.translate(0, H / 2, 0); parts.push(tag(trunk, 1));
  let q = 0; for (let k = 0; k < 15; k++) {
    const f = k / 14, y = .95 + Math.pow(f, .92) * (H - 1.55), len = 3.5 * Math.pow(1 - f, .8) + .55, num = f > .8 ? 4 : 5;
    for (let b = 0; b < num; b++) {
      const a = b / num * 6.283 + k * 1.13 + Math.sin(q++ * 7.7) * .25, g = new THREE.PlaneGeometry(len * .60, len, 2, 3), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) / len + .5; p.setXYZ(i, u, -v * v * len * .20 - Math.abs(u) * .30, v * len); }
      g.rotateZ(Math.sin(q * 3.1) * .8); g.rotateX(-.10 + .5 * f * f); g.rotateY(a); g.translate(0, y, 0); parts.push(tag(g, 0));
    }
  }
  const tip = new THREE.PlaneGeometry(1.0, 2.0); tip.translate(0, H - .2, 0); parts.push(tag(tip, 0)); const tip2 = tip.clone().rotateY(1.57); parts.push(tag(tip2, 0));
  for (let k = 0; k < 2; k++) { const g = new THREE.PlaneGeometry(H * .42, H); g.translate(0, H / 2 + .3, 0); g.rotateY(k * 1.57 + .6); parts.push(tag(g, 0)); }
  const geo = mergeGeometries(parts.map(g => g.toNonIndexed()))!, p = geo.attributes.position, nn = geo.attributes.normal;     // round normals make the crown read as one soft volume
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), (p.getY(i) - H * .32) * .42, p.getZ(i)).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .85, metalness: 0, alphaTest: .42 }), bark = varying(attribute('bark', 'float')) as any;
  const depth = varying(length(positionLocal.xz).div(3.2), 'vDepth') as any;
  m.positionNode = Fn(() => { const l = positionLocal, sway = sin(time.mul(1.1).add(l.y.mul(.25))).mul(.012).mul(l.y).add(sin(time.mul(2.7).add(l.x.mul(2)).add(l.z.mul(1.7))).mul(.05).mul(length(l.xz))); return l.add(vec3(sway, sway.mul(.3), sway.mul(.4))); })();
  m.colorNode = Fn(() => { const c = texture(t.fir, uv()), g = c.rgb.mul(vec3(.86, 1.16, .66)).mul(smoothstep(0, .9, depth).mul(1.05).add(.38)).mul(1.25); return vec4(mix(g, vec3(.12, .085, .06).mul(texture(t.rock_c, vec2(positionLocal.x.add(positionLocal.z).mul(1.5), positionLocal.y.mul(.35))).g.mul(1.8).add(.35)), bark), max(c.a, bark)); })();
  m.normalNode = (Fn(() => cameraViewMatrix.mul(vec4(modelWorldMatrix.mul(vec4(normalLocal, 0)).xyz, 0)).xyz.normalize())() as any);
  // far away a fir is the photographed tree itself on crossed upright cards: truer outline and about 1/20 of the triangles
  const up: THREE.BufferGeometry[] = [], card = (w: number, h: number, a: number, y = 0) => { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2 + y, 0); g.rotateY(a); return tag(g, 0).toNonIndexed(); };
  for (let k = 0; k < 4; k++) up.push(card(H * .56, H * 1.06, k * Math.PI / 4 + .2, -.25)); const far = mergeGeometries(up)!, fp = far.attributes.position, fn = far.attributes.normal;
  for (let i = 0; i < fp.count; i++) { const v = new THREE.Vector3(fp.getX(i), (fp.getY(i) - H * .32) * .42, fp.getZ(i)).normalize(); fn.setXYZ(i, v.x, v.y, v.z); }
  const list = trees.filter((_, i) => (i * .618) % 1 < share), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), mats = list.map(x => M.compose(new THREE.Vector3(x.x, x.y, x.z), Q.setFromAxisAngle(U, x.r), new THREE.Vector3(x.s, x.s * (1 + .12 * Math.sin(x.r * 9)), x.s)).clone());
  const near = new THREE.InstancedMesh(geo, m, Math.min(60, list.length)), rest = new THREE.InstancedMesh(far, m, list.length); for (const k of [near, rest]) { k.castShadow = k.receiveShadow = true; k.frustumCulled = false; scene.add(k); }
  let lx = 1e9, lz = 1e9; const R = share > .8 ? 34 : 24;
  return (x: number, z: number) => { if (Math.hypot(x - lx, z - lz) < 3) return; lx = x; lz = z; let a = 0, b = 0; list.forEach((k, i) => { Math.hypot(k.x - x, k.z - z) < R && a < near.instanceMatrix.count ? near.setMatrixAt(a++, mats[i]) : rest.setMatrixAt(b++, mats[i]); }); near.count = a; rest.count = b; near.instanceMatrix.needsUpdate = rest.instanceMatrix.needsUpdate = true; };
}

export function buildRocks(scene: THREE.Scene, models: Record<string, THREE.Group>) {
  const M = new THREE.Matrix4(), E = new THREE.Euler();
  ['boulder_01', 'coast_rocks_05'].forEach((name, type) => {
    let src!: THREE.Mesh; models[name].traverse(o => { if ((o as THREE.Mesh).isMesh) src = o as THREE.Mesh; }); src.updateWorldMatrix(true, false); const g = src.geometry.clone().applyMatrix4(src.matrixWorld), old = src.material as THREE.MeshStandardMaterial, list = rocks.filter(r => r.type === type);
    const m = new THREE.MeshStandardNodeMaterial({ map: old.map, normalMap: old.normalMap, roughness: .9, metalness: 0 });
    m.colorNode = Fn(() => { const c = texture(old.map!, uv()).rgb, l = c.r.add(c.g).add(c.b).div(3), sn = smoothstep(42, 50, positionWorld.y).mul(smoothstep(.3, .7, normalLocal.y)); return mix(mix(vec3(l), c, .35).mul(vec3(1.25, 1.27, 1.3)), vec3(.8, .86, .95), sn); })();   // same grey stone as the cliffs
    const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((r, i) => im.setMatrixAt(i, M.compose(new THREE.Vector3(r.x, r.y, r.z), new THREE.Quaternion().setFromEuler(E.set(r.tilt, r.r, r.tilt * .7)), new THREE.Vector3(r.s, r.s, r.s)))); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im);
  });
}
void barrels; void positionWorld; void cameraPosition; void vec4;
