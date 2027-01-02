import { V3, v3 } from './world';
import { surface, waterAt, landAt, steep, snowAt, trodden, ready, ARENA, YARD, SEA } from './terrain';
import { checkpoints, TEMPLE } from './level';
import { inCity } from './city';

/** Where the wild ones live. Nobody has a fixed place: every kind has one or more regions, and somewhere in them, out of the hero's sight, it turns up. This file holds the regions, the table of kinds, and the rules for a good place.
 *  The bodies and minds are in wildlife.ts (peaceful) and foes.ts (hostile), the looks in render/. */
export type Region = 'meadow' | 'forest' | 'beach' | 'dunes' | 'cliffs' | 'snow' | 'shore' | 'shallows' | 'deep' | 'rust' | 'ash';
export interface Kind {
  id: string; /** one or several */ where: Region[]; /** how many come together */ group: [number, number]; /** hostile: hunts him. shy: runs away. calm: does not care. proud: leaves him alone until he comes too close */ mood: 'hostile' | 'shy' | 'calm' | 'proud';
  /** metres: shoulder height, it says from how far away one can see it */ size: number; /** rough ground it can stand on, 1 = 45 degrees */ steep?: [number, number]; /** metres of water it needs, from and to; without it: dry land */ water?: [number, number]; when?: 'day' | 'night'; /** how often, next to the others of its region */ share: number; /** groups of it at the same time */ most: number;
}
/** Everybody who can turn up. A kind that is new only needs its line here and a body. */
export const KINDS: Kind[] = [
  { id: 'deer', where: ['meadow', 'forest'], group: [3, 6], mood: 'shy', size: 1.3, steep: [0, .34], share: 3, most: 2 },
  { id: 'goat', where: ['cliffs', 'snow'], group: [3, 7], mood: 'shy', size: 1.1, steep: [.22, .95], share: 3, most: 2 },
  { id: 'hare', where: ['snow', 'meadow'], group: [1, 4], mood: 'shy', size: .4, steep: [0, .45], share: 3, most: 2 },
  { id: 'crab', where: ['beach'], group: [4, 9], mood: 'shy', size: .35, steep: [0, .3], share: 3, most: 2 },
  { id: 'strider', where: ['shore'], group: [1, 4], mood: 'shy', size: 2.2, steep: [0, .3], water: [.05, .7], share: 3, most: 1 },
  { id: 'tortoise', where: ['forest', 'meadow'], group: [1, 2], mood: 'calm', size: 2.0, steep: [0, .25], share: 1, most: 1 },
  { id: 'boar', where: ['forest'], group: [1, 3], mood: 'proud', size: 1.2, steep: [0, .4], share: 2, most: 1 },
  { id: 'stalker', where: ['forest', 'cliffs', 'rust'], group: [1, 2], mood: 'hostile', size: 1.6, steep: [0, .5], share: 1, most: 1 },
  { id: 'hound', where: ['ash', 'rust'], group: [3, 5], mood: 'hostile', size: 1.1, steep: [0, .5], share: 2, most: 1 },
  { id: 'maw', where: ['snow'], group: [1, 1], mood: 'hostile', size: 2.6, steep: [0, .4], share: 1, most: 1 },
  { id: 'burrower', where: ['dunes', 'beach'], group: [1, 2], mood: 'hostile', size: 1.5, steep: [0, .25], share: 1, most: 1 },
  { id: 'wasp', where: ['cliffs', 'rust', 'ash'], group: [4, 7], mood: 'hostile', size: .6, steep: [0, .8], when: 'day', share: 1, most: 1 },
  { id: 'eel', where: ['deep', 'shallows'], group: [1, 3], mood: 'hostile', size: .9, water: [4, 60], share: 1, most: 1 },
  { id: 'jelly', where: ['deep'], group: [5, 12], mood: 'calm', size: 1, water: [7, 80], when: 'night', share: 2, most: 2 },
];

const H = Math.hypot, OF: Region[] = [];
/** which regions this place belongs to. The result is reused by the next call. */
export function regionsAt(x: number, z: number): Region[] {
  OF.length = 0; const y = surface(x, z), w = waterAt(x, z), d = w - y; if (d > 6) { OF.push('deep'); return OF; } if (d > 1.2) { OF.push('shallows'); return OF; } if (d > -.25) { OF.push('shore'); return OF; }
  const l = landAt(x, z), s = steep(x, z), snow = snowAt(x, z); if (snow > .55) { OF.push('snow'); return OF; }
  if (l.ash + l.lava > .5) { if (l.lava < .2) OF.push('ash'); return OF; } if (l.rust > .5) OF.push('rust'); if (l.sand > .5) OF.push(-d < 5 && near(x, z) ? 'beach' : 'dunes'); if (l.meadow > .5 && s < .45) OF.push('meadow'); if (l.forest > .45) OF.push('forest'); if (l.rock > .5 || s > .5) OF.push('cliffs'); return OF;
}
/** water within a few steps */ function near(x: number, z: number) { for (let i = 0; i < 8; i++) { const a = i * .785, X = x + Math.cos(a) * 26, Z = z + Math.sin(a) * 26; if (surface(X, Z) < waterAt(X, Z)) return true; } return false; }

