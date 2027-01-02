/** More blows of Colossus Nine. Each asks for something the older ones never do: run through a moving gap, jump to a beat, ride along and strike first. */
import { v3, DT } from './world';
import { surface } from './terrain';
import { ARENA } from './level';
import { clamp, span } from './heavy';
import { move } from './heavy';
import type { Attack } from './boss';
import { once, say, swift } from './boss';
import { STORM } from './ninekeys';

const both = (x: number, y: number, z: number) => ({ R: [x, y, z] as [number, number, number], L: [-x, y, z] as [number, number, number] }), REST = { h: 6.2, lean: -.24, hx: 0, ...both(4, 5.2, -1.1) };
/** arms wide like a skater, chest up, then the spin; once he brakes with his whole weight and turns the other way round */
const ROPE_K = move([
  [0, {}], [.6, { h: 4.9, lean: -.5, twist: .5, hx: -.1, ...both(3.6, 6.2, -3.6) }, 'out'], [1.15, { h: 6.3, lean: .14, twist: 0, hx: .25, ...both(8.0, 8.6, .2) }, 'in'], [4.2, { h: 6.4, lean: .1 }], [4.55, { h: 5.0, lean: -.3, twist: -.55, hx: 0, ...both(6.2, 5.6, -1.4) }, 'out'], [4.95, { h: 6.5, lean: .16, twist: 0, hx: .3, ...both(8.2, 9.4, .4) }, 'in'], [8.1, { h: 6.4, lean: .1 }], [8.5, { h: 5.2, lean: -.56, hx: -.3, ...both(4.6, 5.2, -2.6) }, 'in'], [9.2, REST],
]);
/** tears his chest open, hauls in with both hands, and claps them together over whoever arrives */
const YANK_K = move([
  [0, {}], [.55, { h: 5.0, lean: -.6, hx: -.2, ...both(2.4, 7.2, -4.2) }, 'out'], [.95, { h: 6.5, lean: .24, hx: .3, ...both(8.4, 8.2, -1.4) }, 'in'], [3.3, { h: 6.1, lean: .05, hx: .1, ...both(8.0, 8.8, -3.0) }], [3.75, { h: 6.9, lean: .3, hx: .3, ...both(9.0, 10.8, -.4) }, 'out'], [3.98, { h: 4.9, lean: -.62, hx: -.2, ...both(1.3, 4.6, -5.8) }, 'in'], [4.9, { h: 5.0, lean: -.58 }], [5.6, REST],
]);

