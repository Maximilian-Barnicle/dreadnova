import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, attribute, varying, positionLocal, smoothstep, exp, mix, uniform, length, step, time, sin, pow, cameraViewMatrix, cameraProjectionMatrix } from './tsl';
import { Smoke } from './smoke'; import { drama } from './sky'; import { surface } from '../sim/terrain'; import type { V3 } from '../sim/world';
/** The burning mountain in the south east (Ember Rim). Its lava streams belong to the ground (src/render/ground.ts); here is what rises out of the crater: a huge slow cloud of smoke, lit red from below, and every now and then an eruption with glowing bombs. */
export const CRATER = { x: 1458, z: 1868, r: 175 };
const R = Math.random;
export class Volcano {
  private smoke: Smoke; private fire: THREE.Mesh; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private under = uniform(.2); private bombs: { p: V3; v: V3; life: number; s: number }[] = [];
  private t = 0; private y: number; private hot = 0; private jet = 0; private power = 1; private next = 9; private due = 0;
  /** an eruption begins: called when it is seen, the ear gets it later */ heard: (at: V3, power: number, late: number) => void = () => {};
  constructor(scene: THREE.Scene, puff: THREE.Texture, private many: number, private n: number) {
    this.y = surface(CRATER.x, CRATER.z); this.smoke = new Smoke(scene, many + 4, puff, false, false, this.under); this.smoke.mesh.name = 'volcano';
    // the light in the air above the crater (first copy) and the bombs (all others) are one mesh
    const g = new THREE.InstancedBufferGeometry(), at = (k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array((n + 1) * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('va', this.a = at(4)); g.setAttribute('vb', this.b = at(4)); g.instanceCount = 1;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }), A = attribute('va', 'vec4'), V = attribute('vb', 'vec4'), q = varying(positionLocal.xy, 'vQ'), heat = varying(V.w, 'vH'), wide = varying(step(100, A.w), 'vW');
    // far away a bomb is drawn larger than it is, else nobody would see it. It pulls a tail of light behind it: "long" is its length in widths
    const c = cameraViewMatrix.mul(vec4(A.xyz, 1)), size = A.w.mul(mix(mix(float(.16), float(1), smoothstep(150, 1700, c.z.negate())), float(1), step(100, A.w))), d = cameraViewMatrix.mul(vec4(V.xyz, 0)).xy.add(vec2(1e-4, 0)), tail = length(d).mul(.8), long = varying(tail.div(size), 'vL');
    m.vertexNode = Fn(() => { const o = positionLocal.xy, e = d.normalize().toVar(), v = c.toVar(), s = size.toVar(); return cameraProjectionMatrix.mul(vec4(v.xy.add(e.mul(o.x.mul(s.add(tail)).sub(tail))).add(vec2(e.y.negate(), e.x).mul(o.y.mul(s))), v.z, 1)); })();
    m.colorNode = Fn(() => { const l = length(q), air = exp(l.mul(l).mul(-4.6)).sub(.0101).max(0).mul(sin(time.mul(1.7)).mul(.07).add(1)), x = q.x.mul(long.add(1)).sub(long), thin = x.div(long.mul(2).add(.001)).add(1).clamp(.04, 1), y = q.y.div(thin), r = x.max(0), rock = exp(r.mul(r).add(y.mul(y)).mul(-5)).mul(pow(thin, 1.7)); return vec4(mix(mix(vec3(1.7, .16, .01), vec3(6, 2.2, .42), heat.mul(pow(thin, 3))).mul(rock).mul(heat.min(1)), vec3(1.25, .30, .04).mul(air).mul(heat), wide), 1); })();
    this.fire = new THREE.Mesh(g, m); this.fire.frustumCulled = false; this.fire.renderOrder = 6; this.fire.name = 'volcano-fire'; scene.add(this.fire);
    for (let i = 0; i < 100; i++) this.rise(1, null);
  }
  private puff(up: number, s0: number, L = 96) { const a = R() * 6.283, r = CRATER.r * .55 * Math.sqrt(R()), c = .125 + R() * .05; this.smoke.add({ x: CRATER.x + Math.cos(a) * r, y: this.y + 120 + R() * 40, z: CRATER.z + Math.sin(a) * r }, { x: 1.4 + R() * 1.6, y: up, z: -.8 - R() }, L, s0, 520 + R() * 220, [c * 1.08, c, c * 1.02, .96], 0, .0075, 6, 60); }
  private rise(dt: number, cam: THREE.Camera | null) {
    this.t -= dt; const L = 96; if (this.t <= 0) { this.t += L / this.many; this.puff(19 + R() * 6, 105 + R() * 50); }
    for (const x of this.smoke.list) { const h = x.p.y - this.y; x.v.x += (.030 + .00006 * h) * dt; x.v.z -= .012 * dt; }          // the wind takes the cloud along, more of it high up
    if (cam) this.smoke.update(dt, cam); else for (const x of this.smoke.list) { x.life -= dt; const f = Math.exp(-x.drag * dt); x.v.x *= f; x.v.y *= f; x.v.z *= f; x.p.x += x.v.x * dt; x.p.y += x.v.y * dt; x.p.z += x.v.z * dt; x.rot += x.spin * dt * .15; }
  }
  /** glowing rock flies out of the crater; power 1 is a usual one */
  erupt(power = 1) { this.power = power; this.jet = 1.5 + power; this.next = 1e9; this.puff(34, 90, 80); if (power > 1) this.puff(40, 80, 80); }
  update(dt: number, cam: THREE.Camera) {
    const fight = drama.value; if ((this.next -= dt) < 0) { this.erupt(.7 + R() * .5 + fight * .4); const c = cam.position, d = Math.hypot(c.x - CRATER.x, c.z - CRATER.z); this.heard({ x: CRATER.x, y: this.y + 60, z: CRATER.z }, this.power, d / 340); }
    if (this.jet > 0) { this.jet -= dt; this.hot += (1.15 * this.power - this.hot) * Math.min(1, dt * 7); this.due += dt * this.n * .36 * this.power; while (this.due >= 1) { this.due--; if (this.bombs.length >= this.n) this.bombs.shift(); const a = R() * 6.283, w = R() ** 1.6, up = (38 + R() * 66) * (.72 + .3 * this.power); this.bombs.push({ p: { x: CRATER.x + (R() - .5) * 60, y: this.y + 30, z: CRATER.z + (R() - .5) * 60 }, v: { x: Math.cos(a) * w * 40 + 3, y: up * (1 - w * .22), z: Math.sin(a) * w * 40 - 2 }, life: 30, s: 10 + R() * 12 }); } if (this.jet <= 0) this.next = 24 + R() * 30 - fight * 12; }
    else this.hot *= Math.exp(-dt * .28);
    const g = .03 + fight * .8 + this.hot * (.12 + fight * .55); this.under.value = .30 + fight * .95 + this.hot * (.9 + fight * .5); let k = 1; this.a.setXYZW(0, CRATER.x, this.y + 190, CRATER.z, 620); this.b.setXYZW(0, 0, 0, 0, g);
    this.bombs = this.bombs.filter(x => { x.v.y -= 9.8 * dt; x.p.x += x.v.x * dt; x.p.y += x.v.y * dt; x.p.z += x.v.z * dt; x.life -= dt; return x.life > 0 && (x.v.y > 0 || x.p.y > surface(x.p.x, x.p.z)); });
    for (const x of this.bombs) { this.a.setXYZW(k, x.p.x, x.p.y, x.p.z, x.s); this.b.setXYZW(k++, x.v.x, x.v.y, x.v.z, Math.min(1.1, .35 + x.life / 34)); }
    (this.fire.geometry as THREE.InstancedBufferGeometry).instanceCount = k; this.a.needsUpdate = this.b.needsUpdate = true; this.rise(dt, cam);
  }
}
