import * as THREE from 'three/webgpu';
import type { Colossus } from '../sim/boss';
import type { Player } from '../sim/player';
import { G_WORLD, v3 } from '../sim/world';
import { surface, waterAt } from '../sim/terrain';
import { SUN } from './sky';
/** The scenes in which a guardian wakes up. The camera leaves the player, shows him or her, and comes back.
 *  All times are the times of the waking itself (below 0 = the silence before it), so pictures, sounds and body always fit together. */
type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ease = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, out = (x: number) => 1 - (1 - clamp(x, 0, 1)) ** 3, top = (x: number, z: number) => Math.max(surface(x, z), waterAt(x, z));
interface Cam { p: V3; at: V3; fov: number; roll: number; /** turns the camera aside, so that he stands beside the middle: part of the picture's width */ aside: number }
/** the stage: guardian, hero, the direction from one to the other, his right hand, and the side the camera stands on */
interface Stage { b: Colossus; me: Player; P: V3; H: V3; f: V3; r: V3; s: number; dt: number; /** a place seen from the guardian: ahead (to the hero), to the side, over ground or water */ on(ahead: number, side: number, up: number): V3; /** around the guardian: angle from the direction to the hero, distance, height */ az(a: number, d: number, up: number): V3; /** the same seen from the hero: ahead is towards the guardian */ by(ahead: number, side: number, up: number): V3; /** follows a moving part softly, so that its movement can be seen */ soft(n: string, p: { x: number; y: number; z: number }, speed: number): V3; /** seconds since his voice broke out */ howl: number }
interface Shot { t: number; /** the side that is wanted if both are free: 1 = the hero stands on the right, next to the name */ side?: 1; /** seconds in which the picture glides here from the one before; none = a cut */ glide?: number; cam(s: number, k: number, c: Cam, S: Stage): void }
interface Scene { shots: Shot[]; hush: number; /** the player can move again; the scene is over; the name appears and goes */ free: number; end: number; name: [number, number]; roar: number }
/** The camera falls back while the lens pulls closer: he stays as large as he was, and what is behind him grows. */
const loom = (c: Cam, S: Stage, d: number, size: number, side: number, up: number, y: number) => { const far = S.H.clone().setY(S.H.y + 1.5), b = S.by(-d, side, up).setY(S.H.y + up), dir = b.clone().sub(far), l = dir.length(); dir.divideScalar(l); const free = S.me.w.ball(v3(far.x, far.y, far.z), v3(dir.x, dir.y, dir.z), l, .3, G_WORLD, S.me.body); d *= clamp(free / l, .35, 1); c.p.copy(far).addScaledVector(dir, Math.min(l, free)); c.p.y = Math.max(c.p.y, top(c.p.x, c.p.z) + .4); c.fov = 2 * Math.atan(size / d) * 57.3; c.at.copy(S.P).setY(S.P.y + y); };

