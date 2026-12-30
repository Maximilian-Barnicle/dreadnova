import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, dot, exp, float, floor, fract, length, max, min, mix, normalize, positionLocal, positionWorld, pow, sin, smoothstep, step, texture, time, varying, vec2, vec3, vec4 } from './tsl';
import type { V3 } from '../sim/world';
/** Everything that is made of Nuvok's plasma: trails, lightning, stars, rings and glowing balls. Four pools, each one drawing step, and each only while something of it is there.
 *  All of them cover the picture a little before they shine (premultiplied): so they stay blue in front of a bright sky instead of turning white. */
const R = Math.random, dyn = (n: number, k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
const glass = (side: THREE.Side = THREE.DoubleSide) => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
const QUAD = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
class Pool {
  mesh: THREE.Mesh; at: THREE.InstancedBufferAttribute[]; k = 0;
  constructor(scene: THREE.Scene, public n: number, g: THREE.InstancedBufferGeometry, names: string[], order: number, m: THREE.Material, name: string) { this.at = names.map(s => { const a = dyn(n, 4); g.setAttribute(s, a); return a; }); g.instanceCount = 0; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.name = name; scene.add(this.mesh); }
  put(...v: number[][]) { if (this.k >= this.n) return; this.at.forEach((a, i) => (a.array as Float32Array).set(v[i], this.k * 4)); this.k++; }
  done() { (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.k; this.mesh.visible = this.k > 0; if (this.k) for (const a of this.at) a.needsUpdate = true; this.k = 0; }
}
const V = (x = 0, y = 0, z = 0): V3 => ({ x, y, z }), clamp = THREE.MathUtils.clamp, unit = (a: V3) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return V(a.x / l, a.y / l, a.z / l); };
export const BLUE = [.30, 1.45, 3.9], VIOLET = [.95, .95, 4.1], WHITE = [2.2, 3.4, 5.2];

interface Thread { a: V3; b: V3; w: number; c: number[]; kind: number; t: number; life: number; seed: number; way: number; va?: V3; vb?: V3 }
interface Sprite { p: V3; s0: number; s1: number; c: number[]; kind: number; t: number; life: number; seed: number; v?: V3; al: number }
interface Ring { p: V3; q: THREE.Quaternion; s0: number; s1: number; c: number[]; kind: number; t: number; life: number; seed: number }
interface Orb { p: V3; r0: number; r1: number; c: number[]; kind: number; t: number; life: number; seed: number }
export const TRAIL = 0, ARC = 1, STREAK = 2, BEAM = 3; export const STAR = 0, FLASH = 1, GLOW = 2, WAVE = 3; export const SHOCK = 0, SCORCH = 1, HOOP = 2; export const SUN = 0, SHELL = 1;

export class Plasma {
  private threads: Pool; private sprites: Pool; private rings: Pool; private orbs: Pool; private T: Thread[] = []; private S: Sprite[] = []; private W: Ring[] = []; private O: Orb[] = []; /** less with "Reduce flashes" */ soft = 1;
  constructor(scene: THREE.Scene, noise: THREE.Texture, fine: boolean) {
    const N = (p: any) => texture(noise, p).level(0);
    { // ---- threads: a flat band between two points that always turns its wide side to the eye
      const m = glass(), A = attribute('ta', 'vec4'), B = attribute('tb', 'vec4'), C = attribute('tc', 'vec4'), D = attribute('td', 'vec4'), o = positionLocal.xy;
      const a = cameraViewMatrix.mul(vec4(A.xyz, 1)).xyz, b = cameraViewMatrix.mul(vec4(B.xyz, 1)).xyz, d = b.sub(a), L = length(d).max(1e-4), e = d.div(L), P = mix(a, b, o.x.mul(.5).add(.5)), thin = P.z.negate().max(0).mul(.0024), w = max(A.w, thin), end = P.add(e.mul(o.x.mul(w)));
      m.vertexNode = Fn(() => { const s = cross(e, end).add(vec3(1e-5, 2e-5, 0)); return cameraProjectionMatrix.mul(vec4(end.add(normalize(s).mul(o.y.mul(w))), 1)); })();
      const q = varying(vec3(float(1).sub(o.x).mul(.5).mul(L.add(w.mul(2))).sub(w), o.y, L), 'tQ') as any, c = varying(C, 'tC') as any, k = varying(D, 'tD') as any, sd = varying(B.w, 'tS') as any, dim = varying(A.w.div(w).max(.16), 'tW') as any;
      m.colorNode = Fn(() => {
        const s = q.x, v = q.y, len = q.z, age = k.y, way = k.z, kind = k.x, u = s.div(len).clamp(0, 1), cap = smoothstep(-.9, .1, s.div(max(k.w, .001))).mul(smoothstep(1.02, .9, abs(v)));
        // 0: what a bolt leaves in the air: two threads around each other that unwind while they fade, lightning between them, white heat behind the head
        const turn = way.sub(s).mul(5.6), wide = age.mul(.42).add(.34), y = sin(turn).mul(wide), z = cos(turn), line = (y: any, h: any) => { const d = abs(v.sub(y)); return exp(d.mul(d).mul(-190)).add(exp(d.mul(-9)).mul(.22)).mul(h.mul(.42).add(.62)); }, two = line(y, z).add(line(y.negate(), z.negate()));
        const back = exp(s.mul(-.13)), core = exp(v.mul(v).mul(-60)).mul(exp(s.mul(-1.5)).mul(3.4).add(exp(s.mul(-.22)).mul(.55))).mul(age.oneMinus()), n = N(vec2(way.sub(s).mul(.16).add(sd), v.mul(.16).add(sd.mul(3.7)).add(time.mul(.4)))), storm = n.r.mul(exp(abs(v).mul(-3.2))).mul(1.5);
        const trail = two.mul(back).mul(.95).add(storm.mul(back)).add(core);
        // 1: lightning. Every moment it takes another way
        const beat = floor(time.mul(26).add(sd.mul(17))), h = fract(sin(beat.mul(12.9898).add(sd.mul(78.233))).mul(43758.5453)), bow = u.mul(u.oneMinus()).mul(4), jag = N(vec2(s.mul(.11).add(sd), beat.mul(.173).add(sd))).g.sub(.5).mul(1.9).add(N(vec2(s.mul(.55).add(sd.mul(2)), beat.mul(.317))).g.sub(.5).mul(.62)).mul(bow), aw = abs(v.sub(jag)), arc = exp(aw.mul(-30)).mul(2.6).add(exp(aw.mul(-7)).mul(.6)).mul(h.mul(.7).add(.5));
        // 2: a plain streak, 3: a steady ray with waves running along it
        const streak = exp(v.mul(v).mul(-6)).mul(u.oneMinus()).mul(1.6), run = N(vec2(s.mul(.22).sub(time.mul(3.1)), v.mul(.3).add(sd))).r, ray = exp(v.mul(v).mul(-26)).mul(2.8).add(exp(v.mul(v).mul(-5)).mul(run.mul(2.2).add(.35)));
        const is = (x: number) => step(x - .5, kind).mul(step(kind, x + .5)), I = trail.mul(is(TRAIL)).add(arc.mul(is(ARC))).add(streak.mul(is(STREAK))).add(ray.mul(is(BEAM))).mul(cap).mul(c.w).mul(dim).toVar();
        const hot = smoothstep(.75, 2.6, I); return vec4(c.rgb.mul(I).add(vec3(1.9, 2.3, 2.7).mul(hot).mul(I)), min(I.mul(.62), .88)); })();
      this.threads = new Pool(scene, 72, QUAD(), ['ta', 'tb', 'tc', 'td'], 6, m, 'plasma-threads');
    }
    { // ---- sprites: always turned to the eye
      const m = glass(), A = attribute('pa', 'vec4'), B = attribute('pb', 'vec4'), o = positionLocal.xy, q = varying(o, 'pQ') as any, b = varying(B, 'pB') as any, c = varying(attribute('pc', 'vec4'), 'pC') as any;
      m.vertexNode = Fn(() => { const v = cameraViewMatrix.mul(vec4(A.xyz, 1)).toVar(); return cameraProjectionMatrix.mul(vec4(v.xy.add(o.mul(A.w)), v.z.add(A.w.mul(step(.5, B.x)).mul(.25)), 1)); })();
      m.colorNode = Fn(() => {
        const l = length(q).toVar(), kind = b.x, sd = b.y, age = c.w, is = (x: number) => step(x - .5, kind).mul(step(kind, x + .5)), dir = q.div(l.max(.001)), t = time.add(sd.mul(9));
        // 0: a small caged star: a boiling ball (radius .30), flames around it, one thin cross of light
        const r = l.div(.30), in_ = step(r, 1), dome = r.min(1).mul(r.min(1)).oneMinus().sqrt(), at = q.div(dome.add(1)).mul(.62), n1 = N(at.add(vec2(t.mul(.10), t.mul(.03)).add(sd))), n2 = N(at.mul(1.7).sub(vec2(t.mul(.06), t.mul(.13))).add(sd)), boil = n1.g.mul(.7).add(n2.r.mul(1.2)).add(dome.mul(.35));
        const f = N(dir.mul(.17).add(vec2(sd, l.mul(.42).sub(t.mul(.5))))).g, fire = exp(l.sub(.28).max(0).mul(float(-10.5).add(f.mul(6.8)))).mul(l.oneMinus().max(0)), cross_ = exp(abs(q.x).mul(-3.4)).mul(exp(abs(q.y).mul(-52))).add(exp(abs(q.y).mul(-4.6)).mul(exp(abs(q.x).mul(-52))).mul(.55)).mul(smoothstep(1, .4, l));
        const ball = mix(c.rgb.mul(.55), c.rgb.mul(1.1).add(vec3(1.7, 2.2, 2.5)), smoothstep(.25, 1.25, boil)).mul(boil.mul(.9).add(.55)), star = mix(c.rgb.mul(fire).mul(1.15).add(vec3(1.2, 1.7, 2.1).mul(cross_)), ball.add(vec3(1, 1.4, 1.6).mul(cross_)), in_), starA = mix(fire.mul(.75), float(1), in_);
        // 1: a flash with rays, 2: a soft light, 3: a ring of pressure
        const g = N(dir.mul(.21).add(sd)).g, rays = pow(g, 3).mul(3.4).mul(exp(l.mul(-2.6))).mul(l.oneMinus().max(0)), flash = rays.add(exp(l.mul(l).mul(-26)).mul(3.2)).mul(age.oneMinus()), /* the light around a star does not lie over the star itself */ glow = exp(l.mul(l).mul(-4.6)).sub(.01).max(0).mul(mix(float(1), smoothstep(b.w.mul(.55), b.w.mul(1.12), l).mul(.88).add(.12), step(.001, b.w))), w = l.sub(.86).abs(), ring = exp(w.mul(-26)).mul(smoothstep(1, .93, l)).add(exp(l.sub(.86).min(0).mul(7)).mul(step(l, .86)).mul(.16)).mul(age.oneMinus());
        const I = flash.mul(is(FLASH)).add(glow.mul(is(GLOW))).add(ring.mul(is(WAVE))), hot = smoothstep(.9, 2.8, I), other = c.rgb.mul(I).add(vec3(1.8, 2.2, 2.6).mul(hot).mul(I)), S = is(STAR); return vec4(mix(other, star, S), mix(min(I.mul(mix(float(.55), float(.16), is(GLOW))), .85), starA, S)).mul(b.z); })();
      this.sprites = new Pool(scene, 96, QUAD(), ['pa', 'pb', 'pc'], 7, m, 'plasma-sprites');
    }
    { // ---- rings that lie in the world: pressure waves, and the glowing scar a hit leaves on a wall
      const m = glass(), A = attribute('ra', 'vec4'), Q = attribute('rq', 'vec4'), o = vec3(positionLocal.xy, 0), q = varying(positionLocal.xy, 'rQ') as any, b = varying(attribute('rb', 'vec4'), 'rB') as any, c = varying(attribute('rc', 'vec4'), 'rC') as any;
      m.vertexNode = Fn(() => { const p = o.mul(A.w), w = p.add(cross(Q.xyz, cross(Q.xyz, p).add(p.mul(Q.w))).mul(2)).add(A.xyz), v = cameraViewMatrix.mul(vec4(w, 1)).toVar(); /* a scar a little nearer, so that the wall does not cut it */ return cameraProjectionMatrix.mul(vec4(v.xyz.mul(float(1).sub(step(.5, b.x).mul(.004))), 1)); })();
      m.colorNode = Fn(() => {
        const l = length(q), age = b.z, dir = q.div(l.max(.001)), n = N(dir.mul(.33).add(vec2(b.y, l.mul(.25)))), front = l.sub(.90), ring = exp(front.max(0).mul(-40)).mul(exp(front.min(0).mul(15))).mul(n.g.mul(.9).add(.45)).add(exp(front.min(0).mul(4.5)).mul(step(l, .9)).mul(n.r).mul(.8)).mul(smoothstep(1, .95, l)).mul(age.oneMinus().mul(age.oneMinus()));
        const s = N(q.mul(.20).add(b.y)), crack = smoothstep(.06, .62, s.r).mul(2.7).add(.10), cool = age.oneMinus(), scar = crack.mul(smoothstep(1, .30, l.add(s.g.sub(.5).mul(.6)))).mul(pow(cool, 1.35)).add(exp(l.mul(l).mul(-9)).mul(cool.pow(5)).mul(1.6));
        // 2: a hoop of light around the great star, with a bright head that runs along it and a long tail
        const hd = vec2(cos(b.z), sin(b.z)), along = dot(dir, hd), before = dir.x.mul(hd.y).sub(dir.y.mul(hd.x)), tail = pow(along.mul(.5).add(.5), 1.4).mul(smoothstep(-.10, .02, before)), off = abs(l.sub(.90)), hoop = exp(off.mul(-95)).mul(3.6).add(exp(off.mul(-20)).mul(.55)).mul(tail.mul(1.1).add(.10)).mul(smoothstep(1, .95, l));
        const H = step(1.5, b.x), S = step(.5, b.x), I = mix(mix(ring, scar, S), hoop, H), hot = smoothstep(.9, 2.4, I); return vec4(c.rgb.mul(I).add(vec3(1.4, 1.9, 2.3).mul(hot).mul(I)), min(I.mul(.5), .8)).mul(b.w); })();
      this.rings = new Pool(scene, 40, QUAD(), ['ra', 'rq', 'rb', 'rc'], 6, m, 'plasma-rings');
    }
    { // ---- balls: the great nova itself, and the shell of its explosion
      const m = glass(THREE.FrontSide), g = new THREE.InstancedBufferGeometry(), I = new THREE.IcosahedronGeometry(1, fine ? 8 : 5); g.setAttribute('position', I.attributes.position); const A = attribute('oa', 'vec4'), B = attribute('ob', 'vec4'), o = positionLocal, b = varying(B, 'oB') as any, c = varying(attribute('oc', 'vec4'), 'oC') as any, nrm = varying(o, 'oN') as any;
      const wave = N(o.xy.mul(.23).add(o.zx.mul(.17)).add(vec2(B.y, time.mul(.22)))).g, P = o.mul(A.w.mul(wave.sub(.5).mul(mix(float(.34), float(.12), B.x)).add(1))).add(A.xyz), W = varying(P, 'oW') as any; void positionWorld;
      m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(P, 1));
      m.colorNode = Fn(() => {
        const n = normalize(nrm), e = normalize(cameraPosition.sub(W)), k = max(dot(n, e), 0), t = time.mul(.16).add(b.y), /* the skin turns, faster in the middle than at the poles, and drags its threads along */ tw = time.mul(2.1).add(b.y.mul(9)).add(n.y.mul(n.y).mul(2.6)), cs = cos(tw), sn = sin(tw), nn = vec3(n.x.mul(cs).add(n.z.mul(sn)), n.y, n.z.mul(cs).sub(n.x.mul(sn))), an = abs(nn), w = an.div(an.x.add(an.y).add(an.z)), S = (z: any) => N(nn.zy.mul(z).add(t)).mul(w.x).add(N(nn.xz.mul(z).sub(vec2(t, 0))).mul(w.y)).add(N(nn.xy.mul(z).add(vec2(0, t))).mul(w.z)), x = S(.30).toVar(), y = S(.74).toVar(), rim = pow(k.oneMinus(), 2.2);
        // a blue sun: dark cells, bright blue seams, white threads of lightning, and a burning edge
        const heat = b.z, cell = smoothstep(.28, .70, x.g.mul(.65).add(y.g.mul(.35))), seam = x.r.mul(.85).add(y.r.mul(.40)), sun = c.rgb.mul(cell.mul(.17).add(.03)).add(c.rgb.mul(.62).mul(smoothstep(.10, .55, seam))).add(vec3(1.7, 2.7, 3.2).mul(smoothstep(.48, 1.0, seam))).add(c.rgb.mul(1.3).add(vec3(.2, .35, .35)).mul(pow(k.oneMinus(), 2.6))).mul(heat);
        const age = c.w, f = age.oneMinus(), shell = rim.mul(1.25).add(pow(x.r, 1.5).mul(rim.add(.25)).mul(2.6)).mul(f.mul(f)).mul(b.z), isS = step(.5, b.x), col = mix(sun, c.rgb.mul(shell).add(vec3(1.2, 1.6, 2).mul(smoothstep(1.1, 2.6, shell)).mul(shell)), isS); return vec4(col, mix(float(1), min(shell.mul(.6), .85), isS)); })();
      this.orbs = new Pool(scene, 8, g, ['oa', 'ob', 'oc'], 5, m, 'plasma-orbs');
    }
  }
  /** a band between two points: TRAIL, ARC (lightning), STREAK, BEAM; w = half its width */
  thread(kind: number, a: V3, b: V3, w: number, c: number[], life: number, way = 0, va?: V3, vb?: V3) { if (this.T.length > 70) this.T.shift(); this.T.push({ kind, a: { ...a }, b: { ...b }, w, c, t: 0, life, seed: R(), way, va, vb }); }
  sprite(kind: number, p: V3, s0: number, s1: number, c: number[], life: number, al = 1, v?: V3) { if (this.S.length > 90) this.S.shift(); this.S.push({ kind, p: { ...p }, s0, s1, c, t: 0, life, seed: R(), v, al }); }
  ring(kind: number, p: V3, n: V3, s0: number, s1: number, c: number[], life: number) { if (this.W.length > 38) this.W.shift(); const u = unit(n); this.W.push({ kind, p: { ...p }, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(u.x, u.y, u.z)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), R() * 6.28)), s0, s1, c, t: 0, life, seed: R() }); }
  orb(kind: number, p: V3, r0: number, r1: number, c: number[], life: number) { if (this.O.length > 6) this.O.shift(); this.O.push({ kind, p: { ...p }, r0, r1, c, t: 0, life, seed: R() }); }
  /** lightning from one point to somewhere near it */
  arcs(p: V3, k: number, r: number, c: number[], life = .16, w = .1, n?: V3) { for (let i = 0; i < k; i++) { const d = unit(V(R() * 2 - 1 + (n?.x ?? 0), R() * 2 - 1 + (n?.y ?? 0), R() * 2 - 1 + (n?.z ?? 0))), l = r * (.45 + R() * .7); this.thread(ARC, p, V(p.x + d.x * l, p.y + d.y * l, p.z + d.z * l), w, c, life * (.6 + R() * .8)); } }

  // ---- things that are put there anew for every picture
  /** a star that hangs somewhere: s = half the size of its picture, the ball itself is .3 of that */
  star(p: V3, s: number, c: number[], seed: number, al = 1) { this.sprites.put([p.x, p.y, p.z, s], [STAR, seed, al, 0], [c[0], c[1], c[2], 0]); }
  /** hole: how much of its width the star takes that hangs in it */ light(p: V3, s: number, c: number[], al = 1, hole = 0) { this.sprites.put([p.x, p.y, p.z, s], [GLOW, .3, al, hole], [c[0], c[1], c[2], 0]); }
  band(kind: number, a: V3, b: V3, w: number, c: number[], al = 1, age = 0, way = 0, seed = .37) { this.threads.put([a.x, a.y, a.z, w], [b.x, b.y, b.z, seed], [c[0], c[1], c[2], al], [kind, age, way, w]); }
  /** a hoop of light around p, turned by q; a: where its bright head is */ hoop(p: V3, q: THREE.Quaternion, r: number, c: number[], a: number, al = 1) { this.rings.put([p.x, p.y, p.z, r], [q.x, q.y, q.z, q.w], [HOOP, 0, a, al], [c[0], c[1], c[2], 0]); }
  sun(p: V3, r: number, c: number[], heat = 1, seed = 0) { this.orbs.put([p.x, p.y, p.z, r], [SUN, seed, heat, 0], [c[0], c[1], c[2], 0]); }

  update(dt: number) {
    this.T = this.T.filter(x => (x.t += dt) < x.life); this.S = this.S.filter(x => (x.t += dt) < x.life); this.W = this.W.filter(x => (x.t += dt) < x.life); this.O = this.O.filter(x => (x.t += dt) < x.life); const go = (p: V3, v?: V3) => { if (v) { p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; } };
    for (const x of this.T) { go(x.a, x.va); go(x.b, x.vb); const u = x.t / x.life; this.threads.put([x.a.x, x.a.y, x.a.z, x.w * (x.kind === TRAIL ? 1 + u * .9 : 1)], [x.b.x, x.b.y, x.b.z, x.seed], [x.c[0], x.c[1], x.c[2], x.kind === ARC ? Math.sqrt(1 - u) : (1 - u) ** 1.5], [x.kind, u, x.way, x.w]); }
    for (const x of this.S) { go(x.p, x.v); const u = x.t / x.life, e = 1 - (1 - u) ** 2.4; this.sprites.put([x.p.x, x.p.y, x.p.z, x.s0 + (x.s1 - x.s0) * e], [x.kind, x.seed, x.al * (x.kind === GLOW ? (1 - u) ** 2 : 1) * (x.kind === FLASH || x.kind === GLOW ? this.soft : 1), 0], [x.c[0], x.c[1], x.c[2], u]); }
    for (const x of this.W) { const u = x.t / x.life, e = 1 - (1 - u) ** 2.6; this.rings.put([x.p.x, x.p.y, x.p.z, x.s0 + (x.s1 - x.s0) * e], [x.q.x, x.q.y, x.q.z, x.q.w], [x.kind, x.seed, u, 1], [x.c[0], x.c[1], x.c[2], 0]); }
    for (const x of this.O) { const u = x.t / x.life, e = 1 - (1 - u) ** 3; this.orbs.put([x.p.x, x.p.y, x.p.z, x.r0 + (x.r1 - x.r0) * e], [x.kind, x.seed, 1, 0], [x.c[0], x.c[1], x.c[2], u]); }
    this.threads.done(); this.sprites.done(); this.rings.done(); this.orbs.done(); void clamp;
  }
}
