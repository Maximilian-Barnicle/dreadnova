import { World, V3, v3, DT, G_WORLD } from './world';
import { surface, waterAt, landAt } from './terrain';
import { free, regionsAt } from './regions';
import { Foe, floorAt, type FoeKind } from './foes';
import { Look, cl, wrap, near, type Body } from './beasts';
import type { Player } from './player';

/** The ones that bite: cinder hounds, the frost maw, the sand diver, glass wasps, volt eels, and the root boar, which only wants to be left alone.
 *  They live their own life until they notice him (somebody who creeps gets much closer), they lose interest at the edge of a camp, and every one of them has a moment after its attack in which it stands open. */
const R = Math.random, L2 = Math.hypot;
export abstract class Hunter extends Foe implements Body {
  look = new Look(); get who() { return this.kind as string; } mode = 'roam'; mt = 0; /** where it belongs */ home: V3; /** others of its group */ mates: Hunter[] = []; protected wait = 1 + R() * 2; protected side = R() < .5 ? -1 : 1; protected struck = 0; protected lost = 0; private goal: V3 | null = null; private idle = R() * 5; /** how far it notices somebody who runs */ protected eye = 34; protected gait: [number, number] = [.8, .3]; /** wild speed when it has nothing to do */ protected amble = 1; protected sunk = false;
  constructor(w: World, me: Player, at: V3, max: number, rank: number, r: number, half: number) { super(w, me, at.x, at.y, at.z, max, rank, r, half); this.home = { ...at }; this.yaw = R() * 6.28; }
  protected set(m: string) { this.mode = m; this.mt = 0; this.struck = 0; }
  hit(d: number, at: V3) { if (this.sunk) return 0; const q = super.hit(d, at); this.alarm(); return q; }
  /** it knows now that he is here, and so do its friends */
  alarm() { if (this.seen && this.mode !== 'roam') return; const first = !this.mates.some(m => m.seen && m !== this && !m.dead); this.seen = true; if (first) this.say('spot'); this.start(); for (const m of this.mates) if (m !== this && !m.dead && (!m.seen || m.mode === 'roam') && L2(m.p.x - this.p.x, m.p.z - this.p.z) < 40) { m.seen = true; m.start(); } }
  /** what it does when it has noticed him */ protected abstract start(): void;
  /** hurts when he could not get out of the way; a shield raised at the last moment opens it */ protected bite(d: number, open = 2.2) { const r = this.strike(d, open); this.look.glow = 1; return r; }
  protected get to() { const dx = this.me.p.x - this.p.x, dz = this.me.p.z - this.p.z; return { dx, dz, d: L2(dx, dz), up: this.me.p.y - this.p.y, at: Math.atan2(-dx, -dz) }; }
  /** he is where it will not follow: in a camp, high above, in the water, or not there at all */ protected away() { const m = this.me; return m.dead > 0 || m.state === 'swim' || m.p.y - surface(m.p.x, m.p.z) > 9 || !free(m.p.x, m.p.z); }
  /** one step over the ground; false when something is in the way */
  protected go(dx: number, dz: number, sp: number, wide = .6) {
    const l = L2(dx, dz) || 1; let x = dx / l, z = dz / l; const g = this.p.y, h = this.w.ray(v3(this.p.x, g + .7 * wide + .3, this.p.z), v3(x, 0, z), wide + .8 + sp * .08, G_WORLD), wall = !!h && h.n.y < .5; if (wall) { const s = this.side; [x, z] = [-z * s, x * s]; if (R() < .02) this.side *= -1; }
    const nx = this.p.x + x * sp * DT, nz = this.p.z + z * sp * DT, y = floorAt(this.w, nx, g, nz), k = this.look; if (y - g > .9 || y < waterAt(nx, nz) - .4 || !free(nx, nz)) { this.side *= R() < .1 ? -1 : 1; k.v = near(k.v, 0, 8); return false; } this.p.x = nx; this.p.z = nz; k.v = near(k.v, sp, 9); k.stride += sp * DT / ((this.gait[0] + sp * this.gait[1]) * k.s); return !wall;
  }
  /** nothing to do: walks about near its home, stops, sniffs, and keeps an eye open */
  protected roam() {
    const { d, up, at } = this.to, m = this.me, sp = L2(m.v.x, m.v.z), k = this.look; let low = .3, turn = 0; if ((this.idle -= DT) < 0) { this.idle = 3 + R() * 7; const a = R() * 6.28, r = 4 + R() * 14; this.goal = R() < .6 ? v3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r) : null; }
    if (this.goal) { const x = this.goal.x - this.p.x, z = this.goal.z - this.p.z; if (L2(x, z) < 1.5) this.goal = null; else { this.face(Math.atan2(-x, -z), 2); if (!this.go(-Math.sin(this.yaw), -Math.cos(this.yaw), this.amble)) this.goal = null; } } else { k.v = near(k.v, 0, 5); low = .8 + .2 * Math.sin(this.t * 1.7); turn = Math.sin(this.t * .8 + k.seed * 9) * .6; }
    const ear = this.eye * (m.stance === 'stand' ? sp < 4.5 ? .6 : 1 : .34), side = Math.abs(wrap(at - this.yaw)); k.low = near(k.low, low, 3); k.turn = near(k.turn, d < ear * 1.5 && side < 1.4 ? wrap(at - this.yaw) : turn, 4); if (!this.away() && m.suit && d < ear * (side < 1.2 ? 1 : .6) && Math.abs(up) < 16) { this.alarm(); return; }
  }
  /** goes back home and forgets him */
  protected leave(sp: number) { const x = this.home.x - this.p.x, z = this.home.z - this.p.z, d = this.to.d; this.face(Math.atan2(-x, -z), 4); this.go(x, z, sp); if (L2(x, z) < 6 || this.mt > 12) { this.seen = false; this.hp = Math.min(this.max, this.hp + this.max * .5); this.set('roam'); } else if (d < 14 && !this.away() && this.mt > 3) this.start(); }
  protected settle(k = 20) { const f = floorAt(this.w, this.p.x, this.p.y, this.p.z); this.p.y = near(this.p.y, f, this.p.y < f ? 30 : k); const e = .8, x = -Math.sin(this.yaw) * e, z = -Math.cos(this.yaw) * e, l = this.look; l.pitch = near(l.pitch, Math.atan2(surface(this.p.x + x, this.p.z + z) - surface(this.p.x - x, this.p.z - z), 2 * e), 8); return f; }
  step(may: boolean) { this.look.here = Math.min(1, this.look.here + DT); if (this.dead) { const l = this.look; l.flop = near(l.flop, 1, 5); l.glow = near(l.glow, 0, 3); l.jaw = near(l.jaw, .4, 5); l.rear = near(l.rear, 0, 6); l.v = 0; this.settle(6); } return super.step(may); }
}

