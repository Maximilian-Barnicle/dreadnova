import yard from './yard.json';
/** The ground of the whole world. Pure functions: used by physics, rendering and tests alike.
 *  Origin = the parkour ruins, x east, z south, y 0 = 271.4 m above the sea. */
export const OX = 8400, OZ = 6830, OY = 271.4, SEA = -OY, MIRROR = 270 - OY;
/** physics tiles: 96 m wide, 64 cells of 1.5 m */
export const TILE = 96, TC = 64, CELL = TILE / TC, X0 = -OX - 144, Z0 = -OZ - 144, WORLD = 12288;

/** the ring of flat, trampled ground where Colossus Nine sleeps */
export const ARENA = { x: 451, z: -42, r: 40, y: 5 }, YARD = 53;
/** the great waterfall north of the lake: middle of its lip */
export const FALL = { x: -160, z: -680, top: 79 };

function hash(x: number, y: number) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x: number, y: number, o = 4) { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * noise(x * f + i * 17.3, y * f - i * 9.1); a *= .5; f *= 2.03; } return s; }
function ridged(x: number, y: number, o = 5) { let s = 0, a = .5, f = 1, p = 1; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(noise(x * f + i * 31.7, y * f + i * 11.9)); s += a * n * n * p; p = n; a *= .5; f *= 2.1; } return s; }
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;


// ---- the map: heights every 11.7 m, land types and lakes
let N = 0, PX = 1, H = new Float32Array(1), T = new Uint8Array(1), L = new Uint8Array(1), levels = [SEA];
/** The unzipped map (tools/pack_world.py): length of the list (uint32), the list, then for every point the difference between its height and what left and upper neighbours
 *  let you expect (low bytes, high bytes), its land type and its lake. */
export function readMap(b: ArrayBuffer) {
  const l = new DataView(b).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))) as { n: number; size: number; lakes: { level: number }[] }, raw = new Uint8Array(b, 4 + l);
  N = m.n; PX = m.size / N; const c = N * N, h = new Int16Array(c); H = new Float32Array(c); T = raw.slice(2 * c, 3 * c); L = raw.slice(3 * c, 4 * c); levels = [SEA, ...m.lakes.map(l => l.level - OY)];
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const z = raw[k] | raw[c + k] << 8, r = z & 1 ? -(z + 1 >> 1) : z >> 1, a = i ? h[k - 1] : 0, u = j ? h[k - N] : 0; h[k] = r + (j ? i ? a + u - h[k - N - 1] : u : a); H[k] = h[k] / 16 - OY; }
}
/** the plain map as numbers: points on a side, heights, kinds of land */
export const mapData = () => ({ n: N, h: H, t: T });
const cl = (i: number) => i < 0 ? 0 : i >= N ? N - 1 : i, cub = (a: number, b: number, c: number, d: number, t: number) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
/** the plain map, smoothly interpolated */
export function base(x: number, z: number) {
  const u = (x + OX) / PX - .5, v = (z + OZ) / PX - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  if (i < 1 || j < 1 || i > N - 3 || j > N - 3) return H[cl(j) * N + cl(i)];
  const r = (q: number) => { const o = q * N + i; return cub(H[o - 1], H[o], H[o + 1], H[o + 2], a); }; return cub(r(j - 1), r(j), r(j + 1), r(j + 2), b);
}
export function steep(x: number, z: number) { const e = 9; return Math.hypot(base(x + e, z) - base(x - e, z), base(x, z + e) - base(x, z - e)) / (2 * e); }
/** height of the water surface: one of the lakes, or the sea */
export function waterAt(x: number, z: number) { if (x > -290 && x < -30 && z > -712 && z < -470) return MIRROR; const i = Math.floor((x + OX) / PX), j = Math.floor((z + OZ) / PX); return i < 0 || j < 0 || i >= N || j >= N ? SEA : levels[L[j * N + i]]; }

