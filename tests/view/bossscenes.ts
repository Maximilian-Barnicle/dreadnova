import type { Colossus } from '../../src/sim/boss'; import type { Player } from '../../src/sim/player'; import type { World } from '../../src/sim/world';
import { surface, ARENA } from '../../src/sim/terrain';
/** `view` is the side the camera looks from (0 = behind him, half a circle = into his face), `fixed` keeps it still while he turns, `free` lets him fight as he likes */
export interface BossScene { setup?(b: Colossus, me: Player, w: World): void; drive?(t: number, b: Colossus, me: Player): void; from?: number; to?: number; every?: number; view?: number; dist?: number; up?: number; mid?: number; fixed?: boolean; follow?: boolean; free?: boolean; rank?: number; warm?: number }
const at = (me: Player, x: number, z: number) => { me.p.x = ARENA.x + x; me.p.z = ARENA.z + z; me.p.y = surface(me.p.x, me.p.z) + .02; me.v.x = me.v.y = me.v.z = 0; me.state = 'ground'; };
const act = (id: string, z = 16, x = 0, phase = 0, rank = 1): BossScene => ({ setup(b, me) { b.phase = phase; at(me, x, z); const a = (id === 'roar' ? [(b.kit as any).roar()] : (b.kit as any).attacks()).find((q: any) => q.id === id); b.begin(a); }, drive(_t, _b, me) { at(me, x, z); }, rank });
export const scenes: Record<string, BossScene> = {
  idle: { drive(_t, _b, me) { at(me, 0, 9.5); }, to: 6, every: .25 },
  /** the player runs around him */ look: { drive(t, _b, me) { const a = Math.max(0, t) * .7; at(me, Math.sin(a) * 9.5, Math.cos(a) * 9.5); }, to: 6, every: .25 },
  /** the player is suddenly behind him */ behind: { drive(t, _b, me) { at(me, t < .3 ? 0 : 4, t < .3 ? 9.5 : -9); }, to: 4, every: .125 },
  walk: { setup(b) { b.p.z = ARENA.z - 28; for (const s of ['R', 'L'] as const) { b.body.foot[s].p.z -= 28; } }, drive(t, b, me) { at(me, 0, Math.min(36, b.p.z - ARENA.z + 20)); void t; }, to: 4, every: .125, view: Math.PI / 2 },
  run: { setup(b) { b.p.z = ARENA.z - 30; for (const s of ['R', 'L'] as const) { b.body.foot[s].p.z -= 30; } }, drive(t, b, me) { at(me, 0, Math.min(39, b.p.z - ARENA.z + 30)); void t; }, to: 4, every: .125, view: Math.PI / 2 },
  sleep: { setup(b) { b.reset(1); }, drive(_t, _b, me) { at(me, 0, 45); }, to: 4, every: .5, warm: 1 },
  wake: { setup(b, me) { at(me, 0, 45); b.reset(1); for (let i = 0; i < 40; i++) b.step(); b.wake(); }, drive(_t, _b, me) { at(me, 0, 24); }, to: 5.2, every: .16 },
  roar: { ...act('roar'), to: 3.4, every: .1 },
  storm: { ...act('storm'), to: 10, every: .3 }, scrap: { ...act('scrap'), to: 9, every: .3 }, saws: { ...act('saws', 18, 0, 1), to: 4.8, every: .1 }, bloom: { ...act('bloom', 16, 0, 1), to: 7.6, every: .25 }, loom: { ...act('loom', 18, 0, 1), to: 9.8, every: .3 },
  stomp: { ...act('stomp', 10), to: 3.4, every: .08 }, slam: { ...act('slam', 7.5), to: 4.6, every: .1 }, rush: { ...act('rush', 24, 0, 1), to: 4.4, every: .1, dist: 44, follow: false, view: Math.PI / 2 }, nova: { ...act('nova', 20, 0, 1, 3), to: 6.6, every: .2 }, doom: { ...act('doom', 14, 0, 2), to: 15.5, every: .5, dist: 40, mid: 8 },
  fallR: { setup(b) { (b as any).stagger('R'); }, to: 6.8, every: .2 }, fallL: { setup(b) { (b as any).stagger('L'); }, to: 6.8, every: .2 },
  /** ten plasma shots at the head, then a heat blast at the shoulder */ hits: { drive(t, b, me) { at(me, 0, 9.5); const f = Math.round(t * 60); if (f >= 30 && f <= 84 && f % 6 === 0) b.hit('head', 12, { ...b.parts.head.p }); if (f === 120) { const p = b.parts.armR.p; b.hit('torso', 160, { ...p }); } if (f === 200) { b.wound(300, { ...b.parts.torso.p }); } }, to: 4.6, every: .1 },
  knee: { drive(t, b, me) { at(me, 0, 9.5); if (Math.round(t * 60) === 20) { b.hit('kneeR', 5000, { ...b.parts.kneeR.p }); } }, to: 8, every: .25 },
  limp: { setup(b) { b.knee.R = 0; b.phase = 2; b.hp = b.max * .25; b.p.z = ARENA.z - 28; for (const s of ['R', 'L'] as const) { b.body.foot[s].p.z -= 28; } }, drive(t, b, me) { at(me, 0, Math.min(36, b.p.z - ARENA.z + 20)); void t; }, to: 4, every: .125, view: Math.PI / 2 },
  dead: { setup(b) { (b as any).die(); }, to: 12, every: .3 },
};