const NINE: Scene = { hush: 3, free: 4.75, end: 5.0, name: [2.95, 6.6], roar: 2.7, shots: [
  // silence: he is small, and the thing in front of him becomes larger and larger
  { t: -3, glide: 1.0, cam(_s, k, c, S) { loom(c, S, 3.7 + 6.2 * ease(k), 1.86, 1.35, 1.25 + .35 * k, 4.6); } },
  // from below into the dark face: the eye wakes, the head comes up, he looks for you left and right
  { t: -.42, cam(_s, k, c, S) { const h = S.b.parts.head.p, g = S.b.fwd, q = S.soft('head', h, 2.4), e = ease(k * 1.15), a = 4.9 - 1.1 * e, w = (1.9 - 1.0 * e) * S.s; c.p.set(q.x + g.x * a - g.z * w, q.y - 2.3 + 1.7 * e, q.z + g.z * a + g.x * w); c.at.set(q.x + g.x * .3, q.y + .35, q.z + g.z * .3); c.fov = 38 - 4 * k; c.roll = .06 * S.s * (1 - k); } },
  // he stands up, and up, and opens; the voice throws the camera back
  { t: 1.82, cam(_s, k, c, S) { const h = S.soft('head', S.b.parts.head.p, 3.2), u = S.howl > 0 ? out(S.howl * 2.4) : 0; c.p.copy(S.on(12.4 - 1.6 * ease(k * 1.6) + 3.4 * u, 5.2, .75 + .5 * u)); c.at.set(S.P.x + (h.x - S.P.x) * .6, S.P.y + (h.y - S.P.y) * .72 + .4, S.P.z + (h.z - S.P.z) * .6); c.fov = 60 + 9 * u; c.roll = -.03 * S.s; c.aside = .1; } },
  // what the voice does to a man
  { t: 3.3, cam(s, k, c, S) { c.p.copy(S.by(2.7 - .5 * ease(k), 1.05, 0)).setY(S.H.y + 1.12); c.at.copy(S.H).setY(S.H.y + 1.22 + .05 * k); c.fov = 41; c.roll = .02 * S.s; void s; } },
  // and there he stands
  { t: 4.12, side: 1, cam(s, _k, c, S) { loom(c, S, 7.4 - .5 * Math.min(1, s), 2.05, 1.5, .85, 6.2); c.aside = .07; } },
] };
const TOW: Scene = { hush: 3.8, free: 5.6, end: 5.9, name: [3.95, 7.6], roar: 3.62, shots: [
  // the lake shows somebody who is not there: a giant stands in a blue world, then the picture turns around, and there is only empty air
  { t: -3.8, cam(_s, k, c, S) { const e = ease((k - .40) / .6); c.p.copy(S.az(1.80 - .12 * k, 31 - 4 * k, 1.5)); c.at.copy(S.az(0, 2, 0)).setY(S.P.y - 6.4 + 7.6 * e); c.fov = 52 - 4 * e; c.roll = Math.PI * (1 - e) * S.s; } },
  // over his shoulder into the water: she looks back at him
  { t: -1.45, cam(_s, k, c, S) { const h = S.b.parts.head.p, q = S.soft('mirror', { x: h.x, y: 2 * S.P.y - h.y, z: h.z }, 3); c.p.copy(S.by(-2.5 + .35 * k, .95, 0)).setY(S.H.y + 2.5 + .15 * k); c.at.copy(q); c.fov = 38 - 5 * ease(k); c.aside = -.06; c.roll = .05 * S.s; } },
  // the first hand breaks the surface right in front of the camera, far behind it stands a small man
  { t: .12, cam(_s, k, c, S) { const h = S.soft('hand', (S.b as any).long.arm[S.s > 0 ? 'R' : 'L'].W, 9); c.p.copy(S.on(-.6 - .8 * k, 12.6, .75)); c.at.copy(S.on(9, 5.6, 1.6)); c.at.y += clamp(h.y - S.P.y - 1.5, 0, 14) * .42; c.fov = 60; c.roll = -.05 * S.s; } },
  // then only her eyes; then the lake tears open
  { t: 1.86, cam(s, _k, c, S) { const h = S.soft('head', S.b.parts.head.p, 5), u = out((s - .78) * 1.3); c.p.copy(S.az(.62, 15 + 7 * u, .75 + .6 * u)); c.at.set(h.x + (S.P.x - h.x) * .4 * u, S.P.y + .9 + Math.max(h.y - S.P.y, 0) * .66 * u, h.z + (S.P.z - h.z) * .4 * u); c.fov = 40 + 24 * u; } },
  // the voice
  { t: 3.46, cam(_s, _k, c, S) { const h = S.soft('head2', S.b.parts.head.p, 3), u = S.howl > 0 ? out(S.howl * 2) : 0; c.p.copy(S.az(.92, 27 + 2.5 * u, 1.3)); c.at.set(S.P.x + (h.x - S.P.x) * .75, S.P.y + (h.y - S.P.y) * .70, S.P.z + (h.z - S.P.z) * .75); c.fov = 52 + 7 * u; c.roll = .04 * S.s; c.aside = .16; } },
  // over his shoulder, and she is everywhere above him
  { t: 5.05, side: 1, cam(s, _k, c, S) { loom(c, S, 6.6 - .5 * Math.min(1, s), 2.3, 1.4, .7, 9); } },
] };

