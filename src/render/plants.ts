import * as THREE from 'three/webgpu';
import { bool, clamp, dot, screenCoordinate, positionGeometry, Fn, vec2, vec3, vec4, float, attribute, positionLocal, positionWorld, texture, mix, smoothstep, fract, floor, sin, cos, uniform, time, step, varying, max, length, cameraPosition, cameraViewMatrix, uniformArray, Loop, normalLocal, uv, modelWorldMatrix } from './tsl';
import * as TT from 'three/tsl';
const mx_noise_float = (TT as any).mx_noise_float;
import { surface, grassAt, landAt, snowAt, X0, Z0, CELL, hasTile, TILE } from '../sim/terrain';
import { blocks, patch, patchKey, PATCH, Tree, Rock } from '../sim/level';
import { RANGE, Trample, tracks } from './trample'; import { settings, on } from '../options';
import type { Tex } from './ground'; import { sky } from './sky'; import { sunDir, shine as sunlight } from './sun'; import { portraits, FarTrees, type Sitter } from './portraits';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../config';

const FL = [-.12, .14];
export const center = uniform(new THREE.Vector3());
/** where the camera is, and how much leaves in front of the hero dissolve (0 in first person) */
export const see = uniform(new THREE.Vector4(0, -99, 0, 0));
/** Gives a material of leaves the rule "never hide the hero": what hangs between him and the camera, or right in front of the lens, dissolves into fine dots. */
export function inSight(m: THREE.NodeMaterial) {
  m.maskNode = Fn(() => {
    const a = (see as any).xyz, d = vec3(center).add(vec3(0, 1.15, 0)).sub(a), p = positionWorld.sub(a), t = clamp(dot(p, d).div(max(dot(d, d), .01)), 0, 1), r = length(p.sub(d.mul(t))), w = mix(float(.5), float(1.05), t);
    const between = smoothstep(w.mul(1.4), w.mul(.7), r).mul(smoothstep(.97, .84, t)), lens = smoothstep(1.7, .9, length(p)), grain = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715)))));
    return grain.greaterThanEqual(max(between, lens).mul((see as any).w));
  })() as any; m.maskShadowNode = bool(true) as any;     // the shadow of the leaves stays
}
export const pushers = uniformArray(Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 1)));   // things that push grass aside right now
/** height and grass density around the player for the vertex shader; the picture wraps around, so only new rows are filled in.
 *  Height is split into a coarse and a fine part, because half precision is too rough for tall mountains. */
