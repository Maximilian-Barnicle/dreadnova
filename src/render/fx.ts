import { surface } from '../sim/terrain';
import * as THREE from 'three/webgpu';
import { positionView, Fn, vec3, vec4, attribute, positionLocal, smoothstep, length, uv, varying, sin, uniform, normalLocal, abs, max, texture, vec2, float, cameraViewMatrix, cameraProjectionMatrix } from './tsl';
import { Weight } from './weight'; import { Smoke, Chunks, Scars } from './smoke'; import { Drops } from './drops';
import type { Guns } from '../sim/guns';
import type { V3 } from '../sim/world';

const dyn = (n: number, k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
/** soft round billboards; one pool glows, one pool is dust and mist */
class Puffs {
  pos: THREE.InstancedBufferAttribute; gnd: THREE.InstancedBufferAttribute; col: THREE.InstancedBufferAttribute; list: { p: V3; v: V3; life: number; max: number; s0: number; s1: number; c: number[]; g: number; drag: number; gy: number }[] = []; mesh: THREE.Mesh;
  constructor(scene: THREE.Scene, public n: number, glow: boolean) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('pp', this.pos = dyn(n, 4)); g.setAttribute('pc', this.col = dyn(n, 4)); g.setAttribute('pg', this.gnd = dyn(n, 1)); g.instanceCount = 0;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending }); const q = varying(positionLocal.xy, 'vQuad' + (glow ? 1 : 0)), c = varying(attribute('pc', 'vec4'), 'vPuff' + (glow ? 1 : 0)), lift = varying(attribute('pp', 'vec4').y.add(positionLocal.y.mul(attribute('pp', 'vec4').w)).sub(attribute('pg', 'float')).div(attribute('pp', 'vec4').w.mul(.42).max(.05)), 'vLift' + (glow ? 1 : 0));
    m.vertexNode = Fn(() => { const a = attribute('pp', 'vec4'), v = cameraViewMatrix.mul(vec4(a.xyz, 1)); return cameraProjectionMatrix.mul(vec4(v.xy.add(positionLocal.xy.mul(a.w)), v.z, 1)); })();
    m.colorNode = Fn(() => { const d = length(q), s = smoothstep(1, glow ? 0 : .15, d); const near = smoothstep(.9, 3.2, positionView.z.negate()); return vec4(c.rgb.mul(glow ? s.mul(s).mul(s).mul(smoothstep(0, 1, lift)) : float(1)), glow ? c.a : s.mul(c.a).mul(near)); })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  add(p: V3, v: V3, life: number, s0: number, s1: number, c: number[], g = 0, drag = 2) { if (this.list.length >= this.n) this.list.shift(); this.list.push({ p: { ...p }, v: { ...v }, life, max: life, s0, s1, c, g, drag, gy: s1 > 1.2 ? surface(p.x, p.z) : -1e4 }); }
  update(dt: number) {
    let k = 0; for (const x of this.list) { x.life -= dt; if (x.life <= 0) continue; const f = Math.exp(-x.drag * dt); x.v.x *= f; x.v.y = x.v.y * f - x.g * dt; x.v.z *= f; x.p.x += x.v.x * dt; x.p.y += x.v.y * dt; x.p.z += x.v.z * dt; const t = 1 - x.life / x.max, a = x.c[3] * (1 - t) * Math.min(1, t * 9 + .25); this.pos.setXYZW(k, x.p.x, x.p.y, x.p.z, x.s0 + (x.s1 - x.s0) * (1 - (1 - t) * (1 - t))); this.col.setXYZW(k, x.c[0], x.c[1], x.c[2], a); this.gnd.setX(k, x.gy); k++; }
    this.list = this.list.filter(x => x.life > 0); (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = k; this.mesh.visible = k > 0; this.pos.needsUpdate = this.gnd.needsUpdate = this.col.needsUpdate = true;
  }
}
/** stretched streaks: plasma bolts and sparks */
class Streaks {
  im: THREE.InstancedMesh; M = new THREE.Matrix4(); Q = new THREE.Quaternion(); F = new THREE.Vector3(0, 0, 1); D = new THREE.Vector3(); S = new THREE.Vector3(); P = new THREE.Vector3(); k = 0; C = new THREE.Color();
  constructor(scene: THREE.Scene, n: number) { const g = new THREE.CylinderGeometry(1, .25, 1, 6, 1).rotateX(Math.PI / 2), m = new THREE.MeshBasicNodeMaterial({ fog: false }); this.im = new THREE.InstancedMesh(g, m, n); this.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.im.frustumCulled = false; scene.add(this.im); }
  put(p: V3, d: V3, len: number, w: number, c: number[]) { if (this.k >= this.im.instanceMatrix.count) return; this.D.set(d.x, d.y, d.z).normalize(); this.Q.setFromUnitVectors(this.F, this.D); this.im.setMatrixAt(this.k, this.M.compose(this.P.set(p.x, p.y, p.z).addScaledVector(this.D, -len / 2), this.Q, this.S.set(w, w, len))); this.im.setColorAt(this.k++, this.C.setRGB(c[0], c[1], c[2])); }
  done() { this.im.count = this.k; this.im.visible = this.k > 0; this.k = 0; this.im.instanceMatrix.needsUpdate = true; if (this.im.instanceColor) this.im.instanceColor.needsUpdate = true; }
}
const HOT = [5.5, 3.2, 1.5], CORAL = [4.6, 1.35, .42], R = Math.random, r = () => R() * 2 - 1, rr = r;
export const PLASMA = { third: [3.4, 1.5, .55], first: HOT, charge: [7, 5, 3], bounce: [1.0, 4.2, 3.4], fan: CORAL } as Record<string, number[]>;

