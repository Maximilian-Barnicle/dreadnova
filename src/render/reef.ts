import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Fn, vec3, vec2, float, attribute, varying, positionGeometry, positionWorld, normalView, texture, mix, smoothstep, sin, cos, time, fract, cross, max, dot } from './tsl';
import * as TS from 'three/tsl';
import { surface, SEA, noise, normalAt } from '../sim/terrain';
import { housesNear, inCity, type House } from '../sim/city';
import { NEAR } from './shadows';
import type { Tex } from './ground';

const hash = (a: number, b: number, c: number) => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };
/** a bent tube along points with radii; attribute `tip` runs from 0 at the foot to 1 at the end */
function tube(pts: THREE.Vector3[], rad: number[], sides: number, t0: number, t1: number, open = false) {
  const P: number[] = [], T: number[] = [], I: number[] = [], up = new THREE.Vector3(.31, .2, .93), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(); const n = pts.length;
  pts.forEach((p, k) => { d.copy(pts[Math.min(n - 1, k + 1)]).sub(pts[Math.max(0, k - 1)]).normalize(); a.crossVectors(d, up).normalize(); b.crossVectors(d, a); for (let s = 0; s < sides; s++) { const q = s / sides * Math.PI * 2; P.push(p.x + (a.x * Math.cos(q) + b.x * Math.sin(q)) * rad[k], p.y + (a.y * Math.cos(q) + b.y * Math.sin(q)) * rad[k], p.z + (a.z * Math.cos(q) + b.z * Math.sin(q)) * rad[k]); T.push(t0 + (t1 - t0) * k / (n - 1)); } });
  for (let k = 0; k < n - 1; k++) for (let s = 0; s < sides; s++) { const o = k * sides + s, q = k * sides + (s + 1) % sides; I.push(o, o + sides, q, q, o + sides, q + sides); }
  if (!open) { const o = P.length / 3, e = pts[n - 1]; P.push(e.x, e.y + rad[n - 1] * .6, e.z); T.push(t1); for (let s = 0; s < sides; s++) I.push((n - 1) * sides + s, o, (n - 1) * sides + (s + 1) % sides); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I); return g;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** four growth forms: antlers, chimneys, a lattice fan, a rippled dome */
function forms(fine: boolean) {
  const S = fine ? 4 : 3, antler: THREE.BufferGeometry[] = []; let id = 0;
  const grow = (p: THREE.Vector3, d: THREE.Vector3, r: number, l: number, depth: number, t: number) => { const k = ++id, bend = V(hash(k, 1, 1) - .5, .25, hash(k, 2, 1) - .5).multiplyScalar(.55), m = p.clone().addScaledVector(d, l * .5).addScaledVector(bend, l * .18), e = p.clone().addScaledVector(d, l).addScaledVector(bend, l * .4); antler.push(tube([p, m, e], [r, r * .82, r * .62], S, t, t + .28)); if (depth) for (let i = 0; i < (depth > 1 ? 3 : 2); i++) { const a = i / 3 * 6.28 + hash(k, 3, i) * 2; grow(e, d.clone().multiplyScalar(.75).add(V(Math.cos(a) * .62, .30, Math.sin(a) * .62)).normalize(), r * .62, l * .74, depth - 1, t + .28); } };
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + .4; grow(V(Math.cos(a) * .06, -.1, Math.sin(a) * .06), V(Math.cos(a) * .55, .85, Math.sin(a) * .55).normalize(), .075, .42, fine ? 2 : 1, 0); }
  const pipes = Array.from({ length: fine ? 9 : 5 }, (_, i) => { const a = i * 2.4, r = .11 * Math.sqrt(i) + .02, h = .45 + .75 * hash(i, 5, 5), w = .065 + .05 * hash(i, 6, 5), x = Math.cos(a) * r, z = Math.sin(a) * r; return tube([V(x, -.1, z), V(x * 1.4, h * .5, z * 1.4), V(x * 1.7, h * .93, z * 1.7), V(x * 1.75, h, z * 1.75), V(x * 1.75, h * .97, z * 1.75), V(x * 1.7, h * .55, z * 1.7)], [w * .7, w, w * 1.18, w * 1.05, w * .72, w * .5], fine ? 9 : 6, 0, 1, true); });
  const fan: THREE.BufferGeometry[] = []; const rib = (x: number, y: number, a: number, l: number, r: number, d: number) => { const ex = x + Math.sin(a) * l, ey = y + Math.cos(a) * l; fan.push(tube([V(x, y, 0), V((x + ex) / 2, (y + ey) / 2, .03 * Math.sin(x * 9 + y * 7)), V(ex, ey, .05 * Math.sin(ex * 5))], [r, r * .85, r * .6], 3, y * .8, ey * .8)); if (d) for (const s of [-1, 1]) rib(ex, ey, a + s * (.30 + .12 * hash(x * 9, y * 9, s)), l * .80, r * .66, d - 1); }; for (const a of [-.62, 0, .62]) rib(0, -.05, a, .34, .035, fine ? 4 : 3);
  const dome = new THREE.IcosahedronGeometry(1, fine ? 9 : 4), p = dome.attributes.position, T: number[] = []; for (let i = 0; i < p.count; i++) { v0.fromBufferAttribute(p, i); const w = .5 + .5 * Math.sin(v0.x * 11 + 3 * Math.sin(v0.z * 5) + 2.4 * Math.sin(v0.y * 7)), r = .5 * (1 + .07 * w); p.setXYZ(i, v0.x * r, Math.max(-.12, v0.y * r * .72), v0.z * r); T.push(w); } dome.setAttribute('tip', new THREE.Float32BufferAttribute(T, 1)); dome.deleteAttribute('uv'); dome.deleteAttribute('normal');
  const join = (l: THREE.BufferGeometry[]) => { const g = mergeGeometries(l)!; g.computeVertexNormals(); return g; }; dome.computeVertexNormals(); return [join(antler), join(pipes), join(fan), dome];
}
const v0 = new THREE.Vector3();

