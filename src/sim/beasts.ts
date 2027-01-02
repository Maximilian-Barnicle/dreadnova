import RAPIER from '@dimforge/rapier3d-compat';
import { World, V3, v3, DT, G_WORLD } from './world';
import { surface, waterAt, landAt, steep } from './terrain';
import { free, suits, KINDS, type Kind } from './regions';
import { floorAt } from './foes';
import type { Player } from './player';

/** The ones that don't hunt: ridge goats, frost hares, lantern crabs, tide striders, the grove bearer and the moon jellies. (Deer, birds and the old sea animals are in wildlife.ts.)
 *  One body of rules for all of them; what makes a goat a goat stands in the table WAYS. Where they turn up is decided in wilds.ts, how they look in render/rigs.ts. */
const R = Math.random, L2 = Math.hypot; export const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), near = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-k * DT));
/** what a body does right now, for the picture: everything is 0..1 unless it says otherwise */
export class Look {
  /** size */ s = 1; seed = R(); /** 1 = quite there */ here = 0; /** goes on with the way it has made, so that feet don't slide */ stride = R(); v = 0; /** 0 = steps, 1 = leaps */ run = 0; pitch = 0; roll = 0; /** the head: to the side, up, and how low */ turn = 0; nod = 0; low = 0; jaw = 0;
  /** stands on the hind legs */ rear = 0; /** a paw is off the ground: the right (+) or left (-) one, and where it is: 1 = up, ready to strike, 0 = in front, on the ground */ paw = 0; swing = 0; /** lies and sleeps */ rest = 0; /** lies on its side */ flop = 0; /** the light in it, on top of what it always has */ glow = 0; /** what only its kind does: claws, wings, hiding in the shell */ act = 0; /** metres under the ground */ sink = 0; /** moves to the side, like crabs do */ side = 0; /** places along the body, head first, for those without legs */ line: V3[] | null = null;
}
export interface Body { who: string; p: V3; yaw: number; look: Look; dead: number; flash: number }

interface Way { walk: number; run: number; /** metres for one round of the legs: standing still, and more for every m/s */ gait: [number, number]; /** how close somebody who runs may come */ ear: number; size: [number, number]; /** turns this fast, radians a second */ turn: number; /** likes to go up (goats) */ up?: number; /** throws itself about while it runs (hares) */ zig?: number; /** walks sideways */ side?: boolean; /** hides in the ground */ dig?: boolean; /** how much of the time it eats */ eats: number; /** how high a step it takes */ step: number }
export const WAYS: Record<string, Way> = {
  goat: { walk: 1.05, run: 9.6, gait: [.60, .30], ear: 24, size: [.92, 1.22], turn: 4, up: 1, eats: .7, step: 3.4 },
  hare: { walk: 1.5, run: 11.2, gait: [.34, .21], ear: 15, size: [1.15, 1.5], turn: 8, zig: 1, eats: .6, step: 2 },
  crab: { walk: .45, run: 3.5, gait: [.18, .11], ear: 9, size: [.85, 1.55], turn: 3, side: true, dig: true, eats: .5, step: 1 },
  strider: { walk: .95, run: 8.2, gait: [1.25, .36], ear: 27, size: [.95, 1.2], turn: 2.4, eats: .65, step: 2 },
  tortoise: { walk: .34, run: .34, gait: [.95, .6], ear: 0, size: [.82, 1.12], turn: .25, eats: .5, step: 1.2 },
};
export const kindOf = (id: string) => KINDS.find(k => k.id === id)!;
/** ground that it can walk over on its way: dry or wet as it likes it, no wall, no camp. Much less work than regions.suits, because it is asked for every step. */
export function walkable(k: Kind, x: number, z: number, y: number, step: number) { const h = surface(x, z), d = waterAt(x, z) - h; return (k.water ? d > k.water[0] - .7 && d < k.water[1] + .45 : d < -.2) && Math.abs(h - y) < step && free(x, z); }

