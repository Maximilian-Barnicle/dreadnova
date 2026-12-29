import * as THREE from 'three/webgpu';
import { property, Fn, vec2, vec3, vec4, float, attribute, positionWorld, normalWorldGeometry, cameraViewMatrix, cameraPosition, texture, mix, smoothstep, abs, pow, max, clamp, fract, floor, sin, step, positionLocal, uniform, length, normalize, varying } from './tsl';
import { grid, CELLS, SIZE, WATER, grassAt, snowAt, massif, noise, smooth } from '../sim/terrain';
import { blocks } from '../sim/level';
import { RANGE, Trample } from './trample';

export type Tex = Record<string, THREE.Texture>;
const toView = (n: any) => cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize();

/** rock projected from three sides, so steep cliffs are never stretched. Returns colour and a bent world normal. */
function rock(t: Tex, detail: number, scale: number, n: any) {
  const p = positionWorld.mul(scale), w0 = pow(abs(n), vec3(5)), w = w0.div(w0.x.add(w0.y).add(w0.z)).toVar();
  const cx = texture(t.rock_c, p.zy), cy = texture(t.rock_c, p.xz), cz = texture(t.rock_c, p.xy);
  const c = cx.rgb.mul(w.x).add(cy.rgb.mul(w.y)).add(cz.rgb.mul(w.z)).toVar();
  const nx = texture(t.rock_n, p.zy).xyz.mul(2).sub(1), ny = texture(t.rock_n, p.xz).xyz.mul(2).sub(1), nz = texture(t.rock_n, p.xy).xyz.mul(2).sub(1);
  const b = vec3(0, nx.y, nx.x).mul(w.x).add(vec3(ny.x, 0, ny.y.negate()).mul(w.y)).add(vec3(nz.x, nz.y, 0).mul(w.z)).toVar();
  if (detail) { const q = positionWorld.mul(scale * .21), big = texture(t.rock_c, q.zy).g.mul(w.x).add(texture(t.rock_c, q.xz).g.mul(w.y)).add(texture(t.rock_c, q.xy).g.mul(w.z)); c.mulAssign(big.mul(1.7).add(.42)); }
  return { c, b };
}

export function groundMaterial(t: Tex, detail: number, trample: Trample | null, far = false) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  const mask = varying(attribute('mask', 'vec4')) as any;         // x grass, y snow, z near water, w shade in hollows
  const n0 = normalWorldGeometry;
  const bentN = property('vec3', 'groundN'), rough = property('float', 'groundR');     // filled by the colour pass below
  const parts = Fn(() => {
    const n = n0.toVar(), r = rock(t, detail, far ? .021 : .17, n), xz = positionWorld.xz;
    const wob = (far ? texture(t.rock_c, xz.mul(.0031)).g.add(texture(t.rock_c, positionWorld.zy.mul(.012)).g).mul(1.15).sub(.80) : texture(t.rock_c, xz.mul(.043)).g.sub(.35)), wob2 = texture(t.grass_c, xz.mul(.011)).g;
    const g = clamp(smoothstep(.28, .62, mask.x.add(wob.mul(.7))), 0, 1), s = clamp(smoothstep(.35, .62, mask.y.add(wob.mul(.55))), 0, 1), wet = clamp(mask.z, 0, 1);
    const gc = texture(t.grass_c, xz.mul(.31)).rgb.mul(texture(t.grass_c, xz.mul(.047)).g.mul(2.2).add(.45)).mul(mix(vec3(1.02, 1.16, .62), vec3(1.42, 1.22, .55), smoothstep(.2, .5, wob2))).mul(1.15);
    const pc = texture(t.pebble_c, xz.mul(.34)).rgb.mul(mix(vec3(1.15), vec3(.52, .58, .6), smoothstep(WATER + .7, WATER - .1, positionWorld.y)));
    const c = r.c.mul(1.28).toVar(), earth = smoothstep(.80, .93, n.y.add(wob.mul(.12))), dirt = texture(t.pebble_c, xz.mul(.36)).rgb.mul(texture(t.grass_c, xz.mul(.09)).g.mul(1.4).add(.55)).mul(vec3(1.08, .96, .76)); c.assign(mix(c, dirt, earth)); c.assign(mix(c, pc, wet.mul(smoothstep(.72, .86, n.y)))); c.assign(mix(c, gc, g));
    const bend = r.b.mul(float(.95).sub(max(g, earth).mul(.8))).toVar();
    if (detail) { const gn = texture(t.grass_n, xz.mul(.31)).xyz.mul(2).sub(1), pn = texture(t.pebble_n, xz.mul(.34)).xyz.mul(2).sub(1); bend.addAssign(vec3(gn.x, 0, gn.y.negate()).mul(g.mul(.6)).add(vec3(pn.x, 0, pn.y.negate())  .mul(max(wet, earth).mul(.8)))); }
    const snow = vec3(.80, .86, .95).mul(wob.mul(.16).add(1)).toVar(), sb = bend.mul(.16).toVar();
    if (trample) {
      const uv = xz.div(RANGE), e = 1.3 / 384, near = smoothstep(RANGE * .48, RANGE * .40, length(xz.sub(cameraPosition.xz)));
      const h = texture(trample.tex, uv), hx = texture(trample.tex, uv.add(vec2(e, 0))), hz = texture(trample.tex, uv.add(vec2(0, e))), H = (q: any) => q.g.mul(.7).sub(q.r);
      sb.addAssign(vec3(H(h).sub(H(hx)), 0, H(h).sub(H(hz))).mul(1.9).mul(near)); snow.assign(mix(snow, vec3(.42, .55, .76), h.r.mul(.75).mul(near)));
      c.assign(mix(c, c.mul(.68), h.r.mul(near).mul(g).mul(.55)));
    }
    c.assign(mix(c, snow, s)); bend.assign(mix(bend, sb, s));
    bentN.assign(normalize(n.add(bend))); rough.assign(mix(mix(float(.86), float(.95), g), float(.62), s).sub(wet.mul(smoothstep(WATER + .5, WATER, positionWorld.y)).mul(.45)));
    return c.mul(mask.w);
  });
  m.colorNode = parts(); m.normalNode = toView(bentN); m.roughnessNode = rough;
  return m;
}