const FN = 192, FR = FN * CELL;
export class Field {
  d = new Uint16Array(FN * FN * 4); tex: THREE.DataTexture; private cx = 1e9; private cz = 1e9; private todo: [number, number][] = [];
  constructor() { const t = this.tex = new THREE.DataTexture(this.d, FN, FN, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; }
  private put(i: number, j: number) {
    const x = X0 + i * CELL, z = Z0 + j * CELL, h = surface(x, z), e = CELL, nx = surface(x - e, z) - surface(x + e, z), nz = surface(x, z - e) - surface(x, z + e), o = ((j % FN + FN) % FN * FN + (i % FN + FN) % FN) * 4, H = THREE.DataUtils.toHalfFloat, c = Math.floor(h / 8) * 8; let a = grassAt(x, z, h, 2 * e / Math.hypot(nx, 2 * e, nz));
    if (a > 0 && Math.abs(x - 14) < 60 && Math.abs(z) < 60) for (const b of blocks) if (Math.abs(x - b.x) < b.w / 2 + .9 && Math.abs(z - b.z) < b.d / 2 + .9 && b.y - b.h / 2 < h) { a = 0; break; }
    this.d[o] = H(h - c); this.d[o + 1] = H(c); this.d[o + 2] = H(a); this.d[o + 3] = H(a > 0 ? landAt(x, z).forest : 0);
  }
  /** lowest and highest ground of a square, or null where no grass grows */
  span(x: number, z: number, s: number): [number, number] | null {
    const i0 = Math.floor((x - X0) / CELL), j0 = Math.floor((z - Z0) / CELL), n = Math.ceil(s / CELL) + 1, F = THREE.DataUtils.fromHalfFloat; let lo = 1e9, hi = -1e9, any = false;
    for (let j = j0; j <= j0 + n; j++) for (let i = i0; i <= i0 + n; i++) { const o = ((j % FN + FN) % FN * FN + (i % FN + FN) % FN) * 4, h = F(this.d[o]) + F(this.d[o + 1]); if (this.d[o + 2]) any = true; if (h < lo) lo = h; if (h > hi) hi = h; } return any ? [lo, hi] : null;
  }
  update(x: number, z: number) {
    const i = Math.round((x - X0) / CELL), j = Math.round((z - Z0) / CELL), h = FN / 2; if (Math.abs(i - this.cx) > 24 || Math.abs(j - this.cz) > 24) { for (let b = -h; b < h; b++) for (let a = -h; a < h; a++) this.put(i + a, j + b); this.cx = i; this.cz = j; this.tex.needsUpdate = true; return; }
    let n = 0; while (this.cx !== i && n < 3) { const s = Math.sign(i - this.cx), a = s > 0 ? this.cx + h : this.cx - h - 1; this.cx += s; for (let b = -h; b < h; b++) this.put(a, this.cz + b); n++; } while (this.cz !== j && n < 6) { const s = Math.sign(j - this.cz), b = s > 0 ? this.cz + h : this.cz - h - 1; this.cz += s; for (let a = -h; a < h; a++) this.put(this.cx + a, b); n++; } if (n) this.tex.needsUpdate = true;
  }
}
/** how far the grass bends, 1 = as always */ const sway = uniform(settings.bend); on('bend', () => { sway.value = settings.bend; });
export function buildGrass(scene: THREE.Scene, t: Tex, q: Quality, trample: Trample, field: Field) {
  if (!q.grass) return (_: THREE.Camera) => {};
  // one tuft of curved blades; further away it has fewer and wider ones
  const tuft = (blades: number, S: number, wide: number) => {
    const P: number[] = [], C: number[] = [], I: number[] = [], Nn: number[] = [];
    for (let b = 0; b < blades; b++) {
      const a = b * 2.4, r = .05 + .16 * ((b * .618) % 1), x0 = Math.cos(a) * r, z0 = Math.sin(a) * r, H = .30 + .30 * ((b * .37 + .2) % 1), lean = .10 + .18 * ((b * .73) % 1), w = (.017 + .008 * (b % 3)) * wide, dx = Math.cos(a + 1.3), dz = Math.sin(a + 1.3), base = P.length / 3;
      for (let k = 0; k <= S; k++) { const f = k / S, W = w * (1 - f * f * .96); for (const s of [-1, 1]) { P.push(x0 + dx * lean * f * f - dz * W * s, H * f, z0 + dz * lean * f * f + dx * W * s); C.push(f, (b * .37) % 1); /* each blade is a little round across and looks up and outward */ const l = Math.hypot(1, .75); Nn.push((-dz * s * .62 + dx * .42) / l, 1 / l, (dx * s * .62 + dz * .42) / l); } }
      for (let k = 0; k < S; k++) { const o = base + k * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('blade', new THREE.Float32BufferAttribute(C, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('pet', new THREE.Float32BufferAttribute(new Array(P.length / 3).fill(0), 1)); g.setIndex(I); return g;
  };
  // wild flowers: three thin stems, each with a small open blossom that leans to the light
  const bloom = () => {
    const P: number[] = [], C: number[] = [], K: number[] = [], I: number[] = [], add = (x: number, y: number, z: number, f: number, k: number) => { P.push(x, y, z); C.push(f, .3); K.push(k); return P.length / 3 - 1; };
    for (let b = 0; b < 3; b++) {
      const a = b * 2.2 + .4, r = .10 + .05 * b, x = Math.cos(a) * r, z = Math.sin(a) * r, H = .58 + .13 * ((b * 2) % 3), lx = Math.cos(a) * .10, lz = Math.sin(a) * .10, w = .006; const q = [0, .5, 1].flatMap(f => [-1, 1].map(s => add(x + lx * f * f + s * w, H * f, z + lz * f * f, f, .5))); for (const o of [0, 2]) I.push(q[o], q[o + 1], q[o + 2], q[o + 1], q[o + 3], q[o + 2]);
      const cx = x + lx, cz = z + lz, c = add(cx, H + .012, cz, 1, 2), R = .064 - .007 * b; for (let k = 0; k < 6; k++) { const u = k / 6 * 6.283 + b, L = (t: number, rr: number, y: number) => add(cx + Math.cos(t) * rr, H + y - Math.cos(t) * rr * .35, cz + Math.sin(t) * rr, 1, 1), p1 = L(u - .36, R * .8, .010), p2 = L(u, R * 1.12, .016), p3 = L(u + .36, R * .8, .010), h = L(u, R * .2, .004); I.push(h, p1, p2, h, p2, p3); if (k % 2) I.push(c, L(u - .7, R * .36, .012), L(u + .7, R * .36, .012)); }
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('blade', new THREE.Float32BufferAttribute(C, 2)); g.setAttribute('pet', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I); return g;
  };
  const side = q.grassRange * 2, K = 10, per = Math.ceil(Math.sqrt(q.grass) / K), cells = per * K, cell = side / cells, m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .78, metalness: 0 }); /* a low sun would make a mirror of the meadow */ m.roughnessNode = float(.78).add(sky.gold.mul(.22));
  const tint = varying(vec4(0), 'vTint') as any, area = varying(vec4(0), 'vArea') as any, round = varying(vec3(0), 'vRound') as any;
  m.positionNode = Fn(() => {
    const id = attribute('slot', 'float') as any, ix = id.mod(cells), iz = floor(id.div(cells)), hsh = (k: number) => fract(sin(ix.mul(12.9898).add(iz.mul(78.233)).add(k)).mul(43758.5453));
    const px = ix.add(hsh(1)).mul(cell), pz = iz.add(hsh(2)).mul(cell);
    // the field of tufts wraps around the player, each tuft keeps its place in the world
    const wx = px.sub(center.x).add(side / 2).mod(side).sub(side / 2).add(center.x), wz = pz.sub(center.z).add(side / 2).mod(side).sub(side / 2).add(center.z);
    const f0 = texture(field.tex, vec2(wx.sub(X0), wz.sub(Z0)).div(CELL).add(.5).div(FN)).level(0), f = vec2(f0.r.add(f0.g), f0.b), press = texture(trample.tex, vec2(wx, wz).div(RANGE)).level(0).r;
    const dist = length(vec2(wx.sub(center.x), wz.sub(center.z))), edge = smoothstep(side * .5, side * .36, dist), pet = varying(attribute('pet', 'float'), 'vPet') as any, field2 = mx_noise_float(vec2(wx, wz).mul(.031)).add(mx_noise_float(vec2(wx, wz).mul(.17)).mul(.4)), on = step(hsh(3).mul(.85).add(.08), f.g).mul(edge).mul(mix(float(1), smoothstep(FL[0], FL[1], field2.add(hsh(11).mul(.25))), step(.1, pet)).mul(smoothstep(.9, 2.4, length(vec2(wx, wz).sub(cameraPosition.xz)))));
    /* tall in some places, short in others; low and thin under trees */ const wild = mx_noise_float(vec2(wx, wz).mul(.052).add(31)).toVar(), lush = mx_noise_float(vec2(wx, wz).mul(.019).add(7)).toVar(), s = on.mul(hsh(4).mul(.75).add(.65)).mul(f.g.mul(.5).add(.5)).mul(clamp(wild.mul(1.5).add(1.22), .78, 1.75)).mul(f0.a.mul(-.14).add(1)), a = hsh(5).mul(6.283), c = cos(a), sn = sin(a), L = positionLocal, top = attribute('blade', 'vec2') as any;
    const q0 = vec3(L.x.mul(c).sub(L.z.mul(sn)), L.y.mul(press.mul(-.72).mul(tracks.min(1)).add(1)), L.x.mul(sn).add(L.z.mul(c))).mul(s).toVar(), k = top.x.mul(top.x);
    const gust = sin(wx.mul(.11).add(wz.mul(.07)).sub(time.mul(1.5))).mul(.5).add(.5), w = gust.mul(gust).mul(.24).add(sin(time.mul(4.3).add(hsh(6).mul(6.3)).add(wx)).mul(.035)).mul(sway);
    q0.x.addAssign(w.mul(k).mul(s)); q0.z.addAssign(w.mul(.45).mul(k).mul(s)); q0.y.subAssign(w.mul(k).mul(.2).mul(s));
    Loop(4, ({ i }: any) => { const u = pushers.element(i), d = vec2(wx, wz).sub((u as any).xz), l = max(length(d), .05), near = smoothstep((u as any).w, float((u as any).w).mul(.25), l).mul(smoothstep(1.6, .4, f.r.sub((u as any).y).abs())); q0.x.addAssign(d.x.div(l).mul(near).mul(k).mul(.42).mul(sway.min(1.6))); q0.z.addAssign(d.y.div(l).mul(near).mul(k).mul(.42).mul(sway.min(1.6))); q0.y.mulAssign(near.mul(-.55).mul(sway.min(1)).add(1)); });
    tint.assign(vec4(top.x, hsh(7), gust, press)); area.assign(vec4(lush, wild, f0.a, smoothstep(330, 480, f.r.add(wild.mul(40))))); { const N = attribute('normal', 'vec3') as any; round.assign(vec3(N.x.mul(c).sub(N.z.mul(sn)), N.y, N.x.mul(sn).add(N.z.mul(c)))); }
    return vec3(wx, f.r.sub(.03), wz).add(q0);
  })();
  m.colorNode = Fn(() => { const vp = varying(attribute('pet', 'float'), 'vPet') as any, kind = tint.y; const f = tint.x, dry = smoothstep(.45, 1, tint.y.add(area.x.mul(-.55))), /* deep green hollows, golden dry rises, bluish shade under trees, pale and frosted up at the snow */ lo = mix(vec3(.040, .062, .014), vec3(.022, .050, .018), area.z), hi = mix(mix(mix(vec3(.25, .30, .060), vec3(.135, .275, .050), smoothstep(-.12, .35, area.x)), vec3(.46, .38, .11), dry), vec3(.105, .215, .060), area.z.mul(.7)).toVar(); hi.assign(mix(hi, vec3(.52, .47, .26), area.w.mul(.65))); hi.assign(mix(hi, vec3(.80, .86, .92), area.w.mul(smoothstep(.35, 1, f)).mul(smoothstep(.25, .8, tint.y)))); return mix(lo, hi, f.mul(f).mul(.65).add(f.mul(.35))).mul(tint.z.mul(.22).add(.95)).mul(tint.w.mul(-.3).add(1)).mul(step(.1, vp).oneMinus()).add(mix(mix(vec3(.05, .09, .02), mix(mix(vec3(.86, .84, .78), vec3(.92, .60, .05), step(.45, kind)), vec3(.34, .16, .66), step(.72, kind)), step(.8, vp)), vec3(.80, .42, .03), step(1.6, vp)).mul(step(.1, vp))); })();
  m.normalNode = cameraViewMatrix.mul(vec4(round.normalize(), 0)).xyz.normalize();
  /* the sun behind a meadow makes the tips glow */ m.emissiveNode = Fn(() => { const f = tint.x, v = positionWorld.sub(cameraPosition).normalize(), b = max(dot(v, sunDir), 0).pow(6).mul(.95).add(max(dot(v, sunDir), 0).mul(.07)); return mix(vec3(.16, .24, .030), vec3(.34, .27, .07), smoothstep(.45, 1, tint.y)).mul(f.mul(f)).mul(b).mul(sunlight as any).mul(smoothstep(-.02, .12, (sunDir as any).y)).mul(area.z.mul(-.7).add(1)).mul(1.5); })();
  // the field is cut into 10 x 10 squares: only those in the picture that really have grass are drawn, far ones with the simple tuft
  const near = tuft(q.detail ? 10 : 5, q.detail ? 3 : 2, q.detail ? .86 : 1), far = tuft(q.detail ? 4 : 3, q.detail ? 2 : 1, q.detail ? 1.5 : 1.8), slots = [near, far, bloom()].map(g => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cells * cells), 1); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('slot', a); g.instanceCount = 0; const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.visible = false; scene.add(me); return { a, g, me }; });
  const cs = side / K, sorted: Float32Array[] = []; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const l = new Float32Array(per * per); for (let b = 0; b < per; b++) for (let a = 0; a < per; a++) l[b * per + a] = (j * per + b) * cells + i * per + a; sorted.push(l); }
  const buds = sorted.map(l => l.filter(v => { const h = Math.sin(v * 12.9898 + 4.1) * 43758.5453; return h - Math.floor(h) < 1 / 6; }));
  const fr = new THREE.Frustum(), M = new THREE.Matrix4(), box = new THREE.Box3(), close = q.detail ? 13 : 8, was = new Int8Array(K * K).fill(-1), now = new Int8Array(K * K), wrap = (v: number) => ((v % side) + side) % side - side / 2;
  return (cam: THREE.Camera) => {
    const c = center.value; fr.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let same = true;
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
      const u = wrap(i * cs - c.x + side / 2), v = wrap(j * cs - c.z + side / 2); let l = 0;
      for (const x of u + cs > side / 2 ? [u, u - side] : [u]) for (const z of v + cs > side / 2 ? [v, v - side] : [v]) {
        const d = Math.hypot(Math.max(x, -x - cs, 0), Math.max(z, -z - cs, 0)); if (d > side / 2) continue; const h = field.span(c.x + x, c.z + z, cs); if (!h) continue;
        box.min.set(c.x + x - .5, h[0] - .3, c.z + z - .5); box.max.set(c.x + x + cs + .5, h[1] + 1, c.z + z + cs + .5); if (fr.intersectsBox(box)) l = Math.max(l, d < close ? 2 : 1);
      }
      const o = j * K + i; now[o] = l; if (was[o] !== l) same = false;
    }
    if (same) return; was.set(now); slots.forEach(({ a, g, me }, w) => { let n = 0; for (let o = 0; o < K * K; o++) if (now[o] === (w === 2 ? 2 : 2 - w) || w === 2 && now[o] === 1 && q.detail) { const l = w === 2 ? buds[o] : sorted[o]; (a.array as Float32Array).set(l, n); n += l.length; } g.instanceCount = n; me.visible = n > 0; a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; });
  };
}

