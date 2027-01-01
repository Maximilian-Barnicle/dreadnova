import { World, V3, v3, DT, G_WORLD } from './world';
import { surface, waterAt } from './terrain';
import type { Player } from './player';
import type { Colossus } from './boss';

/** How a missile thinks. hunt: aims ahead of you. flank: swings out and comes from the side. dive: climbs, then drops. twist: hunts in a corkscrew.
 *  ghost: circles you and picks its own moment. cage: waits in a ring around you until its number is called. home: belongs to you now and flies back. lost: has lost your trail. */
export type Mind = 'hunt' | 'flank' | 'dive' | 'twist' | 'ghost' | 'cage' | 'home' | 'lost';
export interface Missile { p: V3; v: V3; mind: Mind; t: number; life: number; seed: number; go: number; sp: number; live: boolean; n: number }
export interface Orb { p: V3; v: V3; r: number; t: number; life: number; live: boolean; free?: number }
export interface Saw { x: number; z: number; y: number; dx: number; dz: number; sp: number; t: number; left: number; spin: number; home: boolean; live: boolean; cd: number }
export interface Scrap { p: V3; v: V3; t: number; go: number; a: number; size: number; kind: number; state: 'rise' | 'orbit' | 'fly' | 'home'; live: boolean }
const L = (a: V3) => Math.hypot(a.x, a.y, a.z) || 1e-6, R = Math.random;
const HIT = { missile: 4, orb: 9, saw: 24, scrap: 7 };

/** Everything the boss throws that lives on its own. Each piece hurts a little; the crowd is the danger. */
export class Swarm {
  ms: Missile[] = []; orbs: Orb[] = []; saws: Saw[] = []; scraps: Scrap[] = []; private tick = 0; dodged = 0; popped = 0; private quiet = 0;
  constructor(public w: World, public me: Player, public b: Colossus) {
    for (let i = 0; i < 128; i++) this.ms.push({ p: v3(), v: v3(), mind: 'hunt', t: 0, life: 0, seed: 0, go: 0, sp: 0, live: false, n: 0 });
    for (let i = 0; i < 160; i++) this.orbs.push({ p: v3(), v: v3(), r: .34, t: 0, life: 0, live: false }); for (let i = 0; i < 8; i++) this.saws.push({ x: 0, z: 0, y: 0, dx: 0, dz: 0, sp: 0, t: 0, left: 0, spin: 0, home: false, live: false, cd: 0 }); for (let i = 0; i < 20; i++) this.scraps.push({ p: v3(), v: v3(), t: 0, go: 0, a: 0, size: 1, kind: 0, state: 'rise', live: false });
  }
  get count() { let n = 0; for (const m of this.ms) if (m.live) n++; return n; }
  /** how many are flying close to the player, and how close the nearest saw is; for the sound */
  near(r: number) { let n = 0; for (const m of this.ms) if (m.live && Math.hypot(m.p.x - this.me.p.x, m.p.y - this.me.p.y, m.p.z - this.me.p.z) < r) n++; return n; }
  sawAt() { let d = 99; for (const s of this.saws) if (s.live) d = Math.min(d, Math.hypot(s.x - this.me.p.x, s.z - this.me.p.z)); return d; }
  get busy() { return this.ms.some(m => m.live) || this.orbs.some(o => o.live) || this.saws.some(s => s.live) || this.scraps.some(s => s.live); }
  clear() { for (const l of [this.ms, this.orbs, this.saws, this.scraps]) for (const x of l) x.live = false; }
  /** everything still flying falls apart, e.g. when he goes down */
  scatter() { for (const m of this.ms) if (m.live && m.mind !== 'home') { m.mind = 'lost'; m.life = Math.min(m.life, .3 + R() * .8); } for (const o of this.orbs) o.life = Math.min(o.life, .3 + R() * .4); for (const s of this.saws) s.left = 0; for (const s of this.scraps) if (s.live && s.state !== 'home') { s.state = 'fly'; s.v = v3((R() - .5) * 4, 2, (R() - .5) * 4); s.t = 2; } }

