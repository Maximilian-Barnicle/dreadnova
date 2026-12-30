import { t, Key } from './i18n';
import { settings, type Action } from './settings';
import type { Device } from './input';
import type { Player } from './sim/player';
import type { Ev, World } from './sim/world';
import { BASE } from './sim/level';
import { surface, waterAt } from './sim/terrain';

/** The first chapter is a journey that teaches: every step has one thing to do, a mark that shows where, the button that does it,
 *  and Nuvok, who flies ahead and shows it. Nothing here moves the hero: it only watches what the player does. */
type P3 = { x: number; y: number; z: number }; const p3 = (x: number, y: number, z: number): P3 => ({ x, y, z });
/** what has to be pressed: an action, the stick, or the camera */
type Press = { a: Action | 'look' | 'walk' | 'run'; hold?: boolean };
/** what the player did since the step began */
class Since { t = 0; turned = 0; ran = 0; glided = 0; kicked = 0; downed = 0; held = 0; shots = 0; /** great shots, fully charged */ great = 0; blasts = 0; moves = new Map<string, number>(); in = false; did(n: string) { return (this.moves.get(n) ?? 0) > 0; } }
interface Step { id: string; text: Key; /** other words for fingers */ touch?: Key; press: Press[]; /** where the mark stands */ at?: () => P3 | null; /** the way Nuvok flies to show it: x, height over the meadow, z */ way?: [number, number, number][]; ok: (s: Since) => boolean; /** he has to do that step again first: he fell down */ back?: () => string | false; /** no longer needed, for example because he is already there */ past?: () => boolean; /** without the suit */ human?: boolean; /** other words, buttons and way for as long as he stands somewhere else */ alt?: () => Partial<Step> | null }
/** what the teacher needs from the game */
export interface Class {
  me: Player; world: World; device: () => Device; /** which button an action has on the screen */ pads: Partial<Record<Action, string>>;
  /** drops of metal: how many follow him, the next one, and the one that hangs high */ drops: () => { n: number; next: P3 | null; high: P3 | null };
  shell: () => P3; met: () => boolean; arena: P3; /** the first guardian is awake or beaten */ awake: () => boolean;
  done: (id: string, all: boolean) => void; began: (id: string) => void;
  /** advice he has already had, kept with the save */ seen: string[];
  /** a spark flies at him: the picture of it, and what happens when it arrives */ spark: (p: P3) => void; landed: (p: P3) => void;
}

const near = (a: P3, b: P3, r: number) => Math.hypot(a.x - b.x, a.z - b.z) < r;
/** places in the ruins */ const Y = BASE, TUNNEL = p3(-4.2, Y, 15), TOP = p3(20.5, Y + 6, 5), OVER = p3(20.5, Y + 6, -21), BARREL = p3(-12.5, Y, 24.3), FIRST = p3(8, Y + 1.4, 12), EAST = p3(92, Y, -18);

