import yard from './yard.json';
import { city, inCity } from './city';
import { YARD, ARENA, FALL, RIVER, height, base, steep, landAt, waterAt, MIRROR, chute, noise, smooth, X0, Z0, SEA } from './terrain';

export interface Block { x: number; y: number; z: number; w: number; h: number; d: number; r: number; kind: 'stone' | 'wood' | 'hull' | 'temple' }
export interface Rock { x: number; y: number; z: number; s: number; r: number; type: 0 | 1 | 2; tilt: number }
export interface Tree { x: number; y: number; z: number; s: number; r: number; /** 0 fir, 1 jacaranda, 2 island tree, 3 palm */ k: number }

/** where he was washed ashore: his boots still lie in the lake, his head points up the beach */ export const LIE = { x: -258.6, z: -186.1, yaw: 2.217 };
export const START = { x: -263, z: -175, yaw: -1.87 }, BUDDY = { x: -129, z: -48 };
export const BASE = 2.1;
export { ARENA } from './terrain';
/** respawn happens at the nearest one that was reached; nothing is lost */
/** x, z and, where one stands on a stone instead of the ground, its height */
export const checkpoints: [number, number, number?][] = [[3, 40], [-9, 10], [27, -2], [1, -28.5], [START.x + 3, START.z - 4], [-396, -262], [-402, -88], [-168, -50], [-62, -20], [92, -18], [180, 22], [270, 28], [352, 12], [397, -20], [455, -98], [40, -560], [-60, -700], [210, -903], [-32, -508], [-73.2, -399.2, MIRROR + 1.6], [-394.6, 524.2], [-1067.2, 1116.1, SEA + 12.55], [-1262.4, 1287.9, SEA + 12.55], [-1399.1, 1408.1, SEA + 12.55]];
const blocks: Block[] = [];
/** x, z of the centre, bottom above the meadow, width (x), height, depth (z) */
const B = (x: number, z: number, bottom: number, w: number, h: number, d: number, r = 0, kind: Block['kind'] = 'stone') => blocks.push({ x, z, y: BASE + bottom + h / 2, w, h, d, r, kind });

