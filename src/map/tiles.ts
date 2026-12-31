import { height, waterAt, landAt, riverAt, SEA, X0, Z0 } from '../sim/terrain'; import { blocks, patch, PATCH } from '../sim/level'; import { housesNear } from '../sim/city';
/** The land around the hero for the small map: squares, each drawn once from the real heights, kinds of land, trees, rocks and walls of the game, in the colours of the large map (./plate.ts).
 *  It works in bites of a millisecond or two, so the game never waits for it, and it needs neither the graphics chip nor a file. */
/** pixels of a square */ export const PIX = 256; const M = 64, Q = M + 3, K = PIX / M;
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** light as the eye sees it: 0..1.5 to 0..255 */ const EYE = new Uint8Array(1537).map((_, i) => { const c = Math.pow(Math.min(1, i / 1024), .92); return Math.round(255 * (c < .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055)); }), eye = (v: number) => EYE[v < 0 ? 0 : v > 1.5 ? 1536 : v * 1024 | 0];
interface Square { c: HTMLCanvasElement; x: number; z: number; work: Generator<void> | null; used: number }

export class Tiles {
  private all = new Map<number, Square>(); private turn = 0; /** squares that are finished: tells the map to draw again */ version = 0;
  constructor(/** metres of a square */ readonly size: number, private most = 20) {}
  /** The squares that a circle touches, finished or begun. `ms` = how long it may work on the missing ones now */
  around(x: number, z: number, r: number, ms: number, f: (c: HTMLCanvasElement, x: number, z: number) => void) {
    const S = this.size, a = Math.floor((x - r) / S), b = Math.floor((x + r) / S), c = Math.floor((z - r) / S), d = Math.floor((z + r) / S), open: Square[] = []; this.turn++;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const k = (j + 4096) * 8192 + i + 4096; let q = this.all.get(k); if (!q) { const e = document.createElement('canvas'); e.width = e.height = PIX; q = { c: e, x: i * S, z: j * S, work: null, used: 0 }; q.work = this.paint(q); this.all.set(k, q); } q.used = this.turn; if (q.work) open.push(q); f(q.c, q.x, q.z); }
    if (open.length) { const mid = (q: Square) => Math.hypot(q.x + S / 2 - x, q.z + S / 2 - z), end = performance.now() + ms; open.sort((p, q) => mid(p) - mid(q)); for (const q of open) { while (q.work && performance.now() < end) if (q.work.next().done) { q.work = null; this.version++; } if (performance.now() >= end) break; } }
    if (this.all.size > this.most) { const old = [...this.all].filter(([, q]) => q.used < this.turn).sort((p, q) => p[1].used - q[1].used); for (const [k, q] of old.slice(0, this.all.size - this.most)) { q.c.width = q.c.height = 0; this.all.delete(k); } }
  }
  /** true while something in sight is not drawn yet */ busy() { for (const q of this.all.values()) if (q.work && q.used === this.turn) return true; return false; }

  private *paint(q: Square): Generator<void> {
    const S = this.size, d = S / M, g = q.c.getContext('2d')!, H = new Float32Array(Q * Q), W = new Float32Array(Q * Q), R = new Float32Array(Q * Q).fill(99); /* sand, wood, meadow, snow, burnt, fire */ const L = [0, 1, 2, 3, 4, 5].map(() => new Float32Array(Q * Q)), river = q.x < -100 && q.x + S > -470 && q.z < -640 && q.z + S > -1120;
    for (let j = 0; j < Q; j++) { for (let i = 0; i < Q; i++) { const x = q.x + (i - 1) * d, z = q.z + (j - 1) * d, k = j * Q + i; H[k] = height(x, z); W[k] = waterAt(x, z); if (river) R[k] = riverAt(x, z); const l = landAt(x, z); L[0][k] = l.sand; L[1][k] = l.forest; L[2][k] = l.meadow; L[3][k] = l.snow; L[4][k] = l.ash + l.rust * .4; L[5][k] = l.lava; if (i % 8 === 7) yield; } }
    /* slopes at the corners, then everything between them */ const X = new Float32Array(Q * Q), Z = new Float32Array(Q * Q); for (let j = 1; j < Q - 1; j++) for (let i = 1; i < Q - 1; i++) { const k = j * Q + i; X[k] = (H[k + 1] - H[k - 1]) / (2 * d); Z[k] = (H[k + Q] - H[k - Q]) / (2 * d); }
    const I = g.createImageData(PIX, PIX), D = I.data, m = S / PIX, every = S > 420 ? 50 : S > 260 ? 20 : 10; let o = 0;
    for (let y = 0; y < PIX; y++) {
      const v = (y + .5) / K, j = Math.min(M - 1, v | 0), b = v - j; if (y % 6 === 5) yield;
      for (let p = 0; p < PIX; p++, o += 4) {
        const u = (p + .5) / K, i = Math.min(M - 1, u | 0), a = u - i, k = (j + 1) * Q + i + 1, A = (1 - a) * (1 - b), B = a * (1 - b), C = (1 - a) * b, E = a * b, at = (F: Float32Array) => F[k] * A + F[k + 1] * B + F[k + Q] * C + F[k + Q + 1] * E;
        const h = at(H), sx = at(X), sz = at(Z), w = Math.max(W[k], W[k + 1], W[k + Q], W[k + Q + 1]), up = h - w, steep = Math.hypot(sx, sz) * m + .004, /* how far from the shore, in pixels */ shore = Math.abs(up) / Math.max(steep, .02 * m); let r: number, G: number, c: number;
        if (up < 0) { const t = Math.min(1, (Math.sqrt(-up) * 10 + 3) / 128), n = ss(.04, .38, t), e = ss(.34, .98, t); r = mix(mix(.060, .016, n), .005, e); G = mix(mix(.330, .112, n), .020, e); c = mix(mix(.420, .188, n), .045, e); const f = Math.exp(-shore * .16) * .5; r += .05 * f; G += .24 * f; c += .32 * f; }
        else {
          const tone = Math.pow(clamp((h - SEA - 40) / 1500), .8), sand = at(L[0]), wood = at(L[1]), grass = at(L[2]), snow = at(L[3]), ash = at(L[4]), fire = at(L[5]); r = mix(.052, .50, tone); G = mix(.118, .64, tone); c = mix(.146, .74, tone);
          { const t = grass * .62; r = mix(r, .050, t); G = mix(G, .175, t); c = mix(c, .135, t); } { const t = sand * .72; r = mix(r, .300, t); G = mix(G, .290, t); c = mix(c, .225, t); } { const t = ss(.2, .8, wood) * .80; r = mix(r, .020, t); G = mix(G, .098, t); c = mix(c, .082, t); } { const t = snow * .85; r = mix(r, .80, t); G = mix(G, .92, t); c = mix(c, 1, t); } { const t = Math.min(1, ash) * .75; r = mix(r, .15, t); G = mix(G, .085, t); c = mix(c, .06, t); } { const t = ss(.1, .5, fire); r = mix(r, .035, t); G = mix(G, .030, t); c = mix(c, .036, t); }
          const nx = -1.9 * sx, nz = -1.9 * sz, lit = Math.max(0, (nx * -.55 + .62 + nz * -.56) / Math.sqrt(nx * nx + nz * nz + 1)), s = Math.pow(lit, 1.35) * 2.25 + .16; r *= s; G *= s; c *= s; { const t = ss(.55, .95, fire) * .8; r += t; G += t * .26; c += t * .04; }
          /* lines of the same height */ { const e = h / every, f = Math.abs(e - Math.floor(e) - .5) , t = (.5 - f) * every / Math.max(steep, .02), k2 = clamp(1.25 - t) * clamp(1.6 - steep / every * 5); r += .07 * k2; G += .16 * k2; c += .20 * k2; }
          if (river) { const t = clamp((6.2 - at(R)) / (1.2 * m) + .5); r = mix(r, .055, t); G = mix(G, .30, t); c = mix(c, .39, t); }
        }
        { const t = clamp(1.6 - shore) * .8; r += .30 * t; G += .86 * t; c += t; } D[o] = eye(r); D[o + 1] = eye(G); D[o + 2] = eye(c); D[o + 3] = 255;
      }
    }
    g.putImageData(I, 0, 0); yield; const s = PIX / S, px = (x: number) => (x - q.x) * s, pz = (z: number) => (z - q.z) * s;
    /* trees and rocks, as they stand in the game */ if (S < 420) { const e = 8, i0 = Math.floor((q.x - e - X0) / PATCH), i1 = Math.floor((q.x + S + e - X0) / PATCH), j0 = Math.floor((q.z - e - Z0) / PATCH), j1 = Math.floor((q.z + S + e - Z0) / PATCH); for (let j = Math.max(0, j0); j <= j1; j++) for (let i = Math.max(0, i0); i <= i1; i++) { const P = patch(i, j); for (const t of P.rocks) { if (t.s * s < .8) continue; g.fillStyle = '#6d8792'; g.beginPath(); g.arc(px(t.x), pz(t.z), t.s * s * .9, 0, 6.3); g.fill(); } for (const t of P.trees) { const r = Math.max(1.3, 2.5 * t.s * s), x = px(t.x), z = pz(t.z); g.fillStyle = '#04201fcc'; g.beginPath(); g.arc(x + r * .3, z + r * .35, r, 0, 6.3); g.fill(); g.fillStyle = t.k === 1 ? '#7d6acb' : t.k === 3 ? '#5f9d62' : t.k === 2 ? '#2f8a73' : '#1f6d5a'; g.beginPath(); g.arc(x, z, r, 0, 6.3); g.fill(); } yield; } }
    /* walls, houses and wrecks */ const box = (x: number, z: number, w: number, l: number, turn: number, face: string, edge: string) => { if (Math.hypot(x - q.x - S / 2, z - q.z - S / 2) > S * .71 + Math.hypot(w, l)) return; g.save(); g.translate(px(x), pz(z)); g.rotate(-turn); const a = Math.max(1.2, w * s), b = Math.max(1.2, l * s); g.fillStyle = face; g.fillRect(-a / 2, -b / 2, a, b); if (a > 3 && b > 3) { g.strokeStyle = edge; g.lineWidth = 1; g.strokeRect(-a / 2 + .5, -b / 2 + .5, a - 1, b - 1); } g.restore(); };
    for (const h of housesNear(q.x + S / 2, q.z + S / 2, S * .8)) { for (const b of h.slabs) if (b.kind !== 2 || b.w * s > 2) box(b.x, b.z, b.w, b.d, 2 * Math.atan2(b.q.y, b.q.w), '#59717dcc', '#a9d3e2aa'); yield; }
    for (const b of blocks) box(b.x, b.z, b.w, b.d, b.r, b.kind === 'hull' ? '#8a5a48dd' : b.kind === 'wood' ? '#8f7350dd' : '#6b8592dd', '#d5eef6bb');
  }
}