export function buildGround(scene: THREE.Scene, t: Tex, detail: number, trample: Trample) {
  const g = grid(), n = CELLS + 1, s = SIZE / CELLS, H = SIZE / 2, ch = 40, mat = groundMaterial(t, detail, trample), group = new THREE.Group();
  const h = (i: number, j: number) => g[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  for (let cj = 0; cj < CELLS; cj += ch) for (let ci = 0; ci < CELLS; ci += ch) {
    const k = ch + 1, pos = new Float32Array(k * k * 3), nor = new Float32Array(k * k * 3), msk = new Float32Array(k * k * 4), idx = new Uint16Array(ch * ch * 6);
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const a = ci + i, b = cj + j, o = j * k + i, y = h(a, b), x = -H + a * s, z = -H + b * s, nx = h(a - 1, b) - h(a + 1, b), nz = h(a, b - 1) - h(a, b + 1), l = Math.hypot(nx, 2 * s, nz);
      pos.set([x, y, z], o * 3); nor.set([nx / l, 2 * s / l, nz / l], o * 3);
      const round = (h(a - 3, b) + h(a + 3, b) + h(a, b - 3) + h(a, b + 3)) / 4 - y;                             // hollows are darker, edges brighter
      msk.set([grassAt(x, z, y, 2 * s / l), snowAt(x, z, y, 2 * s / l), smooth(WATER + 2.2, WATER + .9, y), Math.min(1.18, Math.max(.55, 1 - round * .085))], o * 4);
    }
    let q = 0; for (let j = 0; j < ch; j++) for (let i = 0; i < ch; i++) { const o = j * k + i; idx.set([o, o + k, o + 1, o + 1, o + k, o + k + 1], q); q += 6; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('mask', new THREE.BufferAttribute(msk, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
    const me = new THREE.Mesh(geo, mat); me.receiveShadow = true; me.castShadow = true; group.add(me);
  }
  // mountains beyond the playable square: rings that get coarser with distance
  const R = 64, A = 380, pos: number[] = [], msk: number[] = [], idx: number[] = [], Y = (x: number, z: number) => massif(x, z) + 1.4;
  for (let r = 0; r < R; r++) for (let q = 0; q <= A; q++) {
    const an = q / A * Math.PI * 2, c = Math.cos(an), si = Math.sin(an), edge = (H - 3) / Math.max(Math.abs(c), Math.abs(si)), d = edge + Math.pow(r / (R - 1), 2.1) * 1700, x = c * d, z = si * d, y = Y(x, z) - (r === 0 ? 1.5 : 0) + (r > 2 ? (1 - Math.abs(noise(x * .009, z * .009)) + .5 * (1 - Math.abs(noise(x * .021, z * .021))) + .22 * noise(x * .05, z * .05) - .9) * 62 * smooth(290, 700, d) : 0);
    const e = 5 + r, nx = Y(x - e, z) - Y(x + e, z), nz = Y(x, z - e) - Y(x, z + e), ny = 2 * e / Math.hypot(nx, 2 * e, nz); pos.push(x, y, z); msk.push(smooth(60, 30, y) * smooth(.7, .85, ny), smooth(60, 90, y + 14 * noise(x * .01, z * .01)) * smooth(.40, .80, ny), 0, 1);
  }
  for (let r = 0; r < R - 1; r++) for (let q = 0; q < A; q++) { const o = r * (A + 1) + q; idx.push(o, o + 1, o + A + 1, o + 1, o + A + 2, o + A + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('mask', new THREE.Float32BufferAttribute(msk, 4)); geo.setIndex(idx); geo.computeVertexNormals();
  const far = new THREE.Mesh(geo, groundMaterial(t, 0, null, true)); (far.material as THREE.Material).side = THREE.DoubleSide; far.frustumCulled = false; group.add(far);
  scene.add(group); return group;
}

/** old masonry: rough boxes with worn edges and stone courses */
export function buildBlocks(scene: THREE.Scene, t: Tex) {
  const P: number[] = [], N: number[] = [], L: number[] = [], I: number[] = [], K: number[] = [];
  for (const b of blocks) {
    const seg = (l: number) => Math.max(2, Math.min(12, Math.round(l / .7))), g = new THREE.BoxGeometry(b.w, b.h, b.d, seg(b.w), seg(b.h), seg(b.d)), p = g.attributes.position, nn = g.attributes.normal, base = P.length / 3, c = Math.cos(b.r), s = Math.sin(b.r);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = nn.getX(i), ny = nn.getY(i), nz = nn.getZ(i); const ex = b.w / 2 - Math.abs(x), ey = b.h / 2 - Math.abs(y), ez = b.d / 2 - Math.abs(z), near = [ex, ey, ez].sort((a, b) => a - b)[1];
      const lx = Math.abs(nx) > .5 ? z : x, ly = Math.abs(ny) > .5 ? z : y; L.push(lx + b.x, ly + b.y, Math.abs(ny));
      const wear = b.kind === 'stone' ? .05 * (noise((x + b.x) * 1.9, (y + z + b.z) * 1.9) - .25) : 0, edge = near < .05 ? -.055 : 0; x += (nx + Math.sign(x) * (ex < .05 ? 1 : 0)) * wear + Math.sign(x) * (ex < .05 ? edge : 0); z += (nz + Math.sign(z) * (ez < .05 ? 1 : 0)) * wear + Math.sign(z) * (ez < .05 ? edge : 0); if (ny < .5) y += Math.sign(y) * (ey < .05 ? edge : 0);
      if (near < .05) { const l = Math.hypot(nx + Math.sign(x) * (ex < .05 ? 1 : 0), ny + Math.sign(y) * (ey < .05 ? 1 : 0), nz + Math.sign(z) * (ez < .05 ? 1 : 0)); nx = (nx * 2 + Math.sign(x) * (ex < .05 ? 1 : 0)) / l; ny = (ny * 2 + Math.sign(y) * (ey < .05 ? 1 : 0)) / l; nz = (nz * 2 + Math.sign(z) * (ez < .05 ? 1 : 0)) / l; const q = Math.hypot(nx, ny, nz); nx /= q; ny /= q; nz /= q; }
      P.push(b.x + x * c + z * s, b.y + y, b.z - x * s + z * c); N.push(nx * c + nz * s, ny, -nx * s + nz * c); K.push(b.kind === 'wood' ? 1 : 0);
    } for (const i of Array.from(g.index!.array)) I.push(i + base);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('course', new THREE.Float32BufferAttribute(L, 3)); g.setAttribute('wood', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), bentN = property('vec3', 'blockN'); m.colorNode = Fn(() => {
    const n = normalWorldGeometry.toVar(), r = rock(t, 0, .85, n), l = varying(attribute('course', 'vec3')) as any, wood = varying(attribute('wood', 'float')) as any;
    const row = l.y.div(.62), ro = floor(row), u = l.x.div(1.25).add(fract(sin(ro.mul(12.9)).mul(43.7))), fu = abs(fract(u).sub(.5)), fv = abs(fract(row).sub(.5)), id = fract(sin(floor(u).mul(7.13).add(ro.mul(31.7))).mul(917.3));
    const gap = max(smoothstep(.462, .488, fu), smoothstep(.44, .475, fv)).mul(float(1).sub(wood)).mul(step(l.z, .5));
    const base = mix(r.c, vec3(.27), .35).mul(vec3(1.95, 1.62, 1.18)).mul(id.mul(.42).add(.78)).mul(float(1).sub(gap.mul(.62)));
    const moss = smoothstep(.45, .9, n.y.add(r.b.x.mul(.5)).add(texture(t.rock_c, positionWorld.xz.mul(.11)).g.sub(.5))).mul(float(1).sub(wood)), gc = texture(t.grass_c, positionWorld.xz.mul(.5)).rgb.mul(vec3(1.5, 1.55, .72));
    const wc = texture(t.wood_c, vec2(l.y.mul(.6), l.x.mul(.18))).rgb.mul(.9);
    bentN.assign(normalize(n.add(r.b.mul(float(.85).sub(wood.mul(.7)))))); return mix(mix(base, gc, moss.mul(.62)), wc, wood);
  })(); m.normalNode = toView(bentN); m.roughness = .9;
  const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; scene.add(me); return me;
}
void positionLocal; void uniform;