export class Guide {
  /** which step; -1 = the lessons are over */ i = -1; private s = new Since(); private rest = 0; private el = document.getElementById('guide')!; private shown = ''; private steps: Step[]; private lit: HTMLElement[] = []; private lead = 0; private fly = 0; private hold: P3 | null = null;
  /** a single advice in the same place, for a few seconds or until he does it */ private tips: { S: Step; left: number }[] = [];
  /** sparks of the flying targets */ sparks: { p: P3; v: P3; t: number }[] = []; private shot = 0;
  constructor(private c: Class) {
    let low = false; const UP: Step['way'] = [[1, 1.2, 13], [4, 3.6, 12.5], [8, 2.6, 12], [11.5, 6, 10.5], [14.5, 4.6, 9], [17.5, 9, 7], [20.5, 7.2, 5]], me = c.me, up = () => me.p.y > Y + 5.2, on = (q: P3, r = 3) => me.grounded && near(me.p, q, r) && Math.abs(me.p.y - q.y) < .9, aim = () => { let b: P3 | null = null, d = 70; for (const o of c.world.drones) if (o.alive) { const q = o.body.translation(), l = Math.hypot(q.x - me.p.x, q.z - me.p.z); if (l < d) { d = l; b = p3(q.x, q.y + 1.1, q.z); } } return b; };
    this.steps = [
      { id: 'look', human: true, text: 'g_look', press: [{ a: 'look' }], ok: s => s.turned > 1.3 && s.t > .8 },
      { id: 'walk', human: true, text: 'g_walk', press: [{ a: 'walk' }], at: () => c.drops().next, ok: () => c.drops().n > 0 },
      { id: 'run', human: true, text: 'g_run', press: [{ a: 'run' }], at: () => c.drops().next, ok: s => s.ran > 1.6 || c.drops().n > 4 },
      { id: 'jump', human: true, text: 'g_jump', press: [{ a: 'jump' }], at: () => c.drops().high, ok: () => !c.drops().high, past: () => near(me.p, c.shell(), 45) },
      { id: 'find', human: true, text: 'g_find', press: [], at: () => { const q = c.shell(); return p3(q.x, q.y + 2.4, q.z); }, ok: () => c.met() },
      { id: 'fast', text: 'g_fast', press: [{ a: 'run' }], at: () => p3(BARREL.x, Y + 1.8, BARREL.z), ok: () => near(me.p, BARREL, 17), past: () => near(me.p, BARREL, 60) && me.p.x > -20 },
      { id: 'kick', text: 'g_kick', press: [{ a: 'kick' }], at: () => p3(BARREL.x, Y + 1.8, BARREL.z), ok: s => s.kicked > 0 },
      { id: 'slide', text: 'g_slide', press: [{ a: 'crouch', hold: true }], at: () => p3(TUNNEL.x, Y + 1, me.p.z > 19 ? 19.4 : 11), way: [[-4.2, 1.3, 24], [-4.2, .55, 19], [-4.2, .5, 11], [-4.2, 1.4, 6]], ok: s => { if (Math.abs(me.p.x - TUNNEL.x) < 1.6 && Math.abs(me.p.z - 15) < 3) s.in = true; return s.in && Math.abs(me.p.z - 15) > 3.6; }, past: () => up() },
      { id: 'climb', text: 'g_climb', press: [{ a: 'jump' }, { a: 'jump' }, { a: 'jump' }], at: () => p3(TOP.x, TOP.y + 1.6, TOP.z), way: UP, ok: () => on(TOP), past: () => up() && me.p.z < 4 },
      { id: 'long', text: 'g_long', press: [{ a: 'crouch', hold: true }, { a: 'jump' }], at: () => up() ? p3(OVER.x, OVER.y + 1.6, OVER.z) : p3(FIRST.x, FIRST.y + 1.6, FIRST.z), way: [[20.5, 7.2, 3], [20.5, 7, -6.5], [20.5, 10, -12], [20.5, 7.2, -19]], ok: () => me.grounded && me.p.y > Y + 5 && me.p.z < -16.4 && Math.abs(me.p.x - 20.5) < 8, back: () => me.grounded && me.p.y < Y + 3 && 'climb' },
      { id: 'view', text: 'g_view', press: [{ a: 'view' }], ok: () => me.fp },
      { id: 'fire', text: 'g_fire', press: [{ a: 'look' }, { a: 'fire' }], at: aim, ok: s => s.downed > 1 },
      { id: 'charge', text: 'g_charge', touch: 'g_chargeT', press: [{ a: 'fire', hold: true }, { a: 'charge' }], at: aim, ok: s => s.great > 0 },
      { id: 'guard', text: 'g_guard', press: [{ a: 'guard', hold: true }], ok: s => s.held > 2 },
      { id: 'third', text: 'g_third', press: [{ a: 'view' }], ok: () => !me.fp },
      { id: 'wings', text: 'g_wings', press: [{ a: 'jump' }, { a: 'jump' }], at: () => p3(EAST.x, surface(EAST.x, EAST.z) + 5, EAST.z), way: [[20.5, 7.4, -22], [25, 10.5, -21], [36, 9, -20], [58, 5, -19]], ok: s => s.glided > 1, /* fell down before he flew: up again, and if he walks away, then another time */ alt: () => { if (me.grounded) low = me.p.y < Y + 4.6; return low ? { text: 'g_wingsUp', press: [{ a: 'jump' }], at: () => p3(TOP.x, TOP.y + 1.6, TOP.z), way: UP } : null; }, past: () => me.grounded && Math.hypot(me.p.x - TOP.x, me.p.z + 8) > 75 },
      { id: 'roll', text: 'g_roll', press: [{ a: 'roll' }], at: () => p3(EAST.x, surface(EAST.x, EAST.z) + 2, EAST.z), ok: s => s.did('roll') || s.did('dash') },
      { id: 'east', text: 'g_east', press: [], at: () => p3(c.arena.x, c.arena.y + 9, c.arena.z), ok: () => c.awake(), past: () => near(me.p, c.arena, 55) },
    ];
  }
  get on() { return this.i >= 0; } get step(): Step | null { return this.steps[this.i] ?? null; } get size() { return this.steps.length; }
  /** begins with the step of that name, or goes on with a saved one */
  begin(from: number | string = 0) { this.i = typeof from === 'number' ? Math.min(this.steps.length - 1, from) : this.steps.findIndex(s => s.id === from); this.open(); }
  end() { this.i = -1; this.shown = ''; this.el.className = ''; this.light([]); this.sparks = []; this.hold = null; }
  /** shows it once in this game (or every time, with `again`) */
  tip(id: string, text: Key, press: Press[], ok: (s: Since) => boolean, sec = 8, again = false) { const H = this.c.seen; if (H.includes(id) && !again || this.tips.some(x => x.S.id === id)) return false; if (!H.includes(id)) H.push(id); this.tips = [{ S: { id, text, press, ok }, left: sec }]; this.ts = new Since(); return true; } private ts = new Since();
  /** an advice stands there right now */ get busy() { return this.tips.length > 0; }
  drop(id: string) { if (this.tips[0]?.S.id === id) this.tips = []; }
  private open() { this.s = new Since(); this.rest = .5; this.fly = 0; this.lead = 0; this.shown = ''; if (this.step) this.c.began(this.step.id); }
  private next(did: boolean) { const id = this.step!.id, last = this.i === this.steps.length - 1; this.el.classList.add('did'); if (did || last) this.c.done(id, last); if (last) { this.i = -1; this.light([]); this.hold = null; setTimeout(() => { if (!this.on) this.el.className = ''; }, 900); return; } this.i++; this.open(); this.rest = did ? 1.15 : .1; }

