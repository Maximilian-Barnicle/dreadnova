import * as THREE from 'three/webgpu';
import { Fn, If, Loop, clamp as bound, float, dot, exp, length, max, mix, normalize, normalView, positionGeometry, positionLocal, positionView, positionWorld, pow, property, sin, time, smoothstep, texture, transformNormalToView, uniform, uniformArray, uv, vec2, vec3 } from './tsl';
import { LIE, START } from '../sim/level'; import { surface, waterAt } from '../sim/terrain';
import { WAKE, along } from './body'; import { B } from './motion'; import { lap } from './water';
import { sandy, soak } from './suit'; import type { Hero } from './hero'; import type { Player } from '../sim/player'; import type { Fx } from './fx'; import type { V3 as P3 } from '../sim/world';
/**
 * The first seconds of the story. The lake has thrown him on a beach. It is dark, only his heart can be heard. Then he opens his eyes, and the player looks out of them:
 * the world stands on its side, his cheek lies on the sand, his own hand wakes up in front of him and claws into it. After that he is seen from outside.
 * All times are in WAKE (body.ts), so pictures, sounds and body always fit together.
 */
type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ease = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, top = (x: number, z: number) => Math.max(surface(x, z), waterAt(x, z));
/** a direction over the ground */ const dir = (a: number) => V(-Math.sin(a), 0, -Math.cos(a)), RAD = Math.PI / 180;
/** where his head points to, and his right side: there he looks when his left cheek lies on the sand */ const AHEAD = dir(LIE.yaw), RIGHT = V(Math.cos(LIE.yaw), 0, -Math.sin(LIE.yaw));
/** how far his eyes are open */ const LIDS: [number, number][] = [[0, 0], [.95, 0], [1.30, .30], [1.55, .26], [1.80, 0], [2.00, 0], [2.36, .86], [2.80, 1], [3.36, 1], [3.45, .04], [3.62, 1], [3.96, 1], [4.14, 0], [WAKE.out, 0]];
/** his eyes seen from outside: closed, a slit, closed again at every cough, and while he shakes his head */ const LOOK: [number, number][] = [[0, 1], [4.45, 1], [4.62, .5], [4.80, .55], [4.90, 1], [5.40, .95], [5.70, .45], [5.98, .5], [6.08, 1], [6.40, .7], [7.0, .25], [WAKE.shake, .35], [WAKE.shake + .12, 1], [WAKE.wide - .1, .8], [WAKE.front + .5, .30], [WAKE.up + .6, .45], [WAKE.turn - .6, .35], [WAKE.turn - .4, 0], [WAKE.end, 0]];
/** the first light is far too bright */ const GLARE: [number, number][] = [[0, 0], [.95, 1], [1.8, .75], [2.4, .55], [3.4, 0]];
/** a wave runs up quickly and goes back slowly: when, and how high */ const WAVES: [number, number][] = [[1.9, .050], [6.3, .060], [10.2, .055]];
const wave = (u: number) => u < 0 || u > 3.4 ? 0 : u < .9 ? ease(u / .9) : 1 - ease((u - .9) / 2.5);

/** noise in a square that can be repeated: slope x, slope z, brightness, height */
function grains(n = 512) {
  const h = new Float32Array(n * n), add = (m: number, k: number) => { const g = Float32Array.from({ length: m * m }, Math.random), q = m / n; for (let y = 0; y < n; y++) { const v = y * q, j = v | 0, f = v - j, s = f * f * (3 - 2 * f), a = j * m, b = ((j + 1) % m) * m; for (let x = 0; x < n; x++) { const u = x * q, i = u | 0, e = u - i, t = e * e * (3 - 2 * e), i1 = (i + 1) % m, p = g[a + i], r = g[b + i]; h[y * n + x] += k * (p + (g[a + i1] - p) * t + (r + (g[b + i1] - r) * t - p - (g[a + i1] - p) * t) * s - .5); } } };
  add(256, .62); add(128, .55); add(48, .45); add(17, .55); add(6, .6); const fine = Float32Array.from({ length: n * n }, Math.random), d = new Uint8Array(n * n * 4), u8 = (x: number) => clamp(Math.round(x * 255), 0, 255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = y * n + x, at = (a: number, b: number) => h[((y + b + n) % n) * n + (x + a + n) % n]; d[o * 4] = u8(.5 + (at(-1, 0) - at(1, 0)) * .9); d[o * 4 + 1] = u8(.5 + (at(0, -1) - at(0, 1)) * .9); d[o * 4 + 2] = u8(.5 + h[o] * .34 + (fine[o] - .5) * .55); d[o * 4 + 3] = u8(.5 + h[o] * .5); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/** Blue living metal, so small that only its skin moves: it mirrors the sky and shines a little by itself */
function quicksilver() {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 1, roughness: .07 }), p = positionGeometry, w = (k: number, v: number, a: any) => sin(a.mul(k).add(time.mul(v))), swell = w(2.3, 3.1, p.x.add(p.y.mul(.6))).mul(.5).add(w(3.1, -2.3, p.z.sub(p.y.mul(.4))).mul(.5)), far = pow(float(1).sub(max(dot(normalView, normalize(positionView.negate())), 0)), 3);
  m.positionNode = positionLocal.mul(swell.mul(.07).add(1)); m.normalNode = normalize(normalView.add(vec3(w(4.1, 2.7, p.y.add(p.z)), w(3.7, -3.3, p.x.sub(p.z)), 0).mul(.16))); m.colorNode = mix(vec3(.022, .10, .40), vec3(.38, .70, 1), far); m.emissiveNode = mix(vec3(.002, .022, .12), vec3(.08, .42, 1.1), far).mul(sin(time.mul(5)).mul(.18).add(1)); return m;
}