/** Alone it is nothing; but it never comes alone. They run around him, and one after the other jumps. */
export class Hound extends Hunter {
  kind = 'hound' as FoeKind; private vy = 0; private dir = v3(); private ring = 6.5 + R() * 3; private T = .5;
  constructor(w: World, me: Player, at: V3, rank = 1) { super(w, me, at, 120 + 45 * rank, rank, .42, .45); this.look.s = .95 + R() * .22; this.eye = 36; this.gait = [.8, .34]; this.amble = 1.3; }
  heart() { return v3(this.p.x, this.p.y + .78 * this.look.s, this.p.z); }
  protected start() { this.set('run'); this.wait = .6 + R() * 1.6; }
  think(may: boolean) {
    const { dx, dz, d, up, at } = this.to, l = this.look; this.mt += DT; this.wait -= DT; let low = .2, jaw = .15, glow = 0, run = 0, busy = false; this.lost = this.away() || d > 65 ? this.lost + DT : 0;
    if (this.stun > 0) { this.stun -= DT; low = 1; jaw = .7; l.v = near(l.v, 0, 8); if (this.mode !== 'down') this.set('down'); if (this.stun <= 0) { this.set('circle'); this.wait = .8; } }
    else switch (this.mode) {
      case 'roam': this.roam(); low = l.low; break;
      case 'run': { run = 1; jaw = .4; this.face(at, 5); if (!this.go(dx, dz, 11.8) && this.mt > .6 && up > .5) this.jump(at, 8, 6.5); if (d < this.ring + 3) this.set('circle'); break; }
      case 'circle': { const k = cl((d - this.ring) * .4, -1, 1), s = this.side; run = .6; low = .45; this.face(Math.atan2(-(-dz * s + dx * k), -(dx * s + dz * k)) * 1, 6); l.turn = near(l.turn, cl(wrap(at - this.yaw), -1.3, 1.3), 8); this.go(-dz * s + dx * k, dx * s + dz * k, 6.4); if (R() < .006) this.side *= -1; if (R() < .004) this.say('growl', .7); if (d > 22) this.set('run'); if (this.lost > 5) this.set('leave'); if (may && this.wait < 0 && !this.lost && Math.abs(up) < 5) { busy = true; this.set(d < 3 ? 'snap' : 'aim'); this.say('windup', .8); } break; }
      case 'aim': busy = true; this.T = .50; low = 1; jaw = .7; glow = cl(this.mt / this.T); l.v = near(l.v, 0, 9); this.face(at, 8); if (this.mt > this.T) { const k = .30, x = dx + this.me.v.x * k, z = dz + this.me.v.z * k, D = Math.min(13, L2(x, z) + 1.2), T = cl(D / 15, .38, .8), a = Math.atan2(-x, -z); this.yaw = a; this.jump(a, D / T, 11 * T + cl(up, -2, 4) / T); } break;
      case 'leap': { busy = this.mt < .5; run = 1; jaw = 1; glow = 1; this.vy -= 22 * DT; const h = this.w.ray(v3(this.p.x, this.p.y + .7, this.p.z), v3(this.dir.x, 0, this.dir.z), .7 + this.dir.y * DT, G_WORLD); if (h && h.n.y < .4) this.dir.y *= .2; const nx = this.p.x + this.dir.x * this.dir.y * DT, nz = this.p.z + this.dir.z * this.dir.y * DT; this.p.x = nx; this.p.z = nz; this.p.y += this.vy * DT; l.pitch = near(l.pitch, Math.atan2(this.vy, 14), 9); l.stride = .05 + cl(this.mt * .9) * .4;
        if (!this.struck && Math.hypot(this.me.p.x - this.p.x, this.me.p.y + .5 - this.p.y - .5, this.me.p.z - this.p.z) < 1.35) { this.struck = 1; this.bite(11); } const f = floorAt(this.w, this.p.x, this.p.y, this.p.z); if (this.vy < 0 && this.p.y <= f + .04 || this.mt > 2) { this.p.y = f; this.say('land', .5); this.set('slide'); } break; }
      case 'slide': { /* it turns while it slides: here it can't bite */ busy = this.mt < .2; low = .8; const k = cl(1 - this.mt / .5); this.go(this.dir.x, this.dir.z, this.dir.y * .6 * k); if (this.mt > .35) this.face(at, 5); if (this.mt > .9) { this.set('circle'); this.wait = 1.6 + R() * 2.2; if (R() < .5) this.side *= -1; } break; }
      case 'snap': busy = true; low = .6; jaw = this.mt < .32 ? 1 : .1; glow = cl(this.mt / .3); this.face(at, 7); if (this.mt > .32 && !this.struck) { this.struck = 1; this.say('bite', .8); if (d < 2.7 && Math.abs(up) < 1.5) this.bite(7); } if (this.mt > .8) { this.set('circle'); this.wait = 1.4 + R() * 1.5; } break;
      case 'leave': run = .6; this.leave(8); break;
    }
    if (this.mode !== 'leap') this.settle(); const e = 11; l.low = near(l.low, low, e); l.jaw = near(l.jaw, jaw, 16); l.glow = near(l.glow, Math.max(glow, this.seen ? .25 : 0), 10); l.run = near(l.run, run, 7); if (this.mode !== 'circle' && this.mode !== 'roam') l.turn = near(l.turn, 0, 8); return busy;
  }
  private jump(a: number, sp: number, vy: number) { this.dir = v3(-Math.sin(a), sp, -Math.cos(a)); this.vy = vy; this.set('leap'); this.say('leap', .7); }
}

