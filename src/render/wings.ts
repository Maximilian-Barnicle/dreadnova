import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Player } from '../sim/player';
const { Fn, vec2, vec3, float, attribute, positionLocal, normalView, mx_noise_float, mx_noise_vec3, smoothstep, uniform, dot, positionViewDirection, pow, max, mix, abs, fract, sin, time, uv , step } = TSL as any;
const V = () => new THREE.Vector3(), TAIL = 34;
/** Nuvok as a pair of wings: a skin of liquid metal, held by dark ribs with light in them. */
export class Wings {
  group = new THREE.Group(); private open = uniform(0); private rush = uniform(0); private flap = uniform(0); private k = 0; private vk = 0; private ribbon: { p: THREE.Vector3[]; m: THREE.Mesh; a: THREE.BufferAttribute; f: THREE.BufferAttribute }[] = []; private tips = [V(), V()]; private skins: THREE.Mesh[] = [];
  constructor(scene: THREE.Scene, parent: THREE.Object3D) {
    parent.add(this.group); const skin = this.skin(), bone = this.bone();
    for (const s of [1, -1]) {
      const g = this.sheet(s), m = new THREE.Mesh(g, skin); m.castShadow = true; m.frustumCulled = false; this.group.add(m); this.skins.push(m); const b = new THREE.Mesh(this.ribs(s), bone); b.castShadow = true; b.frustumCulled = false; this.group.add(b);
      const rg = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(new Float32Array(TAIL * 6), 3).setUsage(THREE.DynamicDrawUsage), f = new THREE.BufferAttribute(new Float32Array(TAIL * 2), 1).setUsage(THREE.DynamicDrawUsage), I: number[] = []; for (let i = 0; i < TAIL - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); rg.setAttribute('position', a); rg.setAttribute('fade', f); rg.setIndex(I);
      const rm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }); rm.colorNode = vec3(.35, .95, 1.5); rm.opacityNode = attribute('fade', 'float'); const r = new THREE.Mesh(rg, rm); r.frustumCulled = false; r.visible = false; r.renderOrder = 6; scene.add(r); this.ribbon.push({ p: Array.from({ length: TAIL }, V), m: r, a, f });
    }
    this.group.visible = false;
  }
  /** a place on the wing: u from the shoulder to the tip, v from the front to the back edge */
  private at(u: number, v: number, s: number, o = V()) {
    const front = -.50 - .30 * Math.sin(Math.PI * Math.min(1, u * 1.25)) + 1.15 * u ** 2.4, c = (1.18 - .42 * u) * (1 - u ** 5) + .03, hook = .15 * Math.abs(Math.sin(u * Math.PI * 4)) ** .7 * (1 - u * .4), z = front + v * (c - hook * v * v);
    return o.set(s * (.13 + 2.95 * u), .10 + .30 * Math.sin(u * 1.9) - .22 * u * u + .13 * Math.sin(Math.PI * Math.min(1, v * 1.2)) * (1 - u * .7) - .05 * v, z);
  }
  private sheet(s: number) {
    const W = 48, H = 12, P: number[] = [], U: number[] = [], I: number[] = [], p = V(); for (let i = 0; i <= W; i++) for (let j = 0; j <= H; j++) { this.at(i / W, j / H, s, p); P.push(p.x, p.y, p.z); U.push(i / W, j / H); if (i < W && j < H) { const a = i * (H + 1) + j, b = a + H + 1; s > 0 ? I.push(a, a + 1, b, a + 1, b + 1, b) : I.push(a, b, a + 1, a + 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  /** the front spar and four ribs, as bent six-sided rods */
  private ribs(s: number) {
    const P: number[] = [], U: number[] = [], I: number[] = [], line = (f: (k: number) => [number, number], r0: number, r1: number, n: number, lift: number) => {
      const base = P.length / 3, a = V(), b = V(), t = V(), x = V(), y = V(); for (let i = 0; i <= n; i++) { const k = i / n, [u, v] = f(k), [u2, v2] = f(Math.min(1, k + .02)), [u1, v1] = f(Math.max(0, k - .02)); this.at(u, v, s, a); a.y += lift; t.copy(this.at(u2, v2, s, b)).sub(this.at(u1, v1, s, x)).normalize(); x.set(0, 1, 0).cross(t).normalize(); y.crossVectors(t, x); const r = r0 + (r1 - r0) * k; for (let j = 0; j < 6; j++) { const q = j / 6 * 6.283 + .52; P.push(a.x + (x.x * Math.cos(q) + y.x * Math.sin(q) * .8) * r, a.y + (x.y * Math.cos(q) + y.y * Math.sin(q) * .8) * r, a.z + (x.z * Math.cos(q) + y.z * Math.sin(q) * .8) * r); U.push(u, j / 6); if (i < n) { const c = base + i * 6 + j, d = base + i * 6 + (j + 1) % 6; I.push(c, d, c + 6, d, d + 6, c + 6); } } } };
    line(k => [k * .985, .03], .062, .014, 34, .005); for (const q of [.25, .5, .75]) line(k => [q + .03 * k, .04 + .93 * k], .034, .009, 9, .012); line(k => [.02 + .05 * k, .05 + .9 * k], .045, .015, 9, .01);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const flat = g.toNonIndexed(); flat.computeVertexNormals(); return flat;
  }
  /** unfolding runs from the shoulder to the tip; the wind makes the back edge flutter */
  private shape() {
    return Fn(() => { const p = positionLocal, u = uv().x, o = this.open, k = smoothstep(u.mul(.62), u.mul(.62).add(.38), o).toVar(), d = abs(p.x), back = smoothstep(-.2, .9, p.z);
      const y = p.y.add(this.flap.mul(d).mul(d).mul(.10)).add(sin(time.mul(23).add(u.mul(15))).mul(this.rush.mul(.018).add(.004)).mul(back).mul(u.add(.2))); return vec3(p.x.mul(k.mul(.92).add(.08)), mix(float(.10).add(u.mul(.1)), y, k), mix(p.z.mul(.45).add(u.mul(.35)), p.z, k)); })();
  }
  private skin() {
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, side: THREE.DoubleSide }), q = vec2(uv().x.mul(6), uv().y.mul(2.2)), t = time; m.positionNode = this.shape();
    const rim = pow(float(1).sub(max(abs(dot(normalView, positionViewDirection)), 0)), 2), flow = mx_noise_float(vec3(q.x.sub(t.mul(1.1)), q.y.mul(1.3), t.mul(.35))), vein = smoothstep(.10, .0, abs(flow.sub(.12)));
    m.normalNode = normalView.add(mx_noise_vec3(vec3(q.mul(1.7), t.mul(.8)).sub(vec3(t.mul(1.6), 0, 0))).mul(.13)).normalize(); m.metalnessNode = float(.96); m.roughnessNode = float(.14);
    const edge = smoothstep(.90, .985, uv().y), pulse = smoothstep(.86, 1, sin(uv().x.mul(9).sub(t.mul(5))).mul(.5).add(.5));
    m.colorNode = mix(mix(vec3(.02, .13, .55), vec3(.12, .44, .98), smoothstep(-.4, .5, flow)), vec3(.55, .85, 1), rim.mul(.5)); m.emissiveNode = vec3(.02, .15, .42).mul(rim.mul(1.3).add(.10)).add(vec3(.05, .5, 1.1).mul(vein.mul(.30))).add(vec3(.35, 2.0, 3.2).mul(edge.mul(this.rush.mul(.9).add(.45).add(pulse.mul(.6)))));
    m.opacityNode = mix(float(.72), float(.97), smoothstep(.03, .45, rim)).mul(smoothstep(.02, .2, this.open)); return m;
  }
  private bone() {
    const m = new THREE.MeshStandardNodeMaterial(); m.positionNode = this.shape(); m.metalnessNode = float(.85); m.roughnessNode = float(.34); m.colorNode = vec3(.055, .062, .075);
    const seg = step(.18, fract(uv().x.mul(22))), run = pow(sin(uv().x.mul(7).sub(time.mul(6))).mul(.5).add(.5), 6); m.emissiveNode = vec3(.25, 1.7, 2.9).mul(step(.30, uv().y).mul(step(uv().y, .36))).mul(seg).mul(run.mul(1.2).add(.55)); return m;
  }
  update(dt: number, me: Player, fpK: number) {
    const on = me.state === 'glide', to = on ? 1 : 0; this.vk += ((to - this.k) * (on ? 190 : 120) - this.vk * (on ? 19 : 22)) * dt; this.k = Math.max(0, Math.min(1.12, this.k + this.vk * dt)); this.open.value = this.k; this.group.visible = this.k > .03 && fpK < .5; const sp = Math.hypot(me.speed, me.v.y); this.rush.value += (Math.min(1, Math.max(0, sp - 12) / 22) - this.rush.value) * Math.min(1, 4 * dt);
    this.flap.value += ((on ? .25 + Math.max(-1, Math.min(1.2, me.v.y * .11)) + .10 * Math.sin(performance.now() * .0021) : 1.5) - this.flap.value) * Math.min(1, 5 * dt);
    this.group.updateWorldMatrix(true, false);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, r = this.ribbon[i], tip = this.at(.985, .3, s, this.tips[i]); tip.y += this.flap.value * tip.x * tip.x * .10; this.group.localToWorld(tip); const live = on && this.k > .8; if (!live && !r.m.visible) { for (const p of r.p) p.copy(tip); continue; } if (!r.m.visible) { r.m.visible = true; for (const p of r.p) p.copy(tip); }
      if (r.p[1].distanceTo(tip) > .55 || !live) { r.p.unshift(r.p.pop()!); r.p[0].copy(live ? tip : r.p[1]); } else r.p[0].copy(tip); let len = 0; for (let j = 0; j < TAIL; j++) { const p = r.p[j], w = .016 + .035 * j / TAIL, f = 1 - j / (TAIL - 1); r.a.setXYZ(j * 2, p.x, p.y - w, p.z); r.a.setXYZ(j * 2 + 1, p.x, p.y + w, p.z); const a = f * f * (.12 + .5 * this.rush.value); r.f.setX(j * 2, a); r.f.setX(j * 2 + 1, a); if (j) len += p.distanceTo(r.p[j - 1]); } r.a.needsUpdate = r.f.needsUpdate = true; if (!live && len < .3) r.m.visible = false;
    }
  }
}