  heard(e: Ev) { if (this.on) this.count(this.s, e); if (this.tips.length) this.count(this.ts, e); }
  private count(s: Since, e: Ev) { if (e.t === 'move') s.moves.set(e.name, (s.moves.get(e.name) ?? 0) + 1); else if (e.t === 'kick') { if (e.hit) s.kicked++; } else if (e.t === 'dronedown') s.downed++; else if (e.t === 'blast') s.blasts++; else if (e.t === 'block' || e.t === 'parry') s.held++; else if (e.t === 'jump') s.moves.set('jump', (s.moves.get('jump') ?? 0) + 1); else if (e.t === 'shot') { s.shots++; if (e.kind === 'charge' && (e.k ?? 0) > .9) s.great++; } }
  turned(a: number) { this.s.turned += Math.abs(a); }
  /** the mark in the world */ get mark(): P3 | null { return this.step ? this.now(this.step).at?.() ?? null : null; }
  /** where Nuvok flies to show the way, or null = he may do what he likes */ get place(): P3 | null { return this.hold; }

  update(dt: number, /** a scene or a fight is on: the lesson waits */ quiet: boolean) {
    const T = this.tips[0]; if (T) { this.ts.t += dt; if (this.c.me.state === 'glide') this.ts.glided += dt; if ((T.left -= dt) < 0 || T.S.ok(this.ts)) { this.tips = []; this.el.classList.toggle('did', T.left > 0); this.shown = T.left > 0 ? this.shown : ''; this.rest = Math.max(this.rest, .8); if (!this.on || quiet) { this.light([]); setTimeout(() => { if (!this.tips.length && (!this.on || !this.shown)) this.el.className = ''; }, T.left > 0 ? 800 : 0); this.shown = ''; } } else { this.draw(T.S, true); return; } }
    this.throw(dt, quiet); const e = this.el, S = this.step; if (!S || quiet) { if (this.shown) { this.shown = ''; e.className = ''; this.light([]); } this.hold = null; if (S && quiet && S.ok(this.s)) this.next(true); return; }
    const me = this.c.me, s = this.s; if (S.human === me.suit) { /* the suit came or went in another way */ if (S.human) { this.i = this.steps.findIndex(x => !x.human); this.open(); } else { this.i = 0; this.open(); } return; }
    if (this.rest > 0 && (this.rest -= dt) > 0) return; s.t += dt; if (me.speed > 5.2) s.ran += dt; if (me.state === 'glide') s.glided += dt;
    if (S.ok(s)) return this.next(true); if (S.past?.()) return this.next(false); const b = s.t > 1 && S.back?.(); if (b) { this.i = this.steps.findIndex(x => x.id === b); this.open(); return; } const A = this.now(S); if (this.other !== A.text) { this.other = A.text; this.fly = 0; } this.draw(A, false, S); this.show(dt, A);
  }
  private other = ''; /** the step as it is where he stands right now */ private now(S: Step): Step { const a = S.alt?.(); return a ? { ...S, ...a } : S; }
  /** the line at the top, the buttons, and how far he is */
  private draw(S: Step, tip = false, whole = S) {
    const d = this.c.device(), k = S.id + S.text + d + this.c.me.fp + settings.lang + Object.values(settings.keys).join(); if (this.shown === k) return; this.shown = k; const e = this.el; e.replaceChildren(); e.className = 'on'; const p = document.createElement('p'); p.textContent = t(d === 'touch' && S.touch ? S.touch : S.text); e.append(p);
    if (S.press.length) { const r = document.createElement('div'); r.className = 'keys ' + d; S.press.forEach(x => { if (r.childElementCount) { const a = document.createElement('i'); a.className = 'then'; r.append(a); } for (const c of this.cap(x, d)) { const b = document.createElement('b'); b.textContent = c; if (x.hold) b.className = 'hold'; r.append(b); } }); if (r.childElementCount) e.append(r); }
    if (tip) { this.light(d === 'touch' ? S.press : []); return; } const g = document.createElement('div'); g.className = 'way'; const part = this.steps.filter(x => !!x.human === !!S.human), at = part.indexOf(whole); part.forEach((_, i) => { const u = document.createElement('u'); u.className = i < at ? 'got' : i === at ? 'now' : ''; g.append(u); }); e.append(g); this.light(d === 'touch' ? S.press : []);
  }
  /** the name of a button on this device */
  private cap(x: Press, d: Device): string[] {
    if (x.a === 'charge') return d === 'touch' ? ['↑'] : d === 'pad' ? ['LB'] : [t('k_wheel')]; if (x.a === 'blast' && d !== 'keys') return [d === 'touch' ? t('b_fire') + ' ↓' : 'LB + A']; if (d === 'touch') return x.a === 'look' || x.a === 'walk' || x.a === 'run' ? [] : [t(({ jump: 'b_jump', crouch: 'b_crouch', kick: 'b_kick', view: 'b_view', fire: 'b_fire', guard: 'b_guard', roll: 'b_crouch' } as Partial<Record<Action, Key>>)[x.a] ?? 'jump') + (x.a === 'roll' ? ' ↑' : '')];
    if (d === 'pad') return [({ look: 'R', walk: 'L', run: 'L3', jump: 'A', crouch: 'B', kick: 'X', view: 'R3', fire: 'RT', guard: this.c.me.fp ? 'LB + LT' : 'LT', roll: 'RB' } as Record<string, string>)[x.a] ?? x.a];
    const n = (a: Action) => settings.keys[a].replace(/^Key|^Digit/, '').replace('ShiftLeft', '⇧').replace('Space', langSpace()).replace(/^Mouse(\d)/, (_, k) => k === '0' ? '🖱' : 'M' + (+k + 1)); if (x.a === 'look') return ['🖱']; const w = (['forward', 'left', 'backward', 'right'] as const).map(n); return x.a === 'walk' ? [w[0]] : x.a === 'run' ? [n('sprint'), w[0]] : [n(x.a)];
  }
  /** the real button on the screen glows, and a finger of light shows how the stick and the camera are moved */
  private light(P: Press[]) { for (const e of this.lit) e.classList.remove('teach', 'swipe', 'sink', 'second'); this.lit = []; const f = document.getElementById('finger')!; f.className = ''; P.forEach((x, i) => { if (x.a === 'look' || x.a === 'walk' || x.a === 'run') { if (i === 0) f.className = 'on ' + x.a; return; } const id = this.c.pads[x.a], e = id && document.getElementById(id); if (!e) return; if (x.a === 'charge') e.classList.add('swipe'); if (x.a === 'blast') e.classList.add('sink'); if (this.lit.includes(e)) return; e.classList.add('teach'); if (x.a === 'roll') e.classList.add('swipe'); if (this.lit.length) e.classList.add('second'); this.lit.push(e); }); }