// 1  low walls to hop or vault
B(6, 27, -1, 7, 1.95, 1.1, .05); B(2, 21, -1, 5, 2.2, 1.1, -.12); B(11.5, 20.5, -1, 4, 2.6, 1.2, .1);
// 2  slide tunnel: 1.45 m of room under a fallen slab
B(-6.2, 15, -1, 1.2, 2.45, 7); B(-2.2, 15, -1, 1.2, 2.45, 7); B(-4.2, 15, 1.45, 5.6, .8, 7.4, .02);
// 3  rising platforms for the triple jump
B(8, 12, -1, 5, 2.4, 5); B(14.5, 9, -1, 4.4, 4.4, 4.4, .2); B(20.5, 5, -1, 4.6, 7, 4.6, -.1);
// 4  long jump: broken bridge, 9.5 m gap
B(20.5, -3.6, 5.2, 3.2, .8, 8); B(20.5, -7.2, -1, 2.6, 6.2, 2); B(20.5, -21, 5.2, 3.2, .8, 8.4); B(20.5, -17.6, -1, 2.6, 6.2, 2); B(20.5, -24, -1, 2.6, 6.2, 2);
// 5  wall jump shaft
B(6.6, -21, -1, 1.5, 14.5, 6.5); B(12.1, -21, -1, 1.5, 12.6, 6.5); B(9.3, -24.9, -1, 7, 13.6, 1.4);
B(16.2, -21.2, 5.2, 6, .8, 3);
// 6  ledges to grab
B(-3, -17, -1, 6, 4.4, 5, .08); B(-7.4, -21, -1, 6, 7.4, 5, -.05); B(-1.2, -23.4, -1, 5.5, 10.6, 4.4, .04);
// 7  tower as the goal of the course
B(9.3, -31, -1, 9, 15.6, 9, .0); B(5.4, -34.9, 14.6, 1.2, 3.4, 1.2); B(13.2, -34.9, 14.6, 1.2, 2.2, 1.2); B(5.4, -27.1, 14.6, 1.2, 1.4, 1.2); B(13.2, -27.1, 14.6, 1.2, 4.2, 1.2);
// balance beams
B(-4.6, 2, 2.4, .5, .4, 12, .5, 'wood'); B(-1.8, 7.0, -1, 1.4, 3.8, 1.4, .3); B(-7.5, -3.2, -1, 1.4, 3.8, 1.4, .1);
// arena of the first boss: walls, columns and wreckage of the factory; the pictures for them are in models/yard.glb
for (const [x, y, z, w, h, d, r] of yard.blocks) blocks.push({ x: ARENA.x + x, y: ARENA.y + y + h / 2, z: ARENA.z + z, w, h, d, r, kind: 'hull' });
// the drowned temple in the lake: a stepped altar whose top stands just above the water, inside a ring of columns. Undertow lives here.
export const TEMPLE = { x: -94, z: -341, r: 27, bed: MIRROR - 28.4 };
{ const M = (a: number, r: number, y0: number, y1: number, w: number, d: number, turn = 0) => blocks.push({ x: TEMPLE.x + Math.cos(a) * r, z: TEMPLE.z + Math.sin(a) * r, y: MIRROR + (y0 + y1) / 2, w, h: y1 - y0, d, r: turn - a, kind: 'temple' });
  // stepping stones between the altar and the columns: broken shafts, so the whole temple is one parkour
  [.7, 1.5, .5, 1.9, .9, 1.3].forEach((h, i) => M(i * Math.PI / 3, 14, -9, h, 2.9, 2.9, i * .4));
  // a landing with a lantern on the way from the shore, and a broken row of stones that leads in
  M(5.06, 62, -34, 1.6, 7.4, 7.4, .2); [[4.98, 52, 1.1], [5.12, 43.5, .7], [5.0, 35.5, 1.5]].forEach(([a, r, y]) => { M(a, r, -34, y - .9, 2.7, 2.7); M(a, r, y - 1, y, 3.5, 3.5, a); }); M(5.03, 72, -34, .5, 3.4, 3.4, .5); M(5.09, 81, -34, .9, 3.2, 3.2, .1);
  for (const [w, y0, y1] of [[34, -32, -24], [29, -26, -20], [24, -21, -15.6], [19.5, -16, -10.8], [15, -11, -5.6], [11.4, -6, -1.6], [8.6, -2, 1.3]]) M(0, 0, y0, y1, w, w, .3);
  const tops = [4.2, 1.6, 7.4, -9, 2.4, 5.6, -3.5, 3.2, 1.2, 9.6]; tops.forEach((t, k) => { const a = k / 10 * Math.PI * 2 + .2; M(a, 27, -32, -26, 6.4, 6.4); M(a, 27, -27, t - 1, 3.7, 3.7); if (t > -5) M(a, 27, t - 1.1, t, 5.2, 5.2, .02 * k); });
  // lintels that still hold, one ring under water and bridges above
  for (const [k, y] of [[0, -8], [1, -8.6], [4, -7.4], [5, -8], [8, -8.4], [9, -8]]) { const a = (k + .5) / 10 * Math.PI * 2 + .2; M(a, 25.7, y, y + 1.5, 2.2, 13.4); } M((7.5) / 10 * Math.PI * 2 + .2, 25.7, .2, 1.3, 1.7, 13.2, .015);
  // fallen pieces on the bed, a gate, and stumps further out
  M(3.0, 38, -30, -25.6, 3.7, 13, .5); M(2.5, 47, -30, -26, 4.2, 8, -.4); M(4.4, 40, -30, -25.8, 3.8, 11, 1.1); M(.7, 41, -30.5, -26.3, 3.8, 9, .8);
  for (const s of [-1, 1]) M(5.35 + s * .13, 47, -32, -12, 4, 4); M(5.35, 46.6, -12.4, -9.4, 5, 17); for (const [a, r, y] of [[1.2, 45, -21], [1.75, 52, -24], [3.6, 50, -18], [4.0, 58, -25], [.2, 50, -16], [5.95, 56, -23], [2.1, 60, -20]]) { M(a, r, -32, -27, 5.4, 5.4); M(a, r, -28, y, 3.4, 3.4); } }
