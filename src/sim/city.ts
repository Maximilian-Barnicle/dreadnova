import { OX, OZ, SEA, base, height, smooth } from './terrain';
/** The drowned city in the bay below the lakes. Everything is made from numbers, always the same: towers that stand on the
 *  bed of the sea and reach up to the light or far above it, a broken viaduct, and the square of the Eight in the deep. */
export type Quat = { x: number; y: number; z: number; w: number };
/** kind 0 = house front, 1 = plain stone, 2 = brass */
export interface Slab { x: number; y: number; z: number; w: number; h: number; d: number; q: Quat; kind: 0 | 1 | 2; /** which part of the front starts at the corner */ u: number; v: number; tone: number }
export interface Span { a: [number, number, number]; b: [number, number, number]; w: number; q: Quat }
export const BAY = 4, FLOOR = 4.5, CITY = { x: 7170 - OX, z: 8076 - OZ, r: 585 }, PLAZA = { x: 6952 - OX, z: 8224 - OZ, r: 58 };
/** the main street runs from the shore down into the deep */
const D = Math.hypot(-.75, .66), AX = -.75 / D, AZ = .66 / D, TURN = Math.atan2(-AZ, AX), PITCH = 42, WAY = 15;
const rnd = (a: number, b: number, k: number) => { const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const mul = (a: Quat, b: Quat): Quat => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z });
const yaw = (r: number): Quat => ({ x: 0, y: Math.sin(r / 2), z: 0, w: Math.cos(r / 2) }), tip = (dir: number, a: number): Quat => ({ x: Math.cos(dir) * Math.sin(a / 2), y: 0, z: Math.sin(dir) * Math.sin(a / 2), w: Math.cos(a / 2) });
const turn = (q: Quat, x: number, y: number, z: number): [number, number, number] => { const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x); return [x + q.w * tx + q.y * tz - q.z * ty, y + q.w * ty + q.z * tx - q.x * tz, z + q.w * tz + q.x * ty - q.y * tx]; };

