import { surface } from '../sim/terrain';
import * as THREE from 'three/webgpu';
import { Lamp } from './lamps';
import { positionView, Fn, vec3, vec4, attribute, positionLocal, smoothstep, length, uv, varying, sin, uniform, normalLocal, abs, max, texture, vec2, float, cameraViewMatrix, cameraProjectionMatrix } from './tsl';
import { Weight } from './weight'; import { ARC, BEAM, FLASH, GLOW, Plasma, SCORCH, SHELL, SHOCK, STREAK, TRAIL, WAVE } from './plasma'; import { Smoke, Chunks, Scars } from './smoke'; import { Drops } from './drops';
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
const R = Math.random, r = () => R() * 2 - 1, rr = r;
/** he shoots blue, whatever wants to kill him shoots orange */ export const PLASMA = { third: [.26, 1.30, 3.5], first: [.32, 1.55, 4.2], charge: [.55, 1.9, 4.6], bounce: [.22, 2.7, 2.5], fan: [1.15, .85, 4.3] } as Record<string, number[]>; const VENT = [.7, 2.4, 5.2];

interface Tail { from: V3; way: number; age: number; p: V3; d?: V3; c: number[]; w: number; ring: number }
const HZ = new THREE.Vector3(0, 0, 1), HX = new THREE.Vector3(1, 0, 0), HV = new THREE.Vector3(), HQ = new THREE.Quaternion(), HR = new THREE.Quaternion();
export class Fx {
  /** single drops of water */ beads: Drops; glow: Puffs; dust: Smoke; flame: Smoke; water: Smoke; chunks: Chunks; scars: Scars; streaks: Streaks; sparks: { p: V3; v: V3; life: number; c: number[] }[] = []; light: Lamp; wave: THREE.Mesh; waveT = uniform(1); plasma: Plasma; private later: { t: number; f: () => void }[] = []; private flight: Lamp; halo: THREE.Mesh; private haloT = uniform(1); private haloC = uniform(new THREE.Color(1, 1, 1)); private haloR = 1; shock: THREE.Mesh; shockT = uniform(1); weight = new Weight(); /** 1 normal, less with "Reduce flashes" */ soft = 1; private mist = 0; /** colour of the daylight on spray */ tint = [1, 1, 1];
  constructor(public scene: THREE.Scene, n: number, noise: THREE.Texture, puffT: THREE.Texture, fireT: THREE.Texture, waterT: THREE.Texture, plasmaT: THREE.Texture) {
    this.beads = new Drops(scene, n > 150 ? 2400 : 900); this.glow = new Puffs(scene, n, true); this.dust = new Smoke(scene, n, puffT, false); this.flame = new Smoke(scene, 48, fireT, true); this.water = new Smoke(scene, 40, waterT, false, true); this.chunks = new Chunks(scene, 90, noise); this.scars = new Scars(scene, 26, noise); this.streaks = new Streaks(scene, 420);
    this.light = new Lamp(new THREE.Color(1, .62, .32), 14, 1.8); this.flight = new Lamp(new THREE.Color(.36, .7, 1), 26, 1.6); this.plasma = new Plasma(scene, plasmaT, n > 150);
    const cone = (T: any) => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }); m.colorNode = Fn(() => { const a = texture(noise, vec2(uv().x.mul(3), uv().y.mul(.8).sub(T.mul(1.6)))).g, f = float(1).sub(T); return vec4(vec3(.9, 2.9, 6.2).mul(smoothstep(.25, .75, a.add(f.mul(.35)))).mul(f.mul(f)).mul(smoothstep(0, .25, uv().y)).mul(smoothstep(1, .6, uv().y)), 1); })(); return m; };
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
  /** in s seconds of the game */ private after(t: number, f: () => void) { this.later.push({ t, f }); }
  shot(p: V3, d: V3, kind: string, fp: boolean, k = 1) {
    const c = PLASMA[kind], P = this.plasma, on = (s: number) => ({ x: p.x + d.x * s, y: p.y + d.y * s, z: p.z + d.z * s });
    if (kind === 'charge') {
      // the great star leaves: rings of pressure run ahead of it, lightning jumps back to his hands
      P.sprite(FLASH, on(.2), .25, (fp ? 1.0 : 1.7) * (.6 + .4 * k), c, .15); P.sprite(WAVE, p, .12, (fp ? 1.1 : 1.9) * (.6 + .4 * k), c, .24, .8); for (let i = 0; i < 3; i++) P.ring(SHOCK, on(.8 + i * 1.5), d, .25, (2.6 - i * .6) * (.6 + .4 * k), c, .36 - i * .05);
      P.arcs(p, 7, .8, c, .2, .045, { x: d.x * -.4, y: d.y * -.4, z: d.z * -.4 }); P.arcs(on(.6), 5, 1.5, c, .18, .06, d); this.spark(on(.3), d, 30, 17, c, .4); this.flash(on(.5), c, 130 * k); return;
    }
    const s = fp ? .85 : 1.5; P.sprite(FLASH, p, .05 * s, .24 * s, c, .085, .85); P.sprite(WAVE, on(.05), .03 * s, .16 * s, c, .14, .7); P.ring(SHOCK, on(.35), d, .04, .22 * s, c, .16); this.spark(p, d, 2, 9, c, .14); this.flash(p, c, 7);
  }
  hit(p: V3, n: V3, kind: string, target: boolean, k = 1) {
    const c = PLASMA[kind], P = this.plasma, q = { x: p.x + n.x * .03, y: p.y + n.y * .03, z: p.z + n.z * .03 }; if (kind === 'charge') { this.nova(p, n, k, target); return; }
    P.sprite(FLASH, q, .14, .70, c, .10); P.ring(SHOCK, q, n, .06, .62, c, .26); P.arcs(q, target ? 3 : 2, .55, c, .15, .035, n); if (!target) P.ring(SCORCH, q, n, .17, .21, c, 1.7); this.spark(p, n, target ? 12 : 8, 7.5, c, .45); if (!target) this.puff(p, 2, [.55, .53, .5, .34], .42, 1, 1, .6); this.flash({ x: p.x + n.x * .4, y: p.y + n.y * .4, z: p.z + n.z * .4 }, c, 24);
  }
  /** The great star arrives: for one moment it pulls everything in, then it bursts. */
  nova(p: V3, n: V3, k: number, target: boolean) {
    const c = PLASMA.charge, P = this.plasma, R0 = 2.9 + 3.3 * k, q = { x: p.x + n.x * .25, y: p.y + n.y * .25, z: p.z + n.z * .25 }; P.orb(0, q, .42 * k + .1, .12, c, .09); P.sprite(GLOW, q, R0 * .9, .4, c, .10, 1.4); for (let i = 0; i < 10; i++) { const a = R() * 6.283, y = r(), m = Math.sqrt(1 - y * y), v = { x: Math.cos(a) * m, y, z: Math.sin(a) * m }, s = R0 * (.5 + R() * .4), T = .085, w = { x: -v.x * s / T, y: -v.y * s / T, z: -v.z * s / T }; P.thread(STREAK, { x: q.x + v.x * s, y: q.y + v.y * s, z: q.z + v.z * s }, { x: q.x + v.x * (s + .5), y: q.y + v.y * (s + .5), z: q.z + v.z * (s + .5) }, .035, c, T, 0, w, w); }
    this.after(.085, () => {
      const f = this.soft; P.sprite(FLASH, q, .6, R0 * 1.25, c, .20); P.sprite(GLOW, q, R0 * .6, R0 * 1.5, c, .34, .9); P.orb(SHELL, q, .3, R0 * .92, c, .52); P.ring(SHOCK, q, n, .4, R0 * 1.45, c, .55); P.ring(SHOCK, q, { x: r(), y: .4 + R(), z: r() }, .3, R0 * 1.05, c, .42); P.ring(SHOCK, q, { x: r(), y: .2, z: r() }, .3, R0 * .85, c, .36); P.arcs(q, 11, R0 * .95, c, .30, .10, { x: n.x * .4, y: n.y * .4, z: n.z * .4 });
      if (!target) { P.ring(SCORCH, { x: p.x + n.x * .04, y: p.y + n.y * .04, z: p.z + n.z * .04 }, n, 1.3 + k * 1.1, 1.6 + k * 1.3, c, 4.6); if (n.y > .5) this.scars.put(p.x, p.z, 1.5 * k + .6, 0); this.chunks.burst(p, Math.round(6 + 10 * k), 7 + 3 * k, .55 + .35 * k); this.puff(p, 7, [.30, .36, .47, .46], 1.6, 2, 4, 1.2); /* a pillar of light */ const h = 5 + 11 * k; P.thread(BEAM, { x: p.x - n.x * .3, y: p.y - n.y * .3, z: p.z - n.z * .3 }, { x: p.x + n.x * h, y: p.y + n.y * h, z: p.z + n.z * h }, .20 + .45 * k, c, .42); }
      for (let i = 0; i < 4; i++) { const a = R() * 6.283, d = R0 * .22 * (i ? 1 : 0); this.flame.add({ x: q.x + Math.cos(a) * d, y: q.y + r() * d, z: q.z + Math.sin(a) * d }, { x: Math.cos(a) * 1.6 + n.x, y: .8 + n.y, z: Math.sin(a) * 1.6 + n.z }, .75 + R() * .5, R0 * .22, R0 * .52, [.13, .16, .24, .85], 0, 2, 0, 62, true); }
      this.spark(q, n, 46, 15, c, .75); this.flash(q, c, 340 * k * f); this.weight.add((.45 + .3 * k)); if (target) this.weight.stop(60 * k);
    });
  }
  blast(p: V3, d: V3, power: number) { this.waveT.value = 0; this.wave.visible = true; this.wave.position.set(p.x + d.x * .7, p.y + d.y * .7 - .25, p.z + d.z * .7); this.wave.lookAt(p.x - d.x * 9, p.y - d.y * 9 - .25, p.z - d.z * 9); this.wave.rotateY(Math.PI); this.wave.lookAt(p.x + d.x * -20, p.y + d.y * -20, p.z + d.z * -20); this.wave.scale.setScalar(.6 + power * .7); this.shock.visible = true; this.shockT.value = 0; this.shock.position.set(p.x + d.x * 2, p.y + d.y * 2, p.z + d.z * 2); this.shock.lookAt(p.x, p.y, p.z); this.spark({ x: p.x + d.x, y: p.y + d.y, z: p.z + d.z }, d, 40, 22 * (.5 + power * .5), VENT, .5); this.plasma.arcs({ x: p.x + d.x * 1.2, y: p.y + d.y * 1.2 - .2, z: p.z + d.z * 1.2 }, 9, 3.4, VENT, .26, .07, { x: d.x * 1.6, y: d.y * 1.6, z: d.z * 1.6 }); this.flash({ x: p.x + d.x * 2, y: p.y + d.y * 2, z: p.z + d.z * 2 }, VENT, 160 * power); this.weight.add(.35 + power * .4); }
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
  /** what flies: every bolt is a small star that winds two threads of light around its path, the great one tears the air open */
  private bolts(dt: number, guns: Guns) {
    const P = this.plasma; let great = false;
    for (const b of guns.bolts) {
      const T = this.trail.get(b); if (!b.live) { if (T) { this.trail.delete(b); this.leave(T); } continue; } if (T && T.age > b.age) { this.leave(T); this.trail.delete(b); }
      const s = Math.hypot(b.v.x, b.v.y, b.v.z) || 1, d = { x: b.v.x / s, y: b.v.y / s, z: b.v.z / s }, c = PLASMA[b.kind], big = b.kind === 'charge', k = b.k ?? 1, t: Tail = this.trail.get(b) ?? { from: { ...b.from }, way: 0, age: 0, p: { ...b.p }, c, w: 0, ring: 0 }; this.trail.set(b, t);
      const gone = Math.hypot(b.p.x - t.p.x, b.p.y - t.p.y, b.p.z - t.p.z), turned = t.d && t.d.x * d.x + t.d.y * d.y + t.d.z * d.z < .995; if (turned) { /* it has bounced: the old way stays in the air */ this.leave(t); t.from = { ...b.p }; t.way = 0; } else t.way += gone; t.p = { ...b.p }; t.d = d; t.age = b.age;
      const long = Math.min(Math.hypot(b.p.x - t.from.x, b.p.y - t.from.y, b.p.z - t.from.z), big ? 20 : b.kind === 'bounce' ? 7 : 11), tail = { x: b.p.x - d.x * long, y: b.p.y - d.y * long, z: b.p.z - d.z * long };
      if (big) {
        great = true; const g = Math.min(1, b.age / .16), R0 = (.12 + .30 * g) * (.55 + .45 * k); t.w = R0 * 1.55; P.sun(b.p, R0 * (1 + .06 * Math.sin(b.age * 60)), c, 1.5, .3); for (const i of [0, 1]) P.hoop(b.p, HQ.setFromUnitVectors(HZ, HV.set(d.x, d.y, d.z)).multiply(HR.setFromAxisAngle(HX, (i ? 1 : -1) * (.45 + .25 * Math.sin(b.age * 9 + i)))), R0 * (1.75 + .5 * i) * g, c, b.age * (i ? -26 : 31), 1); P.star(b.p, R0 * 4.2, c, .6, .55); P.light(b.p, R0 * 7.5, c, .55, 1 / 7.5); if (long > .3) P.band(TRAIL, b.p, tail, t.w, c, 1.15, 0, t.way, .5);
        if ((t.ring += gone) > 6.5) { t.ring = 0; P.ring(SHOCK, b.p, d, R0 * .8, R0 * 5.2, c, .5); } if (R() < dt * 34) P.arcs(b.p, 1, R0 * 5.5, c, .13, .05); this.flight.position.set(b.p.x, b.p.y, b.p.z); this.flight.intensity = 95 * (.4 + .6 * g) * k; if (R() < dt * 60) this.spark(b.p, { x: -d.x * .5, y: -d.y * .5, z: -d.z * .5 }, 2, 5, c, .5);
      } else { t.w = b.kind === 'bounce' ? .17 : b.kind === 'third' ? .12 : .15; const g = Math.min(1, .35 + b.age * 14); P.star(b.p, (b.kind === 'bounce' ? .60 : b.kind === 'third' ? .34 : .42) * g, c, (b.from.x * 7.3 + b.from.z * 3.1) % 1, 1); if (long > .15) P.band(TRAIL, b.p, tail, t.w, c, 1, 0, t.way, .5); }
    }
    if (!great) this.flight.intensity *= Math.exp(-dt * 20);
  }
  private trail = new Map<Guns['bolts'][number], Tail>();
  /** the way of a bolt that is gone stays for a moment, unwinds and fades */
  private leave(t: Tail) { if (t.way < .4 || !t.d) return; const l = Math.min(t.way, t.w > .3 ? 20 : 11); this.plasma.thread(TRAIL, t.p, { x: t.p.x - t.d.x * l, y: t.p.y - t.d.y * l, z: t.p.z - t.d.z * l }, t.w, t.c, t.w > .3 ? .55 : .24, t.way); }
  update(dt: number, guns: Guns, falls: { foot: THREE.Vector3; lip: THREE.Vector3 }, camera: THREE.Camera) {
    const cam = camera.position; this.plasma.soft = this.soft; if (this.later.length) { const L = this.later; this.later = []; for (const x of L) if ((x.t -= dt) <= 0) x.f(); else this.later.push(x); } this.bolts(dt, guns);
    this.sparks = this.sparks.filter(s => (s.life -= dt) > 0); for (const s of this.sparks) { s.v.y -= 14 * dt; s.p.x += s.v.x * dt; s.p.y += s.v.y * dt; s.p.z += s.v.z * dt; const l = Math.hypot(s.v.x, s.v.y, s.v.z), k = Math.min(1, s.life * 5); this.streaks.put(s.p, s.v, l * .022 + .02, .011 * k + .003, s.c.map(x => x * (.3 + k * .7))); }
    if ((this.mist -= dt) < 0 && cam.distanceTo(falls.foot) < 130) { this.mist = .07; const f = falls.foot; this.dust.add({ x: f.x + r() * 4, y: f.y + .3, z: f.z + r() * 2 }, { x: r() * 1.6, y: 1.6 + R() * 2.2, z: 1 + R() * 2 }, 2.6, 1.2, 4.6, [.86, .92, .96, .20], -.3, .7); }
    this.light.intensity *= Math.exp(-dt * 22); if (this.wave.visible) { this.waveT.value += dt * 3.2; if (this.waveT.value > 1) this.wave.visible = false; } if (this.shock.visible) { this.shockT.value += dt * 3.6; this.shock.scale.setScalar(1 + this.shockT.value * 7); if (this.shockT.value > 1) this.shock.visible = false; }
    if (this.halo.visible) { const t = this.haloT.value = Math.min(1, (this.haloT.value as number) + dt * 2.9), k = 1 - (1 - t) ** 3; this.halo.scale.setScalar(.3 + this.haloR * k); if (t >= 1) this.halo.visible = false; }
    this.plasma.update(dt); this.glow.update(dt); this.dust.update(dt, camera); this.flame.update(dt, camera); this.water.update(dt, camera); this.beads.update(dt, this.tint); this.chunks.update(dt); this.scars.update(dt); this.streaks.done();
  }
}