/** Sleeps in the snow like a hill. Awake it is a wall that runs: get out of its way, and when its arms are stuck in the ice it is yours. */
export class Maw extends Hunter {
  kind = 'maw' as FoeKind; /** the wave of its blow: where, how wide right now, 0 = none */ wave = { p: v3(), r: 0, done: false }; private dir = v3(); private last = ''; private swipes = 0;
  constructor(w: World, me: Player, at: V3, rank = 1) { super(w, me, at, 1250 + 420 * rank, rank, 1.05, .8); this.look.s = .95 + R() * .18; this.eye = 30; this.gait = [1.9, .42]; this.amble = 1.5; if (R() < .5) this.mode = 'sleep'; }
  heart() { const k = this.look; return v3(this.p.x - Math.sin(this.yaw) * .5, this.p.y + (1.45 + k.rear * .9 - k.low * .2) * k.s, this.p.z - Math.cos(this.yaw) * .5); }
  protected start() { this.set('roar'); this.say('howl'); }
  private next() { const { d } = this.to; this.set('walk'); this.wait = .5 + R() * .9; void d; }
  think(may: boolean) {
    const { dx, dz, d, up, at } = this.to, l = this.look, me = this.me; this.mt += DT; this.wait -= DT; let low = .25, jaw = .25, glow = 0, run = 0, rear = 0, paw = 0, swing = 0, rest = 0, busy = false, act = 0; this.lost = this.away() || d > 60 ? this.lost + DT : 0;
    if (this.stun > 0) { this.stun -= DT; low = .9; jaw = .6; act = this.mode === 'stuck' ? 1 : 0; l.v = near(l.v, 0, 8); if (this.mode !== 'down' && this.mode !== 'stuck') this.set('down'); if (this.stun <= 0) this.next(); }
    else switch (this.mode) {
      case 'sleep': low = .6; jaw = .02; rest = 1; l.v = 0; if (d < (me.stance === 'stand' ? L2(me.v.x, me.v.z) < 4.5 ? 8 : 17 : 3.5) && !this.away() && me.suit) { this.seen = true; this.start(); } break;
      case 'roam': this.roam(); low = l.low * .7; break;
      case 'roar': busy = true; rear = cl(this.mt * 2.2) * cl((1.9 - this.mt) * 3); jaw = this.mt > .3 && this.mt < 1.7 ? 1 : .2; glow = jaw; this.face(at, 3); l.v = near(l.v, 0, 6); if (this.mt > 2) this.next(); break;
      case 'walk': { this.face(at, 2.4); if (d > 4) this.go(-Math.sin(this.yaw), -Math.cos(this.yaw), d > 15 ? 5.5 : 3); else l.v = near(l.v, 0, 5); run = d > 15 ? .5 : 0; if (this.lost > 6) { this.set('leave'); break; } if (may && this.wait < 0 && !this.lost) { busy = true; const near_ = d < 5.5 * l.s, pick = near_ ? this.last === 'swipe' || R() < .4 ? 'rise' : 'swipe' : d < 11 && R() < .35 ? 'rise' : 'aim'; this.last = pick; this.set(pick); this.swipes = R() < .5 ? 2 : 3; this.say(pick === 'aim' ? 'growl' : 'windup'); } break; }
      /* the run: it scratches, puts its head down, and comes */
      case 'aim': busy = true; low = .9; glow = cl(this.mt / .9); l.v = near(l.v, 0, 6); paw = this.side * .9; swing = .25 + .25 * Math.sin(this.mt * 11); this.face(at, 4); if (this.mt > .95) { const a = this.yaw; this.dir = v3(-Math.sin(a), 0, -Math.cos(a)); this.set('charge'); this.say('leap'); } break;
      case 'charge': { busy = true; run = 1; low = .55; jaw = .8; glow = 1; const x0 = this.p.x, z0 = this.p.z, turn = cl(wrap(at - this.yaw), -1, 1) * (this.mt < .9 ? .75 : .1) * DT; this.yaw = wrap(this.yaw + turn); const x = -Math.sin(this.yaw), z = -Math.cos(this.yaw), wall = this.w.ray(v3(this.p.x, this.p.y + 1.2, this.p.z), v3(x, 0, z), 2.9, G_WORLD); if (wall && wall.n.y < .45) { this.say('crash'); this.stun = 3.2; this.set('down'); break; } const ok = this.go(x, z, 13.2, 1); if (!this.struck && d < 2.5 * l.s && Math.abs(up) < 2.4) { this.struck = 1; if (this.bite(24, 3) === 'hurt') me.impulse(v3(x * 11, 5, z * 11)); } if (!ok && L2(this.p.x - x0, this.p.z - z0) < .01 || this.mt > 2.3 || this.mt > .6 && (x * dx + z * dz) < -6) { this.say('land'); this.set('brake'); } break; }
      case 'brake': { busy = this.mt < .3; low = .6; const k = cl(1 - this.mt / .7); this.go(-Math.sin(this.yaw), -Math.cos(this.yaw), 11 * k, 1); if (this.mt > .6) this.face(at, 2.5); if (this.mt > 1.5) this.next(); break; }
      /* left, right, left: each blow has its own windup */
      case 'swipe': { busy = true; const T = .62, k = this.mt % T, n = Math.floor(this.mt / T), s = (n % 2 ? -1 : 1) * this.side; glow = .6; jaw = .5; if (n < this.swipes) { paw = s; swing = k < .34 ? cl(k / .22) : 0; if (k < .36) { this.face(at, 4.5); if (d > 2.6) this.go(dx, dz, 3.5, 1); } if (k > .38 && this.struck === n) { this.struck++; this.say('slash', 1.2); if (d < 4.4 * l.s && Math.abs(wrap(at - this.yaw)) < 1.25 && Math.abs(up) < 2.2) this.bite(13, n === this.swipes - 1 ? 3 : 0); } } else if (this.mt > this.swipes * T + .7) this.next(); break; }
      /* up, and down with everything it has: jump over the wave; then its arms are stuck */
      case 'rise': busy = true; rear = cl(this.mt / .55); glow = cl(this.mt / .9); jaw = .7; if (this.mt < .8) this.face(at, 3); if (this.mt > 1.02) { this.set('slam'); this.say('slam'); this.wave = { p: v3(this.p.x - Math.sin(this.yaw) * 1.6, this.p.y, this.p.z - Math.cos(this.yaw) * 1.6), r: .6, done: false }; } break;
      case 'slam': busy = true; rear = 0; low = .9; act = 1; if (this.mt < .15 && d < 3 * l.s && !this.struck) { this.struck = 1; this.wave.done = true; if (this.bite(26, 3) === 'hurt') me.impulse(v3(dx / (d || 1) * 7, 6, dz / (d || 1) * 7)); } if (this.mt > .35) { this.stun = 2.5; this.set('stuck'); this.say('stuck', .8); } break;
      case 'leave': this.leave(6); break;
    }
    const W = this.wave; if (W.r > 0) { W.r += 11.5 * DT; const q = L2(me.p.x - W.p.x, me.p.z - W.p.z); if (!W.done && Math.abs(q - W.r) < .6 && Math.abs(me.p.y - surface(me.p.x, me.p.z)) < .55 && Math.abs(me.p.y - W.p.y) < 3) { W.done = true; if (me.hurt(15, W.p)) this.w.emit({ t: 'hurt', d: 15, why: 'maw' }); } if (W.r > 13) W.r = 0; }
    this.settle(); l.low = near(l.low, low, 7); l.jaw = near(l.jaw, jaw, 10); l.glow = near(l.glow, glow, 8); l.run = near(l.run, run, 6); l.rear = near(l.rear, rear, rear ? 6 : 26); l.paw = Math.sign(paw) !== Math.sign(l.paw) && Math.abs(l.paw) > .05 && paw ? near(l.paw, 0, 30) : near(l.paw, paw, 18); l.swing = near(l.swing, swing, swing < l.swing ? 30 : 12); l.rest = near(l.rest, rest, 3); l.act = near(l.act, act, act ? 12 : 4); if (this.mode !== 'roam') l.turn = near(l.turn, this.mode === 'walk' ? cl(wrap(at - this.yaw), -.8, .8) : 0, 6);
    if (d < 1.9 * l.s && d > .01 && Math.abs(up) < 2) me.shove(dx / d * (1.9 * l.s - d) * .4, dz / d * (1.9 * l.s - d) * .4); return busy;
  }
}