export interface House { x: number; z: number; r: number; slabs: Slab[]; /** middle of the highest flat roof, when it is a roof garden */ roof?: { x: number; y: number; z: number; w: number; d: number; q: Quat; green: number } }
let made: { houses: House[]; spans: Span[]; stops: [number, number, number][] } | null = null;
export function city() {
  if (made) return made; const houses: House[] = [], spans: Span[] = [], stops: [number, number, number][] = [];
  /** a stack of boxes on one tilted foot; positions inside it are x, height, z from the foot */
  const stack = (x: number, y: number, z: number, q: Quat, tone: number, r: number) => { const o: House = { x, z, r, slabs: [] }; houses.push(o); const put = (lx: number, y0: number, y1: number, lz: number, w: number, d: number, kind: Slab['kind'] = 0, u = 0, spin = 0) => { const p = turn(q, lx, (y0 + y1) / 2, lz); o.slabs.push({ x: x + p[0], y: y + p[1], z: z + p[2], w, h: y1 - y0, d, q: spin ? mul(q, yaw(spin)) : q, kind, u, v: 0, tone }); }; return { o, put }; };
  const n = Math.ceil(CITY.r / PITCH) + 1;
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    if (j === 0) continue; const R = (k: number) => rnd(i + .5, j + .3, k), a = (i + (R(0) - .5) * .12) * PITCH, b = (j - Math.sign(j) * .32 + (R(1) - .5) * .12) * PITCH, x = CITY.x + AX * a - AZ * b, z = CITY.z + AZ * a + AX * b;
    if (Math.hypot(x - CITY.x, z - CITY.z) > CITY.r || Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 14 || R(2) < .10) continue;
    let bed = 1e9, hi = -1e9; for (const [p, q] of [[0, 0], [9, 9], [-9, 9], [9, -9], [-9, -9]]) { const h = base(x + p, z + q); bed = Math.min(bed, h); hi = Math.max(hi, h); } const deep = SEA - hi; if (deep < 2.5) continue;
    let w = BAY * (4 + Math.floor(R(3) * 3)), d = BAY * (4 + Math.floor(R(4) * 3)); if (rnd(Math.floor(i / 2.1) + 3, Math.floor(j / 2.3) + 9, 40) < .15) continue; const mood = R(5), near = smooth(CITY.r, CITY.r * .35, Math.hypot(x - CITY.x, z - CITY.z));
    // how far it reaches over the sea: drowned, a stepping stone, or a tower
    let top = mood < .30 ? -3 - R(6) * deep * .6 : mood < .74 ? 2.2 + R(6) * 12 : 15 + R(6) ** 1.6 * 34 + near * 24 * R(7); if (deep > 150) top = Math.min(top, -30 - R(6) * 60);
    const star = mood > .74 && R(37) < .42, spire = mood > .90 && deep > 12 && deep < 150, tone = R(12); if (spire) { top += 26 + R(38) * 34; w = d = 24; }
    const foot = bed - 5, floors = Math.max(2, Math.round((SEA + top - foot) / FLOOR)), y1 = SEA + top - floors * FLOOR, lean = R(8) < .30 && !spire ? R(9) * .075 : R(8) > .95 && top < 12 ? .16 + R(9) * .1 : 0, q = mul(tip(R(10) * 6.28, lean), yaw(TURN + (R(11) - .5) * .07));
    const { o, put } = stack(x, y1, z, q, tone, 34), H = floors * FLOOR; let at = 0; const steps = spire ? 5 : top > 14 ? 3 : floors > 8 && R(13) < .6 ? 2 : 1, wreck = R(14) < .55 && !spire;
    for (let s = 0; s < steps; s++) { const last = s === steps - 1, up = last ? H : Math.round(floors * (spire ? [.55, .72, .84, .93][s] : s === 0 ? .52 + R(15) * .16 : .8)) * FLOOR; if (up <= at) continue; put(0, at, up, 0, w, d, 0, Math.floor(R(16 + s) * 4)); put(0, up - .1, up + .55, 0, w + 1.7, d + 1.7, 1); if (star && w > 9) { const e = Math.round(Math.min(w, d) * .92 / 4) * 4; put(0, at, up, 0, e, e, 0, 2, Math.PI / 4); put(0, up - .1, up + .5, 0, e + 1.5, e + 1.5, 1, 0, Math.PI / 4); } at = up; if (!last) { w = Math.max(spire ? 4 : 12, w - 4); d = Math.max(spire ? 4 : 12, d - 4); } }
    if (spire) { put(0, H + .5, H + 1.8, 0, 6.4, 6.4, 2); for (let k = 0; k < 5; k++) put(0, H + 1.6 + k * 2.2, H + 3.9 + k * 2.2, 0, 4.4 - k * .9, 4.4 - k * .9, k % 2 ? 1 : 2, 0, k * .39); put(0, H + 12, H + 21, 0, .35, .35, 2); }
    if (spire) { /* pointed */ } else if (wreck && top > -20) { // the top storeys have broken off: corners still stand
      for (const [sx, sz, k] of [[-1, -1, 20], [1, -1, 21], [1, 1, 22], [-1, 1, 23]]) if (R(k) < .62) { const h = (1 + Math.floor(R(k + 4) * 2.6)) * FLOOR - R(k + 8) * 2, long = R(k + 12) < .5, cw = long ? 8 : 1.3, cd = long ? 1.3 : 8; put(sx * (w / 2 - cw / 2), H + .5, H + .5 + h, sz * (d / 2 - cd / 2), cw, cd, 0, Math.floor(R(k + 16) * 4)); }
    } else { const p = turn(q, 0, H + .55, 0); if (top > 2) o.roof = { x: x + p[0], y: y1 + p[1], z: z + p[2], w, d, q, green: R(30) }; for (const s of [-1, 1]) { put(s * (w / 2 + .45), H + .5, H + 1.25, 0, .6, d + 1.5, 1); put(0, H + .5, H + 1.25, s * (d / 2 + .45), w + .3, .6, 1); } }
    if (R(31) < .16 && deep > 14) { // a neighbour that fell across the street
      const l = Math.round((24 + R(32) * 30) / FLOOR) * FLOOR, dir = R(33) * 6.28, fx = x + Math.cos(dir) * 24, fz = z + Math.sin(dir) * 24, f = stack(fx, base(fx, fz) - 2, fz, mul(tip(dir + Math.PI / 2 + (R(34) - .5), .95 + R(35) * .45), yaw(TURN + R(36))), 1 - tone, 60); f.put(0, 0, l, 0, 12, 12, 0, 1); }
  }
  // the viaduct: from the shore over the roofs to the edge of the deep; some spans have lost their middle
  { const L = 26, side = -10, y = SEA + 12.5, q = yaw(TURN); let k0 = -4; const at = (k: number) => [CITY.x + AX * k * L - AZ * side, CITY.z + AZ * k * L + AX * side] as const;
    while (k0 > -40 && base(...at(k0)) < y - 1.5) k0--;
    { const [sx, sz] = at(k0), T = 62, fx = sx - AX * T, fz = sz - AZ * T, g = height(fx, fz) - .55, rise = Math.atan2(y - g, T - 2), len = Math.hypot(T - 2, y - g) + 3, c = (T + 2) / 2, s = stack(sx - AX * c, (y + g) / 2 - .62, sz - AZ * c, mul(tip(Math.atan2(AX, -AZ), rise), q), .5, 44); s.put(0, -.6, .6, 0, len, 7, 1); for (const e of [-1, 1]) s.put(-len * .1, .6, 1.4, e * 3.3, len * .7, .4, 1); const h = stack(sx - AX * c, g - 6, sz - AZ * c, q, .5, 34); for (const [o, w] of [[12, 9], [-4, 5]] as const) h.put(o, 0, (o + c) / (T + 2) * (y - g) + 5, 0, w, 5.6, 1); stops.push([fx - AX * 2, fz - AZ * 2, 0]); }
    for (let k = k0; k < 11; k++) { const [x, z] = at(k), [x2, z2] = at(k + 1), bed = Math.min(base(x, z), y - 4), { o, put } = stack(x, bed - 5, z, q, .4, 40), H = y - bed + 5; put(0, 0, H - 1.2, 0, 4.4, 6.2, 1); put(0, H - 2.4, H - 1.0, 0, 6, 7.6, 1); void o;
      const lost = rnd(k, 7, 1) < .34 && k > k0 + 4, cut = lost ? 4 + rnd(k, 7, 2) * 2.4 : 0, mx = (x + x2) / 2, mz = (z + z2) / 2, dk = (from: number, to: number) => { const c = (from + to) / 2, s = stack(mx + AX * c, y - 1.2, mz + AZ * c, q, .5, 30); s.put(0, 0, 1.2, 0, to - from, 7, 1); for (const e of [-1, 1]) if (rnd(k, e, 3) > .3) s.put(0, 1.2, 2.1, e * 3.3, to - from, .4, 1); };
      if (lost) { dk(-L / 2, -cut); dk(cut, L / 2); } else { dk(-L / 2, L / 2); spans.push({ a: [x, y - 1.2, z], b: [x2, y - 1.2, z2], w: 6.4, q }); } if (k === -8 || k === 2 || k === 9) stops.push([x, z, y]); } }
  // the square of the Eight: seven great pillars still stand, the place of the eighth is empty
  { const bed = base(PLAZA.x, PLAZA.z); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832 + .3, x = PLAZA.x + Math.cos(a) * 44, z = PLAZA.z + Math.sin(a) * 44, y = Math.min(bed, base(x, z)) - 4, s = stack(x, y, z, mul(yaw(-a), tip(0, 0)), .7, 20); s.put(0, 0, 7, 0, 10, 10, 1); s.put(0, 7, 8, 0, 8, 8, 2); if (k === 5) continue; s.put(0, 8, 40, 0, 5.4, 5.4, 0, k % 4); s.put(0, 40, 41.4, 0, 7, 7, 2); s.put(0, 41.4, 47, 0, 3, 3, 1); s.put(0, 47, 48, 0, 4, 4, 2); }
    const s = stack(PLAZA.x, Math.max(...[0, 1, 2, 3].map(k => base(PLAZA.x + 17 * (k & 1 ? 1 : -1), PLAZA.z + 17 * (k & 2 ? 1 : -1)))) - 3.4, PLAZA.z, yaw(TURN), .6, 36); s.put(0, -9, 5.4, 0, 34, 34, 1); s.put(0, 5.4, 6.6, 0, 26, 26, 1); s.put(0, 6.6, 7.6, 0, 18, 18, 2); }
  made = { houses, spans, stops }; return made;
}
/** houses within r of a place */
export function housesNear(x: number, z: number, r: number, out: House[] = []) { out.length = 0; if (Math.hypot(x - CITY.x, z - CITY.z) > CITY.r + 560 + r) return out; for (const h of city().houses) if (Math.hypot(h.x - x, h.z - z) < r + h.r) out.push(h); return out; }
export const inCity = (x: number, z: number, m = 0) => Math.hypot(x - CITY.x, z - CITY.z) < CITY.r + m;
void WAY;