export type Mode = 'eat' | 'walk' | 'look' | 'flee' | 'calm' | 'hide';
export class Beast implements Body {
  who: string; p: V3; yaw = R() * 6.28; look = new Look(); dead = 0; flash = 0; mode: Mode = 'eat'; t = R() * 4; gone = false; private way: Way; private wait = 1 + R() * 6; private want: number; private think = R() * .2; private stuck = 0; private goal: V3 | null = null; private rock: RAPIER.RigidBody | null = null; private tuck = 0;
  constructor(public w: World, public kind: Kind, public all: Bunch, at: V3) { this.who = kind.id; this.p = { ...at }; this.way = WAYS[kind.id]; this.want = this.yaw; const a = this.way.size; this.look.s = a[0] + R() * (a[1] - a[0]); if (kind.id === 'tortoise') { const s = this.look.s, w0 = w.w; this.rock = w0.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + .9 * s, at.z)); w0.createCollider(RAPIER.ColliderDesc.ball(1.02 * s).setFriction(.9).setCollisionGroups((4 << 16) | 0xffff), this.rock); } }
  drop() { if (this.rock) this.w.w.removeRigidBody(this.rock); this.rock = null; }
  private set(m: Mode) { if (this.mode !== m) { this.mode = m; this.t = 0; } }
  scare(late = 0) { if (this.who === 'tortoise') { this.tuck = 4 + R() * 3; return; } if (this.mode === 'hide') return; if (this.mode !== 'flee') this.t = -late; this.mode = 'flee'; this.wait = 3 + R() * 2; }
  /** the best way near a direction: ground it likes, nothing in the way */
  private find(a: number, far: number) {
    const y0 = this.p.y, W = this.way; let best = a, top = -1e9; for (const o of [0, .4, -.4, .85, -.85, 1.4, -1.4, 2.1, -2.1, 2.9]) { const b = a + o, x = -Math.sin(b), z = -Math.cos(b); let s = -Math.abs(o) * .55 - Math.abs(wrap(b - this.yaw)) * .15, y = y0; for (const d of [far * .4, far]) { const X = this.p.x + x * d, Z = this.p.z + z * d, h = surface(X, Z); if (!walkable(this.kind, X, Z, y, W.step * d * .4)) s -= 4; s += cl((h - y) / d, -1, 1) * (W.up ?? 0) * 1.1 - (W.up ? 0 : cl(Math.abs(h - y) / d - .5, 0, 3) * 2); y = h; } if (s < top) continue; const h = this.w.ray(v3(this.p.x, y0 + .5 * this.kind.size, this.p.z), v3(x, 0, z), far * .7, G_WORLD); if (h && h.n.y < .5) s -= 3 * (1 - h.t / far) + 1; if (s > top) { top = s; best = b; } } return best;
  }
  step(me: Player, afraid: V3 | null) {
    const W = this.way, l = this.look; this.t += DT; l.here = Math.min(1, l.here + DT * .9); const dx = me.p.x - this.p.x, dz = me.p.z - this.p.z, far = L2(dx, dz), sp = L2(me.v.x, me.v.z), up = Math.abs(me.p.y - this.p.y); let speed = 0, head = 0, nod = 0, low = 0, act = 0, sink = 0;
    /* a man who creeps comes closer than one who runs */ const ear = W.ear * (me.stance === 'stand' ? sp < 4.5 ? .55 : 1 : .38), eye = ear * 1.8; if (ear && this.mode !== 'flee' && this.mode !== 'hide' && far < ear && up < 15) this.all.scare(me.p);
    switch (this.mode) {
      case 'eat': low = 1; nod = Math.sin(this.t * 2.3 + l.seed * 9) * .06; act = Math.sin(this.t * 3 + l.seed * 20) > .3 ? 1 : 0; if (far < eye && up < 20) this.set('look'); else if ((this.wait -= DT) < 0) { this.wait = (4 + R() * 9) * (.5 + W.eats); if (R() < .7) { const c = this.all.at, a = R() * 6.28, d = R() * (7 + this.kind.size * 7), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (suits(this.kind, x, z) && free(x, z)) { this.goal = v3(x, 0, z); this.set('walk'); } } else this.set('look'); } break;
      case 'look': { const a = wrap(Math.atan2(-dx, -dz) - this.yaw); if (ear && far < eye * 1.5) { head = cl(a, -1.3, 1.3); if (Math.abs(a) > 1.4) this.want = this.yaw + a * .5; if (this.t > 4 + l.seed * 5 && far > eye * .9) this.set('eat'); } else { head = Math.sin(this.t * .7 + l.seed * 20) * .9; if (this.t > 2 + l.seed * 3) this.set('eat'); } nod = -.08; act = .5; break; }
      case 'walk': { const g = this.goal!, gx = g.x - this.p.x, gz = g.z - this.p.z; if (ear && far < eye && up < 20) { this.set('look'); break; } if (L2(gx, gz) < .5 + this.kind.size * .5 || this.t > 22) { this.set(R() < W.eats ? 'eat' : 'look'); break; } speed = W.walk * l.s; if ((this.think -= DT) < 0) { this.think = .35; this.want = this.find(Math.atan2(-gx, -gz), 1.5 + this.kind.size * 1.6); } low = .25; break; }
      case 'flee': { const f = afraid ?? me.p, ax = this.p.x - f.x, az = this.p.z - f.z, d = L2(ax, az) || 1; speed = (W.run + l.seed * 1.4) * cl(this.t * 2.6); if ((this.think -= DT) < 0) { this.think = .13 + l.seed * .06; const h = this.all.mid; this.want = this.find(Math.atan2(-(ax / d + (h.x - this.p.x) * .016), -(az / d + (h.z - this.p.z) * .016)) + Math.sin(this.t * (W.zig ? 4.2 : 1.3) + l.seed * 6) * (W.zig ? .75 : .2), 2 + this.kind.size * 4); } nod = -.14; if (W.dig && this.t > 1.1 + l.seed * 1.6) { this.set('hide'); break; } if ((this.wait -= DT) < 0 && far > 26 + W.ear * 1.5) { this.set('calm'); this.all.settle(this); } break; }
      case 'calm': speed = cl(3 - this.t * 2, 0, 3) * (W.run / 10); { const a = wrap(Math.atan2(-dx, -dz) - this.yaw); if (this.t > 1.2) head = cl(a, -1.4, 1.4); } nod = -.1; if (this.t > 4 + l.seed * 3) { this.set('eat'); this.wait = 5; } break;
      case 'hide': sink = .42; if (this.t > 5 + l.seed * 5 && far > ear * 1.5 + 5) { this.set('look'); } break;
    }
    if (this.who === 'tortoise') { /* it stops when somebody stands on it, and goes into its shell when somebody is rough */ this.tuck = Math.max(0, this.tuck - DT); act = this.tuck > 0 ? 1 : 0; if (act || far < 2.6 && me.p.y > this.p.y + .9 * l.s) speed = 0; low *= 1 - act; }
    const d = wrap(this.want - this.yaw), rate = W.turn * (this.mode === 'flee' ? 1 : .5); if ((speed > .05 || Math.abs(d) > .5) && this.mode !== 'hide') this.yaw = wrap(this.yaw + cl(d * 5, -rate, rate) * DT); l.v = near(l.v, speed, this.mode === 'flee' ? 3.6 : 4); if (l.v < .03 && !speed) l.v = 0;
    if (l.v > 0) { const x = -Math.sin(this.yaw), z = -Math.cos(this.yaw), X = this.p.x + x * l.v * DT, Z = this.p.z + z * l.v * DT, h = this.w.ray(v3(this.p.x, this.p.y + .45 * this.kind.size + .1, this.p.z), v3(x, 0, z), .5 * this.kind.size + .2 + l.v * .06, G_WORLD); if (h && h.n.y < .5 && !this.rock || !walkable(this.kind, X, Z, this.p.y, W.step)) { l.v *= .8; this.think = 0; if ((this.stuck += DT) > .25) { this.stuck = 0; this.yaw = wrap(this.yaw + (l.seed < .5 ? 1 : -1) * .6); this.want = this.yaw; } } else { this.stuck = Math.max(0, this.stuck - DT); this.p.x = X; this.p.z = Z; l.stride += l.v * DT / ((W.gait[0] + l.v * W.gait[1]) * l.s); } }
    const leap = this.who === 'hare' ? cl(l.v * 2) : this.who === 'goat' ? cl((l.v - 3) / 3) : 0; l.run = near(l.run, leap, 8); const g = this.rock || this.who === 'strider' ? surface(this.p.x, this.p.z) : floorAt(this.w, this.p.x, this.p.y, this.p.z); this.p.y = near(this.p.y, g, this.p.y < g ? 34 : 20); const e = .35 + this.kind.size * .3, fx = -Math.sin(this.yaw) * e, fz = -Math.cos(this.yaw) * e, sl = this.who === 'strider' ? 0 : 1; l.pitch = near(l.pitch, sl * Math.atan2(surface(this.p.x + fx, this.p.z + fz) - surface(this.p.x - fx, this.p.z - fz), 2 * e), 8);
    /* wide and low ones lean with the ground to the side too */ if (W.side || this.rock) l.roll = near(l.roll, Math.atan2(surface(this.p.x + fz, this.p.z - fx) - surface(this.p.x - fz, this.p.z + fx), 2 * e), 8);
    l.turn = near(l.turn, head, 5); l.nod = near(l.nod, nod, 6); l.low = near(l.low, low, this.mode === 'flee' ? 9 : 2.6); l.act = near(l.act, act, this.rock ? 2.4 : 5); l.sink = near(l.sink, sink, 5); l.side = W.side ? 1 : 0; if (this.rock) this.rock.setNextKinematicTranslation({ x: this.p.x, y: this.p.y + (.88 - .12 * l.act) * l.s, z: this.p.z });
  }
}