export function buildTrees(scene: THREE.Scene, t: Tex, share: number, reach: number, most: number, flora: THREE.Object3D, renderer: THREE.WebGPURenderer) {
  // fir: a trunk with whorls of drooping branch cards; each card is a photographed small fir lying on its side
  const parts: THREE.BufferGeometry[] = [], H = 11.5, tag = (g: THREE.BufferGeometry, v: number) => { g.setAttribute('bark', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(v), 1)); return g; };
  const trunk = new THREE.CylinderGeometry(.02, .15, H, 7, 4, true); trunk.translate(0, H / 2, 0); parts.push(tag(trunk, 1));
  let q = 0; for (let k = 0; k < 15; k++) {
    const f = k / 14, y = .95 + Math.pow(f, .92) * (H - 1.55), len = 3.5 * Math.pow(1 - f, .8) + .55, num = f > .8 ? 4 : 5;
    for (let b = 0; b < num; b++) {
      const a = b / num * 6.283 + k * 1.13 + Math.sin(q++ * 7.7) * .25, g = new THREE.PlaneGeometry(len * .60, len, 2, share > .8 ? 3 : 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) / len + .5; p.setXYZ(i, u, -v * v * len * .20 - Math.abs(u) * .30, v * len); }
      g.rotateZ(Math.sin(q * 3.1) * .8); g.rotateX(-.10 + .5 * f * f); g.rotateY(a); g.translate(0, y, 0); parts.push(tag(g, 0));
    }
  }
  const tip = new THREE.PlaneGeometry(1.0, 2.0); tip.translate(0, H - .2, 0); parts.push(tag(tip, 0)); const tip2 = tip.clone().rotateY(1.57); parts.push(tag(tip2, 0));
  for (let k = 0; k < 2; k++) { const g = new THREE.PlaneGeometry(H * .42, H); g.translate(0, H / 2 + .3, 0); g.rotateY(k * 1.57 + .6); parts.push(tag(g, 0)); }
  const geo = mergeGeometries(parts.map(g => g.toNonIndexed()))!, p = geo.attributes.position, nn = geo.attributes.normal;     // round normals make the crown read as one soft volume
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), (p.getY(i) - H * .32) * .42, p.getZ(i)).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .85, metalness: 0, alphaTest: .42 }), bark = varying(attribute('bark', 'float')) as any;
  const depth = varying(length(positionGeometry.xz).div(3.2), 'vDepth') as any; inSight(m);
  /** every tree has a tone of its own, snow lies on what looks up, and the sun shines through the outer leaves from behind */ const own = varying(attribute('own', 'vec2'), 'vOwn') as any, upward = varying(normalLocal, 'vUpward') as any, dress = (c: any, wood: any, spot: any, mine: any = own, up: any = upward.y) => { const t2 = mix(vec3(.74, .88, .92), vec3(1.26, 1.10, .74), mine.y); const leafy = c.rgb.mul(mix(t2, vec3(1), wood)), lum = dot(c.rgb, vec3(.3, .6, .1)), lie = smoothstep(.15, .62, up.mul(.55).add(lum.mul(2.4)).add(mx_noise_float(spot.mul(1.7)).mul(.35)).add(mine.x.mul(.55)).sub(.42)).mul(smoothstep(.12, .55, mine.x)).mul(wood.mul(-.55).add(1)); return vec4(mix(leafy, vec3(.74, .81, .92), lie), c.a); };
  const through = (mt: any, wood: any, edge: any, k: any) => { mt.emissiveNode = Fn(() => { const v = positionWorld.sub(cameraPosition).normalize(), b = max(dot(v, sunDir), 0).pow(8).mul(.9).add(max(dot(v, sunDir), 0).mul(.03)); return k.mul(b).mul(edge).mul(sunlight as any).mul(smoothstep(-.02, .12, (sunDir as any).y)).mul(float(1).sub(wood)).mul(own.x.mul(-.8).add(1)); })(); };
  m.positionNode = Fn(() => { const l = positionGeometry, sway = sin(time.mul(1.1).add(l.y.mul(.25))).mul(.012).mul(l.y).add(sin(time.mul(2.7).add(l.x.mul(2)).add(l.z.mul(1.7))).mul(.05).mul(length(l.xz))); return positionLocal.add(vec3(sway, sway.mul(.3), sway.mul(.4))); })();
  const firBase = () => { const c = texture(t.fir, uv()), g = c.rgb.mul(vec3(.86, 1.16, .66)).mul(smoothstep(0, .9, depth).mul(1.05).add(.38)).mul(1.25); return vec4(mix(g, vec3(.12, .085, .06).mul(texture(t.rock_c, vec2(positionGeometry.x.add(positionGeometry.z).mul(1.5), positionGeometry.y.mul(.35))).g.mul(1.8).add(.35)), bark), max(c.a, bark)); }; m.colorNode = Fn(() => dress(firBase(), bark, positionGeometry))(); through(m, bark, smoothstep(.35, 1, depth), vec3(.040, .070, .014));
  m.normalNode = (Fn(() => cameraViewMatrix.mul(vec4(modelWorldMatrix.mul(vec4(normalLocal, 0)).xyz, 0)).xyz.normalize())() as any);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), FINE = Math.max(1, Math.min(2.4, settings.fine)), /* the option for fine detail also decides how far away trees keep their whole crown */ NEAR = (share > .8 ? 34 : 19) * FINE, MANY = Math.round(90 * FINE ** 1.7), kinds: { near: THREE.InstancedMesh; rest: FarTrees; a: number; b: number }[] = [], sitters: Sitter[] = [], looks: [(c: any, wood: any, at: any, own: any, up: any) => any, any, number][] = [];
  /* the near trees of a kind; the far ones follow when all four have been drawn from eight sides */ const nears: THREE.InstancedMesh[] = [], grow = (n: THREE.BufferGeometry, mt: THREE.Material, cap: number, base: () => any, tone: (rgb: any, wood: any, at: any) => any, glow: any) => { const near = new THREE.InstancedMesh(n.clone(), mt, MANY), a = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 2), 2); a.setUsage(THREE.DynamicDrawUsage); near.geometry.setAttribute('own', a); near.castShadow = near.receiveShadow = true; near.frustumCulled = false; scene.add(near); nears.push(near); const p = n.attributes.position; let wide = 0, low = 1e9, high = -1e9; for (let i = 0; i < p.count; i++) { wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i))); low = Math.min(low, p.getY(i)); high = Math.max(high, p.getY(i)); } sitters.push({ geo: n, wide, low, high, color: base }); looks.push([(c, wood, at, mine, up) => dress(vec4(tone(c.rgb, wood, at), c.a), wood, at, mine, up), glow, cap]); };
  grow(geo, m, most, firBase, c => c, vec3(.040, .070, .014));
  // island trees: scanned ones cut into clumps of leaves, and a palm of our own; uv.x below 0 means wood
  const shape: Record<string, THREE.BufferGeometry> = {}; flora.updateMatrixWorld(true); flora.traverse(o => { const k = o as THREE.Mesh; if (k.isMesh) shape[k.name] = k.geometry; });
  for (const [i, name] of ['jaca', 'island', 'palm'].entries()) {
    const mt = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .8, metalness: 0, alphaTest: .40 }), H1 = [13, 7.5, 9.4][i], wood = varying(step(attribute('uv', 'vec2').x, -.5), 'vWood') as any; inSight(mt);
    mt.positionNode = Fn(() => { const l = positionGeometry, q = l.y.div(H1), far = length(l.xz); return positionLocal.add(vec3(1, .3, .4).mul(sin(time.mul(i === 2 ? .8 : 1.0).add(positionLocal.x.mul(.11)).add(l.y.mul(.2))).mul(q.mul(q)).mul(i === 2 ? .16 : .07).add(sin(time.mul(2.6).add(l.x.mul(1.4)).add(l.z.mul(1.3))).mul(far).mul(.018).mul(float(1).sub(wood)).mul(q)))); })();
    const base = () => { const c = texture(t[name], uv()), l = positionGeometry, g = c.rgb.mul([vec3(1.10, 1.22, .72), vec3(1.05, 1.20, .70), vec3(1.10, 1.15, .75)][i]), w = mix(vec3(.17, .125, .085), vec3(.30, .25, .19), i === 2 ? 1 : 0).mul(texture(t.rock_c, vec2(l.x.add(l.z).mul(1.1), l.y.mul(i === 2 ? 1.6 : .3))).g.mul(1.7).add(.4)); return vec4(mix(g, w, wood), max(c.a, wood)); };
    /* whole groups of jacarandas in violet bloom */ const tone = (c: any, wd: any, l: any) => { if (i) return c; const lum = c.r.add(c.g).add(c.b).div(3.05), here = mx_noise_float(positionWorld.xz.mul(.011)).add(.12), patchy = mx_noise_float(l.mul(.42)).mul(.5).add(l.y.div(H1).sub(.45)); return mix(c, vec3(.42, .19, .84).mul(lum.mul(2.7).add(.04)), /* where such a group ends, only the tops still bloom: half violet and half green would be grey */ smoothstep(-.02, .14, patchy.sub(smoothstep(.16, -.02, here).mul(.75))).mul(.94).mul(float(1).sub(wd))); };
    mt.colorNode = Fn(() => { const c = base().toVar(); return dress(vec4(tone(c.rgb, wood, positionGeometry), c.a), wood, positionGeometry); })(); through(mt, wood, smoothstep(.25, .8, length(positionGeometry.xz).div([5, 3, 3][i])), vec3(.16, .24, .035));
    mt.normalNode = m.normalNode; grow(shape[name], mt, Math.ceil(most * .6), base, tone, vec3(.16, .24, .035));
  }
  { const big = share > .8, pic = portraits(renderer, sitters, big ? 320 : 224, big ? 480 : 336); looks.forEach(([look, glow, cap], i) => kinds.push({ near: nears[i], rest: new FarTrees(scene, pic, t.rock_c as THREE.Texture, i, sitters[i], cap, look, glow), a: 0, b: 0 })); }
  const snowOn = new WeakMap<Tree, number>(), snowy = (x: Tree) => { let w = snowOn.get(x); if (w === undefined) snowOn.set(x, w = snowAt(x.x, x.z, x.y + .25, 1, landAt(x.x, x.z))); return w; }, set = (im: THREE.InstancedMesh, i: number, x: Tree) => { const a = im.geometry.attributes.own as THREE.InstancedBufferAttribute; a.array[i * 2] = snowy(x); a.array[i * 2 + 1] = (x.r * 31.7) % 1; im.setMatrixAt(i, M.compose(P.set(x.x, x.y, x.z), Q.setFromAxisAngle(U, x.r), S.set(x.s, x.s * (1 + .12 * Math.sin(x.r * 9)), x.s))); };
  let lx = 1e9, lz = 1e9, far2: Tree[] = [], fk: number[] = [], fx = 1e9, fz = 1e9, left: [number, number][] = [];
  /** the squares around him, the nearest first: when there are more trees than `most`, the farthest are left out */ const R = Math.ceil(reach / PATCH), around: [number, number][] = []; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) if (a * a + b * b <= R * R) around.push([a, b]); around.sort((p, q) => p[0] ** 2 + p[1] ** 2 - q[0] ** 2 - q[1] ** 2);
  /** near trees change every few steps; the far forest is thinned out with distance and refreshed now and then */
  return (x: number, z: number, all = false) => {
    if (Math.hypot(x - fx, z - fz) > 14 || all) {
      const ci = Math.floor((x - X0) / PATCH), cj = Math.floor((z - Z0) / PATCH); if (!left.length) for (let k = around.length; k--;) { const a = ci + around[k][0], b = cj + around[k][1]; if (a >= 0 && b >= 0 && a < 256 && b < 256 && !known.has(patchKey(a, b))) left.push([a, b]); }
      const end = performance.now() + (all ? 1e9 : 1.5); while (left.length && performance.now() < end) { const [a, b] = left.pop()!; known.add(patchKey(a, b)); patch(a, b); }
      if (!left.length) {
        fx = x; fz = z; far2 = []; fk = []; for (const [a, b] of around) { if (far2.length >= most) break; if (ci + a < 0 || cj + b < 0 || ci + a > 255 || cj + b > 255) continue; const p = patch(ci + a, cj + b).trees; for (let i = 0; i < p.length; i++) { const t = p[i], d = Math.hypot(t.x - x, t.z - z), keep = d < 130 ? 1 : Math.max(.12, Math.pow(130 / d, 1.15)) * share; if ((t.r * 7.77) % 1 < keep && far2.length < most) { far2.push(t); fk.push(1 + (1 / Math.sqrt(keep) - 1) * .45); } } } lx = 1e9;
      }
    }
    if (Math.hypot(x - lx, z - lz) < 3) return; lx = x; lz = z; for (const K of kinds) K.a = K.b = 0; for (let i = 0; i < far2.length; i++) { const k = far2[i]; const K = kinds[k.k]; if (K.a < MANY && Math.abs(k.x - x) < NEAR && Math.hypot(k.x - x, k.z - z) < NEAR) set(K.near, K.a++, k); else if (K.b < K.rest.cap) K.rest.set(K.b++, k.x, k.y, k.z, k.s, snowy(k), k.r, fk[i]); } for (const K of kinds) { K.near.count = K.a; K.near.visible = K.a > 0; K.near.instanceMatrix.needsUpdate = true; K.near.geometry.attributes.own.needsUpdate = true; K.rest.done(K.b); }
  };
}
const known = new Set<number>();