/** One sees only sand that moves. It goes round him, stops beneath him, and then the ground opens. On rock and grass he is safe from it. */
export class Burrower extends Hunter {
  kind = 'burrower' as FoeKind; readonly long = 5.6; private vel = v3(); private head: V3; private heading = R() * 6.28; private leaps = 0; private mark = v3(); private dust = 0; private trail: V3[] = []; private under = 1.5;
  constructor(w: World, me: Player, at: V3, rank = 1) { super(w, me, at, 480 + 190 * rank, rank, .5, .9); this.look.s = .9 + R() * .25; this.eye = 40; this.head = v3(at.x, at.y - 2, at.z); this.sunk = true; for (let i = 0; i < 26; i++) this.trail.push(v3(at.x + Math.sin(this.heading) * i * .25, at.y - 2, at.z + Math.cos(this.heading) * i * .25)); this.look.line = this.trail; }
  /** behind the head, where one hits it */ heart() { const i = 5; const t = this.trail[i] ?? this.head; return { ...t }; }
  private sand(x: number, z: number) { return landAt(x, z).sand > .35 && surface(x, z) - waterAt(x, z) > .1; }
  protected start() { this.set('hunt'); this.wait = 1.5 + R() * 1.5; }
  private swim(a: number, sp: number, rate: number, deep: number) { const d = wrap(a - this.heading); this.heading = wrap(this.heading + cl(d, -rate * DT, rate * DT)); let x = this.head.x - Math.sin(this.heading) * sp * DT, z = this.head.z - Math.cos(this.heading) * sp * DT; const ok = this.sand(x, z) && free(x, z); if (!ok) { this.heading = wrap(this.heading + 2.4 * DT * this.side); x = this.head.x; z = this.head.z; } const y = surface(x, z) - deep; this.head = v3(x, near(this.head.y, y, 6), z); this.look.v = sp; if ((this.dust -= DT) < 0 && deep < 1.3) { this.dust = .09; this.w.emit({ t: 'foe', who: 'burrower', id: 'furrow', s: sp / 10, p: v3(x, surface(x, z), z) }); } return ok; }
  think(may: boolean) {
    const me = this.me; const dx = me.p.x - this.head.x, dz = me.p.z - this.head.z, d = L2(dx, dz), at = Math.atan2(-dx, -dz), l = this.look, H = this.head; this.mt += DT; this.wait -= DT; let jaw = .1, glow = .1, busy = false; const safe = !this.sand(me.p.x, me.p.z); this.lost = this.away() || d > 60 || safe ? this.lost + DT : 0;
    if (this.stun > 0 && this.mode !== 'lie') { this.stun = 0; }
    switch (this.mode) {
      case 'roam': { this.under = 2.1; if (this.mt > 4) { this.mt = 0; this.heading += (R() - .5) * 2; } const hx = this.home.x - H.x, hz = this.home.z - H.z; this.swim(L2(hx, hz) > 16 ? Math.atan2(-hx, -hz) : this.heading, 2.4, 1, this.under); const sp = L2(me.v.x, me.v.z); if (!this.away() && !safe && me.suit && d < this.eye * (me.stance === 'stand' ? sp < 4.5 ? .5 : 1 : .25)) this.alarm(); break; }
      case 'hunt': { const w = 9 + 2 * Math.sin(this.t), k = cl((d - w) * .3, -1, 1), s = this.side; this.swim(Math.atan2(-(-dz * s + dx * k), -(dx * s + dz * k)), d > 20 ? 13 : 9, 3.4, .95); if (this.lost > 7) { this.set('roam'); this.seen = false; this.home = { ...H }; break; } if (may && this.wait < 0 && !this.lost) { busy = true; this.leaps = 2 + (R() < .5 ? 1 : 0); this.set('come'); } break; }
      /* straight to him, then the sand shakes where he stands */
      case 'come': busy = true; if (this.swim(at, 13.5, 6, 1.2) && (d < 2.2 || this.mt > 2.2) || this.mt > 3) { this.mark = v3(me.p.x + me.v.x * .25, 0, me.p.z + me.v.z * .25); if (!this.sand(this.mark.x, this.mark.z)) this.mark = { ...H }; this.mark.y = surface(this.mark.x, this.mark.z); this.set('shake'); this.say('mark', 1, this.mark); } break;
      case 'shake': { busy = true; const T = this.leaps > 1 ? .78 : .62; glow = cl(this.mt / T); jaw = glow; H.x = near(H.x, this.mark.x, 9); H.z = near(H.z, this.mark.z, 9); H.y = near(H.y, this.mark.y - 2.4, 7); l.v = 2; if ((this.dust -= DT) < 0) { this.dust = .05; this.w.emit({ t: 'foe', who: 'burrower', id: 'furrow', s: 1, p: v3(this.mark.x + (R() - .5) * 2.4, this.mark.y, this.mark.z + (R() - .5) * 2.4) }); } if (this.mt > T) { const a = d > 1 ? at : this.heading; this.heading = a; this.vel = v3(-Math.sin(a) * 6.5, 15.5, -Math.cos(a) * 6.5); this.sunk = false; this.set('burst'); this.say('burst', 1, this.mark); if (L2(me.p.x - this.mark.x, me.p.z - this.mark.z) < 1.9 && me.p.y - this.mark.y < 2.2 && this.bite(19, 0) === 'hurt') me.impulse(v3(dx * 2, 9, dz * 2)); else this.struck = 0; } break; }
      case 'burst': { busy = this.mt < .8; jaw = this.vel.y > 0 ? 1 : .6; glow = 1; this.vel.y -= 21 * DT; H.x += this.vel.x * DT; H.y += this.vel.y * DT; H.z += this.vel.z * DT; l.v = 12; if (!this.struck && this.mt > .15 && Math.hypot(me.p.x - H.x, me.p.y + .9 - H.y, me.p.z - H.z) < 1.3) { this.struck = 1; this.bite(12, 0); } const g = surface(H.x, H.z); if (this.vel.y < 0 && H.y < g + .25) { this.leaps--; this.say('land', 1, v3(H.x, g, H.z)); if (this.leaps <= 0 || !this.sand(H.x, H.z)) { /* the last time it doesn't get in again */ this.set('lie'); this.stun = 3.1; this.say('stuck', .8); } else { this.set('dive'); } } break; }
      case 'dive': { busy = true; this.vel.y = near(this.vel.y, -7, 6); H.x += this.vel.x * DT * .8; H.z += this.vel.z * DT * .8; H.y += this.vel.y * DT; l.v = 7; if (this.mt > .75) { this.sunk = true; this.heading = Math.atan2(-this.vel.x, -this.vel.z); this.set('come'); } break; }
      case 'lie': { jaw = .5 + .4 * Math.sin(this.mt * 7); glow = .8; this.stun -= DT; const k = cl(1 - this.mt * 1.4); H.x += this.vel.x * DT * k; H.z += this.vel.z * DT * k; H.y = near(H.y, surface(H.x, H.z) + .34 + .1 * Math.sin(this.mt * 9), 9); l.v = 5 * k; l.act = Math.sin(this.mt * 8) * (1 - k); if (this.mt > 3.1) { this.stun = 0; l.act = 0; this.set('dig'); this.say('dig'); } break; }
      case 'dig': H.y -= 2.4 * DT; H.x -= Math.sin(this.heading) * 4 * DT; H.z -= Math.cos(this.heading) * 4 * DT; l.v = 4; if (this.mt > 1.1) { this.sunk = true; this.set('hunt'); this.wait = 2.2 + R() * 2; } break;
    }
    this.follow(); l.jaw = near(l.jaw, jaw, 12); l.glow = near(l.glow, glow, 8); return busy;
  }
  /** the body goes the way that the head went; on the ground it sinks onto it */
  private follow() { const T = this.trail, H = this.head, gap = .25; if (Math.hypot(H.x - T[1].x, H.y - T[1].y, H.z - T[1].z) > gap) { T.unshift({ ...H }); T.length = 26; } T[0] = { ...H }; const lie = this.mode === 'lie' || this.mode === 'dead'; if (lie) for (let i = 1; i < T.length; i++) { const t = T[i], g = surface(t.x, t.z) + .30, w = .12 * Math.sin(this.mt * 8 - i * .5) * (this.dead ? 0 : 1); t.y = near(t.y, g, 7); t.x += Math.cos(this.heading) * w * DT * 4; t.z -= Math.sin(this.heading) * w * DT * 4; } this.p = { ...H }; this.yaw = this.heading; }
  step(may: boolean) { if (this.dead) { this.mode = 'dead'; const H = this.head, g = surface(H.x, H.z) + .3; H.y = near(H.y, g, 6); this.follow(); this.look.here = 1; this.look.glow = near(this.look.glow, 0, 3); this.look.jaw = near(this.look.jaw, .8, 3); this.dead += DT; if (this.dead > 2.2) this.gone = true; this.flash = Math.max(0, this.flash - DT * 6); return false; } return super.step(may); }
}