/** a lamp of the deep: opens, closes, and is carried by that; nothing matters to it */
export class Jelly implements Body {
  who = 'jelly'; p: V3; yaw = R() * 6.28; look = new Look(); dead = 0; flash = 0; gone = false; private v = v3(); private t = R() * 9; private home: number; private lean = R() * 6.28;
  constructor(public w: World, public kind: Kind, at: V3) { this.p = { ...at }; this.home = at.y; this.look.s = .55 + R() * .9; this.look.stride = R(); }
  drop() { /* nothing to put away */ }
  scare() { this.look.glow = 1; }
  step(me: Player) {
    const l = this.look; this.t += DT; l.here = Math.min(1, l.here + DT * .7); l.stride += DT * (.34 + l.seed * .12) / Math.sqrt(l.s); const ph = l.stride % 1, push = ph < .28 ? Math.sin(ph / .28 * Math.PI) : 0, top = waterAt(this.p.x, this.p.z) - .9 * l.s, low = surface(this.p.x, this.p.z) + 2.7 * l.s; if (R() < DT * .12) this.home = low + R() * Math.max(0, top - low); this.lean += Math.sin(this.t * .2 + l.seed * 20) * DT * .2;
    const up = cl((this.home - this.p.y) * .6, -1, 1), dx = this.p.x - me.p.x, dy = this.p.y - me.p.y - 1, dz = this.p.z - me.p.z, d = Math.hypot(dx, dy, dz) || 1; if (d < 2.2) { const k = (2.2 - d) * DT * 5 / d; this.v.x += dx * k; this.v.y += dy * k; this.v.z += dz * k; l.glow = Math.min(1, l.glow + DT * 3); } this.v.y += (push * (1.5 + up) - .30 + up * .1) * DT; this.v.x += Math.cos(this.lean) * push * .5 * DT; this.v.z += Math.sin(this.lean) * push * .5 * DT; const k = Math.exp(-.7 * DT); this.v.x *= k; this.v.y *= k; this.v.z *= k;
    const x = this.p.x + this.v.x * DT, z = this.p.z + this.v.z * DT; if (waterAt(x, z) - surface(x, z) > 3.5 * l.s) { this.p.x = x; this.p.z = z; } else this.lean += 2; this.p.y = cl(this.p.y + this.v.y * DT, low, Math.max(low, top)); l.pitch = near(l.pitch, this.v.z * .9, 2); l.roll = near(l.roll, -this.v.x * .9, 2); l.act = push; l.glow = Math.max(0, l.glow - DT * .5); l.v = Math.hypot(this.v.x, this.v.y, this.v.z);
  }
}