export interface Land { sand: number; meadow: number; forest: number; rock: number; snow: number; rust: number; ash: number; lava: number }
const KIND = ['sand', 'sand', 'rock', 'sand', 'sand', 'meadow', 'forest', 'rock', 'snow', 'rust', 'ash', 'lava', 'sand'] as const, out: Land = { sand: 0, meadow: 0, forest: 0, rock: 0, snow: 0, rust: 0, ash: 0, lava: 0 };
/** which kinds of land meet here, as shares that add up to 1; borders are frayed. The result is reused by the next call. */
export function landAt(x: number, z: number) {
  const nx = 16 * noise(x * .021, z * .021) + 5 * noise(x * .09, z * .09), nz = 16 * noise(x * .021 + 50, z * .021) + 5 * noise(x * .09, z * .09 + 50);
  const u = (x + nx + OX) / PX - .5, v = (z + nz + OZ) / PX - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; for (const k in out) out[k as keyof Land] = 0;
  const w = (q: number, r: number, s: number) => { out[KIND[T[cl(r) * N + cl(q)]] ?? 'rock'] += s; }; w(i, j, (1 - a) * (1 - b)); w(i + 1, j, a * (1 - b)); w(i, j + 1, (1 - a) * b); w(i + 1, j + 1, a * b); return out;
}

/** a line of points x, z, y: distance to it and the height along it */
type Line = [number, number, number][];
export function along(L: Line, x: number, z: number) {
  let best = 1e9, by = 0;
  for (let i = 0; i < L.length - 1; i++) {
    const [ax, az, ay] = L[i], [bx, bz, bY] = L[i + 1], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; by = lerp(ay, bY, t); }
  }
  return { d: best, y: by };
}
/** the great slide: from the lookout hill down to the shore near the buddy */
const CHUTE: Line = [[-402, -78, 72], [-352, -96, 52], [-300, -78, 34], [-250, -92, 19], [-205, -72, 9], [-168, -60, 5]];
const boxed = (x: number, z: number, x0: number, z0: number, x1: number, z1: number) => x > x0 && x < x1 && z > z0 && z < z1;
export const chute = (x: number, z: number) => boxed(x, z, -440, -140, -130, -20) ? along(CHUTE, x, z) : { d: 1e9, y: 0 };
/** the river out of the upper lake, through a canyon, to the great waterfall */
export const RIVER: Line = [[-420, -1075, 97.5], [-372, -985, 95], [-318, -930, 92], [-268, -872, 89], [-215, -810, 85], [-176, -752, 81.5], [FALL.x, FALL.z - 26, FALL.top], [FALL.x, FALL.z + 6, FALL.top - .6]];
/** flat places: x, z, radius, height, width of the blend, roughness */
const FLAT: [number, number, number, number, number, number][] = [[14, -2, 36, 2, 30, .5], [-458, -352, 9, 3.4, 26, .5], [-129, -48, 13, 3.6, 22, .4], [210, -903, 30, 126, 40, .5]];

