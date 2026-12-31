import * as THREE from 'three/webgpu';
import { Lamp } from './lamps';
import * as TSL from 'three/tsl';
import type { Player } from '../sim/player';
import { waterAt } from '../sim/terrain'; import { pale } from './sun';
const { Fn, vec2, vec3, vec4, float, attribute, positionLocal, positionWorld, normalView, mx_noise_float, mx_noise_vec3, smoothstep, uniform, dot, positionViewDirection, pow, max, mix, abs, fract, sin, time, uv, step, texture, varying, normalLocal } = TSL as any;
const V = () => new THREE.Vector3(), N = 72, COLS = 9, FR = 26, FC = 9, AIR = .95;
/** Nuvok as a board: liquid metal around a dark core with real machine parts. It skims over the water and leaves a wake. */
export class Board {
  root = new THREE.Group(); private hull = new THREE.Group(); private k = 0; private vk = 0; private form = uniform(0); private rush = uniform(0); private cutU = uniform(0); private wake: THREE.Mesh; private pos: THREE.BufferAttribute; private inf: THREE.BufferAttribute; private pts: { x: number; y: number; z: number; rx: number; rz: number; born: number; s: number; d: number; l: number; r: number }[] = []; private fans: { m: THREE.Mesh; a: THREE.BufferAttribute; i: THREE.BufferAttribute; s: number }[] = []; private clock = 0; private roll = 0; private nose = 0; private rings: THREE.Mesh[] = []; private light: Lamp;
  constructor(scene: THREE.Scene, rock: THREE.Texture, fine: boolean) {
    /* one even noise 0..1 out of the photographed stone */ const nz = (c: any) => smoothstep(.07, .27, texture(rock, c).g);
    const skin = this.skin(), core = this.core(), M = (c: number, m: number, r: number, e = 0) => { const x = new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r }); if (e) { x.emissive.set(c); x.emissiveIntensity = e; } return x; }, glow = M(0x58e6ff, 0, .5, 3.4), steel = M(0xaebbc6, 1, .3), amber = M(0xffa030, 0, .5, 2.6), brass = M(0xe0a040, 1, .3);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; this.hull.add(o); return o; };
    add(this.shell(fine ? 64 : 34, fine ? 28 : 16, 1, 1, 0), skin); add(this.shell(fine ? 48 : 26, fine ? 20 : 12, .86, .60, .024), core);
    // two foot plates, a spine of light and two humming rings in the tail
    for (const z of [-.40, .42]) { add(new THREE.CylinderGeometry(.150, .165, .018, 6).rotateY(Math.PI / 6), steel, 0, .062, z).scale.set(1, 1, .85); add(new THREE.TorusGeometry(.132, .007, 6, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6), glow, 0, .073, z).scale.set(1, 1, .85); }
    add(new THREE.BoxGeometry(.020, .010, .46), glow, 0, .066, .01); for (const s of [-1, 1]) { add(new THREE.BoxGeometry(.012, .010, .30), amber, s * .07, .064, -.78).rotation.y = s * .16;
      const r = add(new THREE.TorusGeometry(.085, .017, 8, 20), brass, s * .13, .02, 1.06); this.rings.push(r); add(new THREE.TorusGeometry(.060, .010, 8, 20), glow, s * .13, .02, 1.075); add(new THREE.ConeGeometry(.05, .30, 5).rotateX(Math.PI).scale(.35, 1, 1.5), skin, s * .17, -.16, .82); }
    this.light = new Lamp(new THREE.Color(.25, .75, 1), 6, 1.6, this.hull); this.light.position.set(0, -.12, .5); this.root.add(this.hull); this.root.visible = false; scene.add(this.root);
    // the wake: a strip that lies on the water and widens with age
    const g = new THREE.BufferGeometry(), I: number[] = [], U: number[] = []; for (let i = 0; i < N; i++) for (let j = 0; j < COLS; j++) { U.push(j / (COLS - 1) * 2 - 1, i / (N - 1)); if (i < N - 1 && j < COLS - 1) { const o = i * COLS + j; I.push(o, o + 1, o + COLS, o + 1, o + COLS + 1, o + COLS); } }
    g.setAttribute('position', this.pos = new THREE.BufferAttribute(new Float32Array(N * COLS * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('info', this.inf = new THREE.BufferAttribute(new Float32Array(N * COLS * 2), 2).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.colorNode = Fn(() => {
      const q = varying(attribute('info', 'vec2'), 'wkI') as any, age = q.x, pw = q.y, u = abs(uv().x), p = positionWorld.xz, n = nz(p.mul(.31)).mul(.55).add(nz(p.mul(.93).add(vec2(.3, .7))).mul(.45)), f = float(1).sub(age);
      // two crests run outwards, between them the water still boils
      const crest = smoothstep(.62, .84, u).mul(smoothstep(1, .90, u)), boil = smoothstep(.75, .0, u).mul(smoothstep(.85, .1, age)), fresh = smoothstep(.16, 0, age).mul(smoothstep(1, .6, u));
      const a = (() => { const e = float(1).sub(crest.mul(.62).mul(f).add(boil.mul(.40).mul(f)).add(fresh.mul(.42))); return max(smoothstep(e, e.add(.34), n), smoothstep(e.sub(.40), e.add(.2), n).mul(.30)); })().mul(smoothstep(1, .86, u)); return vec4(mix(vec3(.55, .80, .84), vec3(.96, 1.0, 1.0), a), a.mul(f).mul(pw).mul(.80)); })();
    this.wake = new THREE.Mesh(g, m); this.wake.frustumCulled = false; this.wake.visible = false; this.wake.renderOrder = 4; scene.add(this.wake);
    // two sheets of spray, thrown out by the rails: every row flies on its own arc and tears into drops
    const fm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }); fm.colorNode = Fn(() => {
      const q = varying(attribute('info', 'vec3'), 'fnI') as any, age = q.x, pw = q.y, u = uv().x, c = vec2(q.z.mul(.46).add(u.mul(.26)), u.mul(.62).sub(age.mul(.55))), n = nz(c).mul(.5).add(nz(c.mul(vec2(3.7, 2.3)).add(.37)).mul(.3)), dots = nz(c.mul(vec2(9, 7)));
      const hole = age.mul(.55).add(u.mul(.34)).add(.20), b = n.add(dots.mul(.24)), a = max(smoothstep(hole, hole.add(.34), b), smoothstep(hole.sub(.42), hole.add(.3), b).mul(.42)); return vec4(mix(vec3(.52, .74, .82), vec3(1.12, 1.12, 1.1), smoothstep(.1, 1.1, a.mul(.7).add(b.mul(.45)))).mul(pale), a.mul(smoothstep(1, .55, age)).mul(smoothstep(1, .82, u)).mul(pw).mul(.92)); })();
    for (const s of [1, -1]) { const h = new THREE.BufferGeometry(), J: number[] = [], W: number[] = []; for (let i = 0; i < FR; i++) for (let j = 0; j < FC; j++) { W.push(j / (FC - 1), i / (FR - 1)); if (i < FR - 1 && j < FC - 1) { const o = i * FC + j; J.push(o, o + 1, o + FC, o + 1, o + FC + 1, o + FC); } } const at = new THREE.BufferAttribute(new Float32Array(FR * FC * 3), 3).setUsage(THREE.DynamicDrawUsage), ia = new THREE.BufferAttribute(new Float32Array(FR * FC * 3), 3).setUsage(THREE.DynamicDrawUsage); h.setAttribute('position', at); h.setAttribute('info', ia); h.setAttribute('uv', new THREE.Float32BufferAttribute(W, 2)); h.setIndex(J); const x = new THREE.Mesh(h, fm); x.frustumCulled = false; x.visible = false; x.renderOrder = 5; scene.add(x); this.fans.push({ m: x, a: at, i: ia, s }); }
    void fract; void normalLocal; void vec4;
  }
  /** closed body: pointed nose that bends up, wide middle, split tail */
  private shell(L: number, C: number, len: number, wide: number, up: number) {
    const P: number[] = [], U: number[] = [], I: number[] = []; for (let i = 0; i <= L; i++) for (let j = 0; j <= C; j++) {
      const f = i / L, a = j / C * Math.PI * 2, z = (-1.38 + 2.50 * f) * len, w = .345 * wide * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(f, .72) * .90 + .0)), .62) * (f > .9 ? 1 - (f - .9) * 3.2 : 1), t = .052 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(.995, f * .97 + .015))), .5) * (up ? .75 : 1);
      const c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.pow(Math.abs(c), .8) * w, rise = .34 * Math.pow(Math.max(0, .34 - f) / .34, 2.1) + .05 * Math.pow(Math.max(0, f - .85) / .15, 2), cup = .10 * (x / .345) ** 2 * (1 - wide * .2); P.push(x, Math.sign(s) * Math.pow(Math.abs(s), .75) * t + rise * len + up + cup * (s > 0 ? 1 : .5) * .5, z); U.push(j / C, f);
      if (i < L && j < C) { const o = i * (C + 1) + j; I.push(o, o + 1, o + C + 1, o + 1, o + C + 2, o + C + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  /** he pours out of a drop into the board, waves run through him while he hardens */
  private pour() { return Fn(() => { const p = positionLocal, o = this.form, soft = float(1).sub(o).max(0), ball = p.mul(vec3(1.2, 3.2, .28)), q = mix(ball, p, smoothstep(0, 1, o)); return q.add(mx_noise_vec3(p.mul(2.6).add(vec3(0, time.mul(2.2), time.mul(3)))).mul(soft.mul(.30).add(.004))); })(); }
  private skin() {
    const m = new THREE.MeshStandardNodeMaterial(), t = time; m.positionNode = this.pour(); const P = positionLocal, rim = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2), flow = mx_noise_float(vec3(P.x.mul(5), P.y.mul(6), P.z.mul(2.2).sub(t.mul(this.rush.mul(4).add(1.2))))), vein = smoothstep(.09, 0, abs(flow.sub(.10)));
    m.normalNode = normalView.add(mx_noise_vec3(vec3(P.x.mul(7), P.y.mul(7), P.z.mul(4).sub(t.mul(3)))).mul(.10)).normalize(); m.metalnessNode = float(.96); m.roughnessNode = float(.13); m.colorNode = mix(mix(vec3(.02, .13, .55), vec3(.12, .44, .98), smoothstep(-.4, .5, flow)), vec3(.55, .85, 1), rim.mul(.5));
    const edge = smoothstep(.055, .0, abs(uv().x.sub(.5).abs().sub(.5))).add(smoothstep(.03, 0, abs(uv().x.sub(.5)))); m.emissiveNode = vec3(.02, .15, .42).mul(rim.mul(1.2).add(.08)).add(vec3(.05, .5, 1.1).mul(vein.mul(.35))).add(vec3(.3, 1.8, 3.0).mul(edge).mul(this.rush.mul(.7).add(.35))); return m;
  }
  private core() {
    const m = new THREE.MeshStandardNodeMaterial(); m.positionNode = this.pour(); const z = positionLocal.z, seam = smoothstep(.012, .004, abs(fract(z.mul(3.1)).sub(.5)).mul(.32)), run = pow(sin(z.mul(5).sub(time.mul(7))).mul(.5).add(.5), 5); m.metalnessNode = float(.8); m.roughnessNode = mix(float(.36), float(.7), seam); m.colorNode = mix(vec3(.050, .058, .072), vec3(.012, .014, .018), seam);
    m.emissiveNode = vec3(.25, 1.7, 2.9).mul(seam).mul(step(.05, abs(positionLocal.x))).mul(run.mul(1.1).add(.18)); return m;
  }
  update(dt: number, me: Player, p: THREE.Vector3, /** the hand of the rider tilts it */ tweak = 0) {
    const on = me.state === 'board'; this.clock += dt; this.vk += (((on ? 1 : 0) - this.k) * 170 - this.vk * (on ? 17 : 24)) * dt; this.k = Math.max(0, Math.min(1.1, this.k + this.vk * dt)); this.form.value = Math.min(1, this.k); this.root.visible = this.k > .04; const s = me.speed;
    if (this.root.visible) {
      const water = waterAt(p.x, p.z), up = Math.max(0, Math.min(1, (p.y - water - .3) * .5)); this.roll += (-me.carve * .62 - this.roll) * Math.min(1, 10 * dt); const no = me.aloft ? Math.max(-.35, Math.min(.5, me.v.y * .05)) : .10 - Math.min(.05, s * .002) + me.load * .13; this.nose += (no - this.nose) * Math.min(1, 9 * dt);
      if (on) { this.root.position.set(p.x, p.y - .075, p.z); this.root.rotation.set(this.nose, me.heading + Math.PI + me.trick, this.roll + tweak, 'YXZ'); } else this.root.position.y += dt * 3; this.root.scale.setScalar(Math.min(1, .25 + this.k * .75)); this.rush.value += (Math.min(1, s / 34) + (me.dashT > 0 ? 1.4 : 0) - this.rush.value) * Math.min(1, 6 * dt); this.cutU.value = me.carve; this.rings.forEach((r, i) => { r.rotation.z += dt * (3 + s * .5) * (i ? -1 : 1); }); this.light.intensity = 5 * this.k * (.5 + this.rush.value) * (1 - up);
      if (on && !me.aloft) {
        const fx0 = Math.sin(me.heading), fz0 = Math.cos(me.heading), rx = fz0, rz = -fx0, spray = (q: number) => Math.min(1, s / 30) * (.24 + Math.random() * .06) + Math.max(0, -me.carve * q) * Math.min(1, s / 14) * (.85 + Math.random() * .15), tail = { x: p.x - fx0 * .95, y: water + .02, z: p.z - fz0 * .95 }; const a = this.pts[0]; if (!a || Math.hypot(a.x - tail.x, a.z - tail.z) > .55 + s * .016) this.pts.unshift({ ...tail, rx, rz, born: this.clock, s, d: (a?.d ?? 0) + (a ? Math.hypot(a.x - tail.x, a.z - tail.z) : 0), l: spray(1), r: spray(-1) });
      }
    }
    // the strip ages by itself, also when he is already gone
    while (this.pts.length && (this.clock - this.pts[this.pts.length - 1].born > 3.6 || this.pts.length > N - 1)) this.pts.pop(); this.wake.visible = this.pts.length > 1; if (!this.wake.visible) { for (const F of this.fans) F.m.visible = false; return; } const live = on && !me.aloft; let L = this.pts.length;
    for (let i = 0; i < N; i++) { const head = live && i === 0, q = this.pts[Math.min(L - 1, live ? Math.max(0, i - 1) : i)], fx0 = Math.sin(me.heading), fz0 = Math.cos(me.heading), age = head ? 0 : Math.min(1, (this.clock - q.born) / 3.6), w = head ? .16 : .20 + Math.pow(age * 3.6, .8) * (.8 + q.s * .055), x = head ? p.x - fx0 * .5 : q.x, z = head ? p.z - fz0 * .5 : q.z, rx = head ? fz0 : q.rx, rz = head ? -fx0 : q.rz, last = i >= L - 1 || !live && i === 0, pw = Math.min(1, Math.max(0, q.s - 3) / 12) * (last ? 0 : 1);
      for (let j = 0; j < COLS; j++) { const u = j / (COLS - 1) * 2 - 1, o = i * COLS + j; this.pos.setXYZ(o, x + rx * u * w, q.y + Math.abs(u) ** 6 * .05 * (1 - age), z + rz * u * w); this.inf.setXY(o, age, pw); } } this.pos.needsUpdate = this.inf.needsUpdate = true;
    const fx0 = Math.sin(me.heading), fz0 = Math.cos(me.heading), hd = live ? { x: p.x - fx0 * .35, y: this.pts[0].y, z: p.z - fz0 * .35, rx: fz0, rz: -fx0, born: this.clock, s: me.speed, d: this.pts[0].d + Math.hypot(p.x - fx0 * .35 - this.pts[0].x, p.z - fz0 * .35 - this.pts[0].z), l: this.pts[0].l, r: this.pts[0].r } : this.pts[0];
    for (const F of this.fans) { let any = false; for (let i = 0; i < FR; i++) { const q = i ? this.pts[Math.min(L - 1, i - 1)] : hd, t = Math.min(AIR, this.clock - q.born), c = F.s > 0 ? q.l : q.r, dx = q.rz * -1, dz = q.rx, last = i >= L; if (t < AIR && c > .06) any = true;
      for (let j = 0; j < FC; j++) { const u = j / (FC - 1), o = i * FC + j, out = .18 + (.4 + 7.2 * u) * (.30 + c * .70) * t, y = Math.max(0, (.5 + 10.5 * u ** .9) * c ** .8 * t - 7.4 * t * t) + u * .10 * c; F.a.setXYZ(o, q.x + q.rx * F.s * out + dx * q.s * .42 * t, q.y + y, q.z + q.rz * F.s * out + dz * q.s * .42 * t); F.i.setXYZ(o, t / AIR, last ? 0 : Math.min(1, c * 1.5), q.d); } } F.m.visible = any; F.a.needsUpdate = F.i.needsUpdate = true; }
  }
}
void vec2;
