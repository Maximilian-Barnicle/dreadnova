import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Player } from '../sim/player';
import { surface, waterAt } from '../sim/terrain';
import { stir } from './suit';
const { Fn, vec3, float, positionGeometry, normalView, mx_noise_float, mx_noise_vec3, smoothstep, uniform, dot, positionViewDirection, pow, max, mix, varying, cross, normalize, abs, transformNormalToView } = TSL as any;
const V = () => new THREE.Vector3();
/** The tech buddy outside the suit: a floating blob of blue liquid metal that never keeps its shape. No face, no limbs. Real pieces of technology drift inside. */
export class Buddy {
  /** a place to be instead of the hero's shoulder, for scenes */ hold: THREE.Vector3 | null = null; /** 1 = he is pouring into the suit */ pour = false; metal!: THREE.Material;
  root = new THREE.Group(); private body: THREE.Mesh; private drops: THREE.Mesh[] = []; private bits: { m: THREE.Mesh; a: THREE.Vector3; w: THREE.Vector3; r: number }[] = [];
  private v = V(); private flow = uniform(0); private wild = uniform(.2); private seed = 0; private k = 1; private stretch = 0; private q = new THREE.Quaternion(); private to = V(); private dir = V();
  /** 0..1: in a fight he makes himself small and stays out of the view */
  shy = 0; /** he is the shield right now */ away = false;
  constructor(scene: THREE.Scene, detail: number) {
    const mat = this.metal = this.liquid(); this.body = new THREE.Mesh(new THREE.IcosahedronGeometry(1, detail), mat); this.body.scale.setScalar(.34); this.body.castShadow = true; this.body.frustumCulled = false; this.body.renderOrder = 4; this.root.add(this.body);
    const small = new THREE.IcosahedronGeometry(1, 5); for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(small, mat); d.renderOrder = 4; d.frustumCulled = false; this.drops.push(d); this.root.add(d); }
    // the pieces: gears, rings, boards, nuts and coils, big enough to read as machine parts
    const gear = (r: number, n: number) => { const s = new THREE.Shape(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * Math.PI * 2, q = (i & 3) < 2 ? r : r * .78; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(q, 0); } const h = new THREE.Path(); h.absarc(0, 0, r * .38, 0, Math.PI * 2, true); s.holes.push(h); const g = new THREE.ExtrudeGeometry(s, { depth: r * .3, bevelEnabled: false, curveSegments: 10 }); g.center(); return g; };
    const M = (c: number, metalness: number, roughness: number, e = 0) => { const m = new THREE.MeshStandardMaterial({ color: c, metalness, roughness }); if (e) { m.emissive.set(c); m.emissiveIntensity = e; } return m; }, steel = M(0xc9d3dc, 1, .28), brass = M(0xe0a040, 1, .3), dark = M(0x10202e, .6, .4), cyan = M(0x58e6ff, 0, .5, 3.2), amber = M(0xffa030, 0, .5, 2.6);
    const L: [THREE.BufferGeometry, THREE.Material][] = [[gear(.085, 9), brass], [gear(.058, 7), steel], [new THREE.TorusGeometry(.062, .012, 8, 22), cyan], [new THREE.BoxGeometry(.095, .068, .012), dark], [new THREE.CylinderGeometry(.036, .036, .034, 6), steel], [new THREE.OctahedronGeometry(.036), cyan], [new THREE.CapsuleGeometry(.016, .062, 4, 10), amber], [gear(.044, 6), brass], [new THREE.TorusGeometry(.040, .014, 6, 6), steel], [new THREE.BoxGeometry(.03, .03, .03), amber]];
    L.forEach(([g, m], i) => { const b = new THREE.Mesh(g, m); if (i === 3) { for (const [x, y, c] of [[-.024, .012, cyan], [.02, -.012, amber], [.018, .018, steel]] as const) { const s = new THREE.Mesh(new THREE.BoxGeometry(.022, .014, .018), c); s.position.set(x, y, 0); b.add(s); } } this.root.add(b); this.bits.push({ m: b, a: V().set(i * 2.4, i * 1.7 + 1, i * 3.1), w: V().set(.31 + i % 3 * .11, .43 + i % 4 * .07, .37 + i % 5 * .06), r: i < 3 ? .075 : .15 }); });
    for (const b of this.bits) b.m.traverse(o => { o.renderOrder = 2; });
    scene.add(this.root);
  }
  private liquid() {
    const t = this.flow, w = this.wild, bump = Fn(([d]: any) => { const n = mx_noise_float(d.mul(1.15).add(vec3(0, t.mul(.55), t.mul(.2)))).mul(.42).add(mx_noise_float(d.mul(2.3).sub(vec3(t.mul(.7), 0, t.mul(.45)))).mul(w.mul(.12).add(.13))); return d.mul(n.add(1)); });
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, metalness: 1 }), d = normalize(positionGeometry); m.positionNode = bump(d);
    const N = varying(Fn(() => { const a = normalize(cross(d, mix(vec3(0, 1, 0), vec3(1, 0, 0), smoothstep(.8, .9, abs(d.y))))), b = cross(d, a), e = .06, p = bump(d); return normalize(cross(bump(normalize(d.add(a.mul(e)))).sub(p), bump(normalize(d.add(b.mul(e)))).sub(p))); })());
    const O = (Fn(() => { const s = dot(N, d); return N.mul(s.sign()); })()), rip = mx_noise_vec3(positionGeometry.mul(4.5).add(vec3(t, t.mul(-.6), 0))).mul(w.mul(.12).add(.05));
    m.normalNode = transformNormalToView(O).add(rip).normalize(); m.roughnessNode = float(.10);
    const rim = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2);
    m.colorNode = Fn(() => { const s = smoothstep(-.4, .5, mx_noise_float(positionGeometry.mul(2.2).add(t.mul(.4)))); return mix(mix(vec3(.03, .17, .62), vec3(.16, .50, 1), s), vec3(.55, .85, 1), rim.mul(.55)); })();
    m.emissiveNode = vec3(.02, .16, .42).mul(rim.mul(1.4).add(.12)); m.opacityNode = mix(float(.66), float(1), smoothstep(.05, .5, rim)); return m;
  }
  /** fp: 0 third person … 1 first person. He pours into the suit for first person and comes back out. */
  update(dt: number, me: Player, p: THREE.Vector3, yaw: number, fp: number, clock: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw), inside = this.hold ? this.pour : me.fp || this.away || me.state === 'glide' || me.state === 'board' || me.state === 'roll' || !!me.spinRate, R = this.root.position;
    this.k += ((inside ? 0 : 1) - this.k) * Math.min(1, (inside ? 16 : 6) * dt); this.root.visible = this.k > .03 && fp < .7; if (!this.root.visible) { R.set(p.x, p.y + 1.2, p.z); this.v.set(0, 0, 0); return; }
    // floats beside the left shoulder, away from the crosshair, and wanders a little when nothing happens
    const calm = Math.max(0, 1 - me.speed / 4), sx = -.98 - this.shy * 1.35 - .16 * Math.sin(clock * .7) * calm, sz = .10 + .42 * Math.sin(clock * .43) * calm, y = (me.stance === 'stand' ? 1.62 : 1.05) + this.shy * -.15 + .13 * Math.sin(clock * 1.3);
    this.to.set(p.x + (c * sx + s * sz) * this.k, p.y + 1.15 + (y - 1.15) * this.k, p.z + (-s * sx + c * sz) * this.k); this.to.y = Math.max(this.to.y, surface(this.to.x, this.to.z) + .5, me.under ? -1e9 : waterAt(this.to.x, this.to.z) + .45);
    if (this.hold) this.to.copy(this.hold);
    if (R.distanceTo(this.to) > 9) { R.copy(this.to); this.v.set(0, 0, 0); }
    const h = Math.min(dt, 1 / 30), st = inside ? 420 : 58, dm = inside ? 40 : 10.5; this.dir.copy(this.to).sub(R).multiplyScalar(st * h); const mv = V().set(me.v.x, me.v.y * .8, me.v.z).multiplyScalar(this.hold ? 0 : .9); this.v.add(this.dir).sub(mv).multiplyScalar(Math.exp(-dm * h)).add(mv); R.addScaledVector(this.v, h);
    const sp = this.v.length(), wild = Math.min(1, sp * .10 + stir.value * .5 + .12); this.wild.value += (wild - this.wild.value) * Math.min(1, 5 * dt); this.flow.value += dt * (.9 + this.wild.value * 1.6); this.seed += dt;
    // pulls long when it flies, wobbles back round
    this.stretch += (Math.min(.75, sp * .055) - this.stretch) * Math.min(1, 9 * dt); if (sp > .4) { this.q.setFromUnitVectors(V().set(0, 0, 1), this.dir.copy(this.v).normalize()); this.body.quaternion.slerp(this.q, Math.min(1, 8 * dt)); }
    const a = .34 * (1 - this.shy * .55) * (.35 + .65 * this.k), w = 1 / Math.sqrt(1 + this.stretch), pulse = 1 + .05 * Math.sin(this.seed * 2.6); this.body.scale.set(a * w * pulse, a * w / pulse, a * (1 + this.stretch));
    for (const b of this.bits) { const t = this.seed, r = b.r * this.k; b.m.position.set(Math.sin(t * b.w.x + b.a.x) * r, Math.sin(t * b.w.y + b.a.y) * r * .9, Math.sin(t * b.w.z + b.a.z) * r).multiplyScalar(1 / (1 + this.stretch * .4)); b.m.rotation.set(t * b.w.x + b.a.x, t * b.w.y + b.a.y, t * .3); b.m.scale.setScalar(Math.max(.01, this.k * 1.25 * (1 - this.shy * .55))); }
    // drops leave the blob, circle once and melt back in
    this.drops.forEach((d, i) => { const u = (this.seed * (.21 + i * .035) + i * .27) % 1, out = Math.sin(u * Math.PI), g = this.seed * .8 + i * 1.9; d.position.set(Math.cos(g) * (.22 + .34 * out), Math.sin(g * .7 + i) * .30 * out, Math.sin(g) * (.22 + .34 * out)).multiplyScalar(1 - this.shy * .55).addScaledVector(this.v, -.028 * out); d.scale.setScalar((.030 + i * .010) * this.k * Math.min(1, out * 3)); });
  }
}
