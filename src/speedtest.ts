import * as THREE from 'three/webgpu';
import { settings, setLevel, LEVELS, mine, type QualityName } from './options';
import { word, type Word } from './menu/words'; import { fits } from './auto'; import { t, type Key } from './i18n';
/** The speed test: the camera flies for one minute through five places of the island, the last one is a fight. It writes down how long every picture took,
 *  shows the average, the slowest hundredth and a graph, and says which level fits this computer.
 *  The game starts anew for it and once more afterwards. So the test finds the same island every time, and nothing in it can touch what the player has reached. */

/** x, z, metres above ground or water, where to look: turn and tilt */ type Knot = readonly [x: number, z: number, up: number, yaw: number, pitch: number];
export interface Place { name: Word; sec: number; way: readonly Knot[]; fight?: boolean }
export const PLACES: readonly Place[] = [
  { name: 'pMeadow', sec: 12, way: [[-30, 88, 1.2, -.3, .02], [-21, 68, 1.5, -.2, 0], [-9, 45, 2.6, .05, -.06], [7, 24, 6.5, .35, -.18]] },
  { name: 'pWood', sec: 12, way: [[-586, -855, 5, .85, -.02], [-604, -869, 4, .8, 0], [-626, -888, 5, .7, -.02], [-650, -916, 10, .45, -.14]] },
  { name: 'pLake', sec: 12, way: [[-62, -84, 2.4, .3, -.12], [-78, -126, 1.6, .1, -.08], [-92, -176, 2.2, .02, -.1], [-96, -226, 5, 0, -.16]] },
  { name: 'pPeaks', sec: 12, way: [[-896, -3308, 8, 2.35, -.1], [-926, -3296, 14, 2.75, -.14], [-944, -3266, 25, 2.8, -.2], [-952, -3230, 44, 2.7, -.24]] },
  { name: 'pFight', sec: 12, fight: true, way: [] }];
export const LENGTH = PLACES.reduce((s, p) => s + p.sec, 0), /** after every cut so many seconds do not count: there a whole new place is put together */ CUT = .8;

// ---- numbers
export interface Result { avg: number; low: number; /** pictures per second for every half second */ line: { t: number; fps: number; worst: number }[]; count: number }
/** `L` holds the moment and the length of every picture in seconds */
export function sum(L: readonly (readonly [t: number, dt: number])[]): Result {
  const S = L.map(l => l[1]).sort((a, b) => b - a), all = S.reduce((a, b) => a + b, 0), n = Math.max(1, Math.round(S.length * .01)), slow = S.slice(0, n).reduce((a, b) => a + b, 0) / n, bins = new Map<number, number[]>();
  for (const [t, dt] of L) { const k = Math.floor(t * 2); (bins.get(k) ?? bins.set(k, []).get(k)!).push(dt); }
  return { avg: all ? S.length / all : 0, low: slow ? 1 / slow : 0, count: S.length, line: [...bins].sort((a, b) => a[0] - b[0]).map(([k, d]) => ({ t: k / 2 + .25, fps: d.length / d.reduce((a, b) => a + b, 0), worst: 1 / Math.max(...d) })) };
}
/** Which level fits: what was measured at the five places for all levels, corrected by what the flight really showed */
export function advise(now: QualityName, ms: Record<QualityName, number>, r: Result, hz: number): QualityName {
  const want = Math.min(60, hz), i = LEVELS.indexOf(now), good = r.avg > want * .92 && r.low > want * .5; let l = fits(ms, hz);
  /* it ran well here, whatever the measuring says */ if (good && LEVELS.indexOf(l) < i) l = now; /* it did not, so this level or a finer one cannot be the right one */ if (r.avg < want * .75 && LEVELS.indexOf(l) >= i && i > 0) l = LEVELS[i - 1] === 'phone' && now === 'low' ? 'lite' : LEVELS[i - 1]; return l;
}

// ---- asking for it, and the way back
const box = (s: () => Storage) => ({ get(k: string) { try { return s().getItem(k) ?? ''; } catch { return ''; } }, set(k: string, v: string) { try { v ? s().setItem(k, v) : s().removeItem(k); } catch { /* can be blocked */ } } }), visit = box(() => sessionStorage), keep = box(() => localStorage);
/** true if this start is only for the test; asked once, so a start that fails is followed by a normal one */ export const asked = visit.get('dn-speed') === '1'; visit.set('dn-speed', '');
/** the next start is the test */ export const ask = () => visit.set('dn-speed', '1');
/** what the last test said */ export const last = (): { avg: number; low: number; level: QualityName } | null => { try { const o = JSON.parse(keep.get('dn-speed-last')); return o && o.avg > 0 ? o : null; } catch { return null; } };