/** those who came together and stay together */
export class Bunch {
  list: (Beast | Jelly)[] = []; at: V3; mid = v3(); private afraid: V3 | null = null; private t = 0; /** seconds until one of them calls */ private voice = 3 + R() * 14;
  constructor(private w: World, public kind: Kind, at: V3[]) { this.at = { ...at[0] }; for (const p of at) this.list.push(kind.id === 'jelly' ? new Jelly(w, kind, p) : new Beast(w, kind, this, p)); }
  scare(p: V3, r = 45) { this.afraid = { ...p }; this.t = 0; this.list.forEach((b, i) => { if (b instanceof Jelly) b.scare(); else if (b.mode !== 'flee' && L2(b.p.x - p.x, b.p.z - p.z) < r + this.kind.size * 14) b.scare(.05 * i + R() * .15); }); }
  settle(b: Beast) { this.at = { ...b.p }; }
  drop() { for (const b of this.list) b.drop(); this.list = []; }
  step(me: Player) {
    this.t += DT; if (this.t > 5) this.afraid = null; const n = this.list.length || 1; this.mid = v3(); if ((this.voice -= DT) < 0) { this.voice = 9 + R() * 22; const b = this.list[Math.floor(R() * n)]; if (b) this.w.emit({ t: 'foe', who: this.kind.id, id: 'call', s: .7 + R() * .3, p: v3(b.p.x, b.p.y + this.kind.size, b.p.z) }); } for (const b of this.list) { this.mid.x += b.p.x / n; this.mid.z += b.p.z / n; } for (const b of this.list) b.step(me, this.afraid);
    /* nobody stands inside another one */ if (this.kind.id !== 'jelly') for (let i = 0; i < this.list.length; i++) for (let j = 0; j < i; j++) { const a = this.list[i].p, b = this.list[j].p, dx = a.x - b.x, dz = a.z - b.z, l = L2(dx, dz), m = .25 + this.kind.size * .9; if (l < m && l > .001) { const k = (m - l) * .08 / l; if (walkable(this.kind, a.x + dx * k, a.z + dz * k, a.y, 2)) { a.x += dx * k; a.z += dz * k; } if (walkable(this.kind, b.x - dx * k, b.z - dz * k, b.y, 2)) { b.x -= dx * k; b.z -= dz * k; } } }
  }
}
void landAt; void steep;