/** the same shape with far fewer triangles, for rocks so far away that nobody can tell: points that lie close together become one */
function lighter(g: THREE.BufferGeometry, cells: number) {
  g.computeBoundingBox(); const b = g.boundingBox!, size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / cells, p = g.attributes.position, t = g.attributes.uv, name = new Map<string, number>(), to = new Uint32Array(p.count), sum: number[][] = [];
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i) - b.min.x, p.getY(i) - b.min.y, p.getZ(i) - b.min.z].map(v => Math.floor(v / size)).join(); let j = name.get(k); if (j === undefined) { name.set(k, j = sum.length); sum.push([0, 0, 0, 0, t.getX(i), t.getY(i)]); } const s = sum[j]; s[0] += p.getX(i); s[1] += p.getY(i); s[2] += p.getZ(i); s[3]++; to[i] = j; }
  const I: number[] = [], at = (i: number) => to[g.index ? g.index.getX(i) : i], n = g.index ? g.index.count : p.count; for (let i = 0; i < n; i += 3) { const A = at(i), B = at(i + 1), C = at(i + 2); if (A !== B && B !== C && C !== A) I.push(A, B, C); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(sum.flatMap(s => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]), 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(sum.flatMap(s => [s[4], s[5]]), 2)); out.setIndex(I); out.computeVertexNormals(); return out;
}

