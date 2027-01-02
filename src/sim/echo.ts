import { World, V3, v3, G_WORLD } from './world';
import { surface, waterAt, landAt, steep } from './terrain';

/** Sound that follows the shapes around him: our own small ray traced audio.
 *  A few rays fly out from his ears in every picture, in 64 directions one after the other. They bounce once, and what comes back says how large the place is, how hard its walls are and how much of it is open sky; from that follow the length and the strength of the echo.
 *  Single large walls far away answer on their own, later and from their side. And for everything that makes a noise a ray looks whether something stands between: then the sound comes round the edge, over a ridge or beside a house, softer and duller, and from there.
 *  Near him the rays meet the real bodies of the game (houses, trunks, stones), farther away the land itself. */
export interface Room { /** 0 = closed in, 1 = nothing around */ open: number; /** seconds until an echo has died away */ tail: number; /** how strong it is, 0..1 */ wet: number; /** single answers: seconds, strength, side -1..1 */ slap: [number, number, number][] }
export interface Path { /** 1 = nothing between */ open: number; /** where it seems to come from */ via: V3; /** metres it has to go farther */ more: number }
const N = 64, NEAR = 46, FAR = 190, H = Math.hypot, DIR: V3[] = Array.from({ length: N }, (_, i) => { const y = 1 - (i + .5) / N * 1.55, r = Math.sqrt(1 - y * y), a = i * 2.39996; return v3(Math.cos(a) * r, y, Math.sin(a) * r); }), ORDER = Array.from({ length: N }, (_, i) => i * 23 % N);
/** how much of a sound the ground swallows */ function soft(x: number, z: number) { if (waterAt(x, z) > surface(x, z)) return .06; const l = landAt(x, z), s = l.sand * .42 + l.meadow * .55 + l.forest * .68 + l.rock * .12 + l.snow * .80 + l.rust * .16 + l.ash * .35 + l.lava * .2; return steep(x, z) > .9 ? Math.min(s, .14) : s; }
interface Hit { d: number; /** what comes back of it */ keep: number; n: V3 }
export class Ears {
  room: Room = { open: 1, tail: .5, wet: 0, slap: [] }; /** rays so far, for tests */ cast = 0; private hits: (Hit | null)[] = new Array(N).fill(null); private next = 0; private p = v3(); private t = 0; private ways = new Map<string, { t: number; w: Path }>(); private left = 0;
  constructor(private w: World, /** rays in every picture */ private many = 4) {}
  /** how far a ray gets, near him against bodies, then against the land */
  private ray(o: V3, d: V3, max: number): Hit | null {
    this.cast++; const near = Math.min(max, NEAR), h = this.w.ray(o, d, near, G_WORLD); if (h) { const x = o.x + d.x * h.t, y = o.y + d.y * h.t, z = o.z + d.z * h.t, land = Math.abs(y - surface(x, z)) < .6; return { d: h.t, keep: 1 - (land ? soft(x, z) : .10), n: h.n }; } if (max <= NEAR || d.y > .75) return null;
    for (let s = near + 7, was = near; s <= max; was = s, s += Math.max(7, s * .09)) { const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s; if (surface(x, z) < y && waterAt(x, z) < y) continue; let a = was, b = s; for (let k = 0; k < 4; k++) { const m = (a + b) / 2; if (Math.max(surface(o.x + d.x * m, o.z + d.z * m), waterAt(o.x + d.x * m, o.z + d.z * m)) < o.y + d.y * m) a = m; else b = m; } const X = o.x + d.x * b, Z = o.z + d.z * b, e = 3, nx = surface(X - e, Z) - surface(X + e, Z), nz = surface(X, Z - e) - surface(X, Z + e), l = H(nx, 2 * e, nz); return { d: b, keep: 1 - soft(X, Z), n: v3(nx / l, 2 * e / l, nz / l) }; } return null;
  }
  /** true when there is news about the room */
  step(dt: number, p: V3, right: { x: number; z: number }): boolean {
    this.t += dt; if (H(p.x - this.p.x, p.y - this.p.y, p.z - this.p.z) > 30) this.hits.fill(null); this.p = { ...p }; for (let k = 0; k < this.many; k++) { const i = ORDER[this.next], d = DIR[i]; this.next = (this.next + 1) % N; const h = this.ray(p, d, FAR); if (h) { /* once more from there: how wide is the place from wall to wall */ const c = d.x * h.n.x + d.y * h.n.y + d.z * h.n.z, q = v3(d.x - 2 * c * h.n.x, d.y - 2 * c * h.n.y, d.z - 2 * c * h.n.z), g = this.ray(v3(p.x + d.x * (h.d - .15), p.y + d.y * (h.d - .15), p.z + d.z * (h.d - .15)), q, NEAR); h.keep *= g ? .6 + .4 * g.keep : .62; } this.hits[i] = h; }
    if ((this.left -= dt) > 0) return false; this.left = .2; let n = 0, sum = 0, keep = 0, back = 0; const S: [number, number, number, number][] = [];
    for (let i = 0; i < N; i++) { const h = this.hits[i], d = DIR[i]; if (!h) continue; n++; sum += Math.min(h.d, 90); keep += h.keep; /* the ground under his feet is no room */ const floor = d.y < -.35 && h.n.y > .7; if (floor) { n--; sum -= Math.min(h.d, 90); keep -= h.keep; continue; } back += h.keep / (1 + h.d * .09); const facing = -(d.x * h.n.x + d.y * h.n.y + d.z * h.n.z); if (h.d > 15 && h.keep > .3 && facing > .25 && d.y < .5) S.push([2 * h.d / 343, h.keep * facing / (1 + h.d * .016), d.x * right.x + d.z * right.z, h.d]); }
    const walls = N * .80, open = 1 - Math.min(1, n / walls), mean = n ? sum / n : 90, a = Math.min(.97, open + (1 - open) * (1 - (n ? keep / n : 0))), tail = Math.min(4.2, 13.8 * mean / (343 * -Math.log(1 - a))), R = this.room, k = .35; S.sort((x, y) => y[1] - x[1]); const slap: [number, number, number][] = []; for (const s of S) { if (slap.length === 2) break; if (slap.some(q => Math.abs(q[0] - s[0]) < .05)) continue; slap.push([s[0], Math.min(1, s[1]), s[2]]); }
    R.open += (open - R.open) * k; R.tail += (tail - R.tail) * k; R.wet += (Math.min(1, back / walls * 2.6) - R.wet) * k; R.slap = slap; return true;
  }
  private clear(a: V3, b: V3): boolean { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = H(x, y, z) || 1, d = v3(x / l, y / l, z / l); this.cast++; if (this.w.ray(a, d, Math.min(l - .4, NEAR + 6), G_WORLD)) return false; if (l > NEAR) for (let s = NEAR; s < l - 3; s += Math.max(5, l * .05)) if (surface(a.x + d.x * s, a.z + d.z * s) > a.y + d.y * s) return false; return true; }
  /** the way of a sound from there to his ears */
  way(from: V3): Path {
    const a = this.p, b = v3(from.x, from.y + .5, from.z), l = H(b.x - a.x, b.y - a.y, b.z - a.z); if (l < 2.5 || l > 420) return { open: 1, via: from, more: 0 }; const key = `${Math.round(b.x / 2)},${Math.round(b.y / 2)},${Math.round(b.z / 2)}`, old = this.ways.get(key); if (old && this.t - old.t < .25) return old.w; if (this.ways.size > 80) this.ways.clear();
    const keep = (w: Path) => { this.ways.set(key, { t: this.t, w }); return w; }; if (this.clear(a, b)) return keep({ open: 1, via: from, more: 0 });
    /* round the edge: over it, left or right of it. The first bend that both sides can see wins, the shortest way first */ const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, mz = (a.z + b.z) / 2, fx = (b.x - a.x) / l, fz = (b.z - a.z) / l, s = Math.min(1, l / 30); let best: Path | null = null;
    for (const [side, up] of [[0, 2.5], [3, 0], [-3, 0], [0, 7], [8, 1], [-8, 1], [0, 18], [20, 3], [-20, 3], [0, 45], [45, 8], [-45, 8], [0, 95]] as const) { const w = Math.max(.5, s), m = v3(mx - fz * side * w, my + up * w, mz + fx * side * w), g = surface(m.x, m.z) + 1; if (m.y < g) m.y = g; const more = H(m.x - a.x, m.y - a.y, m.z - a.z) + H(b.x - m.x, b.y - m.y, b.z - m.z) - l; if (best && more >= best.more) continue; if (this.clear(a, m) && this.clear(m, b)) { best = { open: .72 * Math.exp(-more * .09) + .10, via: m, more }; if (more < 1.5) break; } }
    return keep(best ?? { open: .07, via: from, more: 30 });
  }
}