  missile(p: V3, d: V3, mind: Mind, sp = 17, go = 0, n = 0) { const m = this.ms.find(m => !m.live); if (!m) return; const l = L(d); Object.assign(m, { p: { ...p }, v: v3(d.x / l * 13, d.y / l * 13, d.z / l * 13), mind, t: 0, life: 6 + R() * 1.6 + go, seed: R() * 6.283, go, sp: sp * (.90 + R() * .20), live: true, n }); }
  /** free: flies straight and does this much damage */ orb(p: V3, v: V3, life = 7, r = .34, free = 0) { const o = this.orbs.find(o => !o.live); if (o) Object.assign(o, { p: { ...p }, v: { ...v }, r, t: 0, life, live: true, free }); }
  saw(x: number, z: number, dx: number, dz: number, sp: number) { const s = this.saws.find(s => !s.live); if (s) Object.assign(s, { x, z, y: surface(x, z), dx, dz, sp, t: 0, left: 5, spin: 0, home: false, live: true, cd: 0 }); }
  scrap(p: V3, a: number, go: number) { const s = this.scraps.find(s => !s.live); if (s) Object.assign(s, { p: { ...p }, v: v3(), t: 0, go, a, size: .55 + R() * .5, kind: R() * 3 | 0, state: 'rise', live: true }); }

  pop(m: Missile, chain = 0) {
    if (!m.live) return; m.live = false; this.w.emit({ t: 'pop', p: { ...m.p }, big: false });
    if (chain) for (const o of this.ms) if (o.live && o.mind !== 'home' && Math.hypot(o.p.x - m.p.x, o.p.y - m.p.y, o.p.z - m.p.z) < 2.3) { this.popped++; this.pop(o, chain - 1); }
  }
  /** a shot of the player passes from p along d: anything that can be shot down there? Returns the distance, or -1 */
  shoot(p: V3, d: V3, max: number, dmg: number, wide: number): number {
    let best = max, hit: (() => void) | null = null; const near = (q: V3, r: number, f: () => void) => { const x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, a = x * d.x + y * d.y + z * d.z; if (a < 0 || a > best) return; const e = Math.hypot(x - d.x * a, y - d.y * a, z - d.z * a); if (e < r) { best = a; hit = f; } };
    for (const m of this.ms) if (m.live && m.mind !== 'home') near(m.p, .5 + wide, () => { this.popped++; this.pop(m, 2); });
    for (const s of this.scraps) if (s.live && s.state !== 'home') near(s.p, s.size * .8 + wide, () => { s.live = false; this.w.emit({ t: 'pop', p: { ...s.p }, big: true }); });
    for (const s of this.b.suns) if (s.hp > 0) near(s.p, 1.25 + wide, () => { s.hp -= dmg; s.hit = 1; if (s.hp <= 0) this.w.emit({ t: 'sunout', p: { ...s.p }, left: this.b.suns.filter(q => q.hp > 0).length }); });
    for (const f of this.b.foes) if (f.hp > 0) near(f.p, f.r + wide, () => { f.hp -= dmg; f.hit = 1; });
    if (!hit) return -1; (hit as () => void)(); return best;
  }
  /** a perfect block throws back what is close: it now belongs to the player */
  turn(all: number) { const me = this.me.p; let n = 0; for (const m of this.ms) if (m.live && m.mind !== 'home' && Math.hypot(m.p.x - me.x, m.p.y - me.y - 1, m.p.z - me.z) < all) { m.mind = 'home'; m.t = 0; m.life = 5; m.sp = 34; n++; } for (const s of this.saws) if (s.live && Math.hypot(s.x - me.x, s.z - me.z) < all) { s.home = true; s.left = 9; s.sp = 26; n++; } for (const s of this.scraps) if (s.live && s.state === 'fly' && Math.hypot(s.p.x - me.x, s.p.z - me.z) < all) { s.state = 'home'; s.t = 0; n++; } for (const o of this.orbs) if (o.live && Math.hypot(o.p.x - me.x, o.p.z - me.z) < all) o.live = false; return n; }
  /** a kick or a blast sends saws, wrecks and missiles in front of it back to him. Returns how many */
  boot(o: V3, d: V3, range: number, cone: number) { let n = 0; const r = range + .7, hit = (x: number, y: number, z: number) => { const a = x - o.x, b = y - o.y, c = z - o.z, l = Math.hypot(a, b, c) || 1; return l < r && ((a * d.x + b * d.y + c * d.z) / l > cone * .6 || l < 1.3); };
    for (const s of this.saws) if (s.live && !s.home && hit(s.x, s.y + 1, s.z)) { s.home = true; s.left = 9; s.sp = 30; n++; } for (const s of this.scraps) if (s.live && s.state === 'fly' && hit(s.p.x, s.p.y, s.p.z)) { s.state = 'home'; s.t = 0; n++; } for (const m of this.ms) if (m.live && m.mind !== 'home' && hit(m.p.x, m.p.y, m.p.z)) { m.mind = 'home'; m.t = 0; m.life = 5; m.sp = 34; n++; }
    if (n) this.w.emit({ t: 'parry', p: { x: o.x + d.x, y: o.y + .6, z: o.z + d.z }, n: 9 }); return n; }
  /** the shield opens: what was stuck in it flies back at him */
  release(n: number, p: V3, yaw: number) { for (let i = 0; i < n; i++) { const a = yaw + (R() - .5) * 1.6; this.missile(v3(p.x - Math.sin(a) * .9, p.y + .7 + R() * .9, p.z - Math.cos(a) * .9), v3(-Math.sin(a), .5 + R() * .7, -Math.cos(a)), 'home', 34); } }
  private strike(d: number, from: V3, why: string) { return this.b.strike(d, from, why); }

