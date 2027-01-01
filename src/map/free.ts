/** The part of the screen where a sign of the world may stand: not under the camera of a phone or its round corners, not on the small map, the thumb buttons or the tip. A sign that would land there glides to the nearest place beside it. */
type Box = [left: number, top: number, right: number, bottom: number];
/** half of a sign with its words: to the sides, up, down */ const W = 34, UP = 14, DOWN = 32;
export class Free {
  private edge: Box = [0, 0, 1, 1]; private taken: Box[] = []; private late = 0; /** seconds since the last picture */ dt = 0; private off = new Map<string, [number, number]>(); private at = new Map<string, [number, number]>(); private probe = document.createElement('div');
  constructor() { this.probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);top:env(safe-area-inset-top,0px);bottom:env(safe-area-inset-bottom,0px)'; document.body.append(this.probe); addEventListener('resize', () => { this.late = 0; }); }
  /** what stands on the screen now; buttons come and go, so it looks twice a second */
  private look() {
    const e = this.probe.getBoundingClientRect(), box = (s: string): Box | null => { let b: Box | null = null; for (const x of document.querySelectorAll<HTMLElement>(s)) { const r = x.getBoundingClientRect(); if (!r.width || x.hidden || getComputedStyle(x).visibility === 'hidden' || +getComputedStyle(x).opacity < .1) continue; b = b ? [Math.min(b[0], r.left), Math.min(b[1], r.top), Math.max(b[2], r.right), Math.max(b[3], r.bottom)] : [r.left, r.top, r.right, r.bottom]; } return b; };
    this.edge = [e.left + W + 4, e.top + UP + 4, e.right - W - 4, e.bottom - DOWN - 4]; this.taken = [box('#mini'), box('#menu'), box('body.touch :is(#tView,#tFire,#tJump,#tKick,#tCrouch,#tGuard)'), box('#hint:not(:empty)'), box('#guide.on'), box('#hp.on'), box('#boss.on')].filter(b => !!b) as Box[];
  }
  /** the place for a sign that belongs at x, y; `who` = which sign */
  place(x: number, y: number, who: string): [number, number] { const dt = this.dt;
    if ((this.late -= dt) <= 0) { this.late = .5; this.look(); } const [l, t, r, b] = this.edge, X = Math.max(l, Math.min(r, x)), Y = Math.max(t, Math.min(b, y)); let u = X, v = Y;
    /* two signs never lie over each other: the second one makes room */ const other = who === 'goal' ? undefined : this.at.get('goal'), T = other && !this.hidden() ? [...this.taken, [other[0] - W + 6, other[1] - UP, other[0] + W - 6, other[1] + DOWN] as Box] : this.taken; const in_ = (m: number, n: number) => T.some(q => m > q[0] - W && m < q[2] + W && n > q[1] - DOWN && n < q[3] + UP);
    if (in_(u, v)) { /* the nearest place beside everything: straight out of a box, or at the crossing of two */ const A = [u, ...T.flatMap(q => [q[0] - W, q[2] + W])].filter(m => m >= l && m <= r), B = [v, ...T.flatMap(q => [q[1] - DOWN, q[3] + UP])].filter(n => n >= t && n <= b); let best = 1e9; const x0 = u, y0 = v; for (const m of A) for (const n of B) { const d = Math.hypot(m - x0, n - y0); if (d < best && !in_(m, n)) { best = d; u = m; v = n; } } }
    const was = this.off.get(who) ?? [0, 0], e = 1 - Math.exp(-dt * 11), o: [number, number] = [was[0] + (u - X - was[0]) * e, was[1] + (v - Y - was[1]) * e]; this.off.set(who, o); const p: [number, number] = [X + o[0], Y + o[1]]; this.at.set(who, p); return p;
  }
  private hidden() { return document.getElementById('goal')?.hidden ?? true; }
  /** it was away: the next time it starts where it belongs */ gone(who: string) { this.off.delete(who); }
}
