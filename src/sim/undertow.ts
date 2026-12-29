import { World, V3, v3, DT, rot, qmul, yq } from './world';
import { MIRROR } from './terrain';
import { TEMPLE } from './level';
import { wrap } from './player';
import type { Player } from './player';
import { Colossus, Attack, Kit } from './boss';

const W = MIRROR, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, span = (t: number, a: number, b: number) => ease((t - a) / (b - a)), R = Math.random;
const add = (a: V3, b: V3, k = 1) => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), sub = (a: V3, b: V3) => v3(a.x - b.x, a.y - b.y, a.z - b.z), len = (a: V3) => Math.hypot(a.x, a.y, a.z), nrm = (a: V3) => { const l = len(a) || 1; return v3(a.x / l, a.y / l, a.z / l); };
/** joints along her neck; the picture bends the neck mesh over them */
export const JOINTS = 14, NECK = 22.4;
export const TOW_PARTS = ['head', 'core', 'torso', 'pearl0', 'pearl1', 'pearl2', 'n0', 'n1', 'n2', 'n3', 'n4', 'handR', 'handL'] as const;
const BOX: Kit['box'] = { head: [1.3, 1.2, 3.0, 0, .4, -1.6], core: [1, 1.3, .8, 0, 0, 0], pearl0: [.72, .72, .72, 0, 0, 0], pearl1: [.72, .72, .72, 0, 0, 0], pearl2: [.72, .72, .72, 0, 0, 0], n0: [2.5, 1.8, 2.3, 0, 0, .3], n1: [1.9, 1.6, 1.8, 0, 0, .25], n2: [1.3, 1.7, 1.2, 0, 0, .3], n3: [1.1, 1.7, 1.0, 0, 0, .3], n4: [.95, 1.7, .9, 0, 0, .25], handR: [1.3, 2.2, .8, 0, -1.6, 0], handL: [1.3, 2.2, .8, 0, -1.6, 0] };
/** a crescent of water that runs over the lake; a wall of water with holes to jump through */
export interface Blade { x: number; z: number; dx: number; dz: number; sp: number; w: number; h: number; t: number; hit: boolean }
export interface Wall { d: number; dx: number; dz: number; sp: number; t: number; hit: boolean; holes: { s: number; y: number; r: number }[] }
export interface Frame { p: V3; yaw: number; fire: boolean; k: number }
type Tow = Undertow;
/** she stands between the stepping stones and the ring of columns */ const RAD = 20.6;