/** Sand that can be looked at from a hand's breadth away: grains, wet darkness near the water, the furrows of his fingers, and the shade under everything that lies on it. Only in the first scene. */
class Sand {
  group = new THREE.Group(); private furrow = uniformArray(Array.from({ length: 8 }, () => new THREE.Vector4(9, 9, 9, 9))); /** the drop of living metal: where it lies, how much it shines, how heavy it is */ drop = uniform(new THREE.Vector4()); private deep = uniform(0); private lies = uniformArray(Array.from({ length: 8 }, () => new THREE.Vector4())); private load = uniformArray(Array.from({ length: 8 }, () => new THREE.Vector4(.02, 0, 0, 0))); private gone: { dispose(): void }[] = [];
  constructor(scene: THREE.Scene) {
    const W = 5.6, D = 5.0, n = 72, C = V(LIE.x, 0, LIE.z).addScaledVector(AHEAD, 1.15).addScaledVector(RIGHT, .75), P: number[] = [], U: number[] = [], I: number[] = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = (i / n - .5) * W, b = (j / n - .5) * D, x = C.x + RIGHT.x * a + AHEAD.x * b, z = C.z + RIGHT.z * a + AHEAD.z * b, e = Math.min(1, Math.min(i, n - i, j, n - j) / 8); P.push(x - LIE.x, surface(x, z) + .004 * e + e * (.007 * Math.sin(a * 23 + b * 9) * Math.sin(b * 17 - a * 6) + .006), z - LIE.z); U.push(i / n, j / n); if (i < n && j < n) { const o = j * (n + 1) + i; I.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); { const N = g.attributes.normal; if (N.getY(0) < 0) { g.setIndex(I.map((_, k) => I[k - k % 3 + [0, 2, 1][k % 3]])); g.computeVertexNormals(); } }
    const t = grains(), m = new THREE.MeshStandardNodeMaterial({ transparent: true, metalness: 0 }), nor = property('vec3', 'sandN'), rou = property('float', 'sandR'), blue = property('vec3', 'sandB'), level = waterAt(LIE.x, LIE.z);
    m.colorNode = Fn(() => {
      blue.assign(vec3(0));
      const p = positionWorld.xz.sub(vec2(LIE.x, LIE.z)).toVar(), a = texture(t, p.mul(4.7)).toVar(), b = texture(t, vec2(p.x.mul(.8).add(p.y.mul(.6)), p.y.mul(.8).sub(p.x.mul(.6))).mul(1.17).add(.37)).toVar(), wet = smoothstep(.36, .05, positionWorld.y.sub(level).add(b.w.sub(.5).mul(.12))).toVar();
      const c = mix(vec3(.50, .415, .30), vec3(.185, .145, .105), wet.mul(.85)).mul(a.z.mul(1.05).add(.48)).mul(b.z.mul(.42).add(.79)).toVar(), s = vec3(a.x.sub(.5).mul(1.7).add(b.x.sub(.5).mul(.45)), 0, a.y.sub(.5).mul(1.7).add(b.y.sub(.5).mul(.45))).toVar();
      If(length(p.sub(vec2(RIGHT.x * .42 + AHEAD.x * .62, RIGHT.z * .42 + AHEAD.z * .62))).lessThan(.85), () => {
        // five furrows with a small wall on both sides; the sand below is darker. After them three small dents
        Loop(8, ({ i }: any) => { const f = this.furrow.element(i), q = p.sub(f.xy), d = f.zw.sub(f.xy), r = q.sub(d.mul(bound(dot(q, d).div(max(dot(d, d), 1e-7)), 0, 1))).toVar(), l = max(length(r), 1e-5).toVar(), z = float(i).greaterThan(4.5).select(1.7, 1), w = l.div(z.mul(.0072)), v = l.sub(z.mul(.0135)).div(z.mul(.0058)), on = float(i).greaterThan(4.5).select(this.drop.w, this.deep), hole = exp(w.mul(w).negate()).mul(on).toVar(), wall = exp(v.mul(v).negate()).mul(on).toVar(); s.addAssign(vec3(r.x, 0, r.y).div(l).mul(wall.mul(v).mul(1.15).sub(hole.mul(w).mul(1.9)))); c.mulAssign(hole.mul(-.58).add(1).add(wall.mul(.14))); });
        // whatever lies on it takes the light away
        Loop(8, ({ i }: any) => { const f = this.lies.element(i), k = this.load.element(i), q = p.sub(f.xy), d = f.zw.sub(f.xy), l = length(q.sub(d.mul(bound(dot(q, d).div(max(dot(d, d), 1e-7)), 0, 1)))).div(k.x); c.mulAssign(exp(l.mul(l).negate()).mul(k.y).oneMinus()); });
        const e = length(p.sub(this.drop.xy)).toVar(); blue.assign(vec3(.02, .26, 1.05).mul(exp(e.mul(e).mul(-260)).mul(.62).add(exp(e.mul(-15)).mul(.07))).mul(this.drop.z).mul(a.z.add(.4)));
      });
      nor.assign(normalize(vec3(s.x, 1, s.z))); rou.assign(mix(.97, .50, wet.mul(b.w.mul(.8).add(.4)))); return c;
    })(); m.normalNode = transformNormalToView(nor); m.roughnessNode = rou; m.emissiveNode = blue; { const e = uv().sub(.5).abs().mul(2); m.opacityNode = smoothstep(1, .74, max(e.x, e.y).add(length(e).sub(.9).mul(.5))); }
    const mesh = new THREE.Mesh(g, m); mesh.position.set(LIE.x, 0, LIE.z); mesh.receiveShadow = true; mesh.renderOrder = 1; this.group.add(mesh); this.gone.push(g, m, t); scene.add(this.group);
  }
  /** a finger's furrow: where it began, where the tip is now (5 to 7: dents) */ dig(i: number, x0: number, z0: number, x1: number, z1: number) { (this.furrow.array[i] as THREE.Vector4).set(x0 - LIE.x, z0 - LIE.z, x1 - LIE.x, z1 - LIE.z); }
  set depth(k: number) { this.deep.value = k; }
  /** something long lies on the sand from a to b, r thick: the higher it is, the softer the shade */ shade(i: number, a: V3, b: V3, r: number) { const h = Math.max(0, (a.y + b.y) / 2 - surface((a.x + b.x) / 2, (a.z + b.z) / 2) - r * .6); (this.lies.array[i] as THREE.Vector4).set(a.x - LIE.x, a.z - LIE.z, b.x - LIE.x, b.z - LIE.z); (this.load.array[i] as THREE.Vector4).set(r * 1.45 + h * .8, .82 * Math.exp(-h * 16), 0, 0); }
  end() { this.group.removeFromParent(); for (const x of this.gone) x.dispose(); }
}