/** Fire in a glass. It hangs in the air, gets brighter, and then it is a straight line through the place where he stands. */
export class Wasp extends Hunter {
  kind = 'wasp' as FoeKind; private vel = v3(); private to2 = v3(); private ang = R() * 6.28; private high = 2.6 + R() * 2.4; private wide = 5.5 + R() * 3.5;
  constructor(w: World, me: Player, at: V3, rank = 1) { super(w, me, at, 30 + 9 * rank, rank, .42, .16); this.look.s = .9 + R() * .35; this.eye = 30; this.p.y = at.y + 2 + R() * 2; this.home = { ...this.p }; }
  heart() { return { ...this.p }; }
  protected start() { this.set('fly'); this.wait = .8 + R() * 2.5; }
  private fly(x: number, y: number, z: number, k: number, c: number, top: number) { const v = this.vel, p = this.p; for (const o of this.mates) if (o !== this && !o.dead) { const a = p.x - o.p.x, b = p.y - o.p.y, e = p.z - o.p.z, l = Math.hypot(a, b, e) || .1; if (l < 1.6) { v.x += a / l * (1.6 - l) * 22 * DT; v.y += b / l * (1.6 - l) * 22 * DT; v.z += e / l * (1.6 - l) * 22 * DT; } } v.x += ((x - p.x) * k - v.x * c) * DT; v.y += ((y - p.y) * k - v.y * c) * DT; v.z += ((z - p.z) * k - v.z * c) * DT; const s = Math.hypot(v.x, v.y, v.z); if (s > top) { v.x *= top / s; v.y *= top / s; v.z *= top / s; } this.move(); }
  private move() { const v = this.vel, p = this.p; p.x += v.x * DT; p.y += v.y * DT; p.z += v.z * DT; }
  think(may: boolean) {
    const me = this.me, { dx, dz, d, at } = this.to, l = this.look, t = this.t; this.mt += DT; this.wait -= DT; let glow = .1, busy = false, tilt = 0; const floor = () => Math.max(surface(this.p.x, this.p.z), waterAt(this.p.x, this.p.z)); this.lost = me.dead > 0 || me.under || d > 48 || !free(me.p.x, me.p.z) || me.p.y - surface(me.p.x, me.p.z) > 30 ? this.lost + DT : 0;
    if (this.stun > 0) { this.stun -= DT; if (this.mode !== 'down') this.set('down'); this.vel = v3(this.vel.x * .9, this.vel.y - 14 * DT, this.vel.z * .9); this.move(); const g = floorAt(this.w, this.p.x, this.p.y, this.p.z) + .28; if (this.p.y < g) { this.p.y = g; this.vel = v3(); } tilt = .8; l.act = 0; if (this.stun <= 0) { this.set('fly'); this.wait = 1.5; } }
    else { l.act = 1; switch (this.mode) {
      case 'roam': { const a = this.ang + t * .7; this.fly(this.home.x + Math.cos(a) * 3.4, this.home.y + Math.sin(t * 1.9 + this.ang) * .7, this.home.z + Math.sin(a) * 3.4, 6, 3, 4); this.face(Math.atan2(-this.vel.x, -this.vel.z), 5); const sp = L2(me.v.x, me.v.z); if (me.suit && !this.lost && d < this.eye * (me.stance === 'stand' ? sp < 4.5 ? .5 : 1 : .3)) this.alarm(); break; }
      case 'fly': { const a = this.ang + t * .55 * this.side; this.fly(me.p.x + Math.cos(a) * this.wide, Math.max(me.p.y + this.high, floor() + 1.4) + Math.sin(t * 2.3 + this.ang) * .5, me.p.z + Math.sin(a) * this.wide, 9, 3.6, d > 18 ? 15 : 9); this.face(at, 7); if (this.lost > 4) { this.seen = false; this.set('roam'); } if (may && this.wait < 0 && d < 14 && !this.lost) { busy = true; this.set('aim'); this.say('windup', .6); } break; }
      case 'aim': busy = true; glow = cl(this.mt / .6); tilt = glow * .7; { const k = Math.exp(-7 * DT); this.vel = v3(this.vel.x * k, (this.vel.y + .6 * DT) * k, this.vel.z * k); this.move(); } this.face(at, 9); if (this.mt > .62) { const x = dx + me.v.x * .22, y = me.p.y + .95 - this.p.y, z = dz + me.v.z * .22, D = Math.hypot(x, y, z) || 1; this.vel = v3(x / D * 19, y / D * 19, z / D * 19); this.to2 = { ...this.p }; this.set('sting'); this.say('leap', .5); } break;
      case 'sting': { busy = this.mt < .5; glow = 1; tilt = .9; const s = Math.hypot(this.vel.x, this.vel.y, this.vel.z) || 1, h = this.w.ray(this.p, v3(this.vel.x / s, this.vel.y / s, this.vel.z / s), s * DT + .5, G_WORLD); if (!this.struck && Math.hypot(me.p.x - this.p.x, me.p.y + .95 - this.p.y, me.p.z - this.p.z) < .95) { this.struck = 1; if (this.bite(7, 2) !== '') { this.vel.y = 4; } } if (h || this.p.y < floor() + .25) { /* the sting is in the ground */ this.stun = 1.7; this.say('stuck', .5); break; } this.move(); if (this.mt > .95) { this.set('fly'); this.wait = 2.2 + R() * 2.6; this.vel = v3(this.vel.x * .4, 5, this.vel.z * .4); } break; }
      case 'down': this.set('fly'); break;
    } }
    const s = Math.hypot(this.vel.x, this.vel.z); l.v = s; l.pitch = near(l.pitch, this.mode === 'sting' ? Math.atan2(this.vel.y, s) : -cl(s * .05, 0, .4), 9); l.low = near(l.low, tilt, 10); l.glow = near(l.glow, glow, 14); return busy;
  }
  step(may: boolean) { if (this.dead) { this.vel.y -= 16 * DT; this.move(); const g = floorAt(this.w, this.p.x, this.p.y, this.p.z) + .15; if (this.p.y < g) { this.p.y = g; this.vel = v3(); } const l = this.look; l.act = 0; l.glow = near(l.glow, 0, 4); l.roll = near(l.roll, 2.6, 4); this.dead += DT; if (this.dead > 1.4) this.gone = true; this.flash = Math.max(0, this.flash - DT * 6); const c = this.heart(); this.body.setNextKinematicTranslation(c); return false; } return super.step(may); }
}

