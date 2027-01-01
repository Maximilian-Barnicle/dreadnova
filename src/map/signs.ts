/** Everything that stands on the map: he himself, checkpoints, guardians, marks, names. All of it is drawn into one canvas in the same moment as the land below it, so a sign can never stay behind, and none is ever cut.
 *  Which words have room is worked out for a distance, not for a picture: while the map is pushed around nothing jumps. */
export type SignKind = 'check' | 'far' | 'foe' | 'beaten' | 'pin' | 'goal' | 'way' | 'sel' | 'me' | 'camp' | 'region';
export interface Sign { kind: SignKind; x: number; z: number; text?: string; /** the shape and colour of a mark of his own */ d?: Path2D; c?: string; /** seen from at most this far: the sign, its words */ far?: number; words?: number; /** he follows it */ led?: boolean }
export interface View { x: number; z: number; span: number; w: number; h: number; yaw: number; face: number }
const P = (d: string) => new Path2D(d), DOT = P('M0 -8.500L8.500 0L0 8.500L-8.500 0Z'), FOE = P('M0 -11L10 -5V6L0 11L-10 6V-5Z'), IN = P('M-5 -1H5M-3 4H3'), ME = P('M0 -17L9.500 11L0 5.500L-9.500 11Z'), TENT = P('M0 -6.500L8 6H-8Z'), TIP = P('M0 -9L7 5H-7Z'), DARK = '#07181e', INK = '#f6eedd';
/** who keeps its place when two stand too close */ const RANK: Record<SignKind, number> = { sel: 0, me: 0, way: 0, goal: 1, foe: 2, beaten: 2, pin: 3, check: 4, far: 6, camp: 5, region: 7 };
/** half of the width of each sign */ const BODY: Record<SignKind, number> = { sel: 0, me: 0, way: 0, goal: 0, foe: 14, beaten: 14, pin: 13, check: 9, far: 7, camp: 8, region: 0 };
type Put = { s: Sign; /** something more important stands there: only its words */ bare: boolean; word: HTMLCanvasElement | null; /** where its words stand, seen from the sign */ dx: number; dy: number };
export class Signs {
  readonly canvas = document.createElement('canvas'); private g = this.canvas.getContext('2d')!; private dot = 1; private put: Put[] = []; private was = ''; private words = new Map<string, HTMLCanvasElement>(); private L: readonly Sign[] = []; /** where everything was drawn last, in points of the page; for tests */ readonly at: { kind: SignKind; x: number; y: number; text: string }[] = []; private turn = 0;
  constructor() { this.canvas.className = 'signs'; void document.fonts?.ready.then(() => this.words.clear()); }
  set(L: readonly Sign[]) { this.L = L; this.turn++; }
  fit(w: number, h: number) { this.dot = Math.min(3, devicePixelRatio || 1); const W = Math.round(w * this.dot), H = Math.round(h * this.dot); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; this.words.clear(); this.was = ''; } }
  /** words as a small picture: drawn once, then only put down */
  private word(t: string, kind: SignKind) {
    const key = kind + t, old = this.words.get(key); if (old) return old; const c = document.createElement('canvas'), g = c.getContext('2d')!, d = this.dot, big = kind === 'region', foe = kind === 'foe' || kind === 'beaten', size = big ? 25 : foe ? 16 : 14, font = `${big || foe ? 800 : 600} ${size}px ${big || foe ? '"Big Shoulders",Impact' : 'Barlow'},sans-serif`, s = foe ? t.toUpperCase() : t, gap = big ? 4 : foe ? .5 : 0; g.font = font; let w = 0; const X = [...s].map(l => { const x = w; w += g.measureText(l).width + gap; return x; }); if (!gap) w = g.measureText(s).width; const pad = 5;
    c.width = Math.ceil((w + pad * 2) * d); c.height = Math.ceil((size * 1.2 + pad * 2) * d); g.scale(d, d); g.font = font; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = big ? 5 : 4; g.strokeStyle = '#07181eE0'; g.fillStyle = kind === 'beaten' ? '#c9dbe0' : INK; const y = c.height / d / 2 + size * .04, all = (f: (l: string, x: number) => void) => gap ? [...s].forEach((l, i) => f(l, pad + X[i])) : f(s, pad); all((l, x) => g.strokeText(l, x, y)); all((l, x) => g.fillText(l, x, y)); this.words.set(key, c); return c;
  }
  /** finds room: signs that matter more first, and no words over signs or other words */
  private lay(span: number, h: number) {
    const m = h / span, d = this.dot, R: [number, number, number, number][] = [], out: Put[] = [], hit = (a: number, b: number, w: number, q: number) => R.some(r => a < r[2] && a + w > r[0] && b < r[3] && b + q > r[1]), L = [...this.L].filter(s => !(s.far && span > s.far)).sort((a, b) => +!!b.led - +!!a.led || RANK[a.kind] - RANK[b.kind]), kept: Sign[] = [], bare = new Set<Sign>();
    for (const s of L) { const r = BODY[s.kind]; if (r) { const room = s.kind === 'check' || s.kind === 'far' || s.kind === 'camp' ? 15 : 0; if (room && !s.led && kept.some(k => BODY[k.kind] && !bare.has(k) && Math.hypot((k.x - s.x) * m, (k.z - s.z) * m) < room)) { if (s.kind !== 'camp') continue; bare.add(s); } else R.push([s.x * m - r, s.z * m - r, s.x * m + r, s.z * m + r]); } kept.push(s); }
    for (const s of kept) {
      const p: Put = { s, bare: bare.has(s), word: null, dx: 0, dy: 0 }; out.push(p); if (!s.text || s.words && span > s.words) continue; const c = this.word(s.text, s.kind), w = c.width / d, q = c.height / d, r = BODY[s.kind] + 1, x = s.x * m, y = s.z * m;
      const tries: [number, number][] = s.kind === 'region' ? [[-w / 2, -q / 2], [-w / 2, -q / 2 - 34], [-w / 2, -q / 2 + 34], [-w / 2, -q / 2 - 64], [-w / 2, -q / 2 + 64]] : [[-w / 2, r - 3], [-w / 2, -r - q + 3], [r - 2, -q / 2], [-r - w + 2, -q / 2]]; for (const [a, b] of tries) if (!hit(x + a + 4, y + b + 4, w - 8, q - 8)) { p.word = c; p.dx = a; p.dy = b; R.push([x + a + 3, y + b + 3, x + a + w - 3, y + b + q - 3]); break; }
    }
    this.put = out.reverse();
  }
  draw(v: View) {
    const g = this.g, d = this.dot, m = v.h / v.span, /* a step of two percent */ step = Math.pow(1.02, Math.round(Math.log(v.span) / Math.log(1.02))), key = `${step.toFixed(1)},${v.h},${this.turn}`; if (key !== this.was) { this.was = key; this.lay(step, v.h); } this.at.length = 0; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height); g.lineJoin = 'round';
    const size = Math.max(.78, Math.min(1, 1.1 - v.span / 30000)), put = (X: number, Y: number, k = 1, turn = 0) => { const a = Math.cos(turn) * k * d, b = Math.sin(turn) * k * d; g.setTransform(a, b, -b, a, X * d, Y * d); }, shape = (p: Path2D, fill: string, edge = 4, light = '') => { if (light) { g.lineWidth = edge + 3.2; g.strokeStyle = light; g.stroke(p); } g.lineWidth = edge; g.strokeStyle = DARK; g.stroke(p); g.fillStyle = fill; g.fill(p); }, ring = (r: number, w: number, c: string, gaps?: number[]) => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.lineWidth = w + 3; g.strokeStyle = '#07181ecc'; g.stroke(); if (gaps) g.setLineDash(gaps); g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.setLineDash([]); };
    for (const pass of [0, 1]) for (const p of this.put) {
      const s = p.s, X = v.w / 2 + (s.x - v.x) * m, Y = v.h / 2 + (s.z - v.z) * m; if (pass) { if (p.word) { const w = p.word.width / d, q = p.word.height / d; if (X + p.dx < v.w && X + p.dx + w > 0 && Y + p.dy < v.h && Y + p.dy + q > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = s.kind === 'region' ? .92 : 1; g.drawImage(p.word, Math.round((X + p.dx) * d), Math.round((Y + p.dy) * d)); g.globalAlpha = 1; } } continue; }
      this.at.push({ kind: s.kind, x: X, y: Y, text: p.word ? s.text! : '' }); if (X < -60 || Y < -60 || X > v.w + 60 || Y > v.h + 60) { if (s.kind === 'me') this.lost(X, Y, v, put, shape); continue; }
      if (p.bare) continue; put(X, Y, size); switch (s.kind) {
        case 'check': shape(DOT, s.led ? '#5ff0c8' : '#a8eaff', 4.4); break; case 'far': put(X, Y, size * .8); g.lineWidth = 6.5; g.strokeStyle = DARK; g.stroke(DOT); g.fillStyle = '#12303b'; g.fill(DOT); g.lineWidth = 2.6; g.strokeStyle = '#a8eaff'; g.stroke(DOT); break;
        case 'camp': shape(TENT, '#ffcf8a', 4); break; case 'foe': case 'beaten': shape(FOE, s.kind === 'foe' ? '#e0562a' : '#7fa6b4', 3.4, INK); g.lineWidth = 2.5; g.strokeStyle = DARK; g.stroke(IN); break; case 'pin': shape(s.d!, s.c!, 4.6); break;
        case 'goal': put(X, Y); ring(21, 2.6, '#ffb25e'); for (let i = 0; i < 4; i++) { put(X, Y, 1, i * Math.PI / 2); for (const [w, c] of [[5.6, '#07181ecc'], [2.6, '#ffb25e']] as const) { g.beginPath(); g.moveTo(0, -27); g.lineTo(0, -18); g.lineWidth = w; g.strokeStyle = c; g.stroke(); } } break; case 'way': put(X, Y); ring(17, 2.6, '#5ff0c8', [7, 5]); break; case 'sel': put(X, Y); ring(25, 2.4, INK); break;
        case 'me': { put(X, Y, 1, -v.yaw); const q = g.createRadialGradient(0, 0, 4, 0, 0, 62); q.addColorStop(0, '#e6f9ffb0'); q.addColorStop(1, '#a8eaff00'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 62, -Math.PI / 2 - .5, -Math.PI / 2 + .5); g.fill(); put(X, Y, 1, -v.face); shape(ME, '#fff6e4', 4); break; }
      }
    }
  }
  /** he is not in the picture: an arrow at the edge shows where he is */
  private lost(X: number, Y: number, v: View, put: (x: number, y: number, k?: number, turn?: number) => void, shape: (p: Path2D, fill: string) => void) { const a = X - v.w / 2, b = Y - v.h / 2, k = Math.min((v.w / 2 - 26) / Math.abs(a || 1), (v.h / 2 - 26) / Math.abs(b || 1)); put(v.w / 2 + a * k, v.h / 2 + b * k, 1.1, Math.atan2(a, -b)); shape(TIP, '#fff6e4'); }
}