  /** Nuvok goes ahead: first to the place, then he flies the way itself, again and again, until the hero has done it */
  private show(dt: number, S: Step) {
    const me = this.c.me, m = this.mark; this.hold = null; if (S.human || !m || me.fp || me.state === 'glide' || me.state === 'board' || me.guard) return; const W = S.way, a = W ? p3(W[0][0], Y + W[0][1], W[0][2]) : m, far = Math.hypot(a.x - me.p.x, a.z - me.p.z), started = W && Math.hypot(W[W.length - 1][0] - me.p.x, W[W.length - 1][2] - me.p.z) < far;
    if (W && (far < 15 || started)) {   // he shows it: along the way, a moment at the end, and once more
      const L: number[] = [0]; for (let i = 1; i < W.length; i++) L.push(L[i - 1] + Math.hypot(W[i][0] - W[i - 1][0], W[i][1] - W[i - 1][1], W[i][2] - W[i - 1][2])); const all = L[L.length - 1]; this.fly += dt; const T = all / 8.5, u = this.fly % (T + 1.6), d = Math.min(all, u * 8.5); let i = 1; while (i < W.length - 1 && L[i] < d) i++; const k = (d - L[i - 1]) / Math.max(.01, L[i] - L[i - 1]), e = k * k * (3 - 2 * k), A = W[i - 1], B = W[i]; this.hold = p3(A[0] + (B[0] - A[0]) * e, Y + A[1] + (B[1] - A[1]) * e, A[2] + (B[2] - A[2]) * e); return;
    }
    // a light that flies ahead of him, always in sight, never faster than he can follow
    this.lead += ((me.speed > 1 ? 1 : .55) - this.lead) * Math.min(1, 2 * dt); const l = Math.max(.1, far), q = this.c.shell(), by = Math.hypot(me.p.x - q.x, me.p.z - q.z) < 9, r = Math.min(l, by ? 3.6 : 4 + this.lead * 4.5), dx = (a.x - me.p.x) / l, dz = (a.z - me.p.z) / l; let x = me.p.x + dx * r, z = me.p.z + dz * r; { /* around the broken shell, not through it, on the side on which he stands */ const k = (x - q.x) * dx + (z - q.z) * dz, c = (me.p.x - q.x) * dz - (me.p.z - q.z) * dx, w = 5.2; if (Math.abs(k) < w && Math.abs(c) < w) { const out = Math.sqrt(w * w - k * k) * (c < 0 ? -1 : 1); if (Math.abs(c) < Math.abs(out)) { x += dz * (out - c); z -= dx * (out - c); } } } if (far > 7) this.hold = p3(x, Math.max(surface(x, z), waterAt(x, z), me.p.y - 1) + 1.5 + .25 * Math.sin(this.s.t * 3.1), z);
  }