/** Only for those who swim. It winds around him, and either it comes straight, or it holds still and the water itself bites. */
export class Eel extends Hunter {
  kind = 'eel' as FoeKind; private vel = v3(); private trail: V3[] = []; /** the charge in the water: how far along, 0 = none */ shock = 0; private ang = R() * 6.28; private hx = 0; private pitchA = 0;
  constructor(w: World, me: Player, at: V3, rank = 1) { super(w, me, at, 170 + 60 * rank, rank, .3, .7); this.look.s = .9 + R() * .35; this.eye = 26; for (let i = 0; i < 22; i++) this.trail.push(v3(at.x, at.y, at.z + i * .2)); this.look.line = this.trail; }
  heart() { return { ...(this.trail[4] ?? this.p) }; }
  protected start() { this.set('ring'); this.wait = 1.4 + R() * 2; }
  private wet(x: number, y: number, z: number) { const W = waterAt(x, z), g = surface(x, z); return W - g > 1.6 ? cl(y, g + .5, W - .45) : null; }
  private swim(x: number, y: number, z: number, sp: number, k: number) { const p = this.p, v = this.vel, a = x - p.x, b = y - p.y, c = z - p.z, l = Math.hypot(a, b, c) || 1, e = 1 - Math.exp(-k * DT); v.x += (a / l * sp - v.x) * e; v.y += (b / l * sp - v.y) * e; v.z += (c / l * sp - v.z) * e; this.move(); }
  private move() { const p = this.p, v = this.vel, nx = p.x + v.x * DT, nz = p.z + v.z * DT, y = this.wet(nx, p.y + v.y * DT, nz); if (y === null) { this.ang += 2.2; v.x *= -.5; v.z *= -.5; return; } const h = this.w.ray(p, v3(v.x / 20, 0, v.z / 20), .6, G_WORLD); if (h) { v.x *= .3; v.z *= .3; this.ang += 1; } this.p = v3(nx, y, nz); }
  think(may: boolean) {
    const me = this.me, c = v3(me.p.x, me.p.y + .8, me.p.z), d = Math.hypot(c.x - this.p.x, c.y - this.p.y, c.z - this.p.z), l = this.look, t = this.t; this.mt += DT; this.wait -= DT; let jaw = .15, glow = .1, busy = false; const dry = me.state !== 'swim' || me.dead > 0 || !free(me.p.x, me.p.z); this.lost = dry || d > 40 ? this.lost + DT : 0;
    if (this.stun > 0) { this.stun -= DT; if (this.mode !== 'down') { this.set('down'); this.shock = 0; } this.vel = v3(this.vel.x * .95, this.vel.y * .95 - .6 * DT, this.vel.z * .95); this.move(); jaw = .8; if (this.stun <= 0) { this.set('ring'); this.wait = 1.5; } }
    else switch (this.mode) {
      case 'roam': { const a = this.ang + t * .35; this.swim(this.home.x + Math.cos(a) * 9, this.home.y + Math.sin(t * .5) * 1.2, this.home.z + Math.sin(a) * 9, 1.7, 2); if (me.suit && !dry && d < this.eye) this.alarm(); break; }
      case 'ring': { const a = this.ang + t * .85 * this.side; this.swim(c.x + Math.cos(a) * 6.5, c.y - .6 + Math.sin(t * 1.3 + this.ang) * 1.2, c.z + Math.sin(a) * 6.5, d > 12 ? 9 : 5.6, 3.4); glow = .2; if (this.lost > 2.5) { this.seen = false; this.home = { ...this.p }; this.set('roam'); } if (may && this.wait < 0 && !this.lost && d < 11) { busy = true; const q = R() < .38 ? 'charge' : 'aim'; this.set(q); this.say(q === 'charge' ? 'charge' : 'windup', .7); } break; }
      case 'aim': busy = true; jaw = 1; glow = cl(this.mt / .6); this.swim(c.x, c.y, c.z, .8, 6); if (this.mt > .65) { const a = c.x + me.v.x * .3 - this.p.x, b = c.y + me.v.y * .2 - this.p.y, e = c.z + me.v.z * .3 - this.p.z, q = Math.hypot(a, b, e) || 1; this.vel = v3(a / q * 13, b / q * 13, e / q * 13); this.set('dart'); this.say('leap', .6); } break;
      case 'dart': busy = this.mt < .5; jaw = 1; glow = 1; this.move(); if (!this.struck && d < 1.25) { this.struck = 1; this.bite(11, 2.4); } if (this.mt > .95) { this.set('tired'); } break;
      case 'tired': { jaw = .4; const k = Math.exp(-2.5 * DT); this.vel = v3(this.vel.x * k, this.vel.y * k, this.vel.z * k); this.move(); if (this.mt > 1.1) { this.set('ring'); this.wait = 1.8 + R() * 2; } break; }
      /* it rolls up and the light runs along it: swim away, or hit it hard */
      case 'charge': busy = true; glow = .4 + .6 * Math.abs(Math.sin(this.mt * (8 + this.mt * 8))); this.shock = cl(this.mt / 1.5); if (R() < .35) this.say('static', this.shock); { const a = this.ang + t * 3; this.swim(this.p.x + Math.cos(a), this.p.y, this.p.z + Math.sin(a), 1.8, 5); } if (this.mt > 1.5) { this.say('zap', 1); this.shock = 0; if (d < 5.2) this.bite(16, 0); this.set('tired'); this.mt = -.9; } break;
      case 'down': this.set('ring'); break;
    }
    const v = this.vel, s = L2(v.x, v.z); if (s > .1) { this.hx = Math.atan2(-v.x, -v.z); this.yaw = wrap(this.yaw + cl(wrap(this.hx - this.yaw), -5 * DT, 5 * DT)); } this.pitchA = near(this.pitchA, Math.atan2(v.y, Math.max(s, .5)), 4); l.v = Math.hypot(v.x, v.y, v.z); l.stride += DT * (.5 + l.v * .28); l.jaw = near(l.jaw, jaw, 12); l.glow = near(l.glow, glow, 12); this.follow(); return busy;
  }
  private follow() { const T = this.trail, gap = .2 * this.look.s, n = T.length; /* a wave runs through it from head to tail; that is what pushes it */ const a = this.yaw, w = Math.sin(this.look.stride * 6.28) * .05 * Math.min(1, .4 + this.look.v * .2); T[0] = v3(this.p.x + Math.cos(a) * w, this.p.y, this.p.z - Math.sin(a) * w); for (let i = 1; i < n; i++) { const p = T[i - 1], q = T[i], x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, l = Math.hypot(x, y, z) || 1; if (l > gap) { const k = gap / l; T[i] = v3(p.x + x * k, p.y + y * k, p.z + z * k); } } }
  step(may: boolean) { if (this.dead) { this.p.y = Math.min(this.p.y + .5 * DT, waterAt(this.p.x, this.p.z) - .1); this.shock = 0; this.follow(); const l = this.look; l.glow = near(l.glow, 0, 3); l.jaw = near(l.jaw, .9, 2); l.roll = near(l.roll, 2.8, 1.6); this.dead += DT; if (this.dead > 2.4) this.gone = true; this.flash = Math.max(0, this.flash - DT * 6); return false; } return super.step(may); }
}