// along the old road from Nuvok's shell over the ruins to the arena: stumps of its walls and a few beams, low enough to flow over them while he runs, and slabs to run up on. x, z, foot, width, height, depth, turn, 1 = wood
for (const [x, z, y, w, h, d, r, k] of [[-135.45,-73.71,4.04,4.76,1.56,0.6,-0.07], [-79.2,-30.57,5.17,4.29,1.53,0.62,1.04], [-73.45,-28.24,5.31,4.01,1.54,0.66,1.06], [-50.78,-18.61,6.32,3.69,1.63,4.55,1.35], [100.79,-15.59,3.97,5.84,1.14,0.45,0.99,1], [160.49,11.39,6.05,3.03,1.61,0.6,1.09], [161.67,9.12,5.75,2,1.18,0.58,1.12], [188.92,23.49,5.57,5.37,1.46,0.73,1.37], [231.34,25.68,5.02,4.03,1.37,0.62,1.33], [237.52,26.1,5.18,4.43,1.56,0.66,1.42], [255.47,24.63,4.9,3.43,1.59,5.69,1.59], [278.59,25.05,5.51,3.38,1.58,0.6,1.76], [278.08,22.36,5.62,2,1.1,0.58,1.79], [293.94,24.3,5.18,4.64,1.62,0.68,1.67], [308.58,19.54,5.36,4.57,0.98,0.44,1.77,1], [329.27,17.57,5.76,3.87,1.63,0.62,1.56], [335.36,16.38,5.44,4.94,1.51,0.66,1.58], [382.07,-4.75,5.15,3.45,1.54,0.6,1.79], [381.46,-7.46,5.05,2,1.08,0.58,1.82]]) blocks.push({ x, z, y: y + h / 2, w, h, d, r, kind: k ? 'wood' : 'stone' });
export { blocks };
/** The broken shell in which Nuvok fell from the sky, as simple boxes around BUDDY: direction, distance and height of the foot over the ground, then width, height, depth */
export const SHELL: number[][] = [[150, 1.02, 0, .95, 2.75, .40], [195, 1.08, 0, .95, 2.75, .42], [240, 1.18, 0, 1.05, 2.8, .46], [285, 1.62, 0, .95, 2.75, .95], [97, 1.65, 0, 1.1, 2.7, 1.25], [27, 1.6, 0, .8, .5, 1.3], [27, 2.85, .1, .8, 1.7, 1.0], [54, 2.9, 0, .85, .45, 3.9], [56, 5.0, 0, .8, 1.3, .4]].map(([a, ...b]) => [a * Math.PI / 180, ...b]);

function rng(seed: number) { let s = seed; return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; let t = s ^ (s >>> 13); t = Math.imul(t, 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; }; }

/** where barrels stand; needs the loaded map */
export function barrelSpots() {
  const barrels: [number, number, number][] = [];
  const g: [number, number][] = [[10.5, 35], [11.6, 34.6], [11.0, 34.0], [-1, 32], [-2.1, 31.4], [16, 28], [17.1, 28.3], [16.6, 27.3], [2.5, 4], [3.5, 3.6], [-12, 24], [-13, 24.6], [26, 16], [27, 15.4], [27.2, 16.6]];
  for (const [x, z] of g) barrels.push([x, height(x, z) + .5, z]);
  barrels.push([11.05, height(11.05, 34.5) + 1.48, 34.5], [16.6, height(16.6, 27.9) + 1.48, 27.9], [7, BASE + 1.9, 12], [9, BASE + 1.9, 13], [20.5, BASE + 6.5, 6], [8, BASE + 15.1, -32], [10.4, BASE + 15.1, -33]);
  return barrels;
}
export const drones: { x: number; y: number; z: number; ax: number; ay: number; sp: number }[] = [
  { x: -4, y: 6, z: 10, ax: 3, ay: .6, sp: .8 }, { x: 14, y: 8, z: 0, ax: 0, ay: 1.2, sp: 1.1 }, { x: 28, y: 9, z: -12, ax: 5, ay: .8, sp: .7 },
  { x: 3, y: 15, z: -14, ax: 4, ay: 1.4, sp: .9 }, { x: 36, y: 12, z: 6, ax: 6, ay: 2, sp: .5 }, { x: -22, y: 9, z: 6, ax: 5, ay: 1.5, sp: .6 }, { x: 9, y: 22, z: -31, ax: 7, ay: 1, sp: .8 },
];