export class Dawn {
  /** seconds since it began, or -1 */ t = -1; private sand: Sand | null = null; private box = document.getElementById('lids')!; private lids = [...this.box.querySelectorAll('i')]; private light = this.box.querySelector('u')!; private head = V(); private from: V3[] | null = null; private shot = 0; private clock = 0; private near = .06; /** the lids are drawn */ private peek = false; /** a drop of living metal beside his hand: the first thing he sees of Nuvok */ private drop: THREE.Mesh; private bed = V(); private hop: V3[] = [];
  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private hero: Hero, private me: Player, private fx: Fx, private renderer: THREE.WebGPURenderer, /** a moment has come: sounds, words, the name of the chapter */ private now: (id: string, p?: P3) => void) {
    const d = this.drop = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), quicksilver()); d.visible = d.frustumCulled = false; d.castShadow = true; d.renderOrder = 4; scene.add(d);
  }
  get on() { return this.t >= 0; } /** he can't move yet */ get held() { return this.on && this.t < WAKE.end - 1.0; } /** black bars, no buttons */ get film() { return this.on && this.t < WAKE.end - 1.2; }
  begin() {
    const me = this.me; this.t = 0; this.from = null; this.shot = 0; me.stand('stand'); me.teleport(LIE.x, surface(LIE.x, LIE.z) + .04, LIE.z); me.yaw = LIE.yaw; me.stand('prone'); this.hero.body.dawn = 0; this.sand?.end(); this.sand = new Sand(this.scene); this.blink(0, 0); this.box.classList.add('on'); sandy.value = 1; soak.value = 1;
    /* a hand's breadth in front of his fingers; when he has blinked, only its tracks are left */ const at = (r: number, a: number) => { const v = V(LIE.x, 0, LIE.z).addScaledVector(RIGHT, r).addScaledVector(AHEAD, a); v.y = surface(v.x, v.z) + .012; return v; }; this.bed = at(.365, .70); this.hop = [this.bed.clone(), at(.375, .80), at(.41, .91)]; this.hop.forEach((v, i) => this.sand!.dig(5 + i, v.x, v.z, v.x + .0001, v.z)); this.drop.visible = true; this.drop.position.copy(this.bed);
  }
  /** seen enough: he stands on the beach at once */ skip() { if (this.on && this.t < WAKE.end - 1.2) { this.t = WAKE.end - 1.2; this.me.stand('stand'); this.me.yaw = START.yaw; } }
  end() { if (!this.on) return; this.t = -1; this.hero.body.dawn = -1; this.hero.eyes = this.hero.film = false; this.hero.squint = 0; this.box.classList.remove('on'); this.sand?.end(); this.sand = null; this.drop.visible = false; lap.value = 0; this.renderer.toneMappingExposure = 1.12; this.camera.near = this.near = .06; this.camera.updateProjectionMatrix(); this.me.stand('stand'); this.me.yaw = START.yaw; }
  private blink(o: number, glare: number) { this.lids.forEach((e, i) => { e.style.transform = `translateY(${(i ? 1 : -1) * o * 125}%)`; e.style.setProperty('--g', glare.toFixed(3)); }); this.light.style.opacity = String(glare); }
  /** a joint of his body in the world */ private at(i: number, o = V()) { const b = this.hero.body, p = b.rig.p, v = [0, 0, 0]; b.world(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], v); return o.set(v[0], v[1], v[2]); }

  /** The camera already stands where the game wants it. Here it goes where the scene wants it. False when all is over. */
  update(dt: number): boolean {
    if (!this.on) return false; const { me, hero, camera } = this, t0 = this.t, t = this.t += dt, once = (a: number) => t0 < a && t >= a, clock = this.clock += dt; hero.body.dawn = t; if (t >= WAKE.end) { this.end(); return false; }
    if (me.stance === 'prone' && t > WAKE.feet) me.stand('stand'); if (t > WAKE.turn) me.yaw = LIE.yaw + (START.yaw + Math.PI * 2 - LIE.yaw) * ease((t - WAKE.turn) / 1.05);
    // ---- what is heard
    if (t0 === 0) this.now('dull'); for (const a of [.30, 1.15, 2.0]) if (once(a)) this.now('heart'); for (const [a] of WAVES) if (once(a)) this.now('wave', { x: LIE.x, y: me.p.y, z: LIE.z }); if (once(1.95)) this.now('breath'); if (once(WAKE.claw)) this.now('claw', this.at(B.handR)); if (once(2.36) || once(WAKE.claw + .12)) this.now('drop'); if (once(3.56)) this.now('gone'); WAKE.cough.forEach((a, i) => { if (once(a - .03)) this.now('cough' + i, this.at(B.head)); });
    if (once(WAKE.rise + .75)) this.now('push', this.at(B.handL)); if (once(WAKE.shake)) this.now('shake', this.at(B.head)); if (once(WAKE.wide + .25)) this.now('name'); for (const a of [WAKE.feet + .1, WAKE.feet + 1.2, WAKE.turn + .35, WAKE.turn + .75]) if (once(a)) this.now('step', me.p); if (once(WAKE.up - .1)) this.now('hold'); if (once(WAKE.turn - .75)) this.now('call'); if (once(WAKE.turn + 1.1)) this.now('lost');
    lap.value = WAVES.reduce((s, [a, h]) => s + h * wave(t - a), 0);
    // ---- his eyes
    const inside = t < WAKE.out; hero.eyes = inside; hero.film = true; hero.squint = along(LOOK, t); if (inside || this.peek) { this.peek = inside; const g = inside ? along(GLARE, t) : 0; this.blink(inside ? along(LIDS, t) : 1, g * .55); this.renderer.toneMappingExposure = 1.12 * (1 + g * 1.6); if (!inside) this.box.classList.remove('on'); }
    // ---- the camera
    const n = t < WAKE.out ? 0 : t < WAKE.wide ? 1 : t < WAKE.front ? 2 : 3, cut = n !== this.shot || t0 === 0, s = [0, WAKE.out, WAKE.wide, WAKE.front][n], u = t - s, tall = camera.aspect < 1 ? 1.35 : 1; this.shot = n; const q0 = camera.quaternion.clone(), p0 = camera.position.clone(), f0 = camera.fov, up = V(0, 1, 0), look = V(), p = V(); let fov = 50, near = .06, k = 1;
    const head = this.at(B.head), H = this.head; if (cut) H.copy(head); else H.lerp(head, 1 - Math.exp(-dt * (n === 0 ? 14 : 5))); const shake = (a: number) => (Math.sin(clock * 1.7 + a) * .5 + Math.sin(clock * 2.9 + a * 2.3) * .3 + Math.sin(clock * 4.7 + a * 3.1) * .2);
    if (n === 0) { // out of his own eyes, a hand's breadth over the sand
      const lift = ease((t - 2.40) / .75) * .165 * (1 - ease((t - 3.72) / .45)), hand = this.at(B.handR).lerp(this.at(B.handR).add(this.hero.tip(2, 1).sub(this.at(B.handR))), .55), to = ease((t - 1.95) / .75) * (1 - .45 * ease((t - 3.5) / .6));
      p.copy(H).addScaledVector(AHEAD, .075).addScaledVector(RIGHT, .105 + lift * .25); p.y = Math.max(H.y + .012, surface(p.x, p.z) + .078) + lift + .0035 * shake(0); if (tall > 1) hand.lerp(this.bed, .62); /* a phone held upright shows less to the sides */ const far = RIGHT.clone().addScaledVector(AHEAD, -.20).addScaledVector(up, .06).normalize(), near1 = hand.sub(p).normalize(); look.copy(far).lerp(near1, to * (tall > 1 ? .95 : .62)).normalize().add(p);
      const roll = .20 + .34 * ease((t - 2.4) / .85) * (1 - .5 * ease((t - 3.72) / .45)) + .02 * shake(3); up.copy(AHEAD).multiplyScalar(Math.cos(roll)).add(V(0, Math.sin(roll), 0)).normalize(); fov = 62; near = .02;
    } else if (n === 1) { // close to the ground in front of his face, the camera comes up with him
      const e = ease(u / 4.6), r = ease((t - WAKE.rise - .35) / 1.5); p.set(LIE.x, 0, LIE.z).addScaledVector(dir(84 * RAD), (1.92 - .22 * e) * (tall > 1 ? 1.3 : 1)); p.y = top(p.x, p.z) + .15 + .40 * r; look.copy(H).lerp(this.at(B.spine2), .30); look.y += .02 - .03 * r; fov = 40 + 8 * r; p.x += .004 * shake(1); p.y += .004 * shake(2);
    } else if (n === 2) { // the whole lake, and he is small
      const e = u / (WAKE.front - WAKE.wide); p.set(LIE.x, 0, LIE.z).addScaledVector(dir((196 - 5 * e) * RAD), 5.6 + 1.3 * e); p.y = surface(p.x, p.z) + .85 + .55 * ease(e); look.set(LIE.x, waterAt(LIE.x, LIE.z) + 1.75, LIE.z).addScaledVector(dir(10 * RAD), 3); fov = 48;
    } else { // behind him: a wind from the shore, he holds his head, hears the voice, turns to it
      const e = ease((t - WAKE.turn - .1) / (WAKE.end - WAKE.turn - .15)), b = dir(START.yaw); p.set(me.p.x, 0, me.p.z).addScaledVector(b, -2.15).add(V(b.z, 0, -b.x).multiplyScalar(-.35)); p.y = Math.max(top(p.x, p.z) + .3, me.p.y + 1.38); look.copy(H); look.y += .02; fov = 44; k = 1 - e; p.y += .004 * shake(5); { const g = .34 * (1 - ease((t - WAKE.turn + .5) / .9)), a = me.yaw; hero.gust.set(Math.sin(a) * g, 0, Math.cos(a) * g); }
    }
    const m = new THREE.Matrix4().lookAt(p, look, up); camera.position.copy(p0).lerp(p, k); camera.quaternion.copy(q0).slerp(new THREE.Quaternion().setFromRotationMatrix(m), k); fov = f0 + (fov * tall - f0) * k; if (Math.abs(camera.fov - fov) > .02 || this.near !== near) { camera.fov = fov; this.near = camera.near = near; camera.updateProjectionMatrix(); }
    this.ground(t); this.spray(dt, t); this.live(t, clock); /* the fine sand is for the two shots close to the ground */ this.sand!.group.visible = n < 2; if (t > WAKE.shake) sandy.value = Math.min(sandy.value as number, 1 - .5 * ease((t - WAKE.shake) / .9)); return true;
  }
  /** what his hand does to the sand */
  private ground(t: number) {
    const S = this.sand; if (!S) return; const h = this.hero, dig = ease((t - WAKE.claw - .05) / .3), tips = [0, 1, 2, 3, 4].map(i => h.tip(i, 1)); if (t > WAKE.claw && !this.from) this.from = tips.map(v => v.clone()); if (this.from && t < WAKE.claw + .85) tips.forEach((v, i) => S.dig(i, this.from![i].x, this.from![i].z, v.x, v.z)); S.depth = dig;
    const hand = this.at(B.handR), palm = h.knuckle(2, 1); tips.forEach((v, i) => S.shade(i, h.knuckle(i, 1), v, .013)); S.shade(5, hand, palm, .046); S.shade(6, this.at(B.foreR), hand, .046); S.shade(7, this.at(B.head).addScaledVector(AHEAD, .02), this.at(B.head).addScaledVector(AHEAD, .14), .10);
  }
  /** it lies there, trembles when his fingers move, rises when the hand comes … and is gone when he has blinked */
  private live(t: number, clock: number) {
    const d = this.drop, S = this.sand; if (!S) return; const here = t < 3.52, stir = Math.max(0, 1 - Math.abs(t - 2.42) / .35) + .35 * ease((t - 2.8) / .2), up = ease((t - 2.85) / .28), w = 1 + .10 * Math.sin(clock * 5) + stir * .20 * Math.sin(clock * 34), y = (.70 + .85 * up) * w, r = .024 / Math.sqrt(y); d.visible = here;
    if (here) { d.scale.set(r * (1 + .10 * stir * Math.sin(clock * 27)), .024 * y, r * (1 - .10 * stir * Math.sin(clock * 27))); d.position.copy(this.bed); d.position.y += .024 * y * .72; d.rotation.set(0, clock * .8, 0); }
    const v = S.drop.value as THREE.Vector4; v.set(this.bed.x - LIE.x, this.bed.z - LIE.z, here ? .8 + .5 * up + .25 * Math.sin(clock * 5) : Math.max(0, .55 - (t - 3.52) * 1.2), here ? 0 : 1);
  }
  /** sand and water that fall off him */
  private spray(dt: number, t: number) {
    const R = Math.random, r = () => R() * 2 - 1, b = this.hero.body, floor = this.me.p.y - .05, go = (n: number) => { const x = n * dt; return Math.floor(x) + (R() < x % 1 ? 1 : 0); };
    if (b.shaking > .02) { const h = this.at(B.head), a = this.hero.body.yaw, c = Math.cos(a), s = Math.sin(a); for (let i = go(210 * b.shaking); i > 0; i--) { const w = r(), v = 1.2 + R() * 2.4; this.fx.beads.add({ x: h.x + r() * .08, y: h.y + .08 + R() * .10, z: h.z + r() * .08 }, { x: c * w * v + r() * .5, y: .4 + R() * 1.7, z: -s * w * v + r() * .5 }, .006 + R() * .010, 1.2, floor); } }
    if (t > WAKE.rise + .5 && t < WAKE.up) { const h = this.at(R() < .5 ? B.head : B.spine3); for (let i = go(t < WAKE.wide ? 16 : 7); i > 0; i--) this.fx.beads.add({ x: h.x + r() * .12, y: h.y - .05, z: h.z + r() * .12 }, { x: r() * .1, y: 0, z: r() * .1 }, .005 + R() * .006, 1, floor); }
  }
}