/** It wants its peace. First it looks, then it stamps, and only then it comes; whoever goes away in time has no trouble with it. */
export class Boar extends Hunter {
  kind = 'boar' as FoeKind; private runs = 0; private angry = 0;
  constructor(w: World, me: Player, at: V3, rank = 1) { super(w, me, at, 320 + 110 * rank, rank, .55, .4); this.look.s = .92 + R() * .3; this.eye = 13; this.gait = [.8, .30]; this.amble = .9; }
  heart() { return v3(this.p.x, this.p.y + .72 * this.look.s, this.p.z); }
  hit(d: number, at: V3) { this.angry = 1; const q = super.hit(d, at); if (this.hp < this.max * .22 && !this.dead && this.mode !== 'flee') { this.stun = 0; this.set('flee'); this.say('squeal'); } return q; }
  protected start() { if (this.angry) { this.runs = 3; this.set('aim'); this.say('growl'); } else { this.set('warn'); this.say('growl'); } }
  think(may: boolean) {
    const { dx, dz, d, up, at } = this.to, l = this.look, me = this.me; this.mt += DT; this.wait -= DT; let low = .5, glow = 0, run = 0, paw = 0, swing = 0, busy = false; this.lost = this.away() || d > 45 ? this.lost + DT : 0;
    if (this.stun > 0) { this.stun -= DT; low = .9; l.v = near(l.v, 0, 8); if (this.mode !== 'down') this.set('down'); if (this.stun <= 0) { this.set('aim'); this.mt = .3; } }
    else switch (this.mode) {
      case 'roam': this.angry = 0; this.roam(); low = l.low; break;
      case 'warn': low = .75; glow = .35 + .3 * Math.sin(this.mt * 6); paw = Math.sin(this.mt * 1.9) > 0 ? 1 : -1; swing = .3 * Math.max(0, Math.sin(this.mt * 7.5)); l.v = near(l.v, 0, 6); this.face(at, 3); if (R() < .012) this.say('growl', .7); if (d > 16 || this.lost > 1) { this.seen = false; this.set('roam'); } else if (d < 5 || this.mt > 3.4 && d < 11) { this.runs = 2; this.set('aim'); this.say('windup'); } break;
      case 'aim': busy = true; low = 1; glow = cl(this.mt / .6); l.v = near(l.v, 0, 6); paw = this.side; swing = .3 * Math.max(0, Math.sin(this.mt * 14)); this.face(at, 6); if (!may && this.mt > .5) this.mt = .5; if (this.mt > .62 && may) { this.set('charge'); this.say('leap', .8); } break;
      case 'charge': { busy = true; run = 1; low = .9; glow = 1; this.yaw = wrap(this.yaw + cl(wrap(at - this.yaw), -1, 1) * (this.mt < .6 ? .9 : .05) * DT); const x = -Math.sin(this.yaw), z = -Math.cos(this.yaw), wall = this.w.ray(v3(this.p.x, this.p.y + .6, this.p.z), v3(x, 0, z), 1.6 * l.s, G_WORLD); if (wall && wall.n.y < .45) { this.say('crash', .8); this.stun = 2.6; this.say('stun'); this.set('down'); break; } const ok = this.go(x, z, 13.6, .7); if (!this.struck && d < 1.5 * l.s && Math.abs(up) < 1.6) { this.struck = 1; if (this.bite(15, 2.6) === 'hurt') me.impulse(v3(x * 8, 5.5, z * 8)); } if (!ok || this.mt > 1.7 || this.mt > .45 && x * dx + z * dz < -4) { this.runs--; this.set('brake'); this.say('land', .7); } break; }
      case 'brake': { busy = this.mt < .2; low = .5; const k = cl(1 - this.mt / .6); this.go(-Math.sin(this.yaw), -Math.cos(this.yaw), 11 * k, .7); if (this.mt > .5) this.face(at, 3.4); if (this.mt > 1.35) { if (this.lost > .5) this.set('leave'); else if (this.runs > 0 || d < 13) { this.runs = Math.max(this.runs, 1); this.set('aim'); } else { this.angry = 0; this.set('warn'); } } break; }
      case 'flee': run = 1; low = 0; this.face(Math.atan2(dx, dz), 6); this.go(-Math.sin(this.yaw), -Math.cos(this.yaw), 11); if (d > 55) this.gone = true; if (this.mt > 14) { this.seen = false; this.home = { ...this.p }; this.set('roam'); } break;
      case 'leave': this.leave(4); break;
      case 'down': this.set('aim'); break;
    }
    this.settle(); l.low = near(l.low, low, 8); l.glow = near(l.glow, glow, 8); l.run = near(l.run, run, 7); l.paw = near(l.paw, paw, 12); l.swing = near(l.swing, swing, 22); if (this.mode !== 'roam') l.turn = near(l.turn, 0, 6); if (d < 1 * l.s && d > .01 && Math.abs(up) < 1.3) me.shove(dx / d * (1 - d) * .4, dz / d * (1 - d) * .4); return busy;
  }
}
void regionsAt;
