import { World, V3, DT } from './world';
import { find, unseen, KINDS, type Eye, type Find } from './regions';
import { Herd, type Wildlife } from './wildlife';
import { Pack, Stalker, type Foe, type FoeKind } from './foes';
import { Hound, Maw, Burrower, Wasp, Eel, Boar, Hunter } from './hunters';
import { Bunch, type Body } from './beasts';
import type { Player } from './player';

/** Who turns up, and when. Nobody has a fixed place: a few times a second one spot somewhere around him is tried, the region says who could live there, and only if he can't see that spot somebody does (rules in regions.ts).
 *  The peaceful ones are there nearly always. Of the hunting ones there is one group at a time, with a rest in between, and never in a fight with a guardian, in a scene or in the first lessons. */
const R = Math.random, L2 = Math.hypot, hostile = (id: string) => { const m = KINDS.find(k => k.id === id)!.mood; return m === 'hostile' || m === 'proud'; };
Pack.make = { stalker: (w, me, p, r) => new Stalker(w, me, p.x, p.y, p.z, r), hound: (w, me, p, r) => new Hound(w, me, p, r), maw: (w, me, p, r) => new Maw(w, me, p, r), burrower: (w, me, p, r) => new Burrower(w, me, p, r), wasp: (w, me, p, r) => new Wasp(w, me, p, r), eel: (w, me, p, r) => new Eel(w, me, p, r), boar: (w, me, p, r) => new Boar(w, me, p, r) };
export class Wilds {
  bunches: Bunch[] = []; /** seconds until the next hunting group may come */ hunt = 14; private wait = .5; /** off for tests that want to be alone */ on = true; /** for tests: only this kind */ only: string | null = null; /** how many spots were tried, and who came */ tried = 0; came: Record<string, number> = {}; private fighting = false;
  constructor(private w: World, private me: Player, private wild: Wildlife, private pack: Pack, /** 1 = computer, .6 = phone */ private many: number) {}
  clear() { for (const b of this.bunches) b.drop(); this.bunches = []; this.hunt = Math.max(this.hunt, 12); }
  /** everybody with a body made in creatures.glb */ *bodies(): Generator<Body> { for (const b of this.bunches) yield* b.list; for (const f of this.pack.foes) if (f instanceof Hunter) yield f; }
  private here = (id: string) => id === 'deer' ? this.wild.herds.length : hostile(id) ? this.pack.foes.some(f => f.kind === id) ? 1 : 0 : this.bunches.filter(b => b.kind.id === id).length;
  /** shots, blows and thunder */ scare(p: V3, r: number) { for (const b of this.bunches) if (b.list.some(o => Math.hypot(o.p.x - p.x, o.p.y - p.y, o.p.z - p.z) < r)) b.scare(p, r * .6); for (const f of this.pack.foes) if (f instanceof Hunter && !f.dead && !f.seen && Math.hypot(f.p.x - p.x, f.p.y - p.y, f.p.z - p.z) < r * .7 && R() < .5) f.alarm(); }
  /** lets a group come, wherever it was found */
  come(f: Find, rank = 1) {
    const id = f.kind.id; this.came[id] = (this.came[id] ?? 0) + 1; if (id === 'deer') { this.wild.herds.push(new Herd(this.w, f.at[0].x, f.at[0].z, f.at.length, f.at)); return; }
    if (hostile(id)) { const l = f.at.map(p => this.pack.add(id as FoeKind, p.x, p.y, p.z, rank)); for (const a of l) { if (a instanceof Hunter) a.mates = l as Hunter[]; else if (a instanceof Stalker) a.idle = true; } return; } this.bunches.push(new Bunch(this.w, f.kind, f.at));
  }
  /** may: nobody new in scenes and fights. safe: no hunting ones at all. eye: where he looks from and to */
  step(may: boolean, safe: boolean, dark: number, eye: Eye, rank = 1) {
    const me = this.me; for (const b of this.bunches) b.step(me); const fight = this.pack.foes.length > 0; if (this.fighting && !fight) this.hunt = Math.max(this.hunt, 28 + R() * 45); this.fighting = fight; if (!fight) this.hunt -= DT; if ((this.wait -= DT) > 0) return; this.wait = .045;
    const far = (p: V3) => L2(p.x - me.p.x, p.z - me.p.z), stay = (p: V3, k: Bunch['kind']) => { const d = far(p); return d < 150 || d < 240 && !unseen(eye, k, p.x, p.z); }; for (const b of this.bunches) if (!b.list.some(o => stay(o.p, b.kind))) b.drop(); this.bunches = this.bunches.filter(b => b.list.length); if (!may || !this.on) return;
    const room = this.many > .8 ? 4 : 2, calm = this.bunches.length + this.wild.herds.length < room, bad = !safe && this.hunt < 0 && !fight; if (!calm && !bad) return; this.tried++; const f = find(eye, dark, this.here, k => (!this.only || k.id === this.only) && (hostile(k.id) ? bad && (k.id !== 'eel' || me.state === 'swim' || R() < .3) : calm)); if (f) { if (this.many < .8 && f.at.length > 4) f.at.length = Math.max(3, Math.round(f.at.length * .7)); this.come(f, rank); }
  }
}
export type { Foe };