export function height(x: number, z: number) {
  let h = base(x, z); const s = steep(x, z), W = waterAt(x, z);
  if (W === SEA && h < SEA - 40) return h + 6 * fbm(x * .012, z * .012, 3);
  const calm = smooth(.6, 7, Math.abs(h - W)), hard = smooth(.32, .75, s), big = smooth(60, 260, h) * smooth(.3, .6, s);
  if (big > 0) h += big * (16 + 22 * smooth(300, 900, h)) * (ridged(x * .0072 + 3.1, z * .0072 - 1.7, 4) - .55);
  // shelves: flat steps with steep faces between them, so mountains can be climbed ledge by ledge
  const ledgy = smooth(-.12, .38, noise(x * .009 + 7, z * .009)); if (hard > 0 && ledgy > 0) { const k = 9 + 4 * noise(x * .017, z * .017), w = h + 7 * fbm(x * .024, z * .024, 4), q = Math.floor(w / k), f = w / k - q, y = (q + smooth(.45, .95, f)) * k; h = lerp(h, y - (w - h) * .6, hard * calm * .8 * ledgy * (1 - big * .5)); }
  h += (1.5 * fbm(x * .05, z * .05, 4) + 2.6 * fbm(x * .013 + 9, z * .013, 2) * (1 - hard) + hard * 1.9 * fbm(x * .16, z * .16, 3)) * (.18 + .82 * calm);
  if (boxed(x, z, -560, -220, -260, 60)) h += 26 * Math.exp(-(((x + 412) / 46) ** 2) - ((z + 74) / 44) ** 2);                                                     // lookout hill above the start
  // the great waterfall: a cliff ring open to the lake, and its canyon
  if (boxed(x, z, -520, -1150, 0, -520)) {
    const e = 5 * noise(x * .055, 3.3) + 2 * noise(x * .17, 8.1), dx = Math.abs(x - FALL.x), lip = FALL.z + dx * dx * .009 + e * smooth(5, 16, dx), in2 = 1 - smooth(62, 104, dx + 6 * noise(z * .05, 1.7));
    const top = FALL.top + 3 + 9 * smooth(6, 60, dx) + 3 * fbm(x * .05, z * .05), q = (z - lip + 4 * fbm(x * .09, z * .09, 3)) / (dx < 9 ? 6 : 6 + 13 * smooth(9, 26, dx)), st = 5, f = q * st - Math.floor(q * st), wall = 1 - Math.min(1, Math.max(0, (Math.floor(q * st) + smooth(.35, .8, f)) / st)), pool = lerp(MIRROR - 11, h, smooth(26, 78, Math.hypot(x - FALL.x, (z - FALL.z - 22) * .7)));
    const pit = lerp(Math.min(h, pool), h, smooth(FALL.z + 92, FALL.z + 130, z));
    h = lerp(h, lerp(pit, lerp(top, h, smooth(FALL.z - 14, FALL.z - 70, z)), wall), in2);
    const r = along(RIVER, x, z); if (z < FALL.z + 1 + e * 0) h = lerp(Math.min(h, r.y - 1.1 + Math.max(0, r.d - 3) ** 1.7 * .10), h, smooth(24, 46, r.d));
  }
  for (const [fx, fz, r, y, b, n] of FLAT) { const d = Math.hypot(x - fx, z - fz); if (d < r + b) h = lerp(y + n * fbm(x * .07, z * .07, 3), h, smooth(r, r + b, d)); }
  // factory yard of the first boss: a flat floor with heaps of rubble
  const ax = x - ARENA.x, az = z - ARENA.z, ad = Math.max(Math.abs(ax), Math.abs(az)); if (ad < YARD + 24) { let y = ARENA.y + .05 * noise(x * .15, z * .15); for (const [mx, mz, r, k] of yard.mounds) { const d = (ax - mx) ** 2 + (az - mz) ** 2; if (d < r * r * 2.2) y += k * Math.exp(-d / (r * .52) ** 2) * (1 + .22 * noise(x * .8, z * .8)); } h = lerp(y, h, smooth(YARD, YARD + 22, ad)); }
  const c = chute(x, z); if (c.d < 14) h = lerp(h, c.y + c.d * c.d * .028 + .25 * noise(x * .12, z * .12), 1 - smooth(5.5, 13, c.d));
  const sc = scar(x, z); if (sc > 0) h += -.75 * sc + .9 * sc * (1 - sc);     // dug out in the middle, thrown up at the rim
  return h;
}