/** Coral gardens in the bay: on the bed, on sunken roofs and ledges, always the same around the same place. */
export class Reef {
  group = new THREE.Group(); private kinds: { mesh: THREE.Mesh; g: THREE.InstancedBufferGeometry; a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute }[] = []; private last = new THREE.Vector3(1e9, 0, 0); private near: House[] = [];
  constructor(scene: THREE.Scene, t: Tex, private many: number, private reach: number, fine: boolean) {
    scene.add(this.group); forms(fine).forEach((src, kind) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); g.setAttribute('tip', src.attributes.tip); g.setIndex(src.index); const dyn = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(many * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }, a = dyn(), b = dyn(); g.setAttribute('ia', a); g.setAttribute('ib', b); g.instanceCount = 0;
      const m = new THREE.MeshStandardNodeMaterial({ side: kind === 1 ? THREE.DoubleSide : THREE.FrontSide }), ia = attribute('ia', 'vec4') as any, ib = attribute('ib', 'vec4') as any, tip = varying(attribute('tip', 'float')) as any, c = cos(ib.x), s = sin(ib.x), p = positionGeometry, n = attribute('normal', 'vec3') as any, r = (q: any) => vec3(q.x.mul(c).sub(q.z.mul(s)), q.y, q.x.mul(s).add(q.z.mul(c)));
      const sway = kind === 2 ? sin(time.mul(.8).add(ia.x)).mul(.14).mul(p.y.mul(p.y)) : float(0); m.positionNode = ia.xyz.add(r(vec3(p.x, p.y, p.z.add(sway))).mul(ia.w)); m.normalNode = TS.transformNormalToView(varying(r(n)).normalize() as any);
      const hue = varying(ib.y) as any, far = varying(ib.z) as any; void far; const pal = (h: any) => mix(mix(mix(vec3(.78, .16, .10), vec3(.92, .46, .06), smoothstep(.16, .24, h)), vec3(.66, .10, .42), smoothstep(.40, .48, h)), mix(vec3(.16, .44, .62), vec3(.72, .70, .30), smoothstep(.80, .88, h)), smoothstep(.62, .70, h));
      m.colorNode = Fn(() => { const g2 = texture(t.rock_c, vec2(positionWorld.x.add(positionWorld.z), positionWorld.y).mul(1.7)).g, base = pal(hue); return mix(base.mul(kind === 3 ? .28 : .38), kind === 3 ? base.mul(1.05) : mix(base, vec3(.95, .86, .74), .45), smoothstep(kind === 3 ? .2 : .35, 1, tip)).mul(g2.mul(1.1).add(.55)); })(); m.roughness = .78;
      const deep = smoothstep(-12, -46, positionWorld.y.sub(SEA)); m.emissiveNode = pal(fract(hue.mul(1.7).add(.55))).mul(vec3(.35, 1, 1.25)).mul(smoothstep(.55, 1, tip)).mul(deep).mul(step2(hue)).mul(1.1); void max; void dot; void normalView; void cross;
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.castShadow = fine; mesh.receiveShadow = true; if (fine) mesh.layers.enable(NEAR); this.group.add(mesh); this.kinds.push({ mesh, g, a, b });
    });
  }
  /** x, y, z: where the camera is */
  update(c: THREE.Vector3) {
    const on = inCity(c.x, c.z, 420) && c.y < SEA + 6; this.group.visible = on; if (!on || c.distanceTo(this.last) < 3) return; this.last.copy(c); const R = this.reach, n = [0, 0, 0, 0], S = 2.1;
    const put = (x: number, y: number, z: number, h1: number, h2: number, h3: number, size = 1) => { if (y > SEA - 1.6 || Math.hypot(x - c.x, y - c.y, z - c.z) > R) return; const patchy = noise(x * .06, z * .06), k = h1 < .30 ? 0 : h1 < .52 ? 1 : h1 < .74 ? 2 : 3; if (n[k] >= this.many) return; const o = n[k]++ * 4, K = this.kinds[k], s = (.5 + h2 * h2 * 1.7) * size * (k === 3 ? 1.15 : 1); (K.a.array as Float32Array).set([x, y - .05, z, s], o); (K.b.array as Float32Array).set([h3 * 6.28, Math.min(.99, Math.max(0, (patchy * .5 + .5) * .7 + h3 * .3)), 0, 0], o); };
    // from near to far, so the densest places never eat up the ones beside you
    const i0 = Math.round(c.x / S), j0 = Math.round(c.z / S), kR = Math.ceil(R / S); for (let q = 0; q <= kR; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i += Math.abs(j) === q ? 1 : 2 * q || 1) { const a = i0 + i, b = j0 + j, x = (a + hash(a, b, 1) - .5) * S, z = (b + hash(a, b, 2) - .5) * S, w = noise(x * .035 + 3, z * .035) + .5 * noise(x * .14, z * .14); if (w + hash(a, b, 3) * .5 < .28) continue; if (Math.hypot(x - c.x, z - c.z) > R) continue; const y = surface(x, z); if (y > c.y + R || y < c.y - R || normalAt(x, z)[1] < .7) continue; put(x, y, z, hash(a, b, 4), hash(a, b, 5), hash(a, b, 6)); }
    for (const h of housesNear(c.x, c.z, R, this.near)) h.slabs.forEach((s, k) => { const top = s.y + s.h / 2; if (!s.kind || s.w < 6 || top > SEA - 2 || Math.abs(top - c.y) > R || s.q.x ** 2 + s.q.z ** 2 > .01) return; const m = Math.min(26, s.w * s.d * .10), a = 2 * Math.atan2(s.q.y, s.q.w); for (let i = 0; i < m; i++) { const u = (hash(h.x, i, k) - .5), v = (hash(h.z, i, k + 3) - .5), e = hash(i, k, h.x) < .7, uu = (e && i % 2 ? Math.sign(u) * .47 : u) * s.w, vv = (e && !(i % 2) ? Math.sign(v) * .47 : v) * s.d; put(s.x + uu * Math.cos(a) + vv * Math.sin(a), top, s.z - uu * Math.sin(a) + vv * Math.cos(a), hash(i, h.x, 7), hash(i, h.z, 8), hash(i, h.x, 9), .9); } });
    this.kinds.forEach((K, k) => { K.g.instanceCount = n[k]; K.mesh.visible = n[k] > 0; K.a.needsUpdate = K.b.needsUpdate = true; });
  }
}
const step2 = (h: any) => smoothstep(.35, .45, fract(h.mul(5.3)));