/** What the test needs from the game. */
export interface Stage {
  camera: THREE.PerspectiveCamera; screen: HTMLElement; body: HTMLElement; level: QualityName; /** pictures per second that the screen can show */ hz(): number; /** the ground or the water, whatever is higher */ top(x: number, z: number): number;
  /** puts the invisible player there; `all` builds the whole place at once */ carry(x: number, z: number, all?: boolean): void; /** lets the guardian wake up */ fight(): { me(): THREE.Vector3; foe(): THREE.Vector3; /** the hero fights by himself, called for every picture */ play(t: number): void };
  /** one step of the world and one picture */ still(): void; /** milliseconds for one picture of every level, here and now */ gauge(): Promise<Record<QualityName, number>>;
  /** the clock of the game runs */ run(on: boolean): void; /** size of the picture and how it is drawn */ facts(): string; /** starts the game anew */ leave(): void; click(): void; opened(): void;
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string)[]) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), nap = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export class SpeedTest {
  /** seconds of the flight so far, -1 = not yet */ t = -1; private list: [number, number][] = []; private at = -1; private since = 0; private was = -1; private stage: ReturnType<Stage['fight']> | null = null; private ground: number[][] = []; private ms: Record<QualityName, number> | null = null; private over = false;
  private cover = el('div', 'flight'); private name = el('b'); private bar = el('i'); private stop = el('button', '', this.w('tEnd')); private pos = new THREE.Vector3(); private yaw = 0; private pitch = 0; private turnT = 0;
  constructor(private h: Stage) {
    this.cover.append(el('p', '', this.name), el('div', '', this.bar), this.stop); this.cover.setAttribute('role', 'status'); document.body.append(this.cover); this.stop.onclick = () => this.leave();
    /* while he looks at something else nothing is drawn: that is not the computer's fault */ document.addEventListener('visibilitychange', () => { this.was = -1; });
    addEventListener('keydown', this.key = e => { if (e.key === 'Escape' && !this.over) this.leave(); });
  }
  private key: (e: KeyboardEvent) => void; private w(k: Word, x?: string | number, y?: string) { return word(settings.lang, k).replace('%', String(x ?? '%')).replace('$', y ?? '$'); } private level(l: QualityName) { return t(('q_' + l) as Key); }
  private leave() { this.over = true; this.h.click(); this.h.leave(); }

  /** flies to all places once, so that everything is loaded and measured before the minute starts */
  async begin(loaded: Promise<unknown>) {
    this.cover.classList.add('dark'); this.name.textContent = this.w('tLoad'); this.bar.style.width = '4%'; await loaded; if (this.over) return;
    for (const [i, p] of PLACES.entries()) {
      this.name.textContent = this.w('tReady', i + 1, String(PLACES.length)); this.bar.style.width = 10 + i * 18 + '%'; await nap(40); this.enter(i, .5); this.h.still(); this.h.still(); await nap(30); if (this.over) return;
      const m = await this.h.gauge().catch(() => null); if (this.over) return; if (m) { this.ms ??= { ...m }; for (const l of LEVELS) this.ms[l] = Math.max(this.ms[l], m[l]); } void p;
    }
    this.cover.classList.remove('dark'); this.cover.classList.add('on'); this.enter(0, 0); this.t = 0; this.was = -1; this.h.run(true);
  }
  /** cuts to a place */
  private enter(i: number, share: number) {
    const p = PLACES[i]; this.at = i; this.since = 0; this.stage = null; if (p.fight) { this.stage = this.h.fight(); this.turnT = 0; this.orbit(3); return; }
    if (!this.ground[i]) { /* how high it is along the way, without the small bumps */ const g = Array.from({ length: 49 }, (_, k) => { const q = this.on(p.way, k / 48); return this.h.top(q[0], q[1]); }), wide = g.map((_, k) => Math.max(...g.slice(Math.max(0, k - 4), k + 5))); this.ground[i] = wide.map((_, k) => { const s = wide.slice(Math.max(0, k - 5), k + 6); return s.reduce((a, b) => a + b, 0) / s.length; }); }
    this.fly(i, share, true);
  }
  /** a smooth curve through all points */
  private on(W: readonly Knot[], u: number) { const n = W.length - 1, f = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(f), s = f - i, P = [W[Math.max(0, i - 1)], W[i], W[i + 1], W[Math.min(n, i + 2)]]; return [0, 1, 2, 3, 4].map(k => { const [a, b, c, d] = P.map(q => q[k]); return b + .5 * s * (c - a + s * (2 * a - 5 * b + 4 * c - d + s * (3 * (b - c) + d - a))); }); }
  private fly(i: number, u: number, all = false) {
    const [x, z, up, yaw, pitch] = this.on(PLACES[i].way, u), G = this.ground[i], g = Math.min(47.999, u * 48), k = Math.floor(g), y = G[k] + (G[k + 1] - G[k]) * (g - k) + up; this.pos.set(x, y, z); this.yaw = yaw; this.pitch = pitch; this.h.carry(x - Math.sin(yaw) * 7, z - Math.cos(yaw) * 7, all);
  }
  /** around the two fighters */
  private orbit(dt: number) {
    const a = this.stage!.me(), b = this.stage!.foe(), t = this.since, w = Math.atan2(a.x - b.x, a.z - b.z) + .95 - t * .1, r = 15 + 5 * Math.cos(t * .35), mx = a.x * .6 + b.x * .4, mz = a.z * .6 + b.z * .4, x = mx + Math.sin(w) * r, z = mz + Math.cos(w) * r, y = Math.max(a.y + 3.2 + Math.sin(t * .4) * 1.4, this.h.top(x, z) + 1), k = Math.min(1, dt * 1.6);
    if (this.turnT === 0) this.pos.set(x, y, z); else this.pos.lerp(new THREE.Vector3(x, y, z), k); this.turnT = 1; const dx = mx - this.pos.x, dz = mz - this.pos.z, dy = (a.y + 1 + b.y) / 2 + .8 - this.pos.y; this.yaw = Math.atan2(-dx, -dz); this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }
  /** the camera belongs to the test: called right before the picture is drawn */ look(c: THREE.PerspectiveCamera) { if (this.at < 0 || this.over && this.t < 0) return; c.position.copy(this.pos); c.rotation.set(this.pitch, wrap(this.yaw), 0, 'YXZ'); c.updateMatrixWorld(true); }
  /** the hero is only there in the fight */ get hero() { return !!this.stage; }

  /** Called at every beat of the screen while the flight is on. */
  frame(now: number) {
    if (this.t < 0 || this.over) return; const raw = this.was < 0 ? 0 : (now - this.was) / 1000; this.was = now; const dt = Math.min(.5, raw); this.t += dt; this.since += dt;
    let i = 0, end = 0; for (const p of PLACES) { end += p.sec; if (this.t < end) break; i++; } if (i >= PLACES.length) { this.finish(); return; }
    if (i !== this.at) { this.enter(i, 0); this.was = performance.now(); } else if (this.since > CUT && raw > 0) this.list.push([this.t, raw]);
    if (this.stage) { this.stage.play(this.since); this.orbit(dt); } else this.fly(i, this.since / PLACES[i].sec);
    this.name.textContent = this.w(PLACES[i].name); this.bar.style.width = this.t / LENGTH * 100 + '%'; const left = end - this.t; this.cover.style.setProperty('--cut', String(Math.max(0, 1 - this.since / .35, 1 - left / .25)));
  }
  private finish() {
    this.over = true; this.h.run(false); this.cover.remove(); removeEventListener('keydown', this.key); const r = sum(this.list), hz = this.h.hz(), now = this.h.level, best = this.ms ? advise(now, this.ms, r, hz) : now; keep.set('dn-speed-last', JSON.stringify({ avg: Math.round(r.avg), low: Math.round(r.low), level: now })); this.show(r, best, hz);
  }
  /** the page with the result */
  show(r: Result, best: QualityName, hz: number) {
    const now = this.h.level, n = (v: number) => v < 10 ? v.toFixed(1).replace('.', settings.lang === 'de' ? ',' : '.') : String(Math.round(v)), num = (v: string, k: Word) => el('div', '', el('b', '', v), el('small', '', this.w(k))), up = LEVELS.indexOf(best) - LEVELS.indexOf(now), name = mine() ? this.w('own', this.level(now)).replace(/\.$/, '') : this.level(now), press = (text: string, f: () => void, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = () => { this.h.click(); f(); }; return b; };
    const full = r.avg > Math.min(hz, 240) * .97, say = up === 0 ? this.w('tFits', this.level(now)) : up > 0 ? this.w('tMore', this.level(best)) : this.w('tLess', this.level(best)), line = `Dreadnova ${this.w('tTest')}: ${n(r.avg)} ${this.w('tAvg')}, ${n(r.low)} ${this.w('tLow')}, ${name}, ${this.h.facts()}`;
    const c = el('canvas'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', this.w('tGraph', n(r.avg), n(r.low))); const copy = press(this.w('tCopy'), () => { navigator.clipboard?.writeText(line).then(() => { copy.textContent = this.w('tCopied'); }).catch(() => { facts.textContent = line; }); }, 'plain'), facts = el('small', 'facts', `${name}, ${this.h.facts()}`);
    this.h.body.replaceChildren(el('div', 'speed', el('h2', '', this.w('tTest')), el('div', 'nums', num(n(r.avg), 'tAvg'), num(n(r.low), 'tLow')), c, el('p', 'say', `${say}${full && r.avg > 0 ? ' ' + this.w('tFull', Math.round(hz)) : ''}`), facts, el('div', 'does', ...(up ? [press(this.w('tTake', this.level(best)), () => { setLevel(best); this.h.leave(); }, 'main')] : []), press(this.w('tBack'), () => this.h.leave(), up ? 'plain' : 'main'), press(this.w('tAgain'), () => { ask(); this.h.leave(); }, 'plain'), copy)));
    this.h.screen.hidden = false; this.h.opened(); const paint = () => graph(c, r, i => this.w(PLACES[i].name)); paint(); addEventListener('resize', paint);
  }
}
/** pictures per second over the minute: the line is the average of every half second, the shade below it the slowest picture */
function graph(c: HTMLCanvasElement, r: Result, name: (i: number) => string) {
  const w = c.clientWidth || 420, h = c.clientHeight || 130, d = Math.min(3, devicePixelRatio); c.width = w * d; c.height = h * d; const x = c.getContext('2d')!; x.scale(d, d); const top = Math.max(40, ...r.line.map(l => l.fps)) * 1.12, X = (t: number) => t / LENGTH * w, Y = (f: number) => h - 20 - f / top * (h - 26), css = getComputedStyle(c), paper = css.getPropertyValue('--paper') || '#f3ead8', hot = '#ffb067'; x.font = '600 12px ' + (css.fontFamily || 'sans-serif');
  let s = 0; PLACES.forEach((p, i) => { x.fillStyle = i % 2 ? '#ffffff0a' : '#ffffff14'; x.fillRect(X(s), 0, X(p.sec), h); x.fillStyle = '#c9d3cf'; x.textAlign = 'center'; x.fillText(name(i), X(s + p.sec / 2), h - 5, X(p.sec) - 4); s += p.sec; });
  x.textAlign = 'left'; for (const f of [30, 60, 120, 240]) if (f < top) { x.strokeStyle = '#ffffff30'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, Y(f)); x.lineTo(w, Y(f)); x.stroke(); if (f * 2 > top || f === 60 || f === 30 && top < 90) { x.fillStyle = '#c9d3cf'; x.fillText(String(f), 3, Y(f) - 3); } }
  /* every place is a line of its own, because the cuts in between do not count */ const parts: Result['line'][] = PLACES.map(() => []); for (const l of r.line) { let e = 0, i = 0; for (; i < PLACES.length - 1; i++) { e += PLACES[i].sec; if (l.t < e) break; } parts[i].push(l); }
  for (const P of parts) { if (!P.length) continue; x.fillStyle = '#ffb06733'; x.beginPath(); P.forEach((l, i) => x[i ? 'lineTo' : 'moveTo'](X(l.t), Y(l.fps))); for (const l of [...P].reverse()) x.lineTo(X(l.t), Y(l.worst)); x.fill(); x.strokeStyle = hot; x.lineWidth = 2; x.lineJoin = 'round'; x.beginPath(); P.forEach((l, i) => x[i ? 'lineTo' : 'moveTo'](X(l.t), Y(l.fps))); x.stroke(); } void paper;
}
