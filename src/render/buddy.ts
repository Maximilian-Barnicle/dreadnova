import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Player } from '../sim/player';
import { surface, waterAt } from '../sim/terrain';
import { Aside } from './aside'; import { Rig, plainMaterial } from './rig'; import { stir } from './suit'; import { ease, spring, sm } from './motion';
const { Fn, If, vec3, float, positionGeometry, mx_worley_noise_float, normalView, mx_noise_float, mx_noise_vec3, smoothstep, uniform, dot, positionViewDirection, pow, max, mix, varying, cross, normalize, abs, transformNormalToView } = TSL as any;
const V = () => new THREE.Vector3(), TAU = Math.PI * 2;
/** joy: he hops and circles you. fear: hides behind your back. wow: stands tall and swells. yes, no: nods, shakes. sad: hangs like a drop. mad: spikes. look: flies ahead and points at a place. loop: copies your somersault */
export type Mood = 'joy' | 'fear' | 'wow' | 'yes' | 'no' | 'sad' | 'mad' | 'look' | 'loop'; const LONG: Record<Mood, number> = { joy: 2.6, fear: 2.6, wow: 1.7, yes: .95, no: 1.1, sad: 2.8, mad: 1.5, look: 3.0, loop: .85 }, HEAVY: Record<Mood, number> = { loop: 0, yes: 1, no: 1, wow: 1, look: 1, sad: 2, mad: 2, joy: 2, fear: 3 };
/** The tech buddy outside the suit: a floating blob of blue liquid metal that never keeps its shape. No face, no limbs. Real pieces of technology drift inside. */
export class Buddy {
  /** a place to be instead of the hero's shoulder, for scenes */ hold: THREE.Vector3 | null = null; /** 1 = he is pouring into the suit */ pour = false; metal!: THREE.Material;
  /** everything he is made of; it hops and shakes inside `root` */ private all = new THREE.Group(); private glow = uniform(0); private spike = uniform(0); private axis = uniform(new THREE.Vector3(0, 1, 0)); private squash = uniform(0); private tip = uniform(new THREE.Vector3(0, 0, 1)); private reach = uniform(0);
  root = new THREE.Group(); /** the pieces of technology in him, drawn as one */ private gears: Rig; private body: THREE.Mesh; private drops: THREE.Mesh[] = []; private bits: { m: THREE.Mesh; a: THREE.Vector3; w: THREE.Vector3; r: number }[] = [];
  private v = V(); private flow = uniform(0); private wild = uniform(.2); private seed = 0; private k = 1; private room = 0; private stretch = 0; private q = new THREE.Quaternion(); private to = V(); private dir = V();
  /** 0..1: in a fight he makes himself small and stays out of the view */
  shy = 0; /** he is the shield right now */ away = false;
  constructor(scene: THREE.Scene, detail: number) {
    const mat = this.metal = this.liquid(); this.body = new THREE.Mesh(new THREE.IcosahedronGeometry(1, detail), mat); this.body.scale.setScalar(.34); this.body.castShadow = true; this.body.frustumCulled = false; this.body.renderOrder = 4; this.root.add(this.all); this.all.add(this.body);
    const small = new THREE.IcosahedronGeometry(1, 5); for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(small, mat); d.renderOrder = 4; d.frustumCulled = false; this.drops.push(d); this.all.add(d); }
    // the pieces: gears, rings, boards, nuts and coils, big enough to read as machine parts
    const gear = (r: number, n: number) => { const s = new THREE.Shape(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * Math.PI * 2, q = (i & 3) < 2 ? r : r * .78; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(q, 0); } const h = new THREE.Path(); h.absarc(0, 0, r * .38, 0, Math.PI * 2, true); s.holes.push(h); const g = new THREE.ExtrudeGeometry(s, { depth: r * .3, bevelEnabled: false, curveSegments: 10 }); g.center(); return g; };
    const M = (c: number, metalness: number, roughness: number, e = 0) => { const m = new THREE.MeshStandardMaterial({ color: c, metalness, roughness }); if (e) { m.emissive.set(c); m.emissiveIntensity = e; } return m; }, steel = M(0xc9d3dc, 1, .28), brass = M(0xe0a040, 1, .3), dark = M(0x10202e, .6, .4), cyan = M(0x58e6ff, 0, .5, 3.2), amber = M(0xffa030, 0, .5, 2.6);
    const L: [THREE.BufferGeometry, THREE.Material][] = [[gear(.085, 9), brass], [gear(.058, 7), steel], [new THREE.TorusGeometry(.062, .012, 8, 22), cyan], [new THREE.BoxGeometry(.095, .068, .012), dark], [new THREE.CylinderGeometry(.036, .036, .034, 6), steel], [new THREE.OctahedronGeometry(.036), cyan], [new THREE.CapsuleGeometry(.016, .062, 4, 10), amber], [gear(.044, 6), brass], [new THREE.TorusGeometry(.040, .014, 6, 6), steel], [new THREE.BoxGeometry(.03, .03, .03), amber]];
    L.forEach(([g, m], i) => { const b = new THREE.Mesh(g, m); if (i === 3) { for (const [x, y, c] of [[-.024, .012, cyan], [.02, -.012, amber], [.018, .018, steel]] as const) { const s = new THREE.Mesh(new THREE.BoxGeometry(.022, .014, .018), c); s.position.set(x, y, 0); b.add(s); } } this.all.add(b); this.bits.push({ m: b, a: V().set(i * 2.4, i * 1.7 + 1, i * 3.1), w: V().set(.31 + i % 3 * .11, .43 + i % 4 * .07, .37 + i % 5 * .06), r: i < 3 ? .075 : .15 }); });
    this.gears = new Rig(this.bits.map(b => b.m)); for (const m of this.gears.fuse(this.all, () => false, plainMaterial())) { m.renderOrder = 2; m.castShadow = false; }
    scene.add(this.root);
  }
  private liquid() {
    const t = this.flow, w = this.wild, bump = Fn(([d]: any) => {
      const n = mx_noise_float(d.mul(1.15).add(vec3(0, t.mul(.55), t.mul(.2)))).mul(.42).add(mx_noise_float(d.mul(2.3).sub(vec3(t.mul(.7), 0, t.mul(.45)))).mul(w.mul(.12).add(.13))).toVar();
      // spikes, as if a magnet pulled at him
      If(this.spike.greaterThan(.01), () => { const c = smoothstep(.0, .52, mx_worley_noise_float(d.mul(2.7).add(vec3(0, t.mul(.10), 0)))).oneMinus(); n.addAssign(c.mul(c).mul(this.spike).mul(.75)); });
      const p = d.mul(n.add(1)).toVar(), a = max(dot(d, this.tip), 0), a2 = a.mul(a), a6 = a2.mul(a2).mul(a2);
      p.addAssign(this.tip.mul(a6.mul(this.reach).mul(1.35))); p.mulAssign(this.reach.mul(-.10).mul(a6.oneMinus()).add(1));
      const u = dot(p, this.axis), k = this.squash, side = float(1).div(k.add(1).sqrt()); return p.sub(this.axis.mul(u)).mul(side).add(this.axis.mul(u.mul(k.add(1))));
    });
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, metalness: 1 }), d = normalize(positionGeometry); m.positionNode = bump(d);
    const N = varying(Fn(() => { const a = normalize(cross(d, mix(vec3(0, 1, 0), vec3(1, 0, 0), smoothstep(.8, .9, abs(d.y))))), b = cross(d, a), e = .06, p = bump(d); return normalize(cross(bump(normalize(d.add(a.mul(e)))).sub(p), bump(normalize(d.add(b.mul(e)))).sub(p))); })());
    const O = (Fn(() => { const s = dot(N, d); return N.mul(s.sign()); })()), rip = mx_noise_vec3(positionGeometry.mul(4.5).add(vec3(t, t.mul(-.6), 0))).mul(w.mul(.12).add(.05));
    m.normalNode = transformNormalToView(O).add(rip).normalize(); m.roughnessNode = float(.10);
    const rim = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2);
    m.colorNode = Fn(() => { const s = smoothstep(-.4, .5, mx_noise_float(positionGeometry.mul(2.2).add(t.mul(.4)))); return mix(mix(vec3(.03, .17, .62), vec3(.16, .50, 1), s), vec3(.55, .85, 1), rim.mul(.55)); })();
    m.emissiveNode = vec3(.02, .16, .42).mul(rim.mul(1.4).add(.12).add(this.glow.mul(rim.mul(1.6).add(.35)))); m.opacityNode = mix(float(.66), float(1), smoothstep(.05, .5, rim)); return m;
  }
  private mood: Mood | '' = ''; private mt = 0; private mk = 1; private at = V(); private ch: Record<string, number[]> = { sq: [0, 0], grow: [0, 0], spike: [0, 0], tip: [0, 0], glow: [0, 0], x: [0, 0], y: [0, 0], z: [0, 0] }; private word = 0; private iq = new THREE.Quaternion();
  /** how he feels about something; `at` is the place it is about */
  feel(m: Mood, at?: { x: number; y: number; z: number } | null, k = 1) { if (this.mood && HEAVY[m] < HEAVY[this.mood] && this.mt < LONG[this.mood] * .75) return; if (m !== this.mood || this.mt > LONG[m] * .6) this.mt = 0; this.mood = m; this.mk = k; if (at) this.at.set(at.x, at.y, at.z); else this.at.copy(this.root.position); }
  get feels() { return this.mood; } /** he feels or says something */ get busy() { return !!this.mood || this.word > 0; }
  /** he speaks for so many seconds: his surface beats in syllables */
  speak(seconds: number) { this.word = Math.max(this.word, seconds); }
  /** what the feeling does to his place (o, added to where he wants to be) and to his body right now */
  private act(dt: number, p: THREE.Vector3, me: Player, o: THREE.Vector3) {
    const m = this.mood, u = this.mt += dt, T = m ? LONG[m] : 0, K = this.mk, w = { sq: 0, grow: 0, spike: 0, tip: 0, glow: 0, x: 0, y: 0, z: 0 }; o.set(0, 0, 0); if (m && u > T) this.mood = '';
    if (m && u <= T) { const out = sm(T, T - .3, u), A = this.at, dx = A.x - p.x, dz = A.z - p.z, l = Math.hypot(dx, dz) || 1, X = dx / l, Z = dz / l, base = this.to;
      if (m === 'joy') { const h = Math.abs(Math.sin(u * 5.6)), a = TAU * sm(.35, 1.75, u) * K, bx = base.x - p.x, bz = base.z - p.z, c = Math.cos(a), s = Math.sin(a); o.set(bx * c - bz * s - bx, .12 * Math.sin(a * .5), bx * s + bz * c - bz); w.y = (h * .34 - .04) * out * K; w.sq = (h - .42) * .75 * out * K; w.glow = .9 * out; w.spike = .10 * h * out; }
      else if (m === 'fear') { const k = sm(0, .25, u) * out; o.set((p.x - X * .82 - base.x) * k, (p.y + 1.18 - base.y) * k, (p.z - Z * .82 - base.z) * k); w.grow = -.24 * k; w.spike = .30 * k; w.x = Math.sin(u * 83) * .012 * k; w.y = Math.sin(u * 97 + 1) * .010 * k; w.sq = -.12 * k; if (u > .9 && u < 1.6) { /* he peeps out once */ const q = Math.sin((u - .9) / .7 * Math.PI); o.x += -Z * .75 * q; o.z += X * .75 * q; w.tip = .30 * q; } }
      else if (m === 'wow') { w.sq = (u < .45 ? .62 * sm(0, .16, u) : .62 - .8 * sm(.45, .62, u) + .18 * sm(.62, .95, u)) * out * K; w.grow = .20 * sm(.35, .6, u) * out; w.glow = .7 * out; w.tip = .22 * out; w.y = .16 * sm(0, .2, u) * out; }
      else if (m === 'yes') { const q = Math.sin(u / T * TAU) ** 2; w.y = -.13 * q; w.sq = -.34 * q; }
      else if (m === 'no') { const q = Math.sin(u * TAU * 2.2) * (1 - u / T); w.x = q * .15; w.tip = Math.abs(q) * .22; }
      else if (m === 'sad') { const k = sm(0, .7, u) * out; o.y = -.42 * k; w.sq = -.24 * k; w.glow = -.10 * k; w.tip = .16 * k; }
      else if (m === 'mad') { const k = sm(0, .10, u) * sm(T, .5, u); w.spike = .85 * k; w.grow = .10 * k; w.tip = .25 * k; w.glow = 1.1 * k; o.set(X * .35 * k, 0, Z * .35 * k); w.x = Math.sin(u * 71) * .010 * k; }
      else if (m === 'look') { const k = sm(0, .5, u) * out, b = Math.max(0, Math.sin((u - .5) * 6.6)) * sm(.5, .7, u) * out; o.set((p.x + X * (1.15 + b * .22) - base.x) * k, (p.y + 1.72 - base.y) * k, (p.z + Z * (1.15 + b * .22) - base.z) * k); w.tip = (.35 + .75 * b) * k; w.glow = .5 * b; }
      else if (m === 'loop') { const a = TAU * sm(0, .75, u), v = Math.hypot(me.v.x, me.v.z) || 1; w.z = 0; o.set(me.v.x / v * Math.sin(a) * .5, (1 - Math.cos(a)) * .42, me.v.z / v * Math.sin(a) * .5); w.sq = .2 * Math.sin(a); } }
    if (this.word > 0) { this.word -= dt; const s = this.seed * 6.1, b = Math.max(0, Math.sin(s * 3.1) * .6 + Math.sin(s * 1.7 + 1) * .4) * Math.min(1, this.word * 5); w.grow += .13 * b; w.glow += .8 * b; w.sq += .10 * Math.sin(s * 2.3) * Math.min(1, this.word * 5); w.y += .02 * b; }
    const c = this.ch; for (const n of ['x', 'y', 'z', 'grow', 'glow', 'spike', 'tip'] as const) ease(c[n], w[n], m === 'fear' || m === 'mad' ? .025 : .05, dt); spring(c.sq, w.sq, 21, .42, dt); /* he is soft: every squeeze swings back */
  }
  /** who flies with the hero never flies across him */ aside = new Aside();
  /** fp: 0 third person … 1 first person. He pours into the suit for first person and comes back out. */
  update(dt: number, me: Player, p: THREE.Vector3, cam: THREE.PerspectiveCamera, fp: number, clock: number) {
    const S = this.aside, turn = S.look(dt, cam, p), c = S.right.x, s = -S.right.z, inside = this.hold ? this.pour : me.fp || this.away || me.state === 'glide' || me.state === 'board' || me.state === 'roll' || !!me.spinRate, R = this.root.position;
    this.k += ((inside ? 0 : 1) - this.k) * Math.min(1, (inside ? 16 : 6) * dt); this.root.visible = this.k > .03 && fp < .7; if (!this.root.visible) { /* he comes out behind the shoulder, not through the picture of the hero */ S.place(turn, .60, .42, R.set(p.x, p.y + 1.35, p.z)); this.v.set(me.v.x, me.v.y, me.v.z); return; }
    // floats beside his shoulder in the picture, away from the crosshair, never nearer to the camera than he is, and wanders a little when nothing happens. Kicks and flips get more room
    const calm = Math.max(0, 1 - me.speed / 4), pull = Math.max(0, (me.v.x * S.right.x + me.v.z * S.right.z) * Math.sign(turn)) * .055 + Math.abs(this.v.x * c - this.v.z * s) * .015; this.room += ((me.kick && me.kick !== 'stomp' ? .55 : me.state === 'air' ? .12 : 0) - this.room) * Math.min(1, 9 * dt); const wide = 1.02 + Math.min(.55, pull) + this.room + this.shy * 1.35 + .14 * Math.sin(clock * .7) * calm, deep = .16 + .26 * (1 + Math.sin(clock * .43)) * calm, y = (me.stance === 'stand' ? 1.62 : 1.05) + this.shy * -.15 + .13 * Math.sin(clock * 1.3);
    this.to.set(0, 0, 0); S.place(turn, wide, deep, this.to).multiplyScalar(this.k); this.to.set(p.x + this.to.x, p.y + 1.15 + (y - 1.15) * this.k, p.z + this.to.z); this.to.y = Math.max(this.to.y, surface(this.to.x, this.to.z) + .5, me.under ? -1e9 : waterAt(this.to.x, this.to.z) + .45);
    if (this.hold) this.to.copy(this.hold); const add = V(); this.act(dt, p, me, add); if (!this.hold) this.to.add(add); this.to.y = Math.max(this.to.y, surface(this.to.x, this.to.z) + .35);
    if (R.distanceTo(this.to) > 9) { R.copy(this.to); this.v.set(0, 0, 0); }
    const h = Math.min(dt, 1 / 30), st = inside ? 420 : 58, dm = inside ? 40 : 10.5; this.dir.copy(this.to).sub(R).multiplyScalar(st * h); const mv = V().set(me.v.x, me.v.y * .8, me.v.z).multiplyScalar(this.hold ? 0 : .9); this.v.add(this.dir).sub(mv).multiplyScalar(Math.exp(-dm * h)).add(mv); R.addScaledVector(this.v, h); if (!this.hold && !inside) S.push(dt, R, this.v, .92 * this.k + this.room * .5);
    const sp = this.v.length(), wild = Math.min(1, sp * .10 + stir.value * .5 + .12); this.wild.value += (wild - this.wild.value) * Math.min(1, 5 * dt); this.flow.value += dt * (.9 + this.wild.value * 1.6); this.seed += dt;
    // pulls long when it flies, wobbles back round
    this.stretch += (Math.min(.75, sp * .055) - this.stretch) * Math.min(1, 9 * dt); if (sp > .4) { this.q.setFromUnitVectors(V().set(0, 0, 1), this.dir.copy(this.v).normalize()); this.body.quaternion.slerp(this.q, Math.min(1, 8 * dt)); }
    const C = this.ch; this.all.position.set(C.x[0] * c + C.z[0] * s, C.y[0], -C.x[0] * s + C.z[0] * c); this.iq.copy(this.body.quaternion).invert(); this.axis.value.set(0, 1, 0).applyQuaternion(this.iq); this.squash.value = Math.max(-.5, Math.min(.9, C.sq[0])); this.spike.value = Math.max(0, C.spike[0]); this.glow.value = C.glow[0]; this.reach.value = Math.max(0, C.tip[0]); if (this.mood === 'sad') this.dir.set(0, -1, 0); else { this.dir.copy(this.at).sub(R); if (this.dir.lengthSq() < .04) this.dir.set(0, 1, 0); } this.tip.value.copy(this.dir.normalize()).applyQuaternion(this.iq);
    const a = .34 * (1 - this.shy * .55) * (.35 + .65 * this.k) * (1 + C.grow[0]), w = 1 / Math.sqrt(1 + this.stretch), pulse = 1 + .05 * Math.sin(this.seed * 2.6); this.body.scale.set(a * w * pulse, a * w / pulse, a * (1 + this.stretch));
    for (const b of this.bits) { const t = this.seed, r = b.r * this.k; b.m.position.set(Math.sin(t * b.w.x + b.a.x) * r, Math.sin(t * b.w.y + b.a.y) * r * .9, Math.sin(t * b.w.z + b.a.z) * r).multiplyScalar(1 / (1 + this.stretch * .4)); b.m.rotation.set(t * b.w.x + b.a.x, t * b.w.y + b.a.y, t * .3); b.m.scale.setScalar(Math.max(.01, this.k * 1.25 * (1 - this.shy * .55))); } this.gears.update();
    // drops leave the blob, circle once and melt back in
    this.drops.forEach((d, i) => { const u = (this.seed * (.21 + i * .035) + i * .27) % 1, out = Math.sin(u * Math.PI), g = this.seed * .8 + i * 1.9; d.position.set(Math.cos(g) * (.22 + .34 * out), Math.sin(g * .7 + i) * .30 * out, Math.sin(g) * (.22 + .34 * out)).multiplyScalar(1 - this.shy * .55).addScaledVector(this.v, -.028 * out); d.scale.setScalar((.030 + i * .010) * this.k * Math.min(1, out * 3)); });
  }
}
