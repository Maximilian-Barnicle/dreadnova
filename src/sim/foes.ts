import RAPIER from '@dimforge/rapier3d-compat';
import { World, V3, v3, DT, G_WORLD, foeCollider } from './world';
import { surface, waterAt, steep, ARENA, YARD } from './terrain';
import { checkpoints, TEMPLE } from './level';
import type { Player } from './player';

/** The wild ones. Every kind has its own class; the Pack decides when and where they turn up. They never appear near a camp. */
export type FoeKind = 'stalker';
const L2 = (x: number, z: number) => Math.hypot(x, z), R = Math.random, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), cl = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** the ground somebody can stand on near a height: roofs and rocks included */
export function floorAt(w: World, x: number, y: number, z: number) { const g = surface(x, z), h = w.ray(v3(x, y + 2.2, z), v3(0, -1, 0), 9, G_WORLD); return h ? Math.max(g, y + 2.2 - h.t) : g; }
export interface Blade { p: V3; v: V3; to: V3; t: number; go: number; state: 'up' | 'fall' | 'stuck' | 'home'; hit: boolean; live: boolean }

let count = 0;
export abstract class Foe {
  p: V3; v = v3(); yaw = 0; t = 0; hp: number; dead = 0; gone = false; flash = 0; stun = 0; seen = false; body: RAPIER.RigidBody; abstract kind: FoeKind; id = ++count;
  constructor(public w: World, public me: Player, x: number, y: number, z: number, public max: number, public rank: number, r: number, half: number) { this.p = v3(x, y, z); this.hp = max; this.yaw = Math.atan2(-(me.p.x - x), -(me.p.z - z)); this.body = foeCollider(w, this, r, half); }
  get far() { return Math.hypot(this.me.p.x - this.p.x, this.me.p.y - this.p.y, this.me.p.z - this.p.z); }
  get fwd() { return v3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  /** middle of the body, where aim help looks */ abstract heart(): V3;
  /** 0 = bounced, 1 = hurt, 2 = weak moment */
  hit(d: number, at: V3): number { if (this.dead) return 0; const k = this.stun > 0 ? 2 : 1; this.hp -= d * k; this.flash = 1; this.seen = true; if (this.hp <= 0) { this.dead = DT; this.say('die'); this.onDeath(); } void at; return this.stun > 0 ? 2 : 1; }
  protected onDeath() { /* each in its own way */ }
  say(id: string, s = 1, p: V3 = this.heart()) { this.w.emit({ t: 'foe', who: this.kind, id, s, p: { ...p } }); }
  /** hurts the player if the blow lands; a shield raised at the last moment leaves the attacker open */
  strike(d: number, stagger = 0): string { const me = this.me; if (me.hurt(d, this.p)) { this.w.emit({ t: 'hurt', d, why: this.kind }); return 'hurt'; } if (me.last === 'parry' && stagger) { this.stun = stagger; this.say('stun'); } return me.last; }
  face(a: number, sp: number) { const d = wrap(a - this.yaw); this.yaw = wrap(this.yaw + cl(d, -sp * DT, sp * DT)); return Math.abs(d); }
  abstract think(may: boolean): boolean;
  step(may: boolean) { this.t += DT; this.flash = Math.max(0, this.flash - DT * 6); let busy = false; if (this.dead) { this.dead += DT; if (this.dead > 1.7) this.gone = true; } else busy = this.think(may); const c = this.heart(); this.body.setNextKinematicTranslation(c); this.body.setNextKinematicRotation({ x: 0, y: Math.sin(this.yaw / 2), z: 0, w: Math.cos(this.yaw / 2) }); return busy; }
  drop() { this.w.unfoe(this); }
}

/** A hunter on land. It circles you low, then: three leaps in a row, a whirl of both scythes, or the blades from its own back fall from the sky and fly home through you. */
export class Stalker extends Foe {
  kind = 'stalker' as const; mode: 'run' | 'prowl' | 'aim' | 'leap' | 'land' | 'whirl' | 'rain' | 'stun' | 'leave' = 'run'; mt = 0; air = false; low = 0; charge = 0; swing = 0; jaw = 0; blades: Blade[] = []; private leaps = 0; private side = R() < .5 ? -1 : 1; private wait = 1 + R(); private rainT = 4 + R() * 5; private struck = 0; private lost = 0; private from = v3(); private T = .6;
  constructor(w: World, me: Player, x: number, y: number, z: number, rank = 1) { super(w, me, x, y, z, 620 + 220 * rank, rank, .62, .75); for (let i = 0; i < 9; i++) this.blades.push({ p: v3(), v: v3(), to: v3(), t: 0, go: 0, state: 'up', hit: false, live: false }); }
  heart() { return v3(this.p.x, this.p.y + 1.45 - this.low * .5, this.p.z); }
  private set(m: Stalker['mode']) { this.mode = m; this.mt = 0; this.struck = 0; }
  private go(dx: number, dz: number, sp: number) {
    const l = L2(dx, dz) || 1; let x = dx / l, z = dz / l; const g = this.p.y, h = this.w.ray(v3(this.p.x, g + 1.1, this.p.z), v3(x, 0, z), 2.6, G_WORLD); if (h && h.n.y < .5) { const s = this.side; [x, z] = [-z * s, x * s]; if (R() < .02) this.side *= -1; }
    const nx = this.p.x + x * sp * DT, nz = this.p.z + z * sp * DT, y = floorAt(this.w, nx, g, nz); if (y - g > .9 || y < waterAt(nx, nz) - .5) { this.side *= R() < .1 ? -1 : 1; this.v = v3(); return false; } this.v = v3(x * sp, 0, z * sp); this.p.x = nx; this.p.z = nz; return true;
  }
  private spring(to: V3, T: number) { this.from = { ...this.p }; this.T = T; this.v = v3((to.x - this.p.x) / T, (to.y - this.p.y) / T + 15 * T, (to.z - this.p.z) / T); this.air = true; this.set('leap'); this.say('leap'); }
  private aimSpot(lead: number, reach: number) { const m = this.me, x = m.p.x + m.v.x * lead, z = m.p.z + m.v.z * lead, dx = x - this.p.x, dz = z - this.p.z, l = L2(dx, dz) || 1, k = Math.min(1, reach / l); const X = this.p.x + dx * k, Z = this.p.z + dz * k; return v3(X, floorAt(this.w, X, Math.max(m.p.y, this.p.y), Z), Z); }
  think(may: boolean) {
    const me = this.me, dx = me.p.x - this.p.x, dz = me.p.z - this.p.z, d = L2(dx, dz), up = me.p.y - this.p.y, at = Math.atan2(-dx, -dz), wet = me.state === 'swim' || me.state === 'board' || up > 11 || me.dead > 0; this.mt += DT; this.wait -= DT; this.rainT -= DT; this.lost = wet || d > 70 ? this.lost + DT : 0; let low = .15, charge = 0, swing = 0, jaw = .1, busy = false; this.v = this.air ? this.v : v3();
    if (this.stun > 0) { this.stun -= DT; if (this.mode !== 'stun') { this.set('stun'); this.air = false; } low = .9; jaw = .6; if (this.stun <= 0) { this.set('prowl'); this.wait = .5; } }
    else switch (this.mode) {
      case 'run': jaw = .35; if (d > 60) this.lost += DT; this.face(at, 5); if (!this.go(dx, dz, d > 24 ? 13 : 9)) this.leapOver(); if (d < 13) { this.set('prowl'); if (!this.seen) { this.seen = true; this.say('spot'); } } break;
      case 'prowl': { low = .55; this.face(at, 4.5); const want = 10.5 + 2.5 * Math.sin(this.id * 2.1), k = cl((d - want) * .35, -1, 1); this.go(-dz * this.side + dx * k, dx * this.side + dz * k, 4.6); if (R() < .004) this.side *= -1; if (R() < .004) this.say('growl', .8); if (d > 26) this.set('run');
        if (may && this.wait <= 0 && !wet) { busy = true; if (d < 5.2 && Math.abs(up) < 2) { this.set('whirl'); this.say('windup'); } else if (this.rainT <= 0 && d < 30) { this.set('rain'); this.say('howl'); } else if (d < 21) { this.leaps = 2 + (R() < .5 ? 1 : 0); this.set('aim'); this.say('windup'); } } if (this.lost > 9) this.set('leave'); break; }
      case 'aim': { busy = true; low = 1; jaw = .55; const T = this.leaps > 2 || this.struck ? .62 : .40; charge = cl(this.mt / T, 0, 1); this.face(at, 7); if (this.mt > T) this.spring(this.aimSpot(.34, 17), cl(.40 + d * .016, .42, .72)); break; }
      case 'leap': { busy = true; low = 0; jaw = 1; charge = 1; this.v.y -= 30 * DT; this.p = v3(this.p.x + this.v.x * DT, this.p.y + this.v.y * DT, this.p.z + this.v.z * DT); const near = Math.hypot(me.p.x - this.p.x, me.p.y + .9 - this.p.y - .9, me.p.z - this.p.z); if (!this.struck && near < 1.75 && this.mt > .12) { this.struck = 1; this.strike(16, 2.6); }
        const w2 = this.w.ray(v3(this.p.x, this.p.y + 1.2, this.p.z), v3(this.v.x / 20, 0, this.v.z / 20), .9, G_WORLD); if (w2 && w2.n.y < .4) { this.v.x = this.v.z = 0; } const f = floorAt(this.w, this.p.x, this.p.y, this.p.z); if (this.v.y < 0 && this.p.y <= f + .05 || this.mt > 2.2) { this.p.y = f; this.air = false; this.leaps--; this.say('land'); this.set('land'); if (this.p.y < waterAt(this.p.x, this.p.z) - 1) this.lost = 99; } break; }
      case 'land': busy = true; low = .8 - this.mt; if (this.lost > 50) { this.set('leave'); break; } this.face(at, 5); if (this.leaps > 0 && this.mt > .16) { this.set('aim'); this.mt = .12; } else if (this.mt > .95) { this.set('prowl'); this.wait = 1.1 + R() * 1.4; } break;
      case 'whirl': { busy = true; jaw = .8; const t = this.mt, c = [.42, .80, 1.18]; swing = t < .42 ? cl(t / .3, 0, 1) * .001 + 0 : 1 + (t - .42) / .38; charge = t < .42 ? t / .42 : 1; low = .25; if (t < 1.2) { this.face(at, 5.5); if (t > .3 && d > 1.9) this.go(dx, dz, 6.5); } for (let k = 0; k < 3; k++) if (this.struck === k && t >= c[k]) { this.struck++; this.say('slash', 1 + k * .15); const l = Math.abs(wrap(at - this.yaw)); if (d < 3.4 && l < 1.9 && Math.abs(up) < 1.9) this.strike(k === 2 ? 13 : 9, k === 2 ? 2.6 : 0); } if (t > 1.75) { this.set('prowl'); this.wait = 1 + R(); } break; }
      case 'rain': { busy = this.mt < 1; low = .3; jaw = 1; charge = 1; if (this.mt > .55 && !this.struck) { this.struck = 1; this.rainT = 11 + R() * 5; this.say('volley'); this.blades.forEach((b, i) => { const a = i / 9 * 6.28; Object.assign(b, { live: true, state: 'up', hit: false, t: 0, go: 1.0 + i * .17, p: v3(this.p.x, this.p.y + 2.2, this.p.z), v: v3(Math.cos(a) * 5 + dx * .35, 27 + R() * 3, Math.sin(a) * 5 + dz * .35) }); }); } if (this.mt > 1.5) { this.set('prowl'); this.wait = 1.8; } break; }
      case 'leave': jaw = .1; this.yaw = wrap(this.yaw + cl(wrap(at + Math.PI - this.yaw), -4 * DT, 4 * DT)); this.go(-dx, -dz, 12); if (!wet && d < 30 && this.mt > 3) this.set('run'); if (d > 75 || this.mt > 14) this.gone = true; break;
    }
    if (!this.air) { const f = floorAt(this.w, this.p.x, this.p.y, this.p.z); this.p.y += (f - this.p.y) * Math.min(1, 14 * DT); if (this.p.y - f > 3) { this.air = true; this.v = v3(this.v.x, 0, this.v.z); this.set('leap'); this.struck = 1; } }
    const e = 1 - Math.exp(-11 * DT); this.low += (low - this.low) * e; this.charge += (charge - this.charge) * e; this.jaw += (jaw - this.jaw) * e; this.swing = swing;
    if (d < 1.5 && Math.abs(up) < 1.6 && !this.air && d > .01) me.shove(dx / d * (1.5 - d) * .4, dz / d * (1.5 - d) * .4); return busy;
  }
  private leapOver() { const a = this.yaw, x = this.p.x - Math.sin(a) * 7, z = this.p.z - Math.cos(a) * 7, y = floorAt(this.w, x, this.p.y + 5, z); if (this.mt > .4 && y > waterAt(x, z) - .3 && y - this.p.y < 7) { this.struck = 1; this.spring(v3(x, y, z), .75); this.struck = 1; this.leaps = 0; } }
  protected onDeath() { for (const b of this.blades) b.live = false; }
  /** the blades live on their own */
  step(may: boolean) {
    const me = this.me; for (const b of this.blades) { if (!b.live) continue; b.t += DT;
      if (b.state === 'up') { b.v.y -= 9 * DT; b.v.x *= 1 - DT; b.v.z *= 1 - DT; b.p = v3(b.p.x + b.v.x * DT, b.p.y + b.v.y * DT, b.p.z + b.v.z * DT); if (b.t > b.go) { b.state = 'fall'; b.t = 0; const k = R() * .55, x = me.p.x + me.v.x * k + (R() - .5) * 2.4, z = me.p.z + me.v.z * k + (R() - .5) * 2.4; b.to = v3(x, floorAt(this.w, x, me.p.y + .5, z), z); b.p = v3(x + (R() - .5) * 5, b.to.y + 30, z + (R() - .5) * 5); this.say('mark', .7, b.to); } }
      else if (b.state === 'fall') { const T = .72, k = b.t / T; if (k >= 1) { b.state = 'stuck'; b.t = 0; b.p = { ...b.to }; this.say('blade', .8, b.p); const l = Math.hypot(me.p.x - b.p.x, me.p.z - b.p.z); if (l < 1.25 && me.p.y - b.p.y < 1.7 && me.p.y - b.p.y > -2) this.strike(7); } }
      else if (b.state === 'stuck') { if (b.t > 1.9 + (this.blades.indexOf(b) % 3) * .22) { b.state = 'home'; b.t = 0; b.hit = false; this.say('home', .6, b.p); } }
      else { const c = this.heart(), x = c.x - b.p.x, y = c.y + .4 - b.p.y, z = c.z - b.p.z, l = Math.hypot(x, y, z) || 1, sp = Math.min(30, 4 + b.t * 40) * DT; if (l < 1.2) { b.live = false; continue; } b.v = v3(x / l, y / l, z / l); b.p = v3(b.p.x + x / l * sp, b.p.y + y / l * sp, b.p.z + z / l * sp); if (!b.hit && Math.hypot(me.p.x - b.p.x, me.p.y + 1 - b.p.y, me.p.z - b.p.z) < 1.05) { b.hit = true; const r = this.strike(6); if (r === 'parry' && !this.dead) { b.live = false; this.hit(110, b.p); } } } }
    return super.step(may);
  }
}

/** decides when, where and how many */
export class Pack {
  foes: Foe[] = []; next = 25; /** wild ones appear by themselves; off until they are tested */ on = false; private turn = 0;
  constructor(public w: World, public me: Player) {}
  /** a camp is every place where one comes back to life */
  static free(x: number, z: number) { for (const [a, b] of checkpoints) if (L2(x - a, z - b) < 38) return false; return Math.max(Math.abs(x - ARENA.x), Math.abs(z - ARENA.z)) > YARD + 25 && L2(x - TEMPLE.x, z - TEMPLE.z) > 95; }
  private spot(): V3 | null { const m = this.me; for (let i = 0; i < 14; i++) { const a = R() * 6.283, r = 40 + R() * 26, x = m.p.x + Math.cos(a) * r, z = m.p.z + Math.sin(a) * r, y = surface(x, z); if (y < waterAt(x, z) + 1 || steep(x, z) > .5 || Math.abs(y - m.p.y) > 22 || !Pack.free(x, z)) continue; /* never pops up in plain sight */ const e = v3(m.p.x, m.p.y + 1.6, m.p.z), d = v3(x - e.x, y + 1.4 - e.y, z - e.z), l = Math.hypot(d.x, d.y, d.z), h = this.w.ray(e, v3(d.x / l, d.y / l, d.z / l), l, G_WORLD), front = (-Math.sin(m.yaw) * d.x - Math.cos(m.yaw) * d.z) / l; if (!h && front > .1 && l < 60) continue; return v3(x, y, z); } return null; }
  add(kind: FoeKind, x: number, y: number, z: number, rank = 1) { void kind; const f = new Stalker(this.w, this.me, x, y, z, rank); this.foes.push(f); this.w.foes = this.foes; return f; }
  clear() { for (const f of this.foes) f.drop(); this.foes = []; this.w.foes = this.foes; }
  /** the closest one that has seen him */ get near(): V3 | null { let b: Foe | null = null; for (const f of this.foes) if (f.seen && !f.dead && f.far < 45 && (!b || f.far < b.far)) b = f; return b ? v3(b.p.x, b.p.y + .4, b.p.z) : null; }
  get fight() { return this.foes.some(f => f.seen && !f.dead && f.far < 45); }
  step(quiet: boolean, rank = 1) {
    const m = this.me; if (!this.foes.length && this.on && !quiet && m.suit && !m.dead && m.state !== 'swim') { if (L2(m.v.x, m.v.z) > 2 || this.next > 8) this.next -= DT; if (this.next <= 0) { const s = this.spot(); if (s) { const n = R() < .55 ? 1 : R() < .75 ? 2 : 3; for (let i = 0; i < n; i++) { const x = s.x + (i ? (R() - .5) * 9 : 0), z = s.z + (i ? (R() - .5) * 9 : 0); this.add('stalker', x, surface(x, z), z, rank); } this.next = 55 + R() * 75; } else this.next = 3; } }
    // only one of them strikes at a time, two when there are three
    let k = 0; const most = this.foes.length > 2 ? 2 : 1, order = this.foes.map((_, i) => this.foes[(i + this.turn) % this.foes.length]); for (const f of order) if (f.step(k < most && !quiet)) k++; if (!k) this.turn++;
    if (quiet) for (const f of this.foes) if (!f.dead && f.far > 30) f.gone = true; for (const f of this.foes) if (f.far > 170) f.gone = true; if (this.foes.some(f => f.gone)) { for (const f of this.foes) if (f.gone) f.drop(); this.foes = this.foes.filter(f => !f.gone); this.w.foes = this.foes; }
  }
}