export class Fx {
  /** single drops of water */ beads: Drops; glow: Puffs; dust: Smoke; flame: Smoke; water: Smoke; chunks: Chunks; scars: Scars; streaks: Streaks; sparks: { p: V3; v: V3; life: number; c: number[] }[] = []; light: THREE.PointLight; wave: THREE.Mesh; waveT = uniform(1); halo: THREE.Mesh; private haloT = uniform(1); private haloC = uniform(new THREE.Color(1, 1, 1)); private haloR = 1; shock: THREE.Mesh; shockT = uniform(1); weight = new Weight(); /** 1 normal, less with "Reduce flashes" */ soft = 1; private mist = 0; /** colour of the daylight on spray */ tint = [1, 1, 1];
  constructor(public scene: THREE.Scene, n: number, noise: THREE.Texture, puffT: THREE.Texture, fireT: THREE.Texture, waterT: THREE.Texture) {
    this.beads = new Drops(scene, n > 150 ? 2400 : 900); this.glow = new Puffs(scene, n, true); this.dust = new Smoke(scene, n, puffT, false); this.flame = new Smoke(scene, 48, fireT, true); this.water = new Smoke(scene, 40, waterT, false, true); this.chunks = new Chunks(scene, 90, noise); this.scars = new Scars(scene, 26, noise); this.streaks = new Streaks(scene, 420);
    this.light = new THREE.PointLight(new THREE.Color(1, .62, .32), 0, 14, 1.8); scene.add(this.light);
    const cone = (T: any) => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }); m.colorNode = Fn(() => { const a = texture(noise, vec2(uv().x.mul(3), uv().y.mul(.8).sub(T.mul(1.6)))).g, f = float(1).sub(T); return vec4(vec3(6, 2.3, .8).mul(smoothstep(.25, .75, a.add(f.mul(.35)))).mul(f.mul(f)).mul(smoothstep(0, .25, uv().y)).mul(smoothstep(1, .6, uv().y)), 1); })(); return m; };
    this.wave = new THREE.Mesh(new THREE.CylinderGeometry(3.6, .15, 9, 36, 6, true).translate(0, 4.5, 0).rotateX(-Math.PI / 2), cone(this.waveT)); this.wave.visible = false; this.wave.renderOrder = 6; scene.add(this.wave);
    { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), T = this.haloT; m.colorNode = Fn(() => { const q = uv().sub(.5).mul(2), l = length(q), a = texture(noise, q.mul(.35).add(T.mul(.1))).g, f = float(1).sub(T); return vec4(vec3(this.haloC as any).mul(smoothstep(.55, .97, l).mul(smoothstep(1, .985, l)).mul(a.mul(.9).add(.45)).mul(f.mul(f))), 1); })(); this.halo = new THREE.Mesh(new THREE.RingGeometry(.5, 1, 56, 1), m); this.halo.visible = false; this.halo.frustumCulled = false; this.halo.renderOrder = 6; scene.add(this.halo); }
    this.shock = new THREE.Mesh(new THREE.RingGeometry(.55, 1, 48, 1), cone(this.shockT)); this.shock.visible = false; this.shock.renderOrder = 6; scene.add(this.shock); void sin; void normalLocal; void abs; void max;
  }
  spark(p: V3, n: V3, k: number, speed: number, c: number[], life = .4) { for (let i = 0; i < k; i++) this.sparks.push({ p: { ...p }, v: { x: (n.x + r() * .8) * speed * (.4 + R()), y: (n.y + r() * .8 + .3) * speed * (.4 + R()), z: (n.z + r() * .8) * speed * (.4 + R()) }, life: life * (.4 + R()), c }); if (this.sparks.length > 300) this.sparks.splice(0, this.sparks.length - 300); }
  puff(p: V3, k: number, c: number[], size = .5, up = .6, spread = 1.6, life = .7) { for (let i = 0; i < k; i++) this.dust.add({ x: p.x + r() * .2, y: p.y + R() * .15, z: p.z + r() * .2 }, { x: r() * spread, y: R() * up, z: r() * spread }, life * (.8 + R() * .9), size * .5, size * (1.2 + R() * .9), c, -.2); }
  /** a column of water thrown up from the surface at p, h metres high (tools/fx/splash.py) */
  plume(p: V3, h: number, a = .95) { const s = h * .56 * (.88 + R() * .24); this.water.add({ x: p.x, y: p.y + s * .95, z: p.z }, { x: 0, y: 0, z: 0 }, .95 * Math.sqrt(h) * (.9 + R() * .2), s, s, [...this.tint, a], 0, R() < .5 ? 1 : -1, 0, 63); }
  /** drops thrown up in a ring where something breaks the water: r wide, `up` m/s high */
  crown(p: V3, r: number, up: number, k: number, s = .05) { for (let i = 0; i < k; i++) { const a = R() * 6.283, X = Math.cos(a), Z = Math.sin(a), o = .35 + R() * .75, v = up * (.35 + R() * .75); this.beads.add({ x: p.x + X * r * .8, y: p.y + .1, z: p.z + Z * r * .8 }, { x: X * v * .55 * o, y: v, z: Z * v * .55 * o }, s * (.5 + R() * R() * 1.8), 3, p.y - .05); } }
  flash(p: V3, c: number[], power: number) { this.light.color.setRGB(c[0], c[1], c[2]).multiplyScalar(1 / Math.max(...c)); this.light.position.set(p.x, p.y, p.z); this.light.intensity = power; }
  shot(p: V3, d: V3, kind: string) { const c = PLASMA[kind], s = kind === 'third' ? .16 : .1; this.glow.add(p, { x: d.x * 3, y: d.y * 3, z: d.z * 3 }, .07, s, s * 2.2, [...c.map(x => x * .55), 1]); this.spark(p, d, kind === 'charge' ? 14 : 3, 9, c, .13); this.flash(p, c, kind === 'charge' ? 30 : 5); }
  hit(p: V3, n: V3, kind: string, target: boolean) { const c = PLASMA[kind], big = kind === 'charge' ? 2.4 : 1; this.spark(p, n, (target ? 11 : 7) * big, 7 * big, c, .45); this.glow.add(p, { x: 0, y: 0, z: 0 }, .16 * big, .15, .75 * big, [...c.map(x => x * .5), 1]); if (!target) this.puff(p, 3, [.55, .53, .5, .4], .45 * big, 1, 1, .6); this.flash({ x: p.x + n.x * .4, y: p.y + n.y * .4, z: p.z + n.z * .4 }, c, 22 * big); }
  blast(p: V3, d: V3, power: number) { this.waveT.value = 0; this.wave.visible = true; this.wave.position.set(p.x + d.x * .7, p.y + d.y * .7 - .25, p.z + d.z * .7); this.wave.lookAt(p.x - d.x * 9, p.y - d.y * 9 - .25, p.z - d.z * 9); this.wave.rotateY(Math.PI); this.wave.lookAt(p.x + d.x * -20, p.y + d.y * -20, p.z + d.z * -20); this.wave.scale.setScalar(.6 + power * .7); this.shock.visible = true; this.shockT.value = 0; this.shock.position.set(p.x + d.x * 2, p.y + d.y * 2, p.z + d.z * 2); this.shock.lookAt(p.x, p.y, p.z); this.spark({ x: p.x + d.x, y: p.y + d.y, z: p.z + d.z }, d, 40, 22 * (.5 + power * .5), HOT, .5); this.flash({ x: p.x + d.x * 2, y: p.y + d.y * 2, z: p.z + d.z * 2 }, HOT, 160 * power); this.weight.add(.35 + power * .4); }
  boom(p: V3) { this.spark(p, { x: 0, y: .5, z: 0 }, 34, 11, [1.0, 4.0, 3.2], .7); this.glow.add(p, { x: 0, y: 0, z: 0 }, .3, .4, 2.6, [1, 2.8, 2.4, 1]); this.puff(p, 8, [.25, .27, .3, .6], 1.3, 1.5, 3, 1.2); this.flash(p, [1, 4, 3.2], 120); }
  /** a fiery explosion with radius r */
  fire(p: V3, r: number, ground = true) {
    const big = r > 3; this.spark(p, { x: 0, y: .8, z: 0 }, Math.min(60, 18 + r * 9), 9 + r * 2.6, [7, 2.6, .6], .9); this.glow.add(p, { x: 0, y: 0, z: 0 }, .07, r * .9, r * 1.7, [6 * this.soft, 3.6 * this.soft, 1.7 * this.soft, 1]); this.glow.add(p, { x: 0, y: 1, z: 0 }, .5, r * 1.2, r * 2.2, [1.1, .34, .07, 1]);
    this.flame.add({ x: p.x, y: p.y + r * .55, z: p.z }, { x: 0, y: .6 + r * .16, z: 0 }, 1.7 + r * .22, r * 1.25, r * 2.1, [.17, .155, .145, .97]); for (let i = 0; i < (big ? 4 : 2); i++) { const a = R() * 6.28, d = r * (.45 + R() * .4); this.flame.add({ x: p.x + Math.cos(a) * d, y: p.y + r * (.3 + R() * .4), z: p.z + Math.sin(a) * d }, { x: Math.cos(a) * r * .9, y: .5 + R() * r * .4, z: Math.sin(a) * r * .9 }, 1.1 + R() * .8, r * .6, r * 1.25, [.21, .19, .175, .9]); }
    if (ground) { this.ring(p, r * .55, r * 2.6, big ? 16 : 9, [.62, .55, .45, .55]); this.chunks.burst(p, big ? 20 : 9, 6 + r * 1.3, Math.min(1.3, .4 + r * .16)); this.scars.put(p.x, p.z, r * .95); }
    this.flash({ x: p.x, y: p.y + 1.2, z: p.z }, [5, 2, .6], 160 * r);
  }
  /** dust that races outwards over the ground */
  ring(p: V3, r: number, speed: number, k: number, c: number[]) { for (let i = 0; i < k; i++) { const a = (i + R() * .8) / k * 6.283, X = Math.cos(a), Z = Math.sin(a), v = speed * (.75 + R() * .5); this.dust.add({ x: p.x + X * r, y: p.y + r * .22, z: p.z + Z * r }, { x: X * v, y: .4 + R() * .9, z: Z * v }, 1.3 + R() * 1.1, r * .55, r * (1.1 + R() * .7), c, -.15, 2.6); } }
  /** a heavy foot or fist hits the ground */
  stomp(p: V3, v: number) { const r = .9 + v * .75; this.ring(p, r, 3.5 + v * 3.6, Math.min(16, 6 + Math.round(v * 4)), [.66, .59, .48, .30 + Math.min(.35, v * .16)]); this.chunks.burst(p, Math.round(2 + v * 5), 4 + v * 2.2, .35 + v * .2); if (v > .8) this.scars.put(p.x, p.z, r * 1.5, 0); }
  /** two fists of many tons: the ground bursts, stones fly up and a wall of dust runs outwards */
  crush(p: V3, r: number) {
    this.ring(p, r * .34, 15, 16, [.66, .59, .48, .55]); this.ring(p, r * .8, 7, 10, [.58, .52, .43, .5]); this.chunks.burst(p, 34, 11, 1.25); this.scars.put(p.x, p.z, r * 1.15); this.spark(p, { x: 0, y: 1, z: 0 }, 26, 13, [6, 3.2, 1.2], .7);
    for (let i = 0; i < 9; i++) { const a = R() * 6.283, d = r * (.2 + R() * .55); this.dust.add({ x: p.x + Math.cos(a) * d, y: p.y + .3, z: p.z + Math.sin(a) * d }, { x: Math.cos(a) * 1.6, y: 5 + R() * 6, z: Math.sin(a) * 1.6 }, 1.5 + R() * .8, r * .22, r * .62, [.5, .45, .37, .7], .5, 1.9); }
  }
  /** what a kick does where it lands */
  kick(p: V3, d: V3, c: number[], big: boolean, dust: number[]) { const z = { x: 0, y: 0, z: 0 }; this.glow.add(p, z, .10, big ? .5 : .32, big ? 1.5 : 1.0, [...c.map(x => x * .55 * this.soft), 1]); this.glow.add(p, z, .16, .10, big ? .55 : .4, [4 * this.soft, 4.5 * this.soft, 5 * this.soft, 1]); this.spark(p, d, big ? 26 : 15, big ? 12 : 9, c, .42); this.puff(p, big ? 6 : 4, dust, .55, .9, 2.4, .55); this.flash(p, c, big ? 60 : 32); }
  /** he lands with all his strength: dust runs outwards, earth and small stones jump */
  pound(p: V3, k: number, dust: number[]) { this.ring(p, .55 * k + .15, 3 + 5 * k, Math.round(5 + 8 * k), dust); this.chunks.burst(p, Math.round(4 + 10 * k), 2.5 + 3 * k, .10 + .08 * k); }
  /** a ring of light that runs over the ground away from his feet */
  pulse(p: V3, n: V3, r: number, c: number[]) { const m = this.halo; m.visible = true; this.haloT.value = 0; this.haloR = r; (this.haloC.value as THREE.Color).setRGB(c[0], c[1], c[2]); m.position.set(p.x + n.x * .10, p.y + n.y * .10, p.z + n.z * .10); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n.x, n.y, n.z)); m.scale.setScalar(.3); }
  splinter(p: V3) { this.puff(p, 9, [.46, .36, .25, .55], .95, 1.6, 3, .9); this.weight.add(.16); }
  update(dt: number, guns: Guns, falls: { foot: THREE.Vector3; lip: THREE.Vector3 }, camera: THREE.Camera, charge: THREE.Vector3[] | null, chargeK: number) {
    const cam = camera.position;
    for (const b of guns.bolts) if (b.live) { const s = Math.hypot(b.v.x, b.v.y, b.v.z), trav = Math.hypot(b.p.x - b.from.x, b.p.y - b.from.y, b.p.z - b.from.z), c = PLASMA[b.kind], w = b.kind === 'charge' ? .085 : b.kind === 'bounce' ? .07 : b.kind === 'third' ? .032 : .042, len = b.kind === 'bounce' ? .5 : Math.min(trav, s * .022 + .3); this.streaks.put(b.p, b.v, Math.max(.1, len), w, c); this.streaks.put(b.p, b.v, Math.max(.05, len * .55), w * .5, [9, 8, 7]); if (b.kind === 'bounce' || b.kind === 'charge') this.glow.add(b.p, { x: 0, y: 0, z: 0 }, .16, w * 2.4, .03, [...c.map(x => x * .3), 1]); }
    this.sparks = this.sparks.filter(s => (s.life -= dt) > 0); for (const s of this.sparks) { s.v.y -= 14 * dt; s.p.x += s.v.x * dt; s.p.y += s.v.y * dt; s.p.z += s.v.z * dt; const l = Math.hypot(s.v.x, s.v.y, s.v.z), k = Math.min(1, s.life * 5); this.streaks.put(s.p, s.v, l * .022 + .02, .011 * k + .003, s.c.map(x => x * (.3 + k * .7))); }
    if (charge && chargeK > 0) for (const p of charge) { this.glow.add(p, { x: 0, y: 0, z: 0 }, .05, .04 + chargeK * .07, .05 + chargeK * .12, [3 * chargeK + .5, 1.6 * chargeK + .2, .7 * chargeK, 1]); if (R() < .5) this.glow.add({ x: p.x + r() * .25, y: p.y + r() * .25, z: p.z + r() * .25 }, { x: 0, y: 0, z: 0 }, .12, .018, .004, [4, 2, .8, 1]); }
    if ((this.mist -= dt) < 0 && cam.distanceTo(falls.foot) < 130) { this.mist = .07; const f = falls.foot; this.dust.add({ x: f.x + r() * 4, y: f.y + .3, z: f.z + r() * 2 }, { x: r() * 1.6, y: 1.6 + R() * 2.2, z: 1 + R() * 2 }, 2.6, 1.2, 4.6, [.86, .92, .96, .20], -.3, .7); }
    this.light.intensity *= Math.exp(-dt * 22); if (this.wave.visible) { this.waveT.value += dt * 3.2; if (this.waveT.value > 1) this.wave.visible = false; } if (this.shock.visible) { this.shockT.value += dt * 3.6; this.shock.scale.setScalar(1 + this.shockT.value * 7); if (this.shockT.value > 1) this.shock.visible = false; }
    if (this.halo.visible) { const t = this.haloT.value = Math.min(1, (this.haloT.value as number) + dt * 2.9), k = 1 - (1 - t) ** 3; this.halo.scale.setScalar(.3 + this.haloR * k); if (t >= 1) this.halo.visible = false; }
    this.glow.update(dt); this.dust.update(dt, camera); this.flame.update(dt, camera); this.water.update(dt, camera); this.beads.update(dt, this.tint); this.chunks.update(dt); this.scars.update(dt); this.streaks.done();
  }
}