/** nobody wild comes here: arenas, camps, checkpoints, the drowned town */
export function free(x: number, z: number) { return Math.max(Math.abs(x - ARENA.x), Math.abs(z - ARENA.z)) > YARD + 26 && H(x - TEMPLE.x, z - TEMPLE.z) > 100 && !trodden.some(c => H(x - c.x, z - c.z) < c.r + 32) && !checkpoints.some(c => H(c[0] - x, c[1] - z) < 30) && !inCity(x, z, 20); }
/** does this kind belong here? Region, slope and water, for one body */
export function suits(k: Kind, x: number, z: number) {
  const s = steep(x, z), d = waterAt(x, z) - surface(x, z); if (k.water ? d < k.water[0] || d > k.water[1] : d > -.3) return false; if (k.steep && (s < k.steep[0] || s > k.steep[1])) return false; return regionsAt(x, z).some(r => k.where.includes(r));
}

/** where he looks from and to */ export interface Eye { p: V3; /** the way the camera looks */ yaw: number; /** half of what it sees from side to side, in radians */ half: number }
/** is there land between the eye and this point? */
function covered(e: V3, x: number, y: number, z: number) { const n = Math.min(40, Math.ceil(H(x - e.x, z - e.z) / 6)); for (let i = 1; i < n; i++) { const t = i / n; if (surface(e.x + (x - e.x) * t, e.z + (z - e.z) * t) > e.y + (y - e.y) * t + .3) return true; } return false; }
/** Would he see it appear? Never close to him; farther away only behind land, behind his back, or so far off that it is a dot. */
export function unseen(eye: Eye, k: Kind, x: number, z: number) {
  const dx = x - eye.p.x, dz = z - eye.p.z, d = H(dx, dz), least = 48 + k.size * 10; if (d < least) return false; const y = Math.max(surface(x, z), k.water ? waterAt(x, z) - 2 : -1e9); if (d > 120 + k.size * 90) return true;
  /* deep water hides */ if (k.water && k.water[0] > 3 && (eye.p.y > waterAt(x, z)) && d > 60) return true; if (covered(eye.p, x, y + k.size * 1.3, z)) return true; const a = Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - eye.yaw), Math.cos(Math.atan2(-dx, -dz) - eye.yaw))); return a > eye.half + .5 && d > least + 22;
}
export interface Find { kind: Kind; at: V3[] }
/** One try: somewhere around him, who would live there, and is there room for all of them? Null most of the time; it is called a few times a second. */
const next = { x: 0, z: 0, n: 0 }; export function find(eye: Eye, dark: number, here: (id: string) => number, only: (k: Kind) => boolean = () => true, R = Math.random): Find | null {
  /* a place whose land is still being worked out is asked for again until it is there */ let x = next.x, z = next.z; if (next.n <= 0 || H(x - eye.p.x, z - eye.p.z) > 215 || H(x - eye.p.x, z - eye.p.z) < 55) { const a = R() * 6.283, d = 60 + R() * 150; x = next.x = eye.p.x + Math.cos(a) * d; z = next.z = eye.p.z + Math.sin(a) * d; next.n = 240; } next.n--;
  for (let t = 1; t > 0; t -= .2) if (!ready(eye.p.x + (x - eye.p.x) * t, eye.p.z + (z - eye.p.z) * t)) return null; next.n = 0; if (!free(x, z)) return null; const of = [...regionsAt(x, z)]; if (!of.length) return null;
  const may = KINDS.filter(k => only(k) && k.where.some(r => of.includes(r)) && here(k.id) < k.most && !(k.when === 'day' && dark > .5) && !(k.when === 'night' && dark < .5) && suits(k, x, z)); let s = may.reduce((n, k) => n + k.share, 0) * R(); const k = may.find(k => (s -= k.share) < 0); if (!k || !unseen(eye, k, x, z)) return null;
  const n = k.group[0] + Math.floor(R() * (k.group[1] - k.group[0] + 1)), at: V3[] = [], room = 1.6 + k.size * 1.6;
  for (let i = 0; i < n; i++) for (let t = 0; t < 14; t++) { const b = R() * 6.283, r = i ? 1 + Math.sqrt(R()) * (4 + n * room * .6) : 0, X = x + Math.cos(b) * r, Z = z + Math.sin(b) * r; if (!suits(k, X, Z) || !free(X, Z) || !unseen(eye, k, X, Z) || at.some(p => H(p.x - X, p.z - Z) < room)) continue; const g = surface(X, Z), w = waterAt(X, Z); at.push(v3(X, k.water && k.water[0] > 3 ? g + (w - g) * (.25 + .5 * R()) : g, Z)); break; }
  return at.length >= k.group[0] ? { kind: k, at } : null;
}
void SEA;