  /** the flying targets answer with sparks. They are there to be caught: they never take the last strength */
  private throw(dt: number, quiet: boolean) {
    const me = this.c.me; if (this.step?.id === 'guard' && !quiet && this.rest <= 0 && (this.shot -= dt) < 0) { this.shot = 1.05; const D = this.c.world.drones.map(d => d.body.translation()).map(q => ({ q, d: Math.hypot(q.x - me.p.x, q.y - me.p.y - 1.2, q.z - me.p.z) })).filter(o => o.d < 45).sort((a, b) => a.d - b.d)[0]; const q = D?.q ?? p3(me.p.x, me.p.y + 6, me.p.z - 12); this.sparks.push({ p: p3(q.x, q.y, q.z), v: p3(0, 0, 0), t: 0 }); }
    for (const k of this.sparks) { k.t += dt; const x = me.p.x - k.p.x, y = me.p.y + 1.15 - k.p.y, z = me.p.z - k.p.z, l = Math.hypot(x, y, z), v = 13; k.p.x += x / l * v * dt; k.p.y += y / l * v * dt; k.p.z += z / l * v * dt; this.c.spark(k.p); if (l < (me.guard ? 1.1 : .6) || k.t > 6) { k.t = 99; if (l < 2) { if (me.hp < 45) me.hp = 45; me.hurt(6, k.p); this.c.landed(k.p); } } }
    if (this.sparks.length) this.sparks = this.sparks.filter(k => k.t < 90);
  }
}
const langSpace = () => settings.lang === 'de' ? 'Leertaste' : 'Space';