/** what grows and lies in one square of 48 m; always the same for the same square */
export const PATCH = 48; /** what has fallen or died and stands in the way: shape in the kit of the undergrowth (render/wild.ts) */ export interface Wood { x: number; y: number; z: number; s: number; r: number; /** the ground leans this much along x and z */ nx: number; nz: number; k: 'deadtree' | 'burnttree' | 'snowtree' | 'log' | 'hollowlog' | 'stump' }
export interface Patch { trees: Tree[]; rocks: Rock[]; wood: Wood[] }
const patches = new Map<number, Patch>();
/** paths stay free: from the start along the shore to the buddy, the ruins and the arena */
const PATH: [number, number][] = [[-458, -352], [-420, -270], [-376, -210], [-300, -150], [-235, -100], [-129, -48], [-60, -20], [8, 10], [92, -18], [180, 22], [270, 28], [352, 12], [430, -30]];
/** paths, yards and the places of the story stay clear */ export function free(x: number, z: number, r: number) {
  if (x < -380 && x > -520 && z > 510 && z < 620 && Math.abs((x + 394.6) * .66 + (z - 524.2) * .75) < 7 + r) return false;
  if (Math.hypot(x - 8, z + 2) < 38 + r || Math.max(Math.abs(x - ARENA.x), Math.abs(z - ARENA.z)) < YARD + 4 + r || Math.hypot(x - ARENA.x - 40, z - ARENA.z - 58) < 22 + r || Math.hypot(x - BUDDY.x, z - BUDDY.z) < 12 + r || Math.hypot(x - START.x, z - START.z) < 9 + r || chute(x, z).d < 12 + r) return false;
  if (x > -520 && x < 480 && z > -400 && z < 80) for (let i = 0; i < PATH.length - 1; i++) { const [ax, az] = PATH[i], dx = PATH[i + 1][0] - ax, dz = PATH[i + 1][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 3.5 + r) return false; }
  if (Math.abs(x - FALL.x) < 90 && z < FALL.z + 60 && z > FALL.z - 40) return r < 1 && Math.abs(x - FALL.x) > 16; if (x < 0 && z < FALL.z && z > -1100 && x > -500) for (const [a, b] of RIVER) if (Math.hypot(x - a, z - b) < 34) return false; return true;
}
export const patchKey = (i: number, j: number) => i * 512 + j;
export function patch(i: number, j: number): Patch {
  const k = patchKey(i, j); let p = patches.get(k); if (p) return p; p = { trees: [], rocks: [], wood: [] }; const x0 = X0 + i * PATCH, z0 = Z0 + j * PATCH, R = rng(k * 7 + 13); for (let q = 0; q < 3; q++) R();
  const cx = x0 + PATCH / 2, cz = z0 + PATCH / 2, W = waterAt(cx, cz), mid = base(cx, cz);
  if (mid > W - 60) {
    const n = 8, c = PATCH / n; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const x = x0 + (a + .15 + R() * .7) * c, z = z0 + (b + .15 + R() * .7) * c, r1 = R(), r2 = R(), r3 = R(), r4 = R(), l = landAt(x, z), w = l.forest * .95 + l.meadow * .10 * smooth(-.1, .4, noise(x * .012, z * .012)) + l.rust * .05 + l.sand * .20, s = steep(x, z);
      if (r1 < w * smooth(.95, .55, s) * smooth(-.75, -.15, noise(x * .03 + 40, z * .03)) && free(x, z, 1)) { const h = height(x, z); if (h > waterAt(x, z) + 1.5 && h < 520) { const e = Math.max(Math.abs(height(x + 1.2, z) - h), Math.abs(height(x, z + 1.2) - h)); if (e < 1.1) {
        // palms by the sea, broad trees in the warm lowland, firs up in the mountains and the deep forest
        const W = waterAt(x, z), beach = smooth(17, 4, h - W) * (W === SEA ? 1 : .35), warm = smooth(170, 60, h) * (.35 + .75 * smooth(-.25, .25, noise(x * .005 + 11, z * .005))) * (1 - .35 * l.forest), q = (r1 * 977 + r2 * 31) % 1, kind = q < beach * .85 ? 3 : (r2 * 57 + r3 * 13) % 1 < warm ? (r3 * 91) % 1 < .42 - .2 * l.forest ? 1 : 2 : 0;
        if (kind !== 1 || !p.trees.some(o => o.k === 1 && Math.hypot(o.x - x, o.z - z) < 9)) p.trees.push({ x, z, y: h - .25, s: kind ? .75 + r2 * .5 : (.7 + r2 * .85) * (1 - .45 * smooth(330, 520, h)), r: r3 * 6.28, k: kind }); } } }
      else if (r4 < .018 + .05 * l.rock + .03 * smooth(.3, .6, s) && s < .85 && free(x, z, 3)) { const h = height(x, z); if (h > waterAt(x, z) - 60) { const big = r2 < .3; p.rocks.push({ x, z, y: h - (big ? .5 : .15), s: big ? .7 + r3 * 1.5 : .7 + r3 * 1.7, r: r1 * 40, type: big ? 1 : 0, tilt: (r2 - .5) * .3 }); } }
    }
  }
  /* dead trees on the burnt, the rusty and the frozen land; logs and stumps where a forest stands. They have dice of their own, so everything else stays where it always was */
  if (mid > W - 5 && !inCity(cx, cz, 30)) { const D = rng(k * 31 + 5); for (let i = 0; i < 3; i++) D(); for (let i = 0; i < 5; i++) { const x = x0 + 2 + D() * (PATCH - 4), z = z0 + 2 + D() * (PATCH - 4), a = D(), b = D(), c = D(), r = D() * 6.28, l = landAt(x, z), sp = steep(x, z); if (sp > .45 || !free(x, z, 2.5)) continue; const h = height(x, z); if (h < waterAt(x, z) + 1.2) continue;
    const wood = l.forest * .8 + l.meadow * .12 * smooth(-.1, .4, noise(x * .012, z * .012)), burnt = l.ash * .55, dry = l.rust * .34, ice = smooth(.3, .8, l.snow) * .34 * smooth(1000, 600, h), all = wood + burnt + dry + ice; if (a > all * .62) continue; const q = b * all, K: Wood['k'] = q < wood ? c < .42 ? 'log' : c < .66 ? 'hollowlog' : c < .9 ? 'stump' : 'deadtree' : q < wood + burnt ? 'burnttree' : q < wood + burnt + dry ? 'deadtree' : 'snowtree', lies = K === 'log' || K === 'hollowlog', e = 1.2, nx = (height(x - e, z) - height(x + e, z)) / (2 * e), nz = (height(x, z - e) - height(x, z + e)) / (2 * e); if (lies && Math.hypot(nx, nz) > .5) continue;
    if (p.trees.some(t => Math.hypot(t.x - x, t.z - z) < 2.6) || p.rocks.some(t => Math.hypot(t.x - x, t.z - z) < 2.2 * t.s) || p.wood.some(t => Math.hypot(t.x - x, t.z - z) < 4)) continue; p.wood.push({ x, z, y: h - .04, s: lies ? .9 + c * .8 : K === 'stump' ? .8 + c * .6 : .75 + D() * .6, r, nx: lies || K === 'stump' ? nx : 0, nz: lies || K === 'stump' ? nz : 0, k: K }); } }
  /* small groups of firs hold out in the lower snow, each shorter than in the valley (render/plants.ts lays snow on them) */
  if (mid > 300 && mid < 1150) { const D = rng(k * 17 + 3); for (let i = 0; i < 3; i++) D(); for (let g = 0; g < 3; g++) { const gx = x0 + 6 + D() * (PATCH - 12), gz = z0 + 6 + D() * (PATCH - 12), n = 2 + Math.floor(D() * 6), go = D(), l = landAt(gx, gz).snow, hg = height(gx, gz); if (go > l * .8 * smooth(1120, 760, hg) || steep(gx, gz) > .85) continue; for (let i = 0; i < n; i++) { const a = i * 2.4 + D(), d = 2.2 + 2.1 * Math.sqrt(i) + D(), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d, q = D(), r = D() * 6.28; if (x < x0 || z < z0 || x >= x0 + PATCH || z >= z0 + PATCH || steep(x, z) > .9 || !free(x, z, 1.5) || p.trees.some(t => Math.hypot(t.x - x, t.z - z) < 2.4) || p.wood.some(t => Math.hypot(t.x - x, t.z - z) < 2.4) || p.rocks.some(t => Math.hypot(t.x - x, t.z - z) < 2 * t.s)) continue; p.trees.push({ x, z, y: height(x, z) - .3, s: (.38 + q * .5) * smooth(1400, 560, hg), r, k: 0 }); } } }
  // gardens that grew on the flat roofs of the drowned city
  if (inCity(cx, cz, 60)) for (const h of city().houses) { const f = h.roof; if (!f || f.green < .25 || f.x < x0 || f.x >= x0 + PATCH || f.z < z0 || f.z >= z0 + PATCH) continue; const n = 1 + Math.floor(f.green * 3.2); for (let i = 0; i < n; i++) { const u = (R() - .5) * (f.w - 5), v = (R() - .5) * (f.d - 5), a = 2 * Math.atan2(f.q.y, f.q.w); p.trees.push({ x: f.x + u * Math.cos(a) + v * Math.sin(a), z: f.z - u * Math.sin(a) + v * Math.cos(a), y: f.y - .35, s: .5 + R() * .45, r: R() * 6.28, k: R() < .4 ? 3 : R() < .5 ? 1 : 2 }); }
    for (let i = 0; i < 5 + f.green * 9; i++) { const e = R() < .5, u = e ? (R() - .5) * f.w : Math.sign(R() - .5) * (f.w / 2 - .3), v = e ? Math.sign(R() - .5) * (f.d / 2 - .3) : (R() - .5) * f.d, a = 2 * Math.atan2(f.q.y, f.q.w); p.trees.push({ x: f.x + u * Math.cos(a) + v * Math.sin(a), z: f.z - u * Math.sin(a) + v * Math.cos(a), y: f.y - .55, s: .16 + R() * .16, r: R() * 6.28, k: 2 }); } }
  patches.set(k, p); return p;
}