export class Intro {
  on = false; /** 0..1: how much of the picture belongs to the scene */ k = 0; t = 0; private u = 0; private sc: Scene = NINE; private S: Stage; private i = -1; private c: Cam = { p: V(), at: V(), fov: 50, roll: 0, aside: 0 }; private was: Cam = { p: V(), at: V(), fov: 50, roll: 0, aside: 0 }; private s: number[] = []; private softs: Record<string, V3> = {}; private done = new Set<string>(); private glide = 1; private time = 0; private back = false;
  /** cue: names of moments for sound and gestures: roar, name, end */
  constructor(private cue: (id: string) => void) { this.S = { P: V(), H: V(), f: V(), r: V(), s: 1, dt: 0, howl: -1 } as any; const S = this.S; S.on = (a, w, up) => { const x = S.P.x + S.f.x * a + S.r.x * w * S.s, z = S.P.z + S.f.z * a + S.r.z * w * S.s; return V(x, top(x, z) + up, z); }; S.az = (a, d, up) => { const w = a * S.s, x = S.P.x + (S.f.x * Math.cos(w) + S.r.x * Math.sin(w)) * d, z = S.P.z + (S.f.z * Math.cos(w) + S.r.z * Math.sin(w)) * d; return V(x, top(x, z) + up, z); }; S.by = (a, w, up) => { const x = S.H.x - S.f.x * a + S.r.x * w * S.s, z = S.H.z - S.f.z * a + S.r.z * w * S.s; return V(x, Math.max(top(x, z), S.H.y - 1) + up, z); }; S.soft = (n, p, v) => { const q = this.softs[n]; if (!q) return this.softs[n] = V(p.x, p.y, p.z); return q.lerp(V(p.x, p.y, p.z), 1 - Math.exp(-v * S.dt)); }; }
  static hush(b: Colossus) { return (b.name === 'UNDERTOW' ? TOW : NINE).hush; }
  /** true while the player has to watch */ get hold() { return this.on && this.t < this.sc.free; }
  get named() { return this.t > this.sc.name[0] && this.t < this.sc.name[1] && !this.back; }
  begin(b: Colossus, me: Player) {
    const S = this.S; this.sc = b.name === 'UNDERTOW' ? TOW : NINE; this.on = true; this.back = false; this.u = this.k = 0; this.i = -1; this.t = b.t; this.softs = {}; this.done.clear(); S.b = b; S.me = me; S.howl = -1; S.H.set(me.p.x, me.p.y, me.p.z); this.stage(); this.glide = this.sc.shots[0].glide ?? 0;
    // for every picture the side from which nothing stands in the way
    const L = this.sc.shots.length; let last = 1; this.s = this.sc.shots.map((q, i) => { const bad = [1, -1].map(s => { S.s = s; let n = (s === last ? 0 : .5) + (q.side && s !== q.side ? 1.2 : 0); const T = (this.sc.shots[i + 1]?.t ?? this.sc.end) - q.t; for (const k of [0, .5, 1]) { this.softs = {}; const c: Cam = { p: V(), at: V(), fov: 50, roll: 0, aside: 0 }; q.cam(k * T, k, c, S); const d = c.p.clone().sub(c.at), l = d.length(); d.divideScalar(l || 1); const free = me.w.ball(v3(c.at.x, Math.max(c.at.y, top(c.at.x, c.at.z) + .3), c.at.z), v3(d.x, d.y, d.z), l, .2, G_WORLD, me.body); n += 1 - clamp(free / l, 0, 1); { /* nothing big close to the lens either */ const x = new THREE.Vector3(-d.z, 0, d.x).normalize(), tan = Math.tan(c.fov * .00873); for (const [u, w] of [[-1.1, 0], [1.1, 0], [-.6, .3], [.6, .3]]) { const r = d.clone().negate().addScaledVector(x, -u * tan).add(V(0, w * tan, 0)).normalize(), m = Math.min(9, l * .7), o = me.w.ball(v3(c.p.x, c.p.y, c.p.z), v3(r.x, r.y, r.z), m, .1, G_WORLD, me.body); n += .22 * (1 - o / m); } } if (d.y > 0 && waterAt(c.at.x, c.at.z) > surface(c.at.x, c.at.z) && c.at.y < waterAt(c.at.x, c.at.z)) n += Math.max(0, -(d.x * SUN.x + d.z * SUN.z) + d.y * SUN.y - .8) * 5; } return n; }); last = bad[0] <= bad[1] ? 1 : -1; return last; }); this.softs = {}; void L;
  }
  /** the player has seen enough */ skip() { if (!this.on) return; const b = this.S.b; if (b.state === 'wake' && b.t < 0) b.t = -1 / 60; this.finish(); }
  private finish() { this.on = false; this.back = true; this.cue('end'); }
  private stage() { const { S } = this, b = S.b; S.P.set(b.p.x, top(b.p.x, b.p.z), b.p.z); S.f.set(S.H.x - S.P.x, 0, S.H.z - S.P.z); if (S.f.lengthSq() < 1) S.f.set(0, 0, 1); S.f.normalize(); S.r.set(-S.f.z, 0, S.f.x); }
  private once(id: string) { if (this.done.has(id)) return false; this.done.add(id); return true; }
  update(dt: number, hero: V3, cam: THREE.PerspectiveCamera) {
    if (!this.on && this.u <= 0) return; const { S, sc } = this, b = S.b; this.time += dt; S.dt = dt; S.H.copy(hero); this.stage(); this.t = b.state === 'wake' ? b.t : this.t + dt;
    if (this.on) { if (b.state === 'sleep' || b.state === 'gone' || b.state === 'dead' || S.me.dead > 0) this.finish(); else if (this.t >= sc.end) this.finish(); if (this.t >= sc.roar && this.once('roar')) this.cue('roar'); if (this.t >= sc.name[0] && this.once('name')) this.cue('name'); }
    S.howl = this.t - sc.roar; this.u = clamp(this.u + (this.on ? this.glide ? dt / this.glide : 1 : -dt / .9), 0, 1); this.k = ease(this.u);
    let i = 0; while (i < sc.shots.length - 1 && this.t >= sc.shots[i + 1].t) i++; const q = sc.shots[i], T = (sc.shots[i + 1]?.t ?? sc.end) - q.t; if (i !== this.i) { this.i = i; this.was = { ...this.c, p: this.c.p.clone(), at: this.c.at.clone() }; } S.s = this.s[i] ?? 1;
    const s = Math.max(0, this.t - q.t), c = this.c; c.roll = c.aside = 0; q.cam(s, clamp(s / T, 0, 1), c, S); if (q.glide && i > 0 && s < q.glide) { const w = ease(s / q.glide), o = this.was; c.p.lerpVectors(o.p, c.p, w); c.at.lerpVectors(o.at, c.at, w); c.fov = o.fov + (c.fov - o.fov) * w; c.roll = o.roll + (c.roll - o.roll) * w; c.aside = o.aside + (c.aside - o.aside) * w; }
    // a hand holds the camera
    const h = this.time, n = c.fov / 50, e = V(Math.sin(h * 1.3) + Math.sin(h * 2.9 + 1) * .5, Math.sin(h * 1.7 + 2) + Math.sin(h * 3.3) * .5, Math.sin(h * 1.1 + 4)); c.p.addScaledVector(e, .012); c.p.y = Math.max(c.p.y, top(c.p.x, c.p.z) + .22);
    const m = new THREE.Matrix4().lookAt(c.p, c.at, V(0, 1, 0)), Q = new THREE.Quaternion().setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(e.y * .0022 * n, e.x * .0026 * n + Math.atan(c.aside * 2 * Math.tan(c.fov * .00873) * Math.max(1, cam.aspect)), c.roll + e.z * .002)));
    cam.position.lerp(c.p, this.k); cam.quaternion.slerp(Q, this.k); const f = cam.aspect < 1 ? Math.min(100, c.fov * 1.5) : c.fov; cam.fov += (f - cam.fov) * this.k; cam.updateProjectionMatrix();
  }
}