/** UNDERTOW. She stands in the lake and you do not see her: only the water shows her. Break her pearls and she falls out of the reflection. */
export class Undertow extends Colossus {
  /** place around the temple, how deep she has sunk 0..1, how solid she is 0..1, jaw */ th = 0; sink = 1; solid = 0; seen = 0; jaw = 0; headTo = v3(); headAt = v3(); private hv = v3(); look = v3(); radius = RAD; private slack = 1; hands = { R: v3(), L: v3() }; spine: V3[] = []; frames: { x: number; y: number; z: number; w: number }[] = [];
  pearl = [1, 1, 1]; pearlMax = 1; rain: { t: number; k: number; dry: { x: number; z: number; r: number }[] } | null = null; blades: Blade[] = []; walls: Wall[] = []; bites: { x: number; y: number; z: number; r: number; t: number; T: number }[] = []; geysers: { x: number; z: number; on: number; r: number }[] = [];
  hist: Frame[] = []; clone: { i: number; t: number; cd: number; hit: number; p: V3; yaw: number; k: number } | null = null; tick = 0; sky: { h: number; t: number; T: number; ring: number; gold: boolean; way: string; fall: number; heart: V3 } | null = null; made = false; fired = false;
  constructor(w: World, me: Player) { super(w, me, KIT); this.made = true; this.reset(1); }
  get gy() { return W; }
  get dist() { return Math.hypot(this.me.p.x - this.p.x, this.me.p.z - this.p.z); }
  targets() { const o: V3[] = []; if (this.pose.open > .5) o.push(this.parts.core.p); if (this.sink < .6) { for (let i = 0; i < 3; i++) if (this.pearl[i] > 0) o.push(this.parts['pearl' + i].p); o.push(this.parts.head.p); } return o; }
  reset(rank = this.rank) {
    if (!this.made) return; this.rank = clamp(rank, 1, 5); this.state = 'sleep'; this.t = 0; this.phase = 0; this.max = this.hp = 10400 * (1 + .30 * (this.rank - 1)); this.pearlMax = 900 * (1 + .25 * (this.rank - 1)); this.pearl = [1, 1, 1].map(() => this.pearlMax); this.marks = []; this.rings = []; this.beams = []; this.atk = null; this.cools = {}; this.last = ''; this.away = 0; this.poise = 1; this.next = null; this.endFinal(); this.swarm?.clear(); this.calm();
    this.pose.open = 0; this.sink = 1; this.solid = 0; this.seen = 0; this.th = -.6; this.radius = RAD; this.slack = 1; this.place(); this.headTo = v3(this.p.x, W - 10, this.p.z); this.headAt = { ...this.headTo }; this.hv = v3(); this.look = v3(-Math.cos(this.th), 0, -Math.sin(this.th)); this.solve();
    for (const n in this.bodies) { const x = this.bodies[n]; x.c.setEnabled(true); x.b.setTranslation(this.parts[n].p, true); }
  }
  /** everything she has thrown is gone */
  private calm() { this.rain = null; this.blades = []; this.walls = []; this.bites = []; this.geysers = []; this.clone = null; this.foes = []; this.sky = null; }
  private place() { this.p = v3(TEMPLE.x + Math.cos(this.th) * this.radius, W, TEMPLE.z + Math.sin(this.th) * this.radius); }
  protected clear() { this.atk = null; this.beams = []; this.rain = null; this.clone = null; this.foes = []; this.bites = []; }
  protected endFinal() { this.final = null; this.sky = null; this.geysers = []; this.suns = []; this.ghosts = []; }
  hit(part: string, dmg: number, at: V3) {
    if (this.state === 'sleep') { this.wake(); return 0; } if (this.state === 'dead' || this.state === 'gone' || this.state === 'wake') return 0; const n = part.startsWith('pearl') ? +part[5] : -1; let k = .16, level = 0;
    if (part === 'core' && this.pose.open > .5) { k = 2.3; level = 2; } else if (part === 'head') { k = this.pose.open > .5 ? 1.2 : .8; level = 1; } else if (n >= 0 && this.pearl[n] > 0) { k = 1; level = 2; }
    this.seen = Math.min(1, this.seen + (level ? .5 : .25)); const d = dmg * k; this.parts[part].hit = level ? 1 : .35; if (level) this.hurtT = .12; this.hp -= d; this.gild(part, dmg);
    if (n >= 0 && this.pearl[n] > 0) { this.pearl[n] -= dmg; if (this.pearl[n] <= 0) { this.w.emit({ t: 'bossbreak', p: { ...at } }); if (!this.final) this.stagger('R'); } }
    if (level) this.shake(d / 7600); this.phases(); return level;
  }
  /** a charged shot into her head while the ring is gold splits the falling lake */
  private gild(part: string, dmg: number) { const s = this.sky; if (s && s.gold && !s.way && part === 'head' && dmg > 90) { s.way = 'clash'; } }
  protected stagger(_s: 'R' | 'L') { this.state = 'stagger'; this.t = 0; this.mem = {}; this.clear(); this.walls = []; this.blades = []; this.swarm.scatter(); }
  protected die() { super.die(); this.calm(); }
  protected phases() { super.phases(); }
  say(id: string, s = 1, p = this.parts.head.p) { this.w.emit({ t: 'bosscue', id, s, p: { ...p } }); }
  get eye2() { return add(this.parts.head.p, rot(this.parts.head.q, v3(0, 1.2, -4))); }
  splash(p: V3, r: number, big = false) { this.w.emit({ t: 'water', p: { ...p }, r, big }); }
  blade(from: number, off: number, sp: number, h = 1.65) { const a = from, dx = -Math.cos(a), dz = -Math.sin(a), me = this.me.p; this.blades.push({ x: me.x - dx * 46 - dz * off, z: me.z - dz * 46 + dx * off, dx, dz, sp, w: 5.5, h, t: 0, hit: false }); }
  /** height of the player's feet over the lake */
  get up() { return this.me.p.y - W; }

