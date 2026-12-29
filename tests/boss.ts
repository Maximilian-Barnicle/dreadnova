import './map';
import { World, DT, v3 } from '../src/sim/world';
import { Player, idle, Intent } from '../src/sim/player';
import { Guns, noTrigger } from '../src/sim/guns';
import { Colossus, ATTACKS, PARTS } from '../src/sim/boss';
import { surface, ARENA } from '../src/sim/terrain';
const only = process.argv[2] ?? 'all', w = await World.create(), me = new Player(w), b = new Colossus(w, me), guns = new Guns(w, me); let bad = 0;
const ok = (n: string, c: boolean, x: any = '') => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + '  ' + x); };
const place = (d: number, a = 0) => { const x = b.p.x - Math.sin(b.yaw + a) * d, z = b.p.z - Math.cos(b.yaw + a) * d; me.teleport(x, surface(x, z) + .05, z); me.hp = 100; me.dead = 0; me.safe = 0; };
const fight = (rank: number, phase: number) => { b.reset(rank); b.state = 'fight'; b.phase = phase; (b as any).wait = 99; for (let i = 0; i < 40; i++) { b.pose.h = 6.35; w.events.length = 0; stepAll(idle()); } };
function stepAll(i: Intent) { me.step(i); b.step(); w.step(); }
const bad4 = () => { for (const n of PARTS) { const p = b.parts[n], q = p.q; if (![p.p.x, p.p.y, p.p.z, q.x, q.y, q.z, q.w].every(Number.isFinite)) return n; } return ''; };
if (only !== 'duel') {
  // every attack must hit someone who does nothing, and miss someone who answers it the right way
  const D: Record<string, number> = { cut: 14, stomp: 10, slam: 7, rain: 18, rush: 16, wheel: 12, nova: 16, nine: 16 };
  const answer: Record<string, (i: Intent, t: number) => void> = {
    cut: (i) => { const m = b.beams.find(m => m.hot && m.r > .1 && Math.abs(m.a.y - m.b.y) < 1.5); if (!m) return; const dx = m.b.x - m.a.x, dz = m.b.z - m.a.z, l = Math.hypot(dx, dz), off = Math.abs((me.p.x - m.a.x) * dz - (me.p.z - m.a.z) * dx) / l; if (off < 7.5 && me.stance !== 'prone') i.prone = true; },
    stomp: i => { for (const r of b.rings) { const d = Math.hypot(me.p.x - r.x, me.p.z - r.z) - r.R; if (d > 0 && d < 3.4 && me.grounded) i.jump = true; } i.jumpHeld = true; },
    slam: (i) => { const m = b.marks.find(m => m.kind === 'fist'); if (m) { const x = me.p.x - m.x, z = me.p.z - m.z, l = Math.hypot(x, z) || 1, c = l < .5 ? 1 : x / l, s = l < .5 ? 0 : z / l; i.mx = c; i.mz = s; i.sprint = true; } answer.stomp(i, 0); },
    rain: (i, t) => { i.mx = Math.cos(t * .5); i.mz = Math.sin(t * .5); i.sprint = true; let best = 9, f: any = null; for (const m of b.marks) { const left = m.T - m.t, d = Math.hypot(me.p.x - m.x, me.p.z - m.z); if (left < .75 && d < 3.6 && left < best) { best = left; f = m; } } if (f) { const x = me.p.x - f.x, z = me.p.z - f.z, l = Math.hypot(x, z) || 1; i.mx = x / l; i.mz = z / l; } },
    rush: (i) => { const l = b.toLocal(me.p), s = b.marks.some(m => m.kind === 'rush') ? 1 : 0; if (s && Math.abs(l.x) < 7) { const k = l.x >= 0 ? 1 : -1; i.mx = Math.cos(b.yaw) * k; i.mz = -Math.sin(b.yaw) * k; i.sprint = true; } },
    wheel: (i) => { i.jumpHeld = true; let lo = 99, hi = 99; for (const m of b.beams) { const dx = m.b.x - m.a.x, dz = m.b.z - m.a.z, l = Math.hypot(dx, dz), along = ((me.p.x - m.a.x) * dx + (me.p.z - m.a.z) * dz) / l; if (along < 0) continue; const off = ((me.p.x - m.a.x) * dz - (me.p.z - m.a.z) * dx) / l * b.mem.s; if (off < -.8 || off > 7) continue; if (m.a.y - b.gy < 1) lo = Math.min(lo, off); else hi = Math.min(hi, off); } if (hi < lo && hi < 5) { if (me.stance !== 'prone' && me.grounded) i.prone = true; } else if (me.stance === 'prone' && hi > 5 && lo > 2) i.prone = true; else if (lo < 3 && me.grounded) i.jump = true; },
    nova: () => {}, nine: (i, t) => { const x = me.p.x - ARENA.x, z = me.p.z - ARENA.z, a = Math.atan2(z, x) + .5, r = 33, tx = ARENA.x + Math.cos(a) * r - me.p.x, tz = ARENA.z + Math.sin(a) * r - me.p.z, l = Math.hypot(tx, tz); i.mx = tx / l; i.mz = tz / l; i.sprint = true; answer.stomp(i, t); },
  };
  for (const a of ATTACKS) {
    const why: string[] = [], go = (smart: boolean) => { let hits = 0; const n = 6; for (let k = 0; k < n; k++) { fight(a.rank, a.phase); place(D[a.id], (k - 2.5) * .08); if (a.id === 'nova' && smart) { const c = b.parts.core.p; let best = 1e9; for (let x = -34; x < 34; x += 1) for (let z = -34; z < 34; z += 1) { const px = ARENA.x + x, pz = ARENA.z + z, y = surface(px, pz), side = [-.6, .6].every(o => { const q = v3(px + o - c.x, y + 1.1 - c.y, pz + o - c.z), l = Math.hypot(q.x, q.y, q.z); return w.ray(c, v3(q.x / l, q.y / l, q.z / l), l - .4, (2 << 16) | 1); }), d = v3(px - c.x, y + 1.1 - c.y, pz - c.z), l = Math.hypot(d.x, d.y, d.z), h = w.ray(c, v3(d.x / l, d.y / l, d.z / l), l - .4, (2 << 16) | 1); if (side && h && l - h.t < 3.5 && l < best) { best = l; me.teleport(px, y + .05, pz); } } for (let j = 0; j < 20; j++) stepAll(idle()); } let hurt = false; b.begin(a); const at = b.hp; void at; for (let s = 0; s < a.dur * 60 + 30 && !hurt && (s < 2 || b.atk?.id === a.id || b.rings.length > 0 && !b.atk); s++) { const i = idle(); if (smart) answer[a.id](i, b.at); me.yaw = b.yaw + Math.PI; stepAll(i); const hu = w.events.find(e => e.t === 'hurt') as any; if (hu) { hurt = true; if (smart) why.push(hu.why + '@' + b.at.toFixed(1)); } w.events.length = 0; } const nn = bad4(); if (nn) ok(a.id + ' keeps numbers finite', false, nn); if (hurt) hits++; } return hits; };
    const dumb = go(false), smart = go(true); ok(`${a.id}: hits who stands still`, dumb >= 4, dumb + '/6'); ok(`${a.id}: can be dodged`, smart <= 1, smart + '/6 hit ' + why);
  }
  b.reset(1); me.teleport(ARENA.x, surface(ARENA.x, ARENA.z + 50) + .1, ARENA.z + 50); for (let i = 0; i < 30; i++) stepAll(idle()); ok('sleeps while nobody is near', b.state === 'sleep'); me.teleport(ARENA.x, ARENA.y + 1, ARENA.z + 30); stepAll(idle()); ok('wakes when you walk in', b.state === 'wake'); for (let i = 0; i < 300; i++) stepAll(idle()); ok('then fights', b.state === 'fight'); me.dead = 0; me.safe = 0; me.hp = 1; me.hurt(50, b.p); for (let i = 0; i < 130; i++) stepAll(idle()); ok('you respawn with full health', me.hp === 100 && me.dead <= 0); for (let i = 0; i < 400; i++) stepAll(idle()); ok('and he goes back to sleep healed', b.state === 'sleep' && b.hp === b.max, b.state);
  me.canDash = true; me.teleport(0, 30, 40); for (let i = 0; i < 5; i++) stepAll(idle()); const x0 = me.p.x, q = idle(); q.mx = 1; q.roll = true; stepAll(q); q.roll = false; for (let i = 0; i < 14; i++) stepAll(q); ok('air dash is fast and flat', me.p.x - x0 > 4.2, (me.p.x - x0).toFixed(1) + ' m in 0.25 s');
}
if (only !== 'attacks') {
  // a whole fight: a bot that aims well, shoots weak points and never gets hurt, to measure how long it takes at best
  for (const rank of [1, 5]) {
    b.reset(rank); b.state = 'fight'; let t = 0, open = 0; const ids = new Set<string>(); place(14); me.setFp(true);
    while (b.state !== 'dead' && t < 600) {
      const c = b.pose.open > .5 ? b.parts.core.p : b.knee.R > 0 ? b.parts.kneeR.p : b.knee.L > 0 ? b.parts.kneeL.p : b.parts.head.p, e = v3(me.p.x, me.p.y + 1.66, me.p.z), d = v3(c.x - e.x, c.y - e.y, c.z - e.z), l = Math.hypot(d.x, d.y, d.z), n = v3(d.x / l, d.y / l, d.z / l), tr = noTrigger(); tr.fire = guns.locked <= 0 && guns.heat < .9; if (b.pose.open > .5) open += DT; const i = idle(); i.yaw = Math.atan2(-n.x, -n.z); const s = b.dist < 11 ? -1 : b.dist > 18 ? 1 : 0; i.mx = n.x * s + n.z * .5; i.mz = n.z * s - n.x * .5; me.safe = 1; stepAll(i); guns.step(tr, e, n, [v3(e.x, e.y - .2, e.z), v3(e.x, e.y - .2, e.z)], true, 0); for (const x of w.events) if (x.t === 'bossatk') ids.add(x.id); w.events.length = 0; t += DT; const nn = bad4(); if (nn) { ok('numbers stay finite', false, nn); break; }
    }
    ok(`rank ${rank} can be beaten`, b.state === 'dead', `${t.toFixed(0)} s, core open ${open.toFixed(0)} s, attacks ${[...ids]}`); const want = ATTACKS.filter(a => a.rank <= rank).length; ok(`rank ${rank} uses its attacks`, ids.size >= Math.min(want, 4), ids.size); for (let k = 0; k < 900; k++) stepAll(idle()); ok('wreck disappears', (b.state as string) === 'gone');
  }
  const s = performance.now(); b.reset(5); b.state = 'fight'; for (let i = 0; i < 600; i++) { me.safe = 1; stepAll(idle()); w.events.length = 0; } console.log('     one step with boss costs', ((performance.now() - s) / 600).toFixed(2), 'ms');
}
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
