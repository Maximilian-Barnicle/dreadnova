/** Height of the test mountain. Pure functions: used by physics, rendering and tests alike. */
export const SIZE = 480, CELLS = 320, WATER = -1.4;

/** the ring of flat, trampled ground where Colossus Nine sleeps */
export const ARENA = { x: -34, z: 134, r: 40, y: 1.6 };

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

/** the snow chute: a smooth run from the shoulder of the peak to the meadow */
const CHUTE: [number, number, number][] = [[62, -146, 84], [84, -112, 62], [74, -78, 42], [92, -44, 23], [80, -10, 9], [58, 20, 2.4]];
export function chute(x: number, z: number) {
  let best = 1e9, by = 0;
  for (let i = 0; i < CHUTE.length - 1; i++) {
    const [ax, az, ay] = CHUTE[i], [bx, bz, bY] = CHUTE[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; by = lerp(ay, bY, t); }
  }
  return { d: best, y: by };
}

/** big shapes, also used for the far mountains outside the playable square */
export function massif(x: number, z: number) {
  const d1 = Math.hypot((x - 20) * .9, z + 178), d2 = Math.hypot(x + 128, (z + 128) * .9), d3 = Math.hypot(x - 168, z + 70);
  const r = ridged(x * .011 + 3.1, z * .011 - 1.7);
  let h = 150 * Math.exp(-Math.pow(d1 / 92, 1.7)) + 92 * Math.exp(-Math.pow(d2 / 66, 1.8)) + 74 * Math.exp(-Math.pow(d3 / 60, 1.8));
  h *= .52 + r * .85;
  const R = Math.hypot(x, z), far = smooth(205, 640, R);
  if (R > 190) h += smooth(190, 250, R) * 26 * (.6 + r) + far * (60 + 420 * ridged(x * .0021 + 9, z * .0021 + 4) * (z > 0 ? .55 : 1));
  return h;
}

export function height(x: number, z: number) {
  let h = massif(x, z);
  // shelves: flat steps with steep faces between them, so the mountain can be climbed ledge by ledge
  const s = 9.5 + 3 * noise(x * .013, z * .013), w = h + 3.2 * fbm(x * .035, z * .035, 3), k = Math.floor(w / s), f = w / s - k;
  const shelf = (k + smooth(.52, .96, f)) * s, amt = smooth(5, 13, h) * (.5 + .5 * smooth(-.3, .35, noise(x * .02 + 7, z * .02)));
  h = lerp(h, shelf, amt * .86);
  h += 1.7 * fbm(x * .05, z * .05, 4) + smooth(8, 30, h) * 1.9 * fbm(x * .16, z * .16, 3) + 1.4;
  // hanging valley west of the start: the waterfall drops from its rim into the lake
  const vx = smooth(-128, -104, x) * (1 - smooth(-66, -48, x)), rim = -34 + 5 * noise(x * .06, 3.3) - 7 * Math.exp(-Math.pow((x + 84) / 9, 2));
  const plateau = vx * smooth(rim + 2.5, rim - 3.5, z) * (1 - smooth(-60, -100, z));
  h = lerp(h, Math.max(33 + 2.2 * fbm(x * .05, z * .05) - 3 * Math.exp(-Math.pow((x + 84) / 5.5, 2)), h * .55 + 14), plateau);
  // lake
  const lx = x + 80, lz = z - 22, ld = Math.hypot(lx, lz * 1.12) + 6 * noise(x * .04, z * .04);
  h = lerp(h, -10 + 2 * fbm(x * .06, z * .06), (1 - smooth(26, 60, ld)) * (1 - plateau));
  h = lerp(h, -7, (1 - smooth(7, 19, Math.hypot(x + 84, (z + 25) * .8))) * (1 - plateau));   // plunge pool of the waterfall
  // meadow with the parkour ruins
  const m = 1 - smooth(34, 62, Math.hypot(x - 14, z + 2));
  h = lerp(h, 2 + .5 * fbm(x * .07, z * .07, 3), m);
  // arena, with a low earth wall around it
  const ad = Math.hypot(x - ARENA.x, z - ARENA.z), aw = 1 - smooth(ARENA.r - 1, ARENA.r + 12, ad); h = lerp(h, ARENA.y + .22 * fbm(x * .11, z * .11, 3) + 1.5 * Math.exp(-Math.pow((ad - ARENA.r - 2) / 3.2, 2)) * (.6 + .5 * noise(x * .12, z * .12)), aw);
  // chute
  const c = chute(x, z), b = 1 - smooth(5.5, 13, c.d);
  h = lerp(h, c.y + c.d * c.d * .028 + .25 * noise(x * .12, z * .12), b);
  return h;
}

/** height of the water surface at any position; later regions can answer differently here */
export const waterAt = (_x: number, _z: number) => WATER;

let cache: Float32Array | null = null;
/** grid of heights, row = z, column = x */
export function grid() {
  if (cache) return cache;
  const n = CELLS + 1, g = new Float32Array(n * n), s = SIZE / CELLS;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = height(-SIZE / 2 + i * s, -SIZE / 2 + j * s);
  return cache = g;
}
/** height of the rendered and simulated surface, matching the grid triangles closely enough for placement */
export function surface(x: number, z: number) {
  const g = grid(), n = CELLS + 1, s = SIZE / CELLS;
  const fx = Math.min(CELLS - .001, Math.max(0, (x + SIZE / 2) / s)), fz = Math.min(CELLS - .001, Math.max(0, (z + SIZE / 2) / s)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
  const a = g[j * n + i], b = g[j * n + i + 1], c = g[(j + 1) * n + i], d = g[(j + 1) * n + i + 1];
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}
export function normalAt(x: number, z: number, e = 1) { const nx = surface(x - e, z) - surface(x + e, z), nz = surface(x, z - e) - surface(x, z + e), l = Math.hypot(nx, 2 * e, nz); return [nx / l, 2 * e / l, nz / l] as const; }
/** 0..1 how much snow lies here */
export function snowAt(x: number, z: number, h = surface(x, z), ny = normalAt(x, z)[1]) {
  const line = 40 + 7 * noise(x * .03, z * .03); return smooth(line, line + 9, h) * smooth(.62, .8, ny);
}
export function grassAt(x: number, z: number, h = surface(x, z), ny = normalAt(x, z)[1]) {
  return smooth(WATER + 1.0, WATER + 2.4, h) * (1 - smooth(30, 42, h)) * smooth(.8, .92, ny) * smooth(-.55, -.1, noise(x * .045 + 5, z * .045) + .15) * smooth(ARENA.r - 12, ARENA.r + 1, Math.hypot(x - ARENA.x, z - ARENA.z) + 5 * noise(x * .1, z * .1));
}