  step() {
    this.t += DT; this.tick++; this.hurtT -= DT; const me = this.me, near = Math.hypot(me.p.x - TEMPLE.x, me.p.z - TEMPLE.z); for (const n of TOW_PARTS) this.parts[n].hit = Math.max(0, this.parts[n].hit - DT * 5); this.seen = Math.max(0, this.seen - DT * .9);
    // she remembers the last ten seconds of you
    if (this.state === 'fight') { this.hist.push({ p: { ...me.p }, yaw: me.yaw, fire: this.fired, k: this.tick }); if (this.hist.length > 640) this.hist.shift(); } this.fired = false;
    if (this.state === 'sleep') { if (near < 34 && !me.dead && me.suit) this.wake(); if ((this.state as string) === 'sleep') { this.th += .05 * DT; this.place(); /* nobody can see her, but the lake shows her standing there, watching */ this.sink = 0; const d = nrm(sub(me.p, this.p)), q = this.w.time; this.headTo = v3(this.p.x + d.x * 5 + Math.cos(q * .4) * 1.6, W + 14 + Math.sin(q * .6), this.p.z + d.z * 5 + Math.sin(q * .5) * 1.6); this.headAt = { ...this.headTo }; this.look = nrm(sub(add(me.p, v3(0, 1, 0)), this.headAt)); this.solve(); return; } }
    if (this.state === 'gone') return;
    if (this.active && this.state !== 'dead') { this.away = near > this.arena.r + 34 || me.dead > 0 ? this.away + DT : 0; if (this.away > (me.dead > 0 ? 1.7 : 5)) { this.w.emit({ t: 'bossreset' }); this.reset(); return; } }
    this.poise = Math.min(1, this.poise + .012 * DT); let sink = 0, solid = 0, open = 0, jaw = .12 + .08 * Math.sin(this.w.time * 1.1), stiff = 3.2, turn = .30;
    const to = Math.atan2(me.p.z - TEMPLE.z, me.p.x - TEMPLE.x), home = () => { const d = nrm(sub(me.p, this.p)), s = this.w.time; return v3(this.p.x + d.x * 6 + Math.cos(s * .5) * 2.2, W + 13.5 + Math.sin(s * .8) * 1.4, this.p.z + d.z * 6 + Math.sin(s * .63) * 2.2); };
    if (this.state === 'wake') {
      const t = this.t; sink = t < 1 ? 1 : 1 - span(t, 1, 3.4); this.radius = RAD; if (t < .1) this.th = to + Math.PI; this.headTo = v3(this.p.x + (TEMPLE.x - this.p.x) * .2, W - 6 + 25 * span(t, 1.1, 3.6) - 4 * span(t, 3.6, 4.4), this.p.z + (TEMPLE.z - this.p.z) * .2); jaw = span(t, 3.4, 3.9) * (1 - span(t, 5.2, 5.8)); solid = span(t, 1.4, 2.4) * (1 - span(t, 4.9, 6.2)); if (Math.abs(t - 1.5) < DT / 2 + 1e-6) this.splash(this.p, 7, true); if (Math.abs(t - 3.6) < DT / 2 + 1e-6) this.w.emit({ t: 'roar', big: true, p: { ...this.parts.head.p } }); if (t > 6.4) { this.state = 'fight'; this.t = 0; this.wait = .4; }
    } else if (this.state === 'fight') {
      this.wait -= DT * this.speedUp; for (const k in this.cools) this.cools[k] -= DT; this.radius += (RAD - this.radius) * DT; this.headTo = home(); this.hands.R = v3(); this.hands.L = v3();
      if (this.atk) { this.at += DT * this.speedUp; const c = this.mem as Record<string, any>; c.sink = 0; c.solid = 0; c.jaw = undefined; c.turn = undefined; c.stiff = undefined; this.atk.run(this, this.at, this.at <= DT * this.speedUp + 1e-6); if (this.state === 'fight' && this.atk) { sink = c.sink; solid = c.solid; jaw = c.jaw ?? jaw; turn = c.turn ?? turn; stiff = c.stiff ?? stiff; if (this.at > this.atk.dur) { this.clear(); this.endFinal(); this.wait = 1.0 - this.phase * .22; if (this.next) { const n = this.next; this.next = null; this.begin(n); } } } }
      else if (this.wait <= 0 && !me.dead) { let L = this.list().filter(a => (this.cools[a.id] ?? 0) <= 0 && a.id !== this.last); if (!L.length) L = this.list().filter(a => a.id !== this.last); if (L.length) this.begin(L[R() * L.length | 0]); }
      // she drifts around the temple, always a little to the side of where you look for her
      const want = to + .55 * Math.sin(this.w.time * .13), e = wrap(want - this.th); if (sink < .5) this.th += clamp(e, -turn * DT * this.speedUp, turn * DT * this.speedUp);
    } else if (this.state === 'stagger') {
      // out of the reflection: she turns solid and her head crashes onto the stones
      const t = this.t, k = span(t, 0, .8) * (1 - span(t, 6.2, 7.4)); solid = Math.max(k, t < 6 ? 1 : 0); open = k; stiff = 7; this.radius += (17.5 - this.radius) * 2 * DT * k; const d = nrm(v3(TEMPLE.x - this.p.x, 0, TEMPLE.z - this.p.z)), hr = 6.2; this.headTo = v3(TEMPLE.x - d.x * hr, W + 1.6 + 12 * (1 - k), TEMPLE.z - d.z * hr); jaw = .25 + .1 * Math.sin(t * 5); if (Math.abs(t - .75) < DT / 2 + 1e-6) { this.w.emit({ t: 'thud', p: { ...this.headTo }, v: 2.2 }); this.splash(v3(TEMPLE.x - d.x * 12, W, TEMPLE.z - d.z * 12), 6, true); } if (t > 7.4) { this.state = 'fight'; this.t = 0; this.wait = .2; }
    } else if (this.state === 'dead') {
      // she lays her head down in front of you, lets the light of her heart rise, and turns to water
      const t = this.t, d = nrm(v3(TEMPLE.x - this.p.x, 0, TEMPLE.z - this.p.z)); solid = 1; open = 1 - span(t, 7, 8); this.radius += (17.5 - this.radius) * 1.4 * DT; this.headTo = v3(TEMPLE.x - d.x * 7, W + 2.2 + 9 * (1 - span(t, 0, 2.6)) + .3 * Math.sin(t * 1.2), TEMPLE.z - d.z * 7); jaw = .15 * (1 - span(t, 2, 3)); stiff = 3; sink = span(t, 9.4, 13); if (Math.abs(t - 9.6) < DT / 2 + 1e-6) this.splash(this.p, 9, true); if (t > 15) { this.state = 'gone'; for (const n in this.bodies) this.bodies[n].c.setEnabled(false); this.w.emit({ t: 'bossgone' }); return; }
    }
    this.place(); this.sink += clamp(sink - this.sink, -DT * 1.6, DT * 1.9); this.solid += (solid - this.solid) * Math.min(1, 6 * DT); this.jaw += (jaw - this.jaw) * Math.min(1, 9 * DT); this.pose.open += (open - this.pose.open) * Math.min(1, 6 * DT);
    const g = add(this.headTo, v3(0, -24 * this.sink, 0)), a = this.headAt, v = this.hv; for (const k of ['x', 'y', 'z'] as const) { v[k] += ((g[k] - a[k]) * stiff * stiff - v[k] * 2 * .72 * stiff) * DT; a[k] += v[k] * DT; }
    const lk = nrm(sub(add(me.p, v3(0, 1, 0)), a)), lt = this.state === 'dead' || this.state === 'stagger' ? nrm(v3(TEMPLE.x - a.x, -.4, TEMPLE.z - a.z)) : lk; this.look = nrm(add(this.look, sub(lt, this.look), Math.min(1, 5 * DT)));
    this.solve(); if (this.active) { this.hazard2(); this.swarm.step(); }
    for (const n in this.bodies) { const q = this.parts[n], b = this.bodies[n].b; b.setNextKinematicTranslation(q.p); b.setNextKinematicRotation(q.q); }
  }
  protected solve() {
    if (!this.made) return; const H = this.headAt, down = this.sink * 18, base = v3(this.p.x, W - 3.2 - down, this.p.z), l = this.look, back = v3(H.x - l.x * 1.2, H.y - l.y * 1.2 - .2, H.z - l.z * 1.2), K = this.slack, D = Math.max(6, len(sub(back, base))) * K, c1 = add(base, v3(-(H.x - base.x) * .22, D * .62, -(H.z - base.z) * .22)), c2 = add(back, v3(-l.x * D * .34, .15 * D, -l.z * D * .34)), t = this.w.time, P: V3[] = [];
    const bz = (u: number) => { const q = 1 - u, A = q * q * q, B = 3 * q * q * u, C = 3 * q * u * u, E = u * u * u; return v3(A * base.x + B * c1.x + C * c2.x + E * back.x, A * base.y + B * c1.y + C * c2.y + E * back.y, A * base.z + B * c1.z + C * c2.z + E * back.z); };
    // even steps along the curve, with a slow wave running up
    const n = 40, S: V3[] = [], L = [0]; for (let i = 0; i <= n; i++) { S.push(bz(i / n)); if (i) L.push(L[i - 1] + len(sub(S[i], S[i - 1]))); } this.slack = clamp(K + (NECK - L[n]) * .012, .15, 2.4); let j = 0; const sx = -l.z, sz = l.x; for (let k = 0; k < JOINTS; k++) { const w = k / (JOINTS - 1) * L[n]; while (j < n - 1 && L[j + 1] < w) j++; const f = (w - L[j]) / (L[j + 1] - L[j] || 1), u = k / (JOINTS - 1), o = Math.sin(t * 1.5 - k * .6) * .55 * Math.sin(Math.PI * u), q = add(S[j], sub(S[j + 1], S[j]), f); P.push(v3(q.x + sx * o, q.y, q.z + sz * o)); } this.spine = P;
    // turn of every joint: along the neck = +y, belly = -z towards the look
    this.frames = P.map((p, k) => { const y = nrm(sub(P[Math.min(JOINTS - 1, k + 1)], P[Math.max(0, k - 1)])), f0 = k > JOINTS - 4 ? add(l, v3(0, -1, 0), .5) : nrm(v3(H.x - base.x, 0, H.z - base.z)); const d = f0.x * y.x + f0.y * y.y + f0.z * y.z, f = nrm(add(f0, y, -d)), z = v3(-f.x, -f.y, -f.z), x = v3(y.y * z.z - y.z * z.y, y.z * z.x - y.x * z.z, y.x * z.y - y.y * z.x); return quat(x, y, z); });
    const on = (h: number, o: V3) => { const u = clamp((h / NECK) * (JOINTS - 1), 0, JOINTS - 1.001), k = u | 0, f = u - k, p = add(P[k], sub(P[k + 1], P[k]), f), q = this.frames[f < .5 ? k : k + 1]; return { p: add(p, rot(q, o)), q }; }, put = (n: string, x: { p: V3; q: any }) => { this.parts[n].p = x.p; this.parts[n].q = x.q; };
    const yaw = Math.atan2(-l.x, -l.z), pt = Math.asin(clamp(l.y, -.95, .95)), hq = qmul(yq(yaw), { x: Math.sin(pt / 2), y: 0, z: 0, w: Math.cos(pt / 2) }); put('head', { p: { ...H }, q: hq }); put('core', on(3.6, v3(0, 0, -1.9))); put('torso', on(3.6, v3(0, -1.6, 0))); put('pearl0', on(8.9, v3(0, 0, -1.72))); put('pearl1', on(12.6, v3(0, 0, -1.32))); put('pearl2', on(16.2, v3(0, 0, -1.16))); [2.2, 5.6, 10.6, 14.4, 18.4].forEach((h, i) => put('n' + i, on(h, v3())));
    // hands rest on the water and rise when she uses them
    const f = nrm(v3(H.x - base.x, 0, H.z - base.z)), s = v3(-f.z, 0, f.x); for (const k of ['R', 'L'] as const) { const g = k === 'R' ? 1 : -1, o = this.hands[k]; const p = v3(this.p.x + f.x * (4.8 + o.z) + s.x * g * (6.6 + o.x), W + 1.1 + o.y + Math.sin(t * .9 + g) * .4 - down, this.p.z + f.z * (4.8 + o.z) + s.z * g * (6.6 + o.x)); this.parts['hand' + k].p = p; this.parts['hand' + k].q = qmul(yq(Math.atan2(-f.x, -f.z)), { x: Math.sin(.45), y: 0, z: 0, w: Math.cos(.45) }); }
  }
  private hazard2() {
    const me = this.me, up = this.up, deep = me.under ? W - me.p.y : 0;
    const rn = this.rain; if (rn && rn.k > .5 && !me.under && this.tick % 10 === 0 && !rn.dry.some(d => Math.hypot(me.p.x - d.x, me.p.z - d.z) < d.r)) this.strike(3, v3(me.p.x, W - 1, me.p.z), 'rain');
    for (const b of this.blades) { b.t += DT; b.x += b.dx * b.sp * DT; b.z += b.dz * b.sp * DT; if (b.hit) continue; const x = me.p.x - b.x, z = me.p.z - b.z, al = x * b.dx + z * b.dz, off = Math.abs(x * b.dz - z * b.dx); if (Math.abs(al + off * off * .055) < .75 && off < b.w && up < b.h && deep < 1.6) { b.hit = true; this.strike(14, v3(me.p.x - b.dx, me.p.y, me.p.z - b.dz), 'blade'); } } this.blades = this.blades.filter(b => b.t < 92 / b.sp);
    for (const q of this.walls) { q.t += DT; q.d += q.sp * DT; if (q.hit) continue; const x = me.p.x - TEMPLE.x, z = me.p.z - TEMPLE.z, al = x * q.dx + z * q.dz - q.d, s = -x * q.dz + z * q.dx; if (Math.abs(al) < .7) { q.hit = true; if (deep < 3 && !q.holes.some(h => Math.hypot(s - h.s, me.p.y + .9 - W - h.y) < h.r)) this.strike(26, v3(me.p.x - q.dx * 2, me.p.y + 1, me.p.z - q.dz * 2), 'wall'); else this.w.emit({ t: 'gate', n: 1 }); } } this.walls = this.walls.filter(q => q.d < 60);
    for (const b of this.bites) { b.t += DT; if (b.t >= b.T) { this.w.emit({ t: 'water', p: v3(b.x, Math.max(W, b.y), b.z), r: b.r, big: true }); this.w.emit({ t: 'thud', p: v3(b.x, b.y, b.z), v: 1.9 }); if (Math.hypot(me.p.x - b.x, me.p.z - b.z) < b.r && Math.abs(me.p.y - b.y) < 3.4) this.strike(28, v3(b.x, b.y, b.z), 'bite'); } } this.bites = this.bites.filter(b => b.t < b.T);
    // the dark copy walks your own path
    const c = this.clone; if (c) { c.t += DT; c.cd -= DT; c.hit -= DT; const f = this.hist[Math.min(this.hist.length - 1, c.i)]; if (f) { c.p = { ...f.p }; c.yaw = f.yaw; if (this.hist.length >= 640) c.i = Math.max(0, c.i); else c.i++; } c.k = Math.min(1, c.t / .6) * (this.foes[0]?.hp > 0 ? 1 : 0); if (this.foes[0]) this.foes[0].p = add(c.p, v3(0, 1.1, 0));
      if (!this.foes[0] || this.foes[0].hp <= 0) { this.w.emit({ t: 'pop', p: add(c.p, v3(0, 1, 0)), big: true }); this.clone = null; this.foes = []; this.shake(.35); }
      else if (c.t > .8) { if (f?.fire && c.cd <= 0) { c.cd = .24; const o = add(c.p, v3(0, 1.4, 0)), d = nrm(sub(add(me.p, v3(0, 1, 0)), o)); this.swarm.orb(add(o, d, .8), v3(d.x * 26, d.y * 26, d.z * 26), 2.6, .20, 6); this.say('dark', 1, o); } if (c.hit <= 0 && Math.hypot(me.p.x - c.p.x, me.p.y - c.p.y, me.p.z - c.p.z) < 1.1) { c.hit = 1; this.strike(16, c.p, 'clone'); } } }
    // shots of the copy that cross her hurt her
    for (const o of this.swarm.orbs) if (o.live && o.free && o.t > .1) for (const n of ['head', 'n4', 'n3', 'n2']) { const q = this.parts[n].p; if (Math.hypot(o.p.x - q.x, o.p.y - q.y, o.p.z - q.z) < 2.4) { o.live = false; this.wound(45, o.p); this.seen = 1; break; } }
    for (const g of this.geysers) if (g.on > .6 && Math.hypot(me.p.x - g.x, me.p.z - g.z) < g.r && up < 6 && !me.dead) { me.under = false; me.state = 'air'; me.grounded = false; me.spin = 0; me.v = v3(me.v.x * .2, 41, me.v.z * .2); me.jumpKind = 'geyser'; (me as any).cut = false; me.p.y = Math.max(me.p.y, W + .4); me.safe = Math.max(me.safe, .4); this.w.emit({ t: 'move', name: 'geyser' }); this.splash(v3(g.x, W, g.z), 3); g.on = .3; }
  }
}
function quat(x: V3, y: V3, z: V3) { const t = x.x + y.y + z.z; if (t > 0) { const s = Math.sqrt(t + 1) * 2; return { w: s / 4, x: (y.z - z.y) / s, y: (z.x - x.z) / s, z: (x.y - y.x) / s }; } if (x.x > y.y && x.x > z.z) { const s = Math.sqrt(1 + x.x - y.y - z.z) * 2; return { w: (y.z - z.y) / s, x: s / 4, y: (y.x + x.y) / s, z: (z.x + x.z) / s }; } if (y.y > z.z) { const s = Math.sqrt(1 + y.y - x.x - z.z) * 2; return { w: (z.x - x.z) / s, x: (y.x + x.y) / s, y: s / 4, z: (z.y + y.z) / s }; } const s = Math.sqrt(1 + z.z - x.x - y.y) * 2; return { w: (x.y - y.x) / s, x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: s / 4 }; }
export { quat };