export function buildRocks(scene: THREE.Scene, models: Record<string, THREE.Group>, reach: number) {
  const M = new THREE.Matrix4(), E = new THREE.Euler(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), /* up to here every rock is drawn in full */ FULL = 210, CAP = Math.max(260, Math.round(260 * (reach / 210) ** 1.6));
  const ims = ['boulder_01', 'coast_rocks_05'].map(name => {
    let src!: THREE.Mesh; models[name].traverse(o => { if ((o as THREE.Mesh).isMesh) src = o as THREE.Mesh; }); src.updateWorldMatrix(true, false); const g = src.geometry.clone().applyMatrix4(src.matrixWorld), old = src.material as THREE.MeshStandardMaterial;
    const m = new THREE.MeshStandardNodeMaterial({ map: old.map, normalMap: old.normalMap, roughness: .9, metalness: 0 });
    m.colorNode = Fn(() => { const c = texture(old.map!, uv()).rgb, l = c.r.add(c.g).add(c.b).div(3), sn = smoothstep(560, 640, positionWorld.y).mul(smoothstep(.3, .7, normalLocal.y)); return mix(mix(vec3(l), c, .35).mul(vec3(1.25, 1.27, 1.3)), vec3(.8, .86, .95), sn); })();   // same grey stone as the cliffs
    const im = new THREE.InstancedMesh(g, m, CAP); im.count = 0; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    if (reach <= FULL) return [im]; const far = new THREE.InstancedMesh(lighter(g, 7), m, CAP); far.count = 0; far.receiveShadow = true; far.frustumCulled = false; scene.add(far); return [im, far];
  }), all = ims.flat();
  let lx = 1e9, lz = 1e9; return (x: number, z: number) => {
    if (Math.hypot(x - lx, z - lz) < 10) return; lx = x; lz = z; const R = Math.ceil(reach / PATCH), ci = Math.floor((x - X0) / PATCH), cj = Math.floor((z - Z0) / PATCH), l: [number, Rock][] = []; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) if (ci + a >= 0 && cj + b >= 0 && ci + a < 256 && cj + b < 256) for (const r of patch(ci + a, cj + b).rocks) { const d = Math.hypot(r.x - x, r.z - z) / (r.type ? 1.6 : 1); if (d < reach) l.push([d, r]); } l.sort((a, b) => a[0] - b[0]);
    all.forEach(i => { i.count = 0; }); for (const [d, r] of l) { const im = ims[r.type === 1 ? 1 : 0][d > FULL ? 1 : 0]; if (im.count < CAP) im.setMatrixAt(im.count++, M.compose(P.set(r.x, r.y, r.z), Q.setFromEuler(E.set(r.tilt, r.r, r.tilt * .7)), S.setScalar(r.s))); } all.forEach(i => { i.instanceMatrix.needsUpdate = true; });
  };
}
void positionWorld; void cameraPosition; void vec4; void hasTile; void TILE;
