import { GUN } from '../config';
import { World, V3, v3, DT, G_SHOT } from './world';
import type { Player } from './player';

export interface Bolt { p: V3; v: V3; from: V3; dmg: number; bounces: number; life: number; kind: 'third' | 'first' | 'charge' | 'bounce' | 'fan'; live: boolean; age: number; /** how far the great shot was charged, 0..1 */ k: number }
export interface Trigger { fire: boolean; charge: boolean; bounce: boolean; fan: boolean; blast: boolean }
export const noTrigger = (): Trigger => ({ fire: false, charge: false, bounce: false, fan: false, blast: false });
const norm = (v: V3) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return v3(v.x / l, v.y / l, v.z / l); };

/** The Twin Novas. No ammunition: every shot adds heat, and the blast turns that heat into damage. */
export class Guns {
  heat = 0; locked = 0; cool = 0; wait = 0; hand = 0; charge = 0; bolts: Bolt[] = []; queue: { at: number; a: number }[] = []; recoil = 0; aimT = 0; combo = 0; hits = 0;
  constructor(public w: World, public me: Player) { for (let i = 0; i < 64; i++) this.bolts.push({ p: v3(), v: v3(), from: v3(), dmg: 0, bounces: 0, life: 0, kind: 'first', live: false, age: 0, k: 1 }); }
  /** nearest target close to the line of sight, for aim help */
  assist(o: V3, d: V3, cone: number) {
    let best = cone, out: V3 | null = null; const see = (p: V3, room = .7) => { const q = v3(p.x - o.x, p.y - o.y, p.z - o.z), l = Math.hypot(q.x, q.y, q.z); if (l > 80 || l < 1) return; const a = Math.acos(Math.min(1, (q.x * d.x + q.y * d.y + q.z * d.z) / l)); if (a < best) { const h = this.w.ray(o, norm(q), l - room, G_SHOT, this.me.body); if (h) return; best = a; out = norm(q); } };
    for (const x of this.w.drones) if (x.alive) see(x.body.translation()); for (const x of this.w.barrels) if (x.alive) see(x.body.translation()); for (const f of this.w.foes) if (!f.dead) see(f.heart(), 1.3); const B = this.w.boss; if (B?.active && B.state !== 'dead') { for (const q of B.targets()) see(q, 1.6); for (const f of B.foes) if (f.hp > 0) see(f.p, 1.6); for (const s of B.suns) if (s.hp > 0) see(s.p, 1.6); } return out as V3 | null;
  }
  private spawn(kind: Bolt['kind'], muzzle: V3, d: V3, dmg: number, speed: number, bounces = 0, k = 1) {
    const b = this.bolts.find(b => !b.live) ?? this.bolts[0]; Object.assign(b, { p: { ...muzzle }, from: { ...muzzle }, v: v3(d.x * speed, d.y * speed, d.z * speed), dmg, bounces, life: kind === 'bounce' ? 3 : 1.6, kind, live: true, age: 0, k });
    this.w.emit({ t: 'shot', p: { ...muzzle }, d: { ...d }, hand: this.hand, kind, k }); this.recoil = kind === 'charge' ? 1.6 : 1; this.aimT = .55; this.hand ^= 1;
  }
  private add(h: number) { this.heat += h; this.cool = GUN.coolDelay; if (this.heat >= 1) { this.heat = 1; this.locked = GUN.overheat; this.charge = 0; this.queue = []; this.w.emit({ t: 'overheat' }); } }
  /** eye = where the camera looks from, look = its direction, muzzle = the stars in his left and right hand and the place between them where the great one grows */
  step(t: Trigger, eye: V3, look: V3, muzzle: V3[], fp: boolean, help: number) {
    this.wait -= DT; this.cool -= DT; this.recoil = Math.max(0, this.recoil - DT * 7); this.aimT -= DT;
    if (this.locked > 0) { this.locked -= DT; this.heat = Math.max(0, this.locked / GUN.overheat * .98); } else if (this.cool <= 0) this.heat = Math.max(0, this.heat - GUN.cool * DT);
    let dir = norm(look); if (help > 0) { const a = this.assist(eye, dir, help); if (a) dir = norm(v3(dir.x + (a.x - dir.x) * .85, dir.y + (a.y - dir.y) * .85, dir.z + (a.z - dir.z) * .85)); }
    // the bolt leaves his hand but must arrive where the crosshair points
    const far = this.w.ray(eye, dir, 260, G_SHOT, this.me.body), dist = Math.max(far ? far.t : 260, 2.5), aim = v3(eye.x + dir.x * dist, eye.y + dir.y * dist, eye.z + dir.z * dist);
    const toward = (m: V3, sx = 0, sy = 0) => { const d = norm(v3(aim.x - m.x, aim.y - m.y, aim.z - m.z)), r = norm(v3(-d.z, 0, d.x)); return norm(v3(d.x + r.x * sx, d.y + sy, d.z + r.z * sx)); };
    const free = this.locked <= 0, rnd = () => (Math.random() + Math.random() - 1), G = fp ? GUN.first : GUN.third;
    const C = GUN.charge; if (t.charge && free) { const was = this.charge; this.charge = Math.min(1, this.charge + DT / C.time); this.aimT = .5; this.cool = Math.max(this.cool, .1); this.wait = Math.max(this.wait, .1); if (!was) this.w.emit({ t: 'charging' }); if (was < 1 && this.charge >= 1) this.w.emit({ t: 'charged' }); }
    else if (this.charge > 0) { const k = this.charge; this.charge = 0; if (free && k >= C.least) { const m = muzzle[2] ?? v3((muzzle[0].x + muzzle[1].x) / 2, (muzzle[0].y + muzzle[1].y) / 2, (muzzle[0].z + muzzle[1].z) / 2); this.spawn('charge', m, toward(m), C.dmg * (fp ? 1 : C.third) * k ** 1.4, C.slow, 0, k); this.aimT = .75; this.me.impulse(v3(-dir.x * C.back * k, Math.max(0, -dir.y) * C.back * k, -dir.z * C.back * k)); this.add(C.heat * (.4 + .6 * k)); this.wait = .34; } }
    else if (t.fire && this.wait <= 0) {
      if (free) { this.spawn(fp ? 'first' : 'third', muzzle[this.hand], toward(muzzle[this.hand], rnd() * G.spread, rnd() * G.spread), G.dmg, G.speed); this.wait = 1 / G.rate; this.add(G.heat); }
      else { this.wait = .3; this.w.emit({ t: 'dry' }); }
    }
    if (fp && free && t.bounce && this.wait <= .1) { this.spawn('bounce', muzzle[this.hand], toward(muzzle[this.hand]), GUN.bounce.dmg, GUN.bounce.speed, GUN.bounce.bounces); this.add(GUN.bounce.heat); this.wait = .25; }
    if (fp && free && t.fan && !this.queue.length) { for (let k = 0; k < GUN.fan.shots; k++) this.queue.push({ at: k * .035, a: (k / (GUN.fan.shots - 1) - .5) * GUN.fan.arc }); this.add(GUN.fan.heat); }
    for (const q of this.queue) q.at -= DT; while (this.queue.length && this.queue[0].at <= 0) { const q = this.queue.shift()!; this.spawn('fan', muzzle[this.hand], toward(muzzle[this.hand], q.a), GUN.fan.dmg, GUN.first.speed); this.wait = .12; }
    if (fp && t.blast) {
      if (this.heat >= GUN.blast.minHeat) {
        const p = this.locked > 0 ? 1 : this.heat; this.w.push(eye, dir, GUN.blast.radius, .55, GUN.blast.push * (.5 + p * .5), GUN.blast.dmg + GUN.blast.perHeat * p); this.w.emit({ t: 'blast', p: { ...eye }, d: { ...dir }, power: p });
        this.me.impulse(v3(-dir.x * 9 * p, Math.max(0, -dir.y) * 15 * p, -dir.z * 9 * p)); this.heat = 0; this.locked = 0; this.recoil = 2; this.aimT = .5; this.wait = .35;
      } else this.w.emit({ t: 'dry' });
    }
    this.fly();
  }
  /** the great star bursts: everything around it is hurt and thrown away. A guardian that was hit does not get it twice */
  private burst(b: Bolt, p: V3, n: V3, target: boolean) { const C = GUN.charge, s = Math.hypot(b.v.x, b.v.y, b.v.z) || 1; this.w.emit({ t: 'hit', p: { ...p }, n: { ...n }, kind: 'charge', dmg: b.dmg, target, k: b.k }); this.w.push(v3(p.x + n.x * .3, p.y + n.y * .3, p.z + n.z * .3), v3(b.v.x / s, b.v.y / s, b.v.z / s), C.radius, -2, 13 * (.5 + .5 * b.k), b.dmg * C.around, .35, !target); }
  private fly() {
    for (const b of this.bolts) {
      if (!b.live) continue; b.life -= DT; b.age += DT; if (b.life <= 0) { b.live = false; if (b.kind === 'charge') this.burst(b, b.p, v3(0, 1, 0), false); continue; }
      /* the great star starts slowly and gets faster and faster */ if (b.kind === 'charge') { const s = Math.hypot(b.v.x, b.v.y, b.v.z), f = Math.min(GUN.charge.speed, s + GUN.charge.faster * DT) / s; b.v = v3(b.v.x * f, b.v.y * f, b.v.z * f); }
      let left = Math.hypot(b.v.x, b.v.y, b.v.z) * DT;
      for (let k = 0; k < 4 && left > 0 && b.live; k++) {
        const s = Math.hypot(b.v.x, b.v.y, b.v.z), d = v3(b.v.x / s, b.v.y / s, b.v.z / s), h = this.w.ray(b.p, d, left, G_SHOT, this.me.body), air = this.w.boss?.active ? this.w.boss.swarm.shoot(b.p, d, h ? h.t : left, b.dmg, b.kind === 'third' ? .35 : b.kind === 'charge' ? .8 : .15) : -1;
        if (air >= 0) { this.hits++; this.w.emit({ t: 'hit', p: v3(b.p.x + d.x * air, b.p.y + d.y * air, b.p.z + d.z * air), n: v3(-d.x, -d.y, -d.z), kind: b.kind, dmg: b.dmg, target: true, k: b.k }); if (b.kind !== 'charge') { b.live = false; break; } }
        if (!h) { b.p = v3(b.p.x + d.x * left, b.p.y + d.y * left, b.p.z + d.z * left); break; }
        const at = v3(b.p.x + d.x * h.t, b.p.y + d.y * h.t, b.p.z + d.z * h.t), target = this.w.damage(h.col, b.dmg, d, at); if (target) this.hits++;
        if (b.kind === 'charge') { b.p = at; b.live = false; this.burst(b, at, h.n, target); break; }
        this.w.emit({ t: 'hit', p: at, n: { ...h.n }, kind: b.kind, dmg: b.dmg, target }); left -= h.t;
        if (b.bounces > 0) {
          b.bounces--; const dot = b.v.x * h.n.x + b.v.y * h.n.y + b.v.z * h.n.z; b.v = v3(b.v.x - 2 * dot * h.n.x, b.v.y - 2 * dot * h.n.y, b.v.z - 2 * dot * h.n.z); b.p = v3(at.x + h.n.x * .06, at.y + h.n.y * .06, at.z + h.n.z * .06);
          const a = this.assist(b.p, norm(b.v), 1.15); if (a) b.v = v3(a.x * s, a.y * s, a.z * s); b.life = Math.max(b.life, 1.2);
        } else b.live = false;
      }
    }
  }
}