const once = (b: Colossus, k: string, t: number, at: number) => { if (t >= at && !b.mem[k]) { b.mem[k] = 1; return true; } return false; };
const A = (id: string, phase: number, cool: number, dur: number, run: (b: Tow, t: number, first: boolean) => void, rank = 1): Attack => ({ id, rank, phase, min: 0, max: 999, cool, dur, run: run as unknown as Attack['run'] });
const ROAR = A('roar', 0, 0, 3.2, (b, t) => { const k = span(t, .1, .8) * (1 - span(t, 2.5, 3.1)); b.mem.solid = k * .8; b.mem.jaw = k; b.headTo.y += 4 * k; if (once(b, 'r', t, .7)) { b.w.emit({ t: 'roar', big: true, p: { ...b.parts.head.p } }); const a = Math.atan2(b.p.z - TEMPLE.z, b.p.x - TEMPLE.x); for (let i = -2; i <= 2; i++) b.blade(a, i * 11.5, 21, 2); } });
/** FINAL BLOW, Drown the Sky: the whole lake rises, hangs over you and falls.
 *  Ways out: leap from a water spout into it and break its heart from inside, or hit her head with a charged shot while the closing ring is gold. */
const SKY = A('sky', 2, 60, 20, (b, t, first) => {
  const T0 = 3.2, T1 = T0 + 10, F = b.final, me = b.me; if (first) { b.swarm.scatter(); (b as any).endFinal(); b.walls = []; b.blades = []; b.say('skyrise'); const a0 = Math.atan2(me.p.z - TEMPLE.z, me.p.x - TEMPLE.x); for (const k of [-1, 1]) { const a = (Math.floor(a0 / (Math.PI / 3)) + .5 + (k > 0 ? 3 : 0)) * Math.PI / 3; b.geysers.push({ x: TEMPLE.x + Math.cos(a) * 9, z: TEMPLE.z + Math.sin(a) * 9, on: 0, r: 2.3 }); } b.final = { t: 0, T: T1, x: b.geysers[0].x, z: b.geysers[0].z, fire: 0, gap: 0 }; b.sky = { h: 52, t: 0, T: T1, ring: 1, gold: false, way: '', fall: 0, heart: v3(TEMPLE.x, W + 50, TEMPLE.z) }; b.w.emit({ t: 'final', step: 'start', way: 'sky' }); me.safe = Math.max(me.safe, T0 + .4); return; }
  const s = b.sky; if (!F || !s) return; F.t = t; s.t = t; const k = span(t, .6, 3), fall = clamp((t - T0) / (T1 - T0), 0, 1); b.mem.solid = .55; b.mem.turn = .1; b.mem.jaw = .5 * k; b.headTo = v3(b.p.x + (TEMPLE.x - b.p.x) * .30, W + 13 + 5 * k, b.p.z + (TEMPLE.z - b.p.z) * .30); b.hands.R = v3(-1, 13 * k, 0); b.hands.L = v3(-1, 13 * k, 0);
  if (!F.fire) { s.h = 47 * k - 9 * fall - 14 * fall * fall; for (const g of b.geysers) g.on = Math.min(1, Math.max(g.on, 0) + (t > T0 + .5 ? DT * 1.2 : 0)); const c = ((t - T0 - 1.2) % 2.9) / 2.9; s.ring = t > T0 + 1.2 ? 1 - c : 1; s.gold = t > T0 + 1.2 && c > .80; if (s.gold && once(b, 'g' + ((t - T0 - 1.2) / 2.9 | 0), t, 0)) b.say('gold'); }
  s.heart = v3(me.p.x, W + s.h + 3, me.p.z); if (!s.way && t > T0 && me.p.y > W + s.h - 2.4) s.way = 'heart';
  if (s.way && !F.fire) { F.fire = t; b.mem.why = s.way; b.w.emit({ t: 'final', step: 'safe', way: s.way }); b.say('skybreak', 1, v3(me.p.x, W + 20, me.p.z)); me.safe = Math.max(me.safe, 2.5); }
  if (!F.fire && t >= T1) { F.fire = t; b.w.emit({ t: 'final', step: 'fire', way: 'sky' }); b.say('skyfall', 1, v3(me.p.x, W + 12, me.p.z)); me.safe = 0; const r = b.strike(1000, v3(me.p.x + (b.p.x - me.p.x) * .05, me.p.y + 12, me.p.z + (b.p.z - me.p.z) * .05), 'sky'); let way: string = r === 'parry' ? 'parry' : r === 'block' && !me.dead ? 'shield' : ''; if (!way && r !== 'hurt') { me.dashT = 0; me.state = 'air'; b.strike(1000, v3(me.p.x, me.p.y + 12, me.p.z + .1), 'sky'); } b.mem.why = way; b.w.emit({ t: 'final', step: way ? 'safe' : 'fail', way }); }
  if (F.fire) { s.fall = (t - F.fire) / 1.4; for (const g of b.geysers) g.on = Math.max(0, g.on - DT * 2); if (t > F.fire + 1.5) { const won = b.mem.why; (b as any).endFinal(); if (won && !me.dead) { if (won === 'parry' || won === 'heart') b.wound(b.max * .08, b.parts.head.p); if (b.state === 'fight') { b.w.emit({ t: 'bossfall' }); (b as any).stagger('R'); } } else if (b.atk) b.at = b.atk.dur; } }
});
const ATT: Attack[] = [
  // UPSIDE RAIN: the lake falls into the sky. Three dry places wander over the stones; under water you are safe too, and Nuvok holds a while.
  A('rain', 0, 26, 11, (b, t, first) => { if (first) b.say('rain'); const k = span(t, 1.2, 1.8) * (1 - span(t, 10, 10.6)), q = b.w.time; b.rain = { t, k, dry: [0, 1, 2].map(i => { const r = i ? 13.6 : 2.0, a = i ? i * Math.PI + q * (.20 + b.phase * .03) : q * .9; return { x: TEMPLE.x + Math.cos(a) * r, z: TEMPLE.z + Math.sin(a) * r, r: i ? 3.3 : 2.9 - b.phase * .2 }; }) }; b.hands.R = v3(0, 9 * k, 0); b.hands.L = v3(0, 9 * k, 0); b.mem.jaw = .3 * k; if (b.rank >= 3 && once(b, 'x', t, 5)) for (let i = 0; i < 3; i++) b.blade(b.th + i * .5, (R() - .5) * 8, 15); }),
  // GLASS SHOAL: 72 fish of glass leap out of the lake on all sides, each with its own mind
  A('shoal', 0, 20, 8.6, (b, t, first) => { if (first) { b.say('song'); b.mem.i = 0; } b.mem.jaw = .35; b.headTo.y -= 3; const N = 18, P = 1.45; while (b.mem.i < N * 4 && t > 1.1 + (b.mem.i / N | 0) * P + (b.mem.i % N) * .03) { const i = b.mem.i++, j = i % N, w = i / N | 0, a = b.th + Math.PI * (w % 2) + (j - N / 2) * .13, r = 15 + R() * 5, x = b.me.p.x + Math.cos(a) * r, z = b.me.p.z + Math.sin(a) * r; if (j % 6 === 0) b.splash(v3(x, W, z), 1.6); b.swarm.missile(v3(x, W + .3, z), v3(-Math.cos(a) * .3, 1, -Math.sin(a) * .3), j % 6 === 0 ? 'dive' : j % 3 === 0 ? 'twist' : b.rank >= 2 && w === 3 && j % 2 ? 'ghost' : j % 4 === 1 ? 'flank' : 'hunt', 15.5, b.rank >= 2 && w === 3 ? 1.4 + R() * 1.5 : 0); } }),
  // CRESCENTS: she mows the lake with both hands. Jump over the blades of water, or dive below them.
  A('blades', 0, 14, 8.4, (b, t) => { const n = 5 + b.phase, P = 6.6 / n; for (let i = 0; i < n; i++) { const T = 1 + i * P, u = clamp((t - T + .35) / .35, 0, 1) * (1 - span(t, T, T + .3)), s = i % 2 ? 'R' : 'L'; if (u > 0) b.hands[s] = v3(4 - 10 * u, 5 * Math.sin(u * Math.PI), 4 * u); if (once(b, 'b' + i, t, T)) { const a = b.th + (i % 2 ? 1 : -1) * (.25 + .5 * R()) + (i % 4 === 3 ? Math.PI : 0); b.say('blade', 1, b.parts['hand' + s].p); b.blade(a, (R() - .5) * 3, 17 + b.phase * 2.5); if (b.phase > 0 && i % 3 === 2) b.blade(a + 1.57, 0, 17); } } }),
  // THREE BITES: she sinks, comes up beside you, and her head falls like a tower. After the third she is stuck for a moment.
  A('bite', 0, 15, 9.6, (b, t) => { const n = 3, P = 2.6; let i = Math.min(n - 1, Math.max(0, (t - .2) / P | 0)); const u = t - .2 - i * P, me = b.me, stuck = i === n - 1 && u > 2; b.mem.stiff = 5.5; if (u < .75 && t < n * P) { b.mem.sink = 1; if (u > .5) { const a = Math.atan2(me.p.z - TEMPLE.z, me.p.x - TEMPLE.x); b.th = a + (i % 2 ? .5 : -.5); b.radius = Math.max(18, Math.hypot(me.p.x - TEMPLE.x, me.p.z - TEMPLE.z) + 9); } } if (once(b, 'up' + i, t, .2 + i * P + .8)) { b.splash(b.p, 6, true); b.say('rise'); }
    if (u > .75 && u < 1.75) { b.headTo = v3(b.p.x + (me.p.x - b.p.x) * .25, W + 17, b.p.z + (me.p.z - b.p.z) * .25); b.mem.jaw = .9; b.mem.solid = .35; } if (once(b, 'm' + i, t, .2 + i * P + 1.05)) { const e = .45; b.mem.x = me.p.x + me.v.x * e; b.mem.z = me.p.z + me.v.z * e; b.mem.y = Math.max(me.p.y, W - 1); b.bites.push({ x: b.mem.x, y: b.mem.y, z: b.mem.z, r: 3.3, t: 0, T: .95 / b.speedUp }); }
    if (u > 1.72 && b.mem.x !== undefined) { b.mem.stiff = 14; b.headTo = v3(b.mem.x, b.mem.y + 1.1, b.mem.z); b.mem.jaw = u < 1.95 ? .9 : .1; b.mem.solid = .5; } if (stuck) { b.mem.solid = 1; b.mem.stiff = 6; b.mem.turn = 0; } if (t > 9.3) b.radius = RAD + 1; }),
  // SECOND YOU: your own reflection climbs out and repeats what you did, shots too. Lead its shots into her.
  A('second', 1, 30, 12.5, (b, t, first) => { if (first) { b.say('mirror'); b.mem.jaw = .2; } if (once(b, 'c', t, .9)) { const back = Math.min(b.hist.length - 1, 170); b.clone = { i: b.hist.length - 1 - back, t: 0, cd: 0, hit: 1, p: { ...b.hist[b.hist.length - 1 - back].p }, yaw: 0, k: 0 }; b.foes = [{ p: { ...b.clone.p }, r: .75, hp: 420 * (1 + .2 * (b.rank - 1)), hit: 0 }]; b.splash(b.clone.p, 2); } if (t > 3 && !b.clone) b.at = 99; if (b.rank >= 2 && once(b, 'b1', t, 5)) b.blade(b.th + .4, 0, 15); if (once(b, 'b2', t, 8)) { b.blade(b.th - .4, 0, 15); b.blade(b.th + .9, 0, 15); } }),
  // THE LAKE STANDS UP: walls of water roll over the temple; only the round holes let you through, or the deep
  A('walls', 1, 24, 9.4, (b, t, first) => { if (first) b.say('wallrise'); const n = 3 + (b.rank > 2 ? 1 : 0); b.hands.R = v3(-3, 7 * span(t, .1, 1), 2); b.hands.L = v3(-3, 7 * span(t, .1, 1), 2); for (let i = 0; i < n; i++) if (once(b, 'w' + i, t, .9 + i * (6.2 / n))) { const a = b.th + [0, 1.2, -1.2, 2.4][i], dx = -Math.cos(a), dz = -Math.sin(a), x = b.me.p.x - TEMPLE.x, z = b.me.p.z - TEMPLE.z, s0 = -x * dz + z * dx, g = Math.max(1.4, b.up); b.walls.push({ d: -46, dx, dz, sp: 15 + b.phase * 1.5, t: 0, hit: false, holes: [-1, 0, 1].map(k => ({ s: s0 + (s0 > 0 ? -1 : 1) * (2.9 + R() * .7) + k * 9, y: clamp(g + 1.6 + (k ? R() * 1.2 : .4), 2.2, 9), r: 2.7 - b.phase * .15 })) }); } }),
];
const KIT: Kit = { name: 'UNDERTOW', names: TOW_PARTS, box: BOX, arena: { x: TEMPLE.x, y: W, z: TEMPLE.z, r: 56 }, roar: () => ROAR, doom: () => SKY, attacks: () => ATT };
export const TOW_ATT = [...ATT, SKY];