// ---- tiles of heights, made when somebody comes near
const tiles = new Map<number, Float32Array>(); export const key = (i: number, j: number) => i * 256 + j;
/** heights of one tile, row = z, column = x */
export function tile(i: number, j: number) {
  const k = key(i, j); let g = tiles.get(k); if (g) return g; const n = TC + 1; g = new Float32Array(n * n); const x0 = X0 + i * TILE, z0 = Z0 + j * TILE;
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) g[b * n + a] = height(x0 + a * CELL, z0 + b * CELL);
  if (tiles.size > 700) tiles.delete(tiles.keys().next().value!); tiles.set(k, g); return g;
}
export const hasTile = (i: number, j: number) => tiles.has(key(i, j));
/** height of the rendered and simulated surface, matching the grid triangles closely enough for placement */
/** Is the land here worked out already? If not, a slice of it is worked out now, and after a few calls it is: whoever looks at far places asks this first, so that it never costs more than a fraction of a millisecond at a time */
let half: { k: number; g: Float32Array; row: number } | null = null;
export function ready(x: number, z: number) {
  const i = Math.floor((x - X0) / TILE), j = Math.floor((z - Z0) / TILE), k = key(i, j) as number, n = TC + 1; if (tiles.has(k)) return true; if (half?.k !== k) half = { k, g: new Float32Array(n * n), row: 0 }; const h = half!, x0 = X0 + i * TILE, z0 = Z0 + j * TILE, to = Math.min(n, h.row + Math.max(1, n >> 4));
  for (let b = h.row; b < to; b++) for (let a = 0; a < n; a++) h.g[b * n + a] = height(x0 + a * CELL, z0 + b * CELL); h.row = to; if (to < n) return false; if (tiles.size > 700) tiles.delete(tiles.keys().next().value!); tiles.set(k, h.g); half = null; return true;
}
export function surface(x: number, z: number) {
  const fx = (x - X0) / TILE, fz = (z - Z0) / TILE, i = Math.floor(fx), j = Math.floor(fz), g = tile(i, j), n = TC + 1, p = (fx - i) * TC, q = (fz - j) * TC, a = Math.min(TC - 1, p | 0), b = Math.min(TC - 1, q | 0), u = p - a, v = q - b, o = b * n + a;
  return g[o] * (1 - u) * (1 - v) + g[o + 1] * u * (1 - v) + g[o + n] * (1 - u) * v + g[o + n + 1] * u * v;
}
export function normalAt(x: number, z: number, e = 1) { const nx = surface(x - e, z) - surface(x + e, z), nz = surface(x, z - e) - surface(x, z + e), l = Math.hypot(nx, 2 * e, nz); return [nx / l, 2 * e / l, nz / l] as const; }
/** where the buddy's pod came down: a burnt furrow ending in a shallow crater. 0..1, and how deep */
export const POD = { x: -129, z: -48 };
export function scar(x: number, z: number) {
  const dx = x - POD.x, dz = z - POD.z; if (dx * dx + dz * dz > 1100) return 0; const u = Math.max(0, Math.min(1, (dx * -.77 + dz * .64) / 27)), d = Math.hypot(dx + .77 * 27 * u, dz - .64 * 27 * u) + .5 * noise(x * .7, z * .7), w = u > 0 ? 2.6 - 1.5 * u : 3.4;
  return smooth(w, w * .45, d) * (1 - u * u * .8);
}
/** 0..1 how much snow lies here */
export function snowAt(x: number, z: number, h = surface(x, z), ny = normalAt(x, z)[1], l = landAt(x, z)) {
  const line = 560 + 90 * noise(x * .006, z * .006) + 14 * noise(x * .04, z * .04); return h < 330 ? 0 : Math.max(smooth(line, line + 60, h), smooth(.3, .7, l.snow) * smooth(330, 420, h)) * smooth(.46, .68, ny) * (1 - l.ash - l.lava);
}
/** places where people live: the grass is worn away there (sim/camps.ts) */ export const trodden: { x: number; z: number; r: number }[] = [];
export function grassAt(x: number, z: number, h = surface(x, z), ny = normalAt(x, z)[1], l = landAt(x, z)) {
  const W = waterAt(x, z), g = l.meadow + l.forest * .9 + l.rock * .25 + l.sand * smooth(W + 2, W + 4.5, h); if (g < .1 || x < -100 && x > -480 && z < FALL.z + 10 && z > -1100 && along(RIVER, x, z).d < 9 + 3 * noise(x * .2, z * .2)) return 0;
  let worn = 1; for (const c of trodden) { const d = Math.hypot(x - c.x, z - c.z); if (d < c.r * 1.4 + 2) worn *= smooth(c.r * .60, c.r * 1.12, d + (1 + c.r * .22) * noise(x * .27, z * .27) + .9 * noise(x * 1.1, z * 1.1)); } if (!worn) return 0;
  return worn * smooth(.25, .6, g) * smooth(W + 1.0, W + 2.4, h) * (1 - smooth(420, 560, h)) * smooth(.8, .92, ny) * smooth(-.95, -.35, noise(x * .045 + 5, z * .045) + .5 * noise(x * .19, z * .19) + .15) * (1 - smooth(0, .3, scar(x, z))) * smooth(YARD - 5, YARD + 2, Math.max(Math.abs(x - ARENA.x), Math.abs(z - ARENA.z)) + 4 * noise(x * .1, z * .1));
}

/** metres to the nearest point of the river */
export function riverAt(x: number, z: number) { let m = 1e9; for (let i = 1; i < RIVER.length; i++) { const a = RIVER[i - 1], b = RIVER[i], dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k)); } return m; }