  step() {
    this.tick++; this.quiet -= DT; const me = this.me, w = this.w, aim = v3(me.p.x, me.p.y + me.h * .6, me.p.z), sly = me.dashT > 0 || me.state === 'roll' && me.t < .4 || me.state === 'dive' && me.t < .3; let shook = 0;
    for (let k = 0; k < this.ms.length; k++) {
      const m = this.ms[k]; if (!m.live) continue; m.t += DT; m.life -= DT; const s = m.seed; let tx = aim.x, ty = aim.y, tz = aim.z, turn = 2.5, sp = m.sp;
      const dx = aim.x - m.p.x, dy = aim.y - m.p.y, dz = aim.z - m.p.z, d = Math.hypot(dx, dy, dz);
      // a roll, dash or dive at the last moment shakes off everything that is close
      if (sly && d < 4.6 && m.mind !== 'home' && m.mind !== 'lost' && !(m.mind === 'cage' && m.t < m.go)) { m.mind = 'lost'; m.life = Math.min(m.life, .7 + R() * .7); shook++; }
      if (m.mind !== 'home' && m.mind !== 'lost' && (m.t > m.go + (m.mind === 'dive' ? 1.5 : .8) && d < 7 && d > 1.2 && m.v.x * dx + m.v.y * dy + m.v.z * dz < 0 || m.t > m.go + 5)) { m.mind = 'lost'; m.life = Math.min(m.life, 1 + R() * .5); }      // flew past: he has lost you
      switch (m.mind) {
        case 'hunt': { const e = Math.min(1.1, d / sp); tx += me.v.x * e * .8; tz += me.v.z * e * .8; ty += .1; turn = m.t < .45 ? .8 : 1.9; break; }
        case 'flank': { const side = Math.sin(s) > 0 ? 1 : -1; if (m.t < 1.15) { const l = Math.hypot(dx, dz) || 1; tx += -dz / l * side * 15; tz += dx / l * side * 15; ty += 3 + 2 * Math.cos(s); turn = 3.6; } else turn = 1.9; break; }
        case 'dive': if (m.t < 1.5) { tx += Math.cos(s) * 5; tz += Math.sin(s) * 5; ty += 19; turn = 3.6; } else { turn = 1.35; sp *= 1.25; } break;
        case 'twist': { const a = m.t * 7 + s, o = Math.min(3.2, d * .25); tx += Math.cos(a) * o; ty += Math.sin(a) * o * .8 + .4; tz += Math.sin(a) * o; turn = 3.0; break; }
        case 'ghost': if (m.t < m.go) { const a = s + m.t * (Math.sin(s * 3) > 0 ? 1.7 : -1.7), r = 8 + 2 * Math.sin(s * 5); tx += Math.cos(a) * r; tz += Math.sin(a) * r; ty += 3.4 + 1.4 * Math.sin(m.t * 2 + s); turn = 5; sp *= .95; } else { turn = 1.8; sp *= 1.35; } break;
        case 'cage': if (m.t < m.go) { const a = m.n + m.t * .35, r = 9.5; tx = me.p.x + Math.cos(a) * r; tz = me.p.z + Math.sin(a) * r; ty = me.p.y + 1.2 + 2.6 * (.5 + .5 * Math.sin(m.n * 3 + m.t * 2)); turn = 9; sp = Math.min(30, 4 + 5 * Math.hypot(tx - m.p.x, ty - m.p.y, tz - m.p.z)); } else { turn = .9; sp *= 1.25; } break;
        case 'home': { const c = this.b.pose.open > .5 ? this.b.parts.core.p : this.b.parts.torso.p; tx = c.x; ty = c.y + (this.b.pose.open > .5 ? 0 : 1.6); tz = c.z; turn = 8; break; }
        case 'lost': turn = 0; break;
      }
      const l = L(m.v), x = tx - m.p.x, y = ty - m.p.y, z = tz - m.p.z, q = Math.hypot(x, y, z) || 1, nx = m.v.x / l, ny = m.v.y / l, nz = m.v.z / l, c = Math.max(-1, Math.min(1, (x * nx + y * ny + z * nz) / q)), a = Math.acos(c), f = a > 1e-3 ? Math.min(1, turn * DT / a) : 1, v = l + (sp - l) * Math.min(1, 2.6 * DT);
      let vx = nx + (x / q - nx) * f, vy = ny + (y / q - ny) * f, vz = nz + (z / q - nz) * f;
      // they keep apart, like birds
      const o = this.ms[(k + 1 + (this.tick * 7) % 90) % this.ms.length]; if (o.live && o !== m) { const ex = m.p.x - o.p.x, ey = m.p.y - o.p.y, ez = m.p.z - o.p.z, e = Math.hypot(ex, ey, ez); if (e < 1.6 && e > .01) { vx += ex / e * .16; vy += ey / e * .16; vz += ez / e * .16; } }
      const vl = Math.hypot(vx, vy, vz) || 1; m.v = v3(vx / vl * v, vy / vl * v, vz / vl * v); if (m.mind === 'lost') m.v.y -= 12 * DT;
      m.p.x += m.v.x * DT; m.p.y += m.v.y * DT; m.p.z += m.v.z * DT;
      if (m.life <= 0 || m.p.y < surface(m.p.x, m.p.z) + .1 || m.v.y < 0 && m.p.y < waterAt(m.p.x, m.p.z) - .4) { this.pop(m); continue; }
      if ((k + this.tick) % 3 === 0 && m.t > .4 && m.mind !== 'home') { const h = w.ray(m.p, v3(m.v.x / v, m.v.y / v, m.v.z / v), v * DT * 3 + .2, G_WORLD); if (h) { this.pop(m); continue; } }
      if (m.mind === 'home') { if (Math.hypot(tx - m.p.x, ty - m.p.y, tz - m.p.z) < 1.9) { this.pop(m); this.b.wound(24, m.p); } }
      else { const py = Math.max(me.p.y + .2, Math.min(me.p.y + me.h, m.p.y)); if (Math.hypot(m.p.x - me.p.x, m.p.y - py, m.p.z - me.p.z) < .62) { if (this.strike(HIT.missile, v3(m.p.x - m.v.x * .1, m.p.y, m.p.z - m.v.z * .1), 'missile') !== 'parry') this.pop(m); } }
    }
    if (shook) { this.dodged += shook; if (this.quiet < 0) { this.quiet = .8; w.emit({ t: 'shake', n: shook }); } }
    for (const o of this.orbs) {
      if (!o.live) continue; o.t += DT; if ((o.life -= DT) <= 0) { o.live = false; continue; } o.p.x += o.v.x * DT; o.p.y += o.v.y * DT; o.p.z += o.v.z * DT; const g = surface(o.p.x, o.p.z) + .8; if (o.free) { if (o.p.y < g) { o.live = false; continue; } } else if (o.p.y > g) o.p.y += Math.max(-7 * DT, g - o.p.y); else o.p.y = g; if (Math.hypot(o.p.x - this.b.arena.x, o.p.z - this.b.arena.z) > this.b.arena.r + 14) { o.live = false; continue; }
      if (o.t > .35) { const py = Math.max(me.p.y + .2, Math.min(me.p.y + me.h, o.p.y)); if (Math.hypot(o.p.x - me.p.x, o.p.y - py, o.p.z - me.p.z) < o.r + .32) { o.live = false; this.strike(o.free || HIT.orb, v3(o.p.x - o.v.x * .2, o.p.y, o.p.z - o.v.z * .2), 'orb'); w.emit({ t: 'pop', p: { ...o.p }, big: false }); } }
    }
    for (const s of this.saws) {
      if (!s.live) continue; s.t += DT; s.cd -= DT; s.spin += s.sp * DT / 1.25;
      if (s.home) { const x = this.b.p.x - s.x, z = this.b.p.z - s.z, l = Math.hypot(x, z) || 1; s.dx = x / l; s.dz = z / l; if (l < 2.6) { s.live = false; w.emit({ t: 'boom', p: v3(s.x, s.y + 1.4, s.z), r: 2.4, big: false }); this.b.wound(150, v3(s.x, s.y + 2, s.z)); continue; } }
      else if (s.t > .5) { const x = me.p.x - s.x, z = me.p.z - s.z, a = Math.atan2(s.dz, s.dx), e = Math.atan2(Math.sin(Math.atan2(z, x) - a), Math.cos(Math.atan2(z, x) - a)), n = a + Math.max(-.55 * DT, Math.min(.55 * DT, e)); s.dx = Math.cos(n); s.dz = Math.sin(n); }
      const h = s.home ? null : w.ray(v3(s.x, s.y + 1.1, s.z), v3(s.dx, 0, s.dz), s.sp * DT + 1.1, G_WORLD), far = Math.hypot(s.x + s.dx - this.b.arena.x, s.z + s.dz - this.b.arena.z) > this.b.arena.r + 5;
      if (h || far && (s.x - this.b.arena.x) * s.dx + (s.z - this.b.arena.z) * s.dz > 0 && !s.home) { if (s.left-- <= 0) { s.live = false; w.emit({ t: 'boom', p: v3(s.x, s.y + 1, s.z), r: 1.5, big: false }); continue; } let nx = h ? h.n.x : this.b.arena.x - s.x, nz = h ? h.n.z : this.b.arena.z - s.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const d = s.dx * nx + s.dz * nz; if (d < 0) { s.dx -= 2 * d * nx; s.dz -= 2 * d * nz; const x = me.p.x - s.x, z = me.p.z - s.z, m = Math.hypot(x, z) || 1; s.dx += x / m * .9; s.dz += z / m * .9; const k = Math.hypot(s.dx, s.dz) || 1; s.dx /= k; s.dz /= k; } w.emit({ t: 'sawhit', p: v3(s.x, s.y + 1.1, s.z) }); }
      s.x += s.dx * s.sp * DT; s.z += s.dz * s.sp * DT; s.y = surface(s.x, s.z);
      if (!s.home && s.cd <= 0) { const x = me.p.x - s.x, z = me.p.z - s.z, al = x * s.dx + z * s.dz, off = Math.abs(x * s.dz - z * s.dx); if (Math.abs(al) < 1.25 && off < .55 && me.p.y < s.y + 1.7) { s.cd = .8; this.strike(HIT.saw, v3(s.x - s.dx, s.y + 1, s.z - s.dz), 'saw'); } }
    }
    for (const s of this.scraps) {
      if (!s.live) continue; s.t += DT; const c = v3(this.b.p.x, this.b.gy + 11.5, this.b.p.z);
      if (s.state === 'rise' || s.state === 'orbit') { const a = s.a + this.w.time * 1.5, k = Math.min(1, s.t / 1.6), e = k * k * (3 - 2 * k), x = c.x + Math.cos(a) * 6.5, y = c.y + Math.sin(a * 2) * 1.4, z = c.z + Math.sin(a) * 6.5; s.p.x += (x - s.p.x) * e * .2; s.p.y += (y - s.p.y) * e * .2; s.p.z += (z - s.p.z) * e * .2; if (s.t > s.go) { s.state = 'fly'; s.t = 0; const dx = aim.x - s.p.x, dy = aim.y - s.p.y, dz = aim.z - s.p.z, T = Math.hypot(dx, dy, dz) / 33; s.v = v3(dx / T + me.v.x * .75, dy / T, dz / T + me.v.z * .75); w.emit({ t: 'bosscue', id: 'throw', s: 1, p: { ...s.p } }); } continue; }
      if (s.state === 'home') { const q = this.b.parts.torso.p, x = q.x - s.p.x, y = q.y + 1.6 - s.p.y, z = q.z - s.p.z, l = Math.hypot(x, y, z) || 1; s.v = v3(x / l * 38, y / l * 38, z / l * 38); if (l < 2.2) { s.live = false; w.emit({ t: 'boom', p: { ...s.p }, r: 1.8, big: false }); this.b.wound(85, s.p); continue; } }
      s.p.x += s.v.x * DT; s.p.y += s.v.y * DT; s.p.z += s.v.z * DT; if (s.state === 'home') continue;
      const l = L(s.v), h = w.ray(s.p, v3(s.v.x / l, s.v.y / l, s.v.z / l), l * DT + .3, G_WORLD); if (h || s.p.y < surface(s.p.x, s.p.z) + .2 || s.t > 3) { s.live = false; w.emit({ t: 'boom', p: { ...s.p }, r: 1.3, big: false }); continue; }
      const py = Math.max(me.p.y + .2, Math.min(me.p.y + me.h, s.p.y)); if (Math.hypot(s.p.x - me.p.x, s.p.y - py, s.p.z - me.p.z) < s.size * .7 + .4) { const r = this.strike(HIT.scrap, v3(s.p.x - s.v.x * .05, s.p.y, s.p.z - s.v.z * .05), 'scrap'); if (r !== 'parry') { s.live = false; w.emit({ t: 'pop', p: { ...s.p }, big: true }); } }
    }
  }
}
