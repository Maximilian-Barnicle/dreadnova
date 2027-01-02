/** Even steps in time, and the finest picture this device can hold.
 *  The clock of a browser trembles by some thousandths of a second while the screen changes at an even beat, so the time between two pictures is rounded to whole beats of the screen: without that everything seems to shiver, even at 60 pictures a second. */
import { settings } from './options';
const BEATS = [1 / 240, 1 / 165, 1 / 144, 1 / 120, 1 / 90, 1 / 75, 1 / 60, 1 / 50, 1 / 30];
export class Pace {
  /** seconds between two pictures of the screen */ beat = 1 / 60; private L: number[] = []; private last = -1; private debt = 0; private sure = false;
  /** 0 to 1: how much of the full sharpness is used right now */ fine: number; private n = 0; private late = 0; private t = 0; private lid = 1; private lidT = 0; private stuck = 0; private was = 0;
  /** what the display shows: pictures per second, longest wait and the parts of the work, over the last seconds */ private R: number[] = []; private W: Record<string, number> = {}; private slowBy: Record<string, number> = {}; private wn = 0; private part = ''; private t0 = 0; private f: Record<string, number> = {};
  constructor(private low: number, private store: (v?: number) => number) { /* without the automatic every pixel is drawn from the first picture on */ this.fine = settings.auto ? Math.max(low, Math.min(1, store() || low + (1 - low) * .35)) : 1; }
  /** Is it time for the next picture? Called at every beat of the screen: with a limit some of them are left out */
  turn(now: number) {
    const raw = this.tick < 0 ? 1 : (now - this.tick) / 1000; this.tick = now; if (raw > 0 && raw <= .25) { const L = this.L; L.push(raw); if (L.length > 90) L.shift(); if (L.length >= 30 && ++this.beats % 30 === 0) { const S = [...L].sort((a, b) => a - b), m = S.slice(S.length >> 3, S.length >> 1).reduce((a, b) => a + b, 0) / ((S.length >> 1) - (S.length >> 3)); let b = BEATS[0]; for (const x of BEATS) if (Math.abs(x - m) < Math.abs(b - m)) b = x; if (!this.sure || b < this.beat) { this.beat = b; this.sure = true; } } }
    if (!settings.limit) return true; const gap = 1000 / settings.limit; if (now - this.from < gap - this.beat * 550) return false; this.from = Math.max(now - gap, this.from + gap); return true;
  } private tick = -1; private beats = 0; private from = -1e9;
  /** how long a picture may take before it counts as late */ private get due() { return Math.max(this.beat, settings.limit ? 1 / settings.limit : 0, settings.auto && settings.goal ? 1 / settings.goal : 0); }
  /** real milliseconds in, seconds for the game out */
  next(now: number) {
    this.part = ''; const raw = this.last < 0 ? this.beat : Math.max(0, (now - this.last) / 1000); this.last = now; if (raw > .25) { this.debt = 0; return this.beat; } // came back from another tab
    if (this.t < 0) this.n = this.late = 0; this.n++; this.t += raw; const k = Math.max(1, Math.round(raw / this.beat)); if (k > 1 && raw > this.due * 1.5) { this.late++; this.blame(raw); } this.R.push(raw); if (this.R.length > 300) this.R.shift();
    let dt = k * this.beat; this.debt += raw - dt; const pay = Math.max(-.12 * dt, Math.min(.12 * dt, this.debt * .06)); dt += pay; this.debt -= pay; return Math.min(.1, dt);
  }
  /** the next seconds do not count: something big is being loaded */ rest(s: number) { this.t = -s; }
  /** looks every 1.5 seconds whether pictures came late; true if the size of the picture changed */
  tune() {
    if (!settings.auto) { const o = this.fine; this.fine = 1; return o !== 1; } if (this.t < 1.5) return false; const share = this.late / Math.max(1, this.n), o = this.fine; this.lidT -= this.t; if (this.lidT < 0) this.lid = Math.min(1, this.lid + .12);
    if (share > .1) { this.fine = Math.max(this.low, this.fine * .88); this.lid = Math.max(this.low, this.fine); this.lidT = 40; /* less sharpness does not help: the screen itself got slower, for example to save the battery */ if (share > .8 && this.was > .8 && ++this.stuck > 3) { this.sure = false; this.beat = 1 / 30; this.stuck = 0; } } else { this.stuck = 0; if (share < .025) this.fine = Math.min(this.lid, this.fine + .08); }
    this.was = share; this.t = 0; this.n = 0; this.late = 0; if (Math.abs(o - this.fine) < .001) return false; this.store(this.fine); return true;
  }
  // ---- numbers for people who want to know
  /** marks the beginning of a part of the work */
  on(p: string) { const n = performance.now(); if (this.part) { const d = n - this.t0; this.W[this.part] = (this.W[this.part] ?? 0) + d; this.f[this.part] = (this.f[this.part] ?? 0) + d; } this.part = p; this.t0 = n; if (!p) { this.wn++; this.prev = this.f; this.f = {}; } } private prev: Record<string, number> = {};
  private blame(raw: number) { let b = 'graphics', m = 0, s = 0; for (const k in this.prev) { s += this.prev[k]; if (this.prev[k] > m) { m = this.prev[k]; b = k; } } if (s < raw * 450) b = 'other'; this.slowBy[b] = (this.slowBy[b] ?? 0) + 1; }
  /** the last pictures, in seconds */ last180() { return this.R.slice(-180); }
  numbers() {
    const R = this.R, n = R.length || 1, s = R.reduce((a, b) => a + b, 0), r = { fps: Math.round(n / s) || 0, hz: Math.round(1 / this.beat), late: `${R.filter(r => r > this.due * 1.5).length} of ${n}`, worst: Math.round(Math.max(0, ...R) * 1000), parts: Object.entries(this.W).map(([k, v]) => `${k} ${(v / Math.max(1, this.wn)).toFixed(1)}`).join('  '), by: Object.entries(this.slowBy).map(([k, v]) => `${k} ${v}`).join('  ') || '-' };
    if (this.wn > 240) { this.W = {}; this.wn = 0; } return r;
  }
}