export const MORE: Attack[] = [
  // BOMB CARPET: rows of bombs roll from him over the whole arena and back again. Every row has a gap, and the gap wanders.
  { id: 'carpet', rank: 1, phase: 0, min: 0, max: 70, cool: 18, dur: 7.8, run(b, t, first) {
    const B = b.body, OUT = 7, ROWS = 12, STEP = .40, GAP = b.rank > 2 ? 3.1 : 3.8, T0 = 1.0; if (first) { say(b, 'salvo'); b.mem.g = 0; } if (t < .9) b.face(2.4); B.play(STORM, t < 6.2 ? t : t + .7); b.brace(2.5, .5); b.gaze = .5; B.tremble = .25 * span(t, 1, 1.2) * (1 - span(t, 5.6, 6));
    if (once(b, 'a', t, T0 - .05)) { const d = b.fwd, r = v3(-d.z, 0, d.x), m = b.me.p; b.mem.d = { ...d }; b.mem.r = r; b.mem.o = { ...b.p }; /* the first gap is a few steps beside the player */ b.mem.g = (m.x - b.p.x) * r.x + (m.z - b.p.z) * r.z + (Math.random() < .5 ? -7 : 7); b.mem.s = Math.random() < .5 ? -1 : 1; }
    for (let i = 0; i < ROWS; i++) if (once(b, 'r' + i, t, T0 + i * STEP)) { const d = b.mem.d, r = b.mem.r, o = b.mem.o; if (i) { if (Math.random() < .3) b.mem.s *= -1; b.mem.g += b.mem.s * (2.4 + Math.random() * 2.2); } const far = 6 + (i < OUT ? i : 2 * OUT - 1.5 - i) * 5; /* the rows that reach him never have their gap right where he stands: he has to run, once on the way out and once on the way back */ { const m = b.me.p, x = m.x + b.me.v.x * .3 - o.x, z = m.z + b.me.v.z * .3 - o.z, side = x * r.x + z * r.z, deep = x * d.x + z * d.z, e = b.mem.g - side; if (Math.abs(far - deep) < 3.2 && !b.mem[i < OUT ? 'go' : 'back'] && Math.abs(e) < GAP + 1.4) { b.mem[i < OUT ? 'go' : 'back'] = 1; b.mem.g = side + (e < 0 ? -1 : 1) * (GAP + 1.4); } } if (i % 2 === 0) { B.jolt(1.4); say(b, 'throw', .7); }
      for (let k = -5; k <= 5; k++) { const u = b.mem.g + Math.sign(k) * (GAP + 3.0) + (k - Math.sign(k)) * 5.6; if (!k) continue; const x = o.x + d.x * far + r.x * u, z = o.z + d.z * far + r.z * u; if (Math.hypot(x - ARENA.x, z - ARENA.z) > ARENA.r + 1) continue; b.marks.push({ x, z, y: surface(x, z), r: 3.0, t: 0, T: 1.15 + Math.random() * .08, dmg: 14, kind: 'rocket', light: true, from: b.parts.pod.p }); } }
  } },
  // JUMP ROPE: two lines of light out of his sides, and he turns. Jump to the beat; after the turn one of them comes high.
  { id: 'rope', rank: 1, phase: 1, min: 0, max: 70, cool: 21, dur: 9.2, run(b, t, first) {
    const B = b.body, V = 1.55 + .15 * b.phase + .06 * b.rank; if (first) { say(b, 'charge', 1.2); b.mem.d = Math.random() < .5 ? 1 : -1; b.mem.a = 0; b.mem.n = [0, 0]; } if (t < .8) b.face(2); B.play(ROPE_K, t); b.gaze = .1; swift(b, t, .95, 1.3, 10); swift(b, t, 4.6, 5.1, 12);
    const way = t < 4.4 ? 1 : -1, v = b.mem.d * way * V * (span(t, 1.15, 1.7) * (1 - span(t, 4.1, 4.4)) + span(t, 4.75, 5.2) * (1 - span(t, 7.9, 8.2))); b.yaw += v * DT; b.sharp = true; b.want.open = span(t, 1, 1.4) * (1 - span(t, 8.1, 8.5));
    // his feet go round with small quick steps, one always under him
    { const q = Math.floor(t * 3.4) % 2; B.pins = { R: { x: 2.3, z: q ? .8 : -.8, T: .22, lift: .5 }, L: { x: -2.3, z: q ? -.8 : .8, T: .22, lift: .5 } }; }
    if (once(b, 'on', t, 1.3)) { say(b, 'beam', 3); B.jolt(2); } if (once(b, 'br', t, 4.42)) { b.w.emit({ t: 'thud', p: { ...b.p }, v: 1.6 }); b.jolt(2.6); } if (once(b, 'on2', t, 4.95)) say(b, 'beam', 3);
    const warm = t > .95 && t < 1.35 || t > 4.35 && t < 4.95, on = t > 1.35 && t < 4.35 || t > 4.95 && t < 8.1; if (!warm && !on) return; b.mem.a += Math.abs(v) * DT; const turn = Math.floor(b.mem.a / Math.PI);
    for (let i = 0; i < 2; i++) { const high = t > 4.3 && i === 1, a = b.yaw + (i ? 1 : -1) * Math.PI / 2, d = v3(-Math.sin(a), 0, -Math.cos(a)), y = ARENA.y + (high ? 1.5 : .42), o = v3(b.p.x + d.x * 3.4, y, b.p.z + d.z * 3.4), h = b.w.ray(o, d, ARENA.r + 20, 2 << 16 | 1), l = Math.min(h ? h.t : 99, ARENA.r + 12); b.beams.push({ a: o, b: v3(o.x + d.x * l, y, o.z + d.z * l), r: on ? .11 : .025, hot: on, id: 20 + turn * 2 + i + (way < 0 ? 40 : 0), dmg: 13 }); }
  } },
  // MAGNET HEART: he pulls you in and claps his hands together. Run, or ride along and kick his heart before he claps.
  { id: 'yank', rank: 1, phase: 0, min: 7, max: 34, cool: 20, dur: 5.6, run(b, t, first) {
    const B = b.body, me = b.me; if (first) say(b, 'magnet'); if (t < 3.6) b.face(1.8); B.play(YANK_K, t); b.brace(2.7, .7); b.gaze = .9; swift(b, t, .75, 1.05, 12); swift(b, t, 3.75, 4.1, 26); b.want.open = span(t, .7, 1) * (1 - span(t, 4.7, 5.3)); const k = span(t, .95, 1.5) * (1 - span(t, 3.7, 3.9)); B.tremble = .5 * k;
    { const s = Math.sin(t * 7.4); B.shove('R', s * .7 * k, .3 * s * k, -1.3 * s * k); B.shove('L', -s * .7 * k, .3 * s * k, -1.3 * s * k); B.more('lean', -.06 * s * k); }
    if (once(b, 'm2', t, 2.2)) say(b, 'magnet', .8); if (k > 0 && !me.dead) { const x = b.p.x - me.p.x, z = b.p.z - me.p.z, l = Math.hypot(x, z) || 1, v = (4.2 + 1.5 * span(t, 1.4, 3.4)) * k * clamp((l - 3.6) / 3, 0, 1); if (v > 0) me.shove(x / l * v * DT, z / l * v * DT); }
    if (once(b, 'k', t, 2.95)) { const w = b.local(v3(0, 0, -4.6)); b.marks.push({ x: w.x, z: w.z, y: surface(w.x, w.z), r: 7.4, t: 0, T: 1.02 / b.speedUp, dmg: 32, kind: 'fist' }); } if (once(b, 'c', t, 4.0)) { b.ring(b.local(v3(0, 0, -4.6)), 17, 32, 22); b.jolt(4); }
  } },
];
